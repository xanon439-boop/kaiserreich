import {
  DIVISION_TEMPLATES,
  DirtyFlags,
  SUPPORT_COMPANIES,
  TERRAIN_MODIFIERS,
} from './types';
import type {
  CountryState,
  Division,
  DivisionArchetype,
  GameWorldState,
  LandBattle,
  StateRuntime,
} from './types';

export interface HourlyTickResult {
  dirty: number;
}

export interface EffectiveDivisionStats {
  maxOrg: number;
  softAttack: number;
  hardAttack: number;
  defense: number;
  breakthrough: number;
  speed: number;
  maxEntrenchment: number;
  fortBusterRatio: number;
}

/**
 * Compute effective division stats including the country's unlocked support
 * companies for this template archetype.
 */
export function getEffectiveDivisionStats(
  country: CountryState | undefined,
  archetype: DivisionArchetype,
): EffectiveDivisionStats {
  const base = DIVISION_TEMPLATES[archetype];
  const upgrades = country?.templateUpgrades?.[archetype] ?? [];

  let softAttack = base.softAttack;
  let hardAttack = base.hardAttack;
  let defense = base.defense;
  let breakthrough = base.breakthrough;
  let speed = base.speed;
  let maxEntrenchment = 20;
  let fortBusterRatio = 0;

  for (const supId of upgrades) {
    const sup = SUPPORT_COMPANIES[supId];
    if (!sup) continue;
    softAttack += sup.softAttackBonus;
    hardAttack += sup.hardAttackBonus;
    defense += sup.defenseBonus;
    breakthrough += sup.breakthroughBonus;
    speed += sup.speedBonus;
    maxEntrenchment += sup.entrenchBonus;
    fortBusterRatio = Math.min(0.65, fortBusterRatio + sup.fortBusterRatio);
  }

  return {
    maxOrg: base.maxOrg,
    softAttack,
    hardAttack,
    defense,
    breakthrough,
    speed,
    maxEntrenchment,
    fortBusterRatio,
  };
}

export function formatClockDate(world: GameWorldState): string {
  const { year, month, day, hour } = world.clock;
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  return `${year}.${mm}.${dd} ${hh}:00`;
}

export function pushLog(
  world: GameWorldState,
  category: 'war' | 'focus' | 'combat' | 'production' | 'system',
  message: string,
): void {
  world.nextIdCounter += 1;
  world.logs.unshift({
    id: `log_${world.nextIdCounter}`,
    dateLabel: formatClockDate(world),
    category,
    message,
  });
  if (world.logs.length > 80) {
    world.logs.length = 80;
  }
}

export function recomputeStateSupply(world: GameWorldState): void {
  const countsByState: Record<string, number> = {};
  for (const div of Object.values(world.divisions)) {
    countsByState[div.stateId] = (countsByState[div.stateId] ?? 0) + 1;
  }

  for (const state of Object.values(world.states)) {
    const terrain = TERRAIN_MODIFIERS[state.terrain] ?? TERRAIN_MODIFIERS.plains;
    const cap = terrain.supplyCap + state.infrastructure * 1.2;
    const load = countsByState[state.id] ?? 0;
    const isConnectedToCapital = hasFriendlySupplyPath(world, state.controller, state.id);
    const baseFactor = isConnectedToCapital ? 1.0 : 0.45;
    if (load <= cap) {
      state.supplyLevel = Math.round(100 * baseFactor);
    } else {
      const ratio = Math.max(0.25, cap / load);
      state.supplyLevel = Math.round(100 * baseFactor * ratio);
    }
  }
}

function hasFriendlySupplyPath(
  world: GameWorldState,
  tag: string,
  stateId: string,
): boolean {
  const country = world.countries[tag];
  if (!country) return true;
  const capitalId = country.capitalStateId;
  if (stateId === capitalId) return true;
  const capital = world.states[capitalId];
  if (!capital || capital.controller !== tag) return false;

  const visited = new Set<string>([stateId]);
  const queue: string[] = [stateId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === capitalId) return true;
    const st = world.states[cur];
    if (!st) continue;
    for (const n of st.neighbors) {
      if (visited.has(n)) continue;
      const nst = world.states[n];
      if (nst && nst.controller === tag) {
        visited.add(n);
        queue.push(n);
      }
    }
  }
  return false;
}

function getDivisionsInState(
  world: GameWorldState,
  stateId: string,
  ownerTag?: string,
): Division[] {
  const result: Division[] = [];
  for (const div of Object.values(world.divisions)) {
    if (div.stateId === stateId && (!ownerTag || div.owner === ownerTag)) {
      result.push(div);
    }
  }
  return result;
}

function findBattleForTarget(
  world: GameWorldState,
  attackerTag: string,
  targetStateId: string,
): LandBattle | undefined {
  return Object.values(world.battles).find(
    (b) => b.attackerTag === attackerTag && b.targetStateId === targetStateId,
  );
}

function releaseBattleDivisions(world: GameWorldState, battle: LandBattle): void {
  for (const id of [...battle.attackerDivisionIds, ...battle.defenderDivisionIds]) {
    const d = world.divisions[id];
    if (d && d.inBattleId === battle.id) {
      d.inBattleId = null;
    }
  }
}

function captureState(
  world: GameWorldState,
  state: StateRuntime,
  newController: string,
): number {
  let dirty: number = DirtyFlags.MAP | DirtyFlags.COUNTRY | DirtyFlags.LOGS;
  const prevController = state.controller;
  if (prevController === newController) return DirtyFlags.NONE;

  state.controller = newController;
  const attackerName = world.countries[newController]?.name ?? newController;
  pushLog(world, 'combat', `${attackerName} 占领了 ${state.name}！`);

  const victim = world.countries[prevController];
  if (victim && !victim.capitulated) {
    let totalCoreVp = 0;
    let heldCoreVp = 0;
    for (const st of Object.values(world.states)) {
      if (st.owner === prevController) {
        totalCoreVp += st.victoryPoints;
        if (st.controller === prevController) {
          heldCoreVp += st.victoryPoints;
        }
      }
    }
    const capitalHeld = world.states[victim.capitalStateId]?.controller === prevController;
    const vpRatio = totalCoreVp > 0 ? heldCoreVp / totalCoreVp : 0;

    if (heldCoreVp === 0 || (!capitalHeld && vpRatio <= 0.25)) {
      victim.capitulated = true;
      pushLog(
        world,
        'war',
        `${victim.name} 丧失核心抵抗能力，向 ${attackerName} 宣告投降！`,
      );
      for (const st of Object.values(world.states)) {
        if (st.controller === prevController) {
          st.controller = newController;
        }
      }
      for (const divId of Object.keys(world.divisions)) {
        if (world.divisions[divId].owner === prevController) {
          delete world.divisions[divId];
        }
      }
      for (const bId of Object.keys(world.battles)) {
        const b = world.battles[bId];
        if (b.attackerTag === prevController || b.defenderTag === prevController) {
          releaseBattleDivisions(world, b);
          delete world.battles[bId];
        }
      }
      for (const c of Object.values(world.countries)) {
        c.atWarWith = c.atWarWith.filter((t) => t !== prevController);
      }
      victim.atWarWith = [];
      victim.battlePlans = [];
      dirty |= DirtyFlags.UNITS | DirtyFlags.COMBAT | DirtyFlags.DIPLOMACY;
    }
  }

  return dirty;
}

function findRetreatState(
  world: GameWorldState,
  defenderTag: string,
  fromStateId: string,
): string | null {
  const fromState = world.states[fromStateId];
  if (!fromState) return null;
  let best: string | null = null;
  let bestScore = -1;
  for (const nid of fromState.neighbors) {
    const nst = world.states[nid];
    if (!nst || nst.controller !== defenderTag) continue;
    const score = nst.infrastructure + nst.supplyLevel * 0.05;
    if (score > bestScore) {
      bestScore = score;
      best = nid;
    }
  }
  return best;
}

/**
 * Hourly simulation step:
 *  1. Movement progression (with support company speed & entrenchment cap)
 *  2. Multi-direction flanking battle initiation & joining
 *  3. Active battle combat with forts, engineers, flanking, terrain & Army XP
 *  4. Org recovery & entrenchment
 */
export function stepHourlyMovementAndCombat(world: GameWorldState): HourlyTickResult {
  let dirty: number = DirtyFlags.NONE;

  // 1. Advance marching divisions
  for (const div of Object.values(world.divisions)) {
    if (div.inBattleId) {
      continue;
    }
    const ownerCountry = world.countries[div.owner];
    const effStats = getEffectiveDivisionStats(ownerCountry, div.archetype);

    if (!div.order || div.order.path.length === 0) {
      const st = world.states[div.stateId];
      const supplyFactor = st ? Math.max(0.35, st.supplyLevel / 100) : 1.0;
      const orgGain = 0.65 * supplyFactor;
      if (div.org < effStats.maxOrg) {
        div.org = Math.min(effStats.maxOrg, div.org + orgGain);
        dirty |= DirtyFlags.UNITS;
      }
      if (div.entrenchment < effStats.maxEntrenchment) {
        div.entrenchment = Math.min(effStats.maxEntrenchment, div.entrenchment + 0.35);
      }
      continue;
    }

    div.entrenchment = 0;

    const nextStateId = div.order.path[0];
    const nextState = world.states[nextStateId];
    const currentState = world.states[div.stateId];

    if (!nextState || !currentState || !currentState.neighbors.includes(nextStateId)) {
      div.order = null;
      dirty |= DirtyFlags.UNITS;
      continue;
    }

    const isFriendlyTarget = nextState.controller === div.owner;
    const isAtWarWithTarget = Boolean(
      ownerCountry && ownerCountry.atWarWith.includes(nextState.controller),
    );

    if (!isFriendlyTarget && !isAtWarWithTarget) {
      div.order = null;
      dirty |= DirtyFlags.UNITS;
      continue;
    }

    if (!isFriendlyTarget && div.org < effStats.maxOrg * 0.15) {
      div.order = null;
      dirty |= DirtyFlags.UNITS;
      continue;
    }

    // Hostile entry with defenders -> start or join LandBattle (supporting multi-direction flanking!)
    if (!isFriendlyTarget) {
      const defenders = getDivisionsInState(world, nextStateId, nextState.controller).filter(
        (d) => d.org > 0.5,
      );
      if (defenders.length > 0) {
        let battle = findBattleForTarget(world, div.owner, nextStateId);
        if (!battle) {
          world.nextIdCounter += 1;
          const battleId = `battle_${world.nextIdCounter}`;
          battle = {
            id: battleId,
            attackerTag: div.owner,
            defenderTag: nextState.controller,
            originStateId: div.stateId,
            originStateIds: [div.stateId],
            targetStateId: nextStateId,
            attackerDivisionIds: [],
            defenderDivisionIds: defenders.map((d) => d.id),
            progress: 50,
            hoursElapsed: 0,
            attackerDamageDealt: 0,
            defenderDamageDealt: 0,
            flankingBonusPct: 0,
            fortPenaltyPct: Math.round(nextState.fortLevel * 12),
          };
          for (const def of defenders) {
            def.inBattleId = battleId;
          }
          world.battles[battleId] = battle;
          pushLog(
            world,
            'combat',
            `${ownerCountry?.name ?? div.owner} 向 ${nextState.name} 发起进攻！`,
          );
          dirty |= DirtyFlags.LOGS;
        }

        if (!battle.originStateIds.includes(div.stateId)) {
          battle.originStateIds.push(div.stateId);
        }
        if (!battle.attackerDivisionIds.includes(div.id)) {
          battle.attackerDivisionIds.push(div.id);
        }
        div.inBattleId = battle.id;
        dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS;
        continue;
      }
    }

    // March freely across friendly or undefended hostile state
    const tmpl = DIVISION_TEMPLATES[div.archetype];
    const terrain = TERRAIN_MODIFIERS[nextState.terrain] ?? TERRAIN_MODIFIERS.plains;
    const infraMult = 0.72 + nextState.infrastructure * 0.05;
    const supplyMult = Math.max(0.45, currentState.supplyLevel / 100);
    const mountainFactor =
      nextState.terrain === 'mountain' && tmpl.mountainBonus ? tmpl.mountainBonus : 1.0;

    const hourlyStep = effStats.speed * terrain.moveMult * infraMult * supplyMult * mountainFactor;
    div.order.progress += hourlyStep;
    dirty |= DirtyFlags.UNITS;

    if (div.order.progress >= 100) {
      div.stateId = nextStateId;
      div.order.path.shift();
      div.order.progress = 0;
      if (div.order.path.length === 0) {
        div.order = null;
      }
      if (!isFriendlyTarget && nextState.controller !== div.owner) {
        dirty |= captureState(world, nextState, div.owner);
        recomputeStateSupply(world);
      }
    }
  }

  // 2. Resolve active battles hourly
  for (const battleId of Object.keys(world.battles)) {
    const battle = world.battles[battleId];
    if (!battle) continue;

    const targetState = world.states[battle.targetStateId];
    if (!targetState) {
      releaseBattleDivisions(world, battle);
      delete world.battles[battleId];
      dirty |= DirtyFlags.COMBAT;
      continue;
    }

    // Keep attackers still alive in any adjacent state to targetState
    battle.attackerDivisionIds = battle.attackerDivisionIds.filter((id) => {
      const d = world.divisions[id];
      return Boolean(d && d.org > 0.5 && targetState.neighbors.includes(d.stateId));
    });
    battle.defenderDivisionIds = battle.defenderDivisionIds.filter((id) => {
      const d = world.divisions[id];
      return Boolean(d && d.org > 0.5 && d.stateId === battle.targetStateId);
    });

    // Recompute active origin states for multi-direction flanking
    const activeOrigins = Array.from(
      new Set(
        battle.attackerDivisionIds
          .map((id) => world.divisions[id]?.stateId)
          .filter((sid): sid is string => Boolean(sid)),
      ),
    );
    battle.originStateIds = activeOrigins.length > 0 ? activeOrigins : [battle.originStateId];
    battle.originStateId = battle.originStateIds[0];

    // Pull newly arrived defenders into active battle
    for (const def of getDivisionsInState(world, battle.targetStateId, battle.defenderTag)) {
      if (def.org > 1 && !battle.defenderDivisionIds.includes(def.id)) {
        battle.defenderDivisionIds.push(def.id);
        def.inBattleId = battle.id;
      }
    }

    if (battle.attackerDivisionIds.length === 0) {
      releaseBattleDivisions(world, battle);
      delete world.battles[battleId];
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS;
      continue;
    }

    if (battle.defenderDivisionIds.length === 0) {
      const survivingAttackers = battle.attackerDivisionIds
        .map((id) => world.divisions[id])
        .filter((d): d is Division => Boolean(d));
      releaseBattleDivisions(world, battle);
      delete world.battles[battleId];

      dirty |= captureState(world, targetState, battle.attackerTag);
      for (const att of survivingAttackers) {
        att.stateId = battle.targetStateId;
        if (att.order) {
          if (att.order.path[0] === battle.targetStateId) att.order.path.shift();
          att.order.progress = 0;
          if (att.order.path.length === 0) att.order = null;
        }
      }
      recomputeStateSupply(world);
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS | DirtyFlags.MAP;
      continue;
    }

    const terrain = TERRAIN_MODIFIERS[targetState.terrain] ?? TERRAIN_MODIFIERS.plains;
    const attCountry = world.countries[battle.attackerTag];
    const defCountry = world.countries[battle.defenderTag];
    const attCountryMult = 1 + (attCountry?.armyAttackBonus ?? 0);
    const defCountryMult = 1 + (defCountry?.armyDefenseBonus ?? 0);
    const defSupplyMult = Math.max(0.45, targetState.supplyLevel / 100);

    // Multi-direction flanking bonus (+15% per extra direction, up to +45%)
    const extraDirections = Math.max(0, battle.originStateIds.length - 1);
    const flankingMult = 1 + Math.min(0.45, extraDirections * 0.15);
    battle.flankingBonusPct = Math.round((flankingMult - 1) * 100);

    // Compute average engineer fort-buster ratio across attacking divisions
    let fortBusterAvg = 0;
    for (const id of battle.attackerDivisionIds) {
      const d = world.divisions[id];
      fortBusterAvg += getEffectiveDivisionStats(attCountry, d.archetype).fortBusterRatio;
    }
    fortBusterAvg /= battle.attackerDivisionIds.length;

    // Land fort penalty on attackers (mitigated by Engineer support company!)
    const rawFortPenalty = Math.min(0.6, targetState.fortLevel * 0.12);
    const effectiveFortPenalty = rawFortPenalty * (1 - fortBusterAvg);
    const fortAttMult = Math.max(0.38, 1 - effectiveFortPenalty);
    const fortDefMult = 1 + targetState.fortLevel * 0.1;
    battle.fortPenaltyPct = Math.round(effectiveFortPenalty * 100);

    let totalAttPower = 0;
    let totalAttBreakthrough = 0;
    for (const id of battle.attackerDivisionIds) {
      const d = world.divisions[id];
      const tmpl = DIVISION_TEMPLATES[d.archetype];
      const eff = getEffectiveDivisionStats(attCountry, d.archetype);
      const originSt = world.states[d.stateId];
      const attSupplyMult = originSt ? Math.max(0.45, originSt.supplyLevel / 100) : 1.0;
      const strRatio = Math.max(0.25, d.strength / 100);
      const mtnMult = targetState.terrain === 'mountain' && tmpl.mountainBonus ? tmpl.mountainBonus : 1.0;

      totalAttPower +=
        (eff.softAttack + eff.hardAttack * 0.45) *
        strRatio *
        terrain.attackMult *
        mtnMult *
        attCountryMult *
        attSupplyMult *
        flankingMult *
        fortAttMult;
      totalAttBreakthrough += eff.breakthrough * strRatio;
    }

    let totalDefPower = 0;
    let totalDefDefense = 0;
    for (const id of battle.defenderDivisionIds) {
      const d = world.divisions[id];
      const eff = getEffectiveDivisionStats(defCountry, d.archetype);
      const strRatio = Math.max(0.25, d.strength / 100);
      const entrenchMult = 1 + d.entrenchment / 100;

      totalDefPower +=
        (eff.softAttack * 0.9 + eff.hardAttack * 0.4) *
        strRatio *
        terrain.defenseMult *
        entrenchMult *
        defCountryMult *
        defSupplyMult *
        fortDefMult;
      totalDefDefense += eff.defense * strRatio * terrain.defenseMult * entrenchMult * fortDefMult;
    }

    const attMitigation =
      totalDefDefense > 0 ? Math.min(1.65, Math.max(0.45, totalAttPower / totalDefDefense)) : 1.5;
    const defMitigation =
      totalAttBreakthrough > 0
        ? Math.min(1.65, Math.max(0.45, totalDefPower / totalAttBreakthrough))
        : 1.5;

    const orgDmgToDefenders =
      (totalAttPower * attMitigation * 0.045) / battle.defenderDivisionIds.length;
    const strDmgToDefenders = orgDmgToDefenders * 0.16;

    const orgDmgToAttackers =
      (totalDefPower * defMitigation * 0.042) / battle.attackerDivisionIds.length;
    const strDmgToAttackers = orgDmgToAttackers * 0.15;

    let defOrgSum = 0;
    let defMaxOrgSum = 0;
    for (const id of battle.defenderDivisionIds) {
      const d = world.divisions[id];
      d.org = Math.max(0, d.org - orgDmgToDefenders);
      d.strength = Math.max(10, d.strength - strDmgToDefenders);
      defOrgSum += d.org;
      defMaxOrgSum += DIVISION_TEMPLATES[d.archetype].maxOrg;
    }

    let attOrgSum = 0;
    let attMaxOrgSum = 0;
    for (const id of battle.attackerDivisionIds) {
      const d = world.divisions[id];
      d.org = Math.max(0, d.org - orgDmgToAttackers);
      d.strength = Math.max(10, d.strength - strDmgToAttackers);
      attOrgSum += d.org;
      attMaxOrgSum += DIVISION_TEMPLATES[d.archetype].maxOrg;
    }

    // Award hourly combat Army Experience
    if (attCountry) attCountry.armyXp = Math.min(500, Math.round((attCountry.armyXp + 0.25) * 100) / 100);
    if (defCountry) defCountry.armyXp = Math.min(500, Math.round((defCountry.armyXp + 0.25) * 100) / 100);

    battle.hoursElapsed += 1;
    battle.attackerDamageDealt += orgDmgToDefenders * battle.defenderDivisionIds.length;
    battle.defenderDamageDealt += orgDmgToAttackers * battle.attackerDivisionIds.length;

    const attRatio = attMaxOrgSum > 0 ? attOrgSum / attMaxOrgSum : 0;
    const defRatio = defMaxOrgSum > 0 ? defOrgSum / defMaxOrgSum : 0;
    const denom = attRatio + defRatio;
    const rawProgress = denom > 0 ? (attRatio / denom) * 100 : 50;
    battle.progress = Math.max(5, Math.min(95, Math.round(rawProgress)));

    const anyDefStanding = battle.defenderDivisionIds.some((id) => world.divisions[id].org > 0.5);
    const anyAttStanding = battle.attackerDivisionIds.some((id) => world.divisions[id].org > 0.5);

    if (!anyDefStanding) {
      const retreatTo = findRetreatState(world, battle.defenderTag, battle.targetStateId);
      let encircledCount = 0;
      for (const id of battle.defenderDivisionIds) {
        const d = world.divisions[id];
        d.inBattleId = null;
        d.order = null;
        d.entrenchment = 0;
        if (retreatTo) {
          d.stateId = retreatTo;
          d.org = Math.max(4, d.org);
        } else {
          delete world.divisions[id];
          encircledCount += 1;
        }
      }
      if (encircledCount > 0) {
        pushLog(
          world,
          'combat',
          `${targetState.name} 战役结束：${encircledCount} 个守军师因无路可退被包围歼灭！`,
        );
      }

      const survivingAttackers = battle.attackerDivisionIds
        .map((id) => world.divisions[id])
        .filter((d): d is Division => Boolean(d));

      releaseBattleDivisions(world, battle);
      delete world.battles[battleId];

      dirty |= captureState(world, targetState, battle.attackerTag);
      for (const att of survivingAttackers) {
        att.stateId = battle.targetStateId;
        if (att.order) {
          if (att.order.path[0] === battle.targetStateId) att.order.path.shift();
          att.order.progress = 0;
          if (att.order.path.length === 0) att.order = null;
        }
      }
      recomputeStateSupply(world);
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS | DirtyFlags.MAP | DirtyFlags.LOGS | DirtyFlags.COUNTRY;
    } else if (!anyAttStanding) {
      for (const id of battle.attackerDivisionIds) {
        const d = world.divisions[id];
        if (d) {
          d.order = null;
          d.inBattleId = null;
        }
      }
      pushLog(
        world,
        'combat',
        `${defCountry?.name ?? battle.defenderTag} 成功击退了对 ${targetState.name} 的进攻。`,
      );
      releaseBattleDivisions(world, battle);
      delete world.battles[battleId];
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS | DirtyFlags.LOGS;
    } else {
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS | DirtyFlags.COUNTRY;
    }
  }

  return { dirty };
}
