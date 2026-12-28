import {
  applyHourlyAirAttrition,
  computeNavalSupremacy,
  evaluateAirSupportOverState,
  findSeaLink,
} from './airNaval';
import { getCountryTechModifiers } from './tech';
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
  General,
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
 * Compute effective division stats factoring in BOTH unlocked Support Companies
 * AND completed Technology Tree / Land Doctrine modifiers.
 */
export function getEffectiveDivisionStats(
  country: CountryState | undefined,
  archetype: DivisionArchetype,
): EffectiveDivisionStats {
  const base = DIVISION_TEMPLATES[archetype];
  const upgrades = country?.templateUpgrades?.[archetype] ?? [];
  const tech = getCountryTechModifiers(country);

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

  if (archetype === 'armor') {
    softAttack *= tech.armorAttackMult;
    hardAttack *= tech.armorAttackMult;
    breakthrough *= tech.armorBreakthroughMult;
    speed *= tech.armorSpeedMult;
  } else {
    softAttack *= tech.infantrySoftAttackMult;
    defense *= tech.infantryDefenseMult;
  }

  return {
    maxOrg: Math.round(base.maxOrg + tech.maxOrgBonus),
    softAttack: Math.round(softAttack * 10) / 10,
    hardAttack: Math.round(hardAttack * 10) / 10,
    defense: Math.round(defense * 10) / 10,
    breakthrough: Math.round(breakthrough * 10) / 10,
    speed: Math.round(speed * 100) / 100,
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
  category: 'war' | 'focus' | 'combat' | 'production' | 'system' | 'tech' | 'air',
  message: string,
): void {
  world.nextIdCounter += 1;
  world.logs.unshift({
    id: `log_${world.nextIdCounter}`,
    dateLabel: formatClockDate(world),
    category,
    message,
  });
  if (world.logs.length > 90) {
    world.logs.length = 90;
  }
}

function isFriendlyController(world: GameWorldState, tagA: string, tagB: string): boolean {
  if (tagA === tagB) return true;
  const ca = world.countries[tagA];
  const cb = world.countries[tagB];
  return Boolean(ca && cb && ca.faction && ca.faction === cb.faction);
}

/**
 * Recompute per-state BFS supply tree (`supplyParentId`), `isEncircled` status,
 * and `supplyLevel` (0..100). Traces from each country's capital (and connected
 * allied capitals / coastal supply hubs) across friendly/allied territory.
 */
export function recomputeStateSupply(world: GameWorldState): void {
  const countsByState: Record<string, number> = {};
  for (const div of Object.values(world.divisions)) {
    countsByState[div.stateId] = (countsByState[div.stateId] ?? 0) + 1;
  }

  for (const st of Object.values(world.states)) {
    st.supplyParentId = null;
    st.isEncircled = true;
  }

  // Run BFS per active country starting from its capital (if held)
  for (const country of Object.values(world.countries)) {
    if (country.capitulated) continue;
    const cap = world.states[country.capitalStateId];
    if (!cap || !isFriendlyController(world, cap.controller, country.tag)) continue;

    const visited = new Set<string>([cap.id]);
    const queue: string[] = [cap.id];
    cap.isEncircled = false;
    cap.supplyParentId = null;

    while (queue.length > 0) {
      const curId = queue.shift()!;
      const cur = world.states[curId];
      if (!cur) continue;
      for (const nid of cur.neighbors) {
        if (visited.has(nid)) continue;
        const nst = world.states[nid];
        if (!nst) continue;
        // Supply can flow through own states or allied faction states
        if (nst.controller === country.tag || isFriendlyController(world, nst.controller, country.tag)) {
          visited.add(nid);
          if (nst.controller === country.tag) {
            nst.isEncircled = false;
            nst.supplyParentId = curId;
          }
          queue.push(nid);
        }
      }
    }
  }

  // Final supply percentage based on encirclement, terrain cap, infrastructure, and unit density
  for (const state of Object.values(world.states)) {
    const terrain = TERRAIN_MODIFIERS[state.terrain] ?? TERRAIN_MODIFIERS.plains;
    const cap = terrain.supplyCap + state.infrastructure * 1.25;
    const load = countsByState[state.id] ?? 0;
    const baseFactor = state.isEncircled ? 0.22 : 1.0;

    if (load <= cap) {
      state.supplyLevel = Math.round(100 * baseFactor);
    } else {
      const ratio = Math.max(0.25, cap / load);
      state.supplyLevel = Math.round(100 * baseFactor * ratio);
    }
  }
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

function findAssignedGeneral(
  country: CountryState | undefined,
  enemyTag: string,
): General | undefined {
  if (!country) return undefined;
  const plan = country.battlePlans.find((p) => p.enemyTag === enemyTag && p.generalId);
  if (plan?.generalId) {
    const g = country.generals.find((gen) => gen.id === plan.generalId);
    if (g) return g;
  }
  return country.generals.find((gen) => gen.assignedPlanEnemyTag === enemyTag);
}

function captureState(
  world: GameWorldState,
  state: StateRuntime,
  newController: string,
): number {
  let dirty: number = DirtyFlags.MAP | DirtyFlags.COUNTRY | DirtyFlags.LOGS | DirtyFlags.STATS;
  const prevController = state.controller;
  if (prevController === newController) return DirtyFlags.NONE;

  state.controller = newController;
  const attackerCountry = world.countries[newController];
  if (attackerCountry) {
    attackerCountry.warStats.statesCaptured += 1;
  }
  const attackerName = attackerCountry?.name ?? newController;
  pushLog(world, 'combat', `${attackerName} 占领了 ${state.name}！`);

  // Check capitulation of previous controller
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

      // Disband remaining victim divisions & air wings, close victim battles
      for (const divId of Object.keys(world.divisions)) {
        if (world.divisions[divId].owner === prevController) {
          delete world.divisions[divId];
        }
      }
      for (const wId of Object.keys(world.airWings)) {
        if (world.airWings[wId].owner === prevController) {
          delete world.airWings[wId];
        }
      }
      for (const bId of Object.keys(world.battles)) {
        const b = world.battles[bId];
        if (b.attackerTag === prevController || b.defenderTag === prevController) {
          releaseBattleDivisions(world, b);
          delete world.battles[bId];
        }
      }

      // Close active war flags against victim
      for (const c of Object.values(world.countries)) {
        c.atWarWith = c.atWarWith.filter((t) => t !== prevController);
      }
      victim.atWarWith = [];
      victim.battlePlans = [];

      // If the player (or player's faction) defeated this country -> open interactive Peace Conference!
      const playerIsVictor =
        newController === world.playerTag ||
        isFriendlyController(world, newController, world.playerTag);
      const ownedStateIds = Object.values(world.states)
        .filter((s) => s.owner === prevController)
        .map((s) => s.id);

      if (playerIsVictor && prevController !== world.playerTag && !world.peaceConference && ownedStateIds.length > 0) {
        const demands: Record<string, 'annex' | 'puppet' | 'leave'> = {};
        for (const sid of ownedStateIds) {
          demands[sid] = 'annex';
        }
        world.nextIdCounter += 1;
        world.peaceConference = {
          id: `peace_${world.nextIdCounter}`,
          winnerTag: world.playerTag,
          loserTag: prevController,
          stateIds: ownedStateIds,
          warScore: Math.max(100, ownedStateIds.length * 40),
          demands,
        };
        world.clock.paused = true;
        pushLog(world, 'war', `和平会议开启：决定 ${victim.name} 战后领土与傀儡安排！`);
        dirty |= DirtyFlags.PEACE | DirtyFlags.CLOCK;
      } else {
        // AI vs AI auto-annex remaining controlled states
        for (const st of Object.values(world.states)) {
          if (st.controller === prevController || st.owner === prevController) {
            st.controller = newController;
            st.owner = newController;
          }
        }
      }

      dirty |= DirtyFlags.UNITS | DirtyFlags.COMBAT | DirtyFlags.DIPLOMACY | DirtyFlags.AIR_NAVY;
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
 *  - Encirclement attrition for cut-off divisions
 *  - Movement progression & spearhead continuous advance
 *  - Multi-direction flanking + forts + air superiority/CAS + amphibious landing + generals
 *  - Casualty & equipment war statistics + Army XP & General XP
 */
export function stepHourlyMovementAndCombat(world: GameWorldState): HourlyTickResult {
  let dirty: number = DirtyFlags.NONE;

  // 1. Advance marching divisions & handle idle recovery / encirclement attrition
  for (const div of Object.values(world.divisions)) {
    if (div.inBattleId) {
      continue;
    }
    const ownerCountry = world.countries[div.owner];
    const effStats = getEffectiveDivisionStats(ownerCountry, div.archetype);
    const currentState = world.states[div.stateId];

    // Encirclement attrition when cut off from supply
    if (currentState?.isEncircled) {
      div.strength = Math.max(12, Math.round((div.strength - 0.18) * 100) / 100);
      div.org = Math.min(div.org, effStats.maxOrg * 0.45);
      dirty |= DirtyFlags.UNITS;
    }

    if (!div.order || div.order.path.length === 0) {
      const supplyFactor = currentState ? Math.max(0.2, currentState.supplyLevel / 100) : 1.0;
      const maxRecoverOrg = currentState?.isEncircled ? effStats.maxOrg * 0.4 : effStats.maxOrg;
      if (div.org < maxRecoverOrg) {
        div.org = Math.min(maxRecoverOrg, div.org + 0.65 * supplyFactor);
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
    if (!nextState || !currentState || !currentState.neighbors.includes(nextStateId)) {
      div.order = null;
      dirty |= DirtyFlags.UNITS;
      continue;
    }

    const isFriendlyTarget =
      nextState.controller === div.owner ||
      isFriendlyController(world, nextState.controller, div.owner);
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

    // Hostile entry with defenders -> start or join LandBattle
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
            airBonusAttPct: 0,
            casDamagePerHour: 0,
            amphibiousPenaltyPct: 0,
            generalBonusAttPct: 0,
            generalBonusDefPct: 0,
          };
          for (const def of defenders) {
            def.inBattleId = battleId;
          }
          world.battles[battleId] = battle;
          const seaLink = findSeaLink(world, div.stateId, nextStateId);
          pushLog(
            world,
            'combat',
            seaLink
              ? `${ownerCountry?.name ?? div.owner} 正在对 ${nextState.name} 发动两栖登陆战！`
              : `${ownerCountry?.name ?? div.owner} 向 ${nextState.name} 发起进攻！`,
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

    // March forward (amphibious crossing takes extra prep/transit time)
    const tmpl = DIVISION_TEMPLATES[div.archetype];
    const terrain = TERRAIN_MODIFIERS[nextState.terrain] ?? TERRAIN_MODIFIERS.plains;
    const infraMult = 0.72 + nextState.infrastructure * 0.05;
    const supplyMult = Math.max(0.35, currentState.supplyLevel / 100);
    const mountainFactor =
      nextState.terrain === 'mountain' && tmpl.mountainBonus ? tmpl.mountainBonus : 1.0;
    const seaLink = findSeaLink(world, div.stateId, nextStateId);
    const navalTransitMult = seaLink ? 0.62 : 1.0;

    const hourlyStep =
      effStats.speed * terrain.moveMult * infraMult * supplyMult * mountainFactor * navalTransitMult;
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

    battle.attackerDivisionIds = battle.attackerDivisionIds.filter((id) => {
      const d = world.divisions[id];
      return Boolean(d && d.org > 0.5 && targetState.neighbors.includes(d.stateId));
    });
    battle.defenderDivisionIds = battle.defenderDivisionIds.filter((id) => {
      const d = world.divisions[id];
      return Boolean(d && d.org > 0.5 && d.stateId === battle.targetStateId);
    });

    const activeOrigins = Array.from(
      new Set(
        battle.attackerDivisionIds
          .map((id) => world.divisions[id]?.stateId)
          .filter((sid): sid is string => Boolean(sid)),
      ),
    );
    battle.originStateIds = activeOrigins.length > 0 ? activeOrigins : [battle.originStateId];
    battle.originStateId = battle.originStateIds[0];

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
    const attTech = getCountryTechModifiers(attCountry);
    const defTech = getCountryTechModifiers(defCountry);

    // Generals assigned to this war front
    const attGeneral = findAssignedGeneral(attCountry, battle.defenderTag);
    const defGeneral = findAssignedGeneral(defCountry, battle.attackerTag);
    const genAttBonus = attGeneral ? attGeneral.attack * 0.04 : 0;
    const genDefBonus = defGeneral ? defGeneral.defense * 0.04 : 0;
    battle.generalBonusAttPct = Math.round(genAttBonus * 100);
    battle.generalBonusDefPct = Math.round(genDefBonus * 100);

    // Theater Air Superiority & Close Air Support (CAS)
    const airSupport = evaluateAirSupportOverState(
      world,
      battle.targetStateId,
      battle.attackerTag,
      battle.defenderTag,
    );
    battle.airBonusAttPct = airSupport.airSuperiorityAttPct;
    battle.casDamagePerHour = Math.round(airSupport.attCasOrgDmg * 100) / 100;
    const airAttMult = 1 + airSupport.airSuperiorityAttPct / 100;
    const airDefMult = 1 - airSupport.airSuperiorityAttPct / 150;

    // Amphibious Landing Penalty (depends on Naval Supremacy in sea zone!)
    const allAmphibious = battle.originStateIds.every((oid) =>
      Boolean(findSeaLink(world, oid, battle.targetStateId)),
    );
    let amphibMult = 1.0;
    if (allAmphibious) {
      const link = findSeaLink(world, battle.originStateId, battle.targetStateId)!;
      const naval = computeNavalSupremacy(
        world,
        link.seaZone,
        battle.attackerTag,
        battle.defenderTag,
      );
      // Naval supremacy >= 60% reduces amphibious penalty dramatically (-18% vs -58%)
      const penalty = naval.ratio >= 0.6 ? 0.18 : naval.ratio >= 0.45 ? 0.36 : 0.58;
      amphibMult = 1 - penalty;
      battle.amphibiousPenaltyPct = Math.round(penalty * 100);
    } else {
      battle.amphibiousPenaltyPct = 0;
    }

    // Multi-direction flanking bonus (+15% per extra direction, up to +45%)
    const extraDirections = Math.max(0, battle.originStateIds.length - 1);
    const flankingMult = 1 + Math.min(0.45, extraDirections * 0.15);
    battle.flankingBonusPct = Math.round((flankingMult - 1) * 100);

    // Forts & Engineer support company fort-busting
    let fortBusterAvg = 0;
    for (const id of battle.attackerDivisionIds) {
      const d = world.divisions[id];
      fortBusterAvg += getEffectiveDivisionStats(attCountry, d.archetype).fortBusterRatio;
    }
    fortBusterAvg /= battle.attackerDivisionIds.length;
    const rawFortPenalty = Math.min(0.6, targetState.fortLevel * 0.12);
    const effectiveFortPenalty = rawFortPenalty * (1 - fortBusterAvg);
    const fortAttMult = Math.max(0.38, 1 - effectiveFortPenalty);
    const fortDefMult = 1 + targetState.fortLevel * 0.1;
    battle.fortPenaltyPct = Math.round(effectiveFortPenalty * 100);

    const attCountryMult = 1 + (attCountry?.armyAttackBonus ?? 0) + attTech.armyAttackBonus + genAttBonus;
    const defCountryMult = 1 + (defCountry?.armyDefenseBonus ?? 0) + defTech.armyDefenseBonus + genDefBonus;
    const defSupplyMult = Math.max(0.3, targetState.supplyLevel / 100);

    let totalAttPower = 0;
    let totalAttBreakthrough = 0;
    for (const id of battle.attackerDivisionIds) {
      const d = world.divisions[id];
      const tmpl = DIVISION_TEMPLATES[d.archetype];
      const eff = getEffectiveDivisionStats(attCountry, d.archetype);
      const originSt = world.states[d.stateId];
      const attSupplyMult = originSt ? Math.max(0.3, originSt.supplyLevel / 100) : 1.0;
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
        fortAttMult *
        airAttMult *
        amphibMult;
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
        fortDefMult *
        airDefMult;
      totalDefDefense += eff.defense * strRatio * terrain.defenseMult * entrenchMult * fortDefMult;
    }

    const attMitigation =
      totalDefDefense > 0 ? Math.min(1.65, Math.max(0.45, totalAttPower / totalDefDefense)) : 1.5;
    const defMitigation =
      totalAttBreakthrough > 0
        ? Math.min(1.65, Math.max(0.45, totalDefPower / totalAttBreakthrough))
        : 1.5;

    const orgDmgToDefenders =
      (totalAttPower * attMitigation * 0.045) / battle.defenderDivisionIds.length +
      airSupport.attCasOrgDmg;
    const strDmgToDefenders = orgDmgToDefenders * 0.16;

    const orgDmgToAttackers =
      (totalDefPower * defMitigation * 0.042) / battle.attackerDivisionIds.length +
      airSupport.defCasOrgDmg;
    const strDmgToAttackers = orgDmgToAttackers * 0.15;

    let defOrgSum = 0;
    let defMaxOrgSum = 0;
    let defStrLostTotal = 0;
    for (const id of battle.defenderDivisionIds) {
      const d = world.divisions[id];
      const prevStr = d.strength;
      d.org = Math.max(0, d.org - orgDmgToDefenders);
      d.strength = Math.max(10, d.strength - strDmgToDefenders);
      defStrLostTotal += Math.max(0, prevStr - d.strength);
      defOrgSum += d.org;
      defMaxOrgSum += getEffectiveDivisionStats(defCountry, d.archetype).maxOrg;
    }

    let attOrgSum = 0;
    let attMaxOrgSum = 0;
    let attStrLostTotal = 0;
    for (const id of battle.attackerDivisionIds) {
      const d = world.divisions[id];
      const prevStr = d.strength;
      d.org = Math.max(0, d.org - orgDmgToAttackers);
      d.strength = Math.max(10, d.strength - strDmgToAttackers);
      attStrLostTotal += Math.max(0, prevStr - d.strength);
      attOrgSum += d.org;
      attMaxOrgSum += getEffectiveDivisionStats(attCountry, d.archetype).maxOrg;
    }

    // Record realistic casualties, equipment losses, Army XP & General XP
    if (attCountry) {
      attCountry.armyXp = Math.min(500, Math.round((attCountry.armyXp + 0.25) * 100) / 100);
      attCountry.warStats.casualties += Math.round(attStrLostTotal * 95);
      attCountry.warStats.equipmentLost += Math.round(attStrLostTotal * 1.4);
    }
    if (defCountry) {
      defCountry.armyXp = Math.min(500, Math.round((defCountry.armyXp + 0.25) * 100) / 100);
      defCountry.warStats.casualties += Math.round(defStrLostTotal * 95);
      defCountry.warStats.equipmentLost += Math.round(defStrLostTotal * 1.4);
    }
    if (attGeneral) {
      attGeneral.xp += 1;
      if (attGeneral.xp >= 120 && attGeneral.attack < 5) {
        attGeneral.xp -= 120;
        attGeneral.attack += 1;
      }
    }
    if (defGeneral) {
      defGeneral.xp += 1;
      if (defGeneral.xp >= 120 && defGeneral.defense < 5) {
        defGeneral.xp -= 120;
        defGeneral.defense += 1;
      }
    }

    applyHourlyAirAttrition(world, battle.targetStateId, battle.attackerTag, battle.defenderTag);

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
        if (attCountry) attCountry.warStats.divisionsDestroyed += encircledCount;
        if (defCountry) defCountry.warStats.casualties += encircledCount * 8_500;
        pushLog(
          world,
          'combat',
          `合围歼灭！${targetState.name} 战役全歼 ${encircledCount} 个无路可退的敌军师团！`,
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
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS | DirtyFlags.MAP | DirtyFlags.LOGS | DirtyFlags.COUNTRY | DirtyFlags.STATS;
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
      dirty |= DirtyFlags.COMBAT | DirtyFlags.UNITS | DirtyFlags.COUNTRY | DirtyFlags.STATS;
    }
  }

  return { dirty };
}
