import { getFocusTreeForCountry } from './focuses';
import { findShortestStatePath } from './pathfinding';
import { TECH_TREE } from './tech';
import { DIVISION_TEMPLATES, DirtyFlags } from './types';
import type { Division, DivisionArchetype, EquipmentType, GameWorldState } from './types';

export interface AiCallbacks {
  startFocus: (tag: string, focusId: string) => boolean;
  startResearch: (tag: string, techId: string) => boolean;
  deployAirWing: (tag: string, stateId: string, fighters: number, cas: number) => boolean;
  queueTraining: (tag: string, archetype: DivisionArchetype, deployStateId: string) => boolean;
  declareWar: (attackerTag: string, defenderTag: string) => boolean;
  orderMove: (divisionIds: string[], targetStateId: string) => boolean;
}

/**
 * Daily 00:00 strategic AI settlement for all non-player countries:
 *  1. Pick National Focus if idle
 *  2. Fill empty Research Tech slots
 *  3. Balance Military Factories across land & air equipment lines
 *  4. Deploy Air Wings to active war frontlines
 *  5. Train new divisions when manpower & equipment allow
 *  6. Trigger war if holding a war goal and ready
 *  7. Reinforce frontline borders and launch coordinated attacks
 */
export function runDailyAiDecisions(world: GameWorldState, actions: AiCallbacks): number {
  let dirty: number = DirtyFlags.NONE;

  for (const country of Object.values(world.countries)) {
    if (country.tag === world.playerTag || country.capitulated) {
      continue;
    }

    // 1. Focus selection
    if (!country.activeFocus) {
      const tree = getFocusTreeForCountry(country.tag);
      const next = tree.find(
        (f) =>
          !country.completedFocuses.includes(f.id) &&
          f.prerequisites.every((p) => country.completedFocuses.includes(p)),
      );
      if (next && actions.startFocus(country.tag, next.id)) {
        dirty |= DirtyFlags.FOCUS;
      }
    }

    // 2. Research slots
    if (country.activeResearch.length < country.researchSlots) {
      const inProgress = new Set(country.activeResearch.map((r) => r.techId));
      const nextTech = TECH_TREE.find(
        (t) =>
          !country.completedTechs.includes(t.id) &&
          !inProgress.has(t.id) &&
          t.prerequisites.every((p) => country.completedTechs.includes(p)) &&
          !(t.exclusiveWith ?? []).some(
            (ex) => country.completedTechs.includes(ex) || inProgress.has(ex),
          ),
      );
      if (nextTech && actions.startResearch(country.tag, nextTech.id)) {
        dirty |= DirtyFlags.TECH;
      }
    }

    // 3. Balance Military Factories across land & air lines
    let totalMil = 0;
    const controlledStates = [];
    for (const st of Object.values(world.states)) {
      if (st.controller === country.tag) {
        totalMil += st.milFactories;
        controlledStates.push(st);
      }
    }
    if (controlledStates.length === 0) continue;

    const assignedSum = country.productionLines.reduce((acc, l) => acc + l.assignedMil, 0);
    if (assignedSum !== totalMil && country.productionLines.length > 0) {
      const weights: Record<EquipmentType, number> = {
        infantry_eq: 0.36,
        artillery: 0.14,
        medium_tank: country.tag === 'GER' || country.tag === 'COF' || country.tag === 'RUS' ? 0.18 : 0.12,
        support_eq: 0.14,
        fighter: 0.12,
        cas: 0.08,
      };
      let remaining = totalMil;
      for (let i = 0; i < country.productionLines.length; i++) {
        const line = country.productionLines[i];
        if (i === country.productionLines.length - 1) {
          line.assignedMil = Math.max(0, remaining);
        } else {
          const share = Math.min(remaining, Math.round(totalMil * weights[line.equipment]));
          line.assignedMil = share;
          remaining -= share;
        }
      }
      dirty |= DirtyFlags.PRODUCTION;
    }

    // 4. Train new divisions if queue has room
    const ownDivisions = Object.values(world.divisions).filter((d) => d.owner === country.tag);
    const desiredCap = Math.min(28, controlledStates.length * 3 + 4);
    if (
      ownDivisions.length + country.trainingQueue.length < desiredCap &&
      country.trainingQueue.length < 2 &&
      country.manpower >= 25_000
    ) {
      const wantArmor =
        country.stockpile.medium_tank >= 70 &&
        country.stockpile.infantry_eq >= 80 &&
        (country.tag === 'GER' || country.tag === 'COF' || country.tag === 'RUS' || country.tag === 'UOB');
      const arch: DivisionArchetype = wantArmor ? 'armor' : 'infantry';
      const deployId =
        world.states[country.capitalStateId]?.controller === country.tag
          ? country.capitalStateId
          : controlledStates[0].id;
      if (actions.queueTraining(country.tag, arch, deployId)) {
        dirty |= DirtyFlags.PRODUCTION | DirtyFlags.COUNTRY;
      }
    }

    // 5. Act on war goals
    if (
      country.warGoalsAgainst.length > 0 &&
      country.atWarWith.length === 0 &&
      ownDivisions.length >= 4
    ) {
      const targetTag = country.warGoalsAgainst[0];
      const targetCountry = world.countries[targetTag];
      if (targetCountry && !targetCountry.capitulated) {
        if (actions.declareWar(country.tag, targetTag)) {
          dirty |= DirtyFlags.DIPLOMACY | DirtyFlags.LOGS;
        }
      }
    }

    // 6. Frontline air deployment & wartime land tactics
    if (country.atWarWith.length > 0) {
      const frontlineStates: string[] = [];
      for (const st of controlledStates) {
        const touchesEnemy = st.neighbors.some((nid) => {
          const nst = world.states[nid];
          return Boolean(nst && country.atWarWith.includes(nst.controller));
        });
        if (touchesEnemy) {
          frontlineStates.push(st.id);
        }
      }

      if (frontlineStates.length === 0) continue;

      // Deploy spare fighters / CAS onto frontline airbase
      if (country.stockpile.fighter >= 30 || country.stockpile.cas >= 20) {
        const fCount = Math.min(60, Math.floor(country.stockpile.fighter));
        const cCount = Math.min(40, Math.floor(country.stockpile.cas));
        if (actions.deployAirWing(country.tag, frontlineStates[0], fCount, cCount)) {
          dirty |= DirtyFlags.AIR_NAVY | DirtyFlags.PRODUCTION;
        }
      }

      const idleDivs = ownDivisions.filter((d) => !d.inBattleId && !d.order);
      const divsByState: Record<string, Division[]> = {};
      for (const d of ownDivisions) {
        (divsByState[d.stateId] ??= []).push(d);
      }

      for (const div of idleDivs) {
        if (frontlineStates.includes(div.stateId)) continue;
        let targetFront = frontlineStates[0];
        let minCount = Infinity;
        for (const fid of frontlineStates) {
          const c = divsByState[fid]?.length ?? 0;
          if (c < minCount) {
            minCount = c;
            targetFront = fid;
          }
        }
        const path = findShortestStatePath(world, country.tag, div.stateId, targetFront);
        if (path && path.length > 0 && actions.orderMove([div.id], targetFront)) {
          dirty |= DirtyFlags.UNITS;
        }
      }

      for (const fid of frontlineStates) {
        const st = world.states[fid];
        const readyDivs = (divsByState[fid] ?? []).filter(
          (d) =>
            !d.inBattleId &&
            !d.order &&
            d.org >= DIVISION_TEMPLATES[d.archetype].maxOrg * 0.58,
        );
        if (readyDivs.length === 0) continue;

        let bestTarget: string | null = null;
        let bestAdvantage = -1;

        for (const nid of st.neighbors) {
          const nst = world.states[nid];
          if (!nst || !country.atWarWith.includes(nst.controller)) continue;
          const enemyCount = Object.values(world.divisions).filter(
            (d) => d.stateId === nid && d.owner === nst.controller,
          ).length;

          if (enemyCount === 0) {
            bestTarget = nid;
            bestAdvantage = 100;
            break;
          }
          const ratio = readyDivs.length / enemyCount;
          if (ratio >= 1.25 && ratio > bestAdvantage) {
            bestAdvantage = ratio;
            bestTarget = nid;
          }
        }

        if (bestTarget) {
          const commit = readyDivs.length >= 3 ? readyDivs.slice(0, readyDivs.length - 1) : readyDivs;
          if (actions.orderMove(commit.map((d) => d.id), bestTarget)) {
            dirty |= DirtyFlags.UNITS;
          }
        }
      }
    }
  }

  return dirty;
}
