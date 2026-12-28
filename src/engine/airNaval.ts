import type { GameWorldState, SeaLink, SeaZoneId } from './types';

export interface AirCombatSupport {
  attFighters: number;
  defFighters: number;
  attCas: number;
  defCas: number;
  /** -15 .. +15% combat modifier applied to attacker (inverse to defender) */
  airSuperiorityAttPct: number;
  /** Direct hourly org damage inflicted by attacker's CAS */
  attCasOrgDmg: number;
  /** Direct hourly org damage inflicted by defender's CAS */
  defCasOrgDmg: number;
}

/**
 * Find whether moving between `stateA` and `stateB` crosses a maritime sea lane.
 */
export function findSeaLink(
  world: GameWorldState,
  stateA: string,
  stateB: string,
): SeaLink | undefined {
  return world.seaLinks.find(
    (l) => (l.a === stateA && l.b === stateB) || (l.a === stateB && l.b === stateA),
  );
}

function isSameSide(world: GameWorldState, tagA: string, tagB: string): boolean {
  if (tagA === tagB) return true;
  const a = world.countries[tagA];
  const b = world.countries[tagB];
  return Boolean(a && b && a.faction && a.faction === b.faction);
}

/**
 * Compute Naval Supremacy ratio (0..1) for `attackerTag` against `defenderTag`
 * inside `seaZone`, incorporating faction allies and active naval patrol focus.
 */
export function computeNavalSupremacy(
  world: GameWorldState,
  seaZone: SeaZoneId,
  attackerTag: string,
  defenderTag: string,
): { attPower: number; defPower: number; ratio: number } {
  let attPower = 0;
  let defPower = 0;

  for (const c of Object.values(world.countries)) {
    if (c.capitulated || c.navalPower <= 0) continue;
    const patrolMult = c.navalPatrolZone === seaZone ? 1.35 : 0.75;
    if (isSameSide(world, c.tag, attackerTag)) {
      attPower += c.navalPower * patrolMult;
    } else if (isSameSide(world, c.tag, defenderTag)) {
      defPower += c.navalPower * patrolMult;
    }
  }

  const total = attPower + defPower;
  const ratio = total > 0 ? attPower / total : 0.5;
  return {
    attPower: Math.round(attPower),
    defPower: Math.round(defPower),
    ratio,
  };
}

/**
 * Evaluate theater air superiority & Close Air Support (CAS) over `targetStateId`.
 * Air wings cover their stationed state plus all immediate neighboring states.
 */
export function evaluateAirSupportOverState(
  world: GameWorldState,
  targetStateId: string,
  attackerTag: string,
  defenderTag: string,
): AirCombatSupport {
  const target = world.states[targetStateId];
  if (!target) {
    return {
      attFighters: 0,
      defFighters: 0,
      attCas: 0,
      defCas: 0,
      airSuperiorityAttPct: 0,
      attCasOrgDmg: 0,
      defCasOrgDmg: 0,
    };
  }

  const coverageStates = new Set<string>([targetStateId, ...target.neighbors]);
  let attFighters = 0;
  let defFighters = 0;
  let attCas = 0;
  let defCas = 0;

  for (const wing of Object.values(world.airWings)) {
    if (!coverageStates.has(wing.stateId)) continue;
    if (isSameSide(world, wing.owner, attackerTag)) {
      attFighters += wing.fighters;
      attCas += wing.cas;
    } else if (isSameSide(world, wing.owner, defenderTag)) {
      defFighters += wing.fighters;
      defCas += wing.cas;
    }
  }

  let airSupPct = 0;
  const totalFighters = attFighters + defFighters;
  if (totalFighters > 0) {
    const share = (attFighters - defFighters) / totalFighters; // -1..+1
    const scale = Math.min(1, totalFighters / 80);
    airSupPct = Math.round(share * 15 * scale);
  }

  // Enemy fighters screen and disrupt incoming CAS
  const attCasEfficiency = Math.max(0.25, 1 - defFighters / Math.max(40, attFighters + defFighters + 20));
  const defCasEfficiency = Math.max(0.25, 1 - attFighters / Math.max(40, attFighters + defFighters + 20));

  const attCasOrgDmg = Math.min(1.4, (attCas / 90) * attCasEfficiency);
  const defCasOrgDmg = Math.min(1.4, (defCas / 90) * defCasEfficiency);

  return {
    attFighters: Math.round(attFighters),
    defFighters: Math.round(defFighters),
    attCas: Math.round(attCas),
    defCas: Math.round(defCas),
    airSuperiorityAttPct: airSupPct,
    attCasOrgDmg,
    defCasOrgDmg,
  };
}

/**
 * Apply small realistic hourly air attrition when opposing wings clash over a battle.
 */
export function applyHourlyAirAttrition(
  world: GameWorldState,
  targetStateId: string,
  attackerTag: string,
  defenderTag: string,
): void {
  const target = world.states[targetStateId];
  if (!target) return;
  const coverage = new Set<string>([targetStateId, ...target.neighbors]);

  const attWings = [];
  const defWings = [];
  for (const w of Object.values(world.airWings)) {
    if (!coverage.has(w.stateId)) continue;
    if (isSameSide(world, w.owner, attackerTag)) attWings.push(w);
    else if (isSameSide(world, w.owner, defenderTag)) defWings.push(w);
  }

  if (attWings.length === 0 && defWings.length === 0) return;

  for (const w of attWings) {
    if (defWings.length > 0 && w.fighters > 0) {
      w.fighters = Math.max(0, Math.round((w.fighters - 0.35) * 10) / 10);
    }
    if (w.cas > 0) {
      w.cas = Math.max(0, Math.round((w.cas - (defWings.length > 0 ? 0.3 : 0.1)) * 10) / 10);
    }
  }
  for (const w of defWings) {
    if (attWings.length > 0 && w.fighters > 0) {
      w.fighters = Math.max(0, Math.round((w.fighters - 0.35) * 10) / 10);
    }
    if (w.cas > 0) {
      w.cas = Math.max(0, Math.round((w.cas - (attWings.length > 0 ? 0.3 : 0.1)) * 10) / 10);
    }
  }
}

/**
 * Quick state air superiority indicator for Canvas map rendering.
 * Returns net friendly fighters minus hostile fighters over `stateId`.
 */
export function getPlayerAirPresence(
  world: GameWorldState,
  stateId: string,
): { friendlyAir: number; enemyAir: number } {
  const st = world.states[stateId];
  if (!st) return { friendlyAir: 0, enemyAir: 0 };
  const player = world.countries[world.playerTag];
  if (!player) return { friendlyAir: 0, enemyAir: 0 };

  let friendlyAir = 0;
  let enemyAir = 0;
  for (const wing of Object.values(world.airWings)) {
    if (wing.stateId !== stateId) continue;
    const total = Math.round(wing.fighters + wing.cas);
    if (total <= 0) continue;
    if (isSameSide(world, wing.owner, world.playerTag)) {
      friendlyAir += total;
    } else if (player.atWarWith.includes(wing.owner)) {
      enemyAir += total;
    }
  }
  return { friendlyAir, enemyAir };
}
