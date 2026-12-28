import { findShortestStatePath } from './pathfinding';
import { DIVISION_TEMPLATES, DirtyFlags } from './types';
import type { BattlePlan, Division, GameWorldState } from './types';

/**
 * Compute all states controlled by `ownerTag` that directly border any state
 * controlled by `enemyTag`.
 */
export function computeFrontlineStates(
  world: GameWorldState,
  ownerTag: string,
  enemyTag: string,
): string[] {
  const result: string[] = [];
  for (const st of Object.values(world.states)) {
    if (st.controller !== ownerTag) continue;
    const touchesEnemy = st.neighbors.some((nid) => world.states[nid]?.controller === enemyTag);
    if (touchesEnemy) {
      result.push(st.id);
    }
  }
  return result.sort();
}

/**
 * Refresh every active BattlePlan's frontline state list & prune dead divisions.
 */
export function syncAllBattlePlans(world: GameWorldState): void {
  for (const country of Object.values(world.countries)) {
    for (let i = country.battlePlans.length - 1; i >= 0; i--) {
      const plan = country.battlePlans[i];
      const enemy = world.countries[plan.enemyTag];
      if (!enemy || enemy.capitulated) {
        country.battlePlans.splice(i, 1);
        continue;
      }
      plan.assignedDivisionIds = plan.assignedDivisionIds.filter(
        (id) => world.divisions[id]?.owner === country.tag,
      );
      plan.frontlineStateIds = computeFrontlineStates(world, country.tag, plan.enemyTag);
      if (plan.assignedDivisionIds.length === 0 || plan.frontlineStateIds.length === 0) {
        country.battlePlans.splice(i, 1);
      }
    }
  }
}

/**
 * Execute one daily/on-demand pass of a country's Battle Plans:
 *  - Never overrides an active manual order or ongoing battle.
 *  - Distributes idle assigned divisions evenly across frontline states (filling empty gaps first).
 *  - In `'execute'` mode while at war with `plan.enemyTag`, coordinates offensives
 *    into weakly defended or undefended bordering enemy states.
 */
export function stepBattlePlansForCountry(
  world: GameWorldState,
  countryTag: string,
  orderMove: (divisionIds: string[], targetStateId: string) => boolean,
): number {
  const country = world.countries[countryTag];
  if (!country || country.capitulated || country.battlePlans.length === 0) {
    return DirtyFlags.NONE;
  }

  let dirty: number = DirtyFlags.NONE;

  for (const plan of country.battlePlans) {
    plan.frontlineStateIds = computeFrontlineStates(world, countryTag, plan.enemyTag);
    if (plan.frontlineStateIds.length === 0) continue;

    const assignedDivs: Division[] = plan.assignedDivisionIds
      .map((id) => world.divisions[id])
      .filter((d): d is Division => Boolean(d && d.owner === countryTag));

    if (assignedDivs.length === 0) continue;

    // Count divisions already at or moving to each frontline state
    const frontLoad: Record<string, number> = {};
    for (const fid of plan.frontlineStateIds) frontLoad[fid] = 0;

    for (const div of assignedDivs) {
      if (frontLoad[div.stateId] !== undefined && !div.order) {
        frontLoad[div.stateId] += 1;
      } else if (div.order && div.order.path.length > 0) {
        const dest = div.order.path[div.order.path.length - 1];
        if (frontLoad[dest] !== undefined) {
          frontLoad[dest] += 1;
        }
      }
    }

    // Step 1: Pull rear-area idle divisions to the least-defended frontline state
    const idleDivs = assignedDivs.filter((d) => !d.inBattleId && !d.order);
    for (const div of idleDivs) {
      if (frontLoad[div.stateId] !== undefined) continue;
      let bestFront = plan.frontlineStateIds[0];
      let minLoad = Infinity;
      for (const fid of plan.frontlineStateIds) {
        if (frontLoad[fid] < minLoad) {
          minLoad = frontLoad[fid];
          bestFront = fid;
        }
      }
      const path = findShortestStatePath(world, countryTag, div.stateId, bestFront);
      if (path && path.length > 0 && orderMove([div.id], bestFront)) {
        frontLoad[bestFront] += 1;
        dirty |= DirtyFlags.UNITS;
      }
    }

    // Step 2: Rebalance empty frontline gaps from neighboring stacked frontline states
    const emptyFronts = plan.frontlineStateIds.filter((fid) => frontLoad[fid] === 0);
    for (const emptyId of emptyFronts) {
      const donor = idleDivs.find(
        (d) =>
          !d.order &&
          frontLoad[d.stateId] !== undefined &&
          frontLoad[d.stateId] >= 2 &&
          Boolean(findShortestStatePath(world, countryTag, d.stateId, emptyId)),
      );
      if (donor && orderMove([donor.id], emptyId)) {
        frontLoad[donor.stateId] -= 1;
        frontLoad[emptyId] += 1;
        dirty |= DirtyFlags.UNITS;
      }
    }

    // Step 3: Execute Offensive Battle Plan if active and at war
    if (plan.mode === 'execute' && country.atWarWith.includes(plan.enemyTag)) {
      dirty |= executeOffensivePlanPass(world, plan, assignedDivs, orderMove);
    }
  }

  return dirty;
}

function executeOffensivePlanPass(
  world: GameWorldState,
  plan: BattlePlan,
  assignedDivs: Division[],
  orderMove: (divisionIds: string[], targetStateId: string) => boolean,
): number {
  let dirty: number = DirtyFlags.NONE;

  for (const fid of plan.frontlineStateIds) {
    const st = world.states[fid];
    if (!st) continue;

    const readyHere = assignedDivs.filter(
      (d) =>
        d.stateId === fid &&
        !d.inBattleId &&
        !d.order &&
        d.org >= DIVISION_TEMPLATES[d.archetype].maxOrg * 0.52,
    );
    if (readyHere.length === 0) continue;

    let bestTarget: string | null = null;
    let bestScore = -1;

    for (const nid of st.neighbors) {
      const nst = world.states[nid];
      if (!nst || nst.controller !== plan.enemyTag) continue;
      const enemies = Object.values(world.divisions).filter(
        (d) => d.stateId === nid && d.owner === plan.enemyTag,
      ).length;

      if (enemies === 0) {
        bestTarget = nid;
        bestScore = 100;
        break;
      }

      // Account for forts: require higher ratio against heavily fortified states (e.g. Maginot!)
      const fortFactor = 1 + nst.fortLevel * 0.25;
      const ratio = readyHere.length / (enemies * fortFactor);
      if (ratio >= 1.1 && ratio > bestScore) {
        bestScore = ratio;
        bestTarget = nid;
      }
    }

    if (bestTarget) {
      // Leave 1 division behind if >= 3 ready so the flank stays anchored
      const commit = readyHere.length >= 3 ? readyHere.slice(0, readyHere.length - 1) : readyHere;
      if (orderMove(commit.map((d) => d.id), bestTarget)) {
        dirty |= DirtyFlags.UNITS;
      }
    }
  }

  return dirty;
}
