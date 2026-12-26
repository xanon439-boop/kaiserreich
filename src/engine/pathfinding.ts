import { TERRAIN_MODIFIERS } from './types';
import type { GameWorldState, StateRuntime } from './types';

function isAlliedOrOwn(world: GameWorldState, countryTag: string, controllerTag: string): boolean {
  if (countryTag === controllerTag) return true;
  const a = world.countries[countryTag];
  const b = world.countries[controllerTag];
  return Boolean(a && b && a.faction && a.faction === b.faction);
}

/**
 * Check whether `countryTag` is permitted to enter `targetState`:
 * owns/controls it, belongs to the same Faction (military access), or is at war with its controller.
 */
export function canEnterState(
  world: GameWorldState,
  countryTag: string,
  targetState: StateRuntime,
): boolean {
  if (isAlliedOrOwn(world, countryTag, targetState.controller)) {
    return true;
  }
  const country = world.countries[countryTag];
  if (!country) {
    return false;
  }
  return country.atWarWith.includes(targetState.controller);
}

export function findShortestStatePath(
  world: GameWorldState,
  countryTag: string,
  startStateId: string,
  goalStateId: string,
): string[] | null {
  if (startStateId === goalStateId) {
    return [];
  }
  const startState = world.states[startStateId];
  const goalState = world.states[goalStateId];
  if (!startState || !goalState) {
    return null;
  }
  if (!canEnterState(world, countryTag, goalState)) {
    return null;
  }

  const dist: Record<string, number> = { [startStateId]: 0 };
  const prev: Record<string, string | null> = { [startStateId]: null };
  const visited = new Set<string>();
  const queue: string[] = [startStateId];

  while (queue.length > 0) {
    let bestIdx = 0;
    let bestDist = dist[queue[0]];
    for (let i = 1; i < queue.length; i++) {
      const d = dist[queue[i]];
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const currentId = queue.splice(bestIdx, 1)[0];
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    if (currentId === goalStateId) break;

    const currState = world.states[currentId];
    if (!currState) continue;

    if (currentId !== startStateId && !isAlliedOrOwn(world, countryTag, currState.controller)) {
      continue;
    }

    for (const neighborId of currState.neighbors) {
      if (visited.has(neighborId)) continue;
      const nextState = world.states[neighborId];
      if (!nextState || !canEnterState(world, countryTag, nextState)) continue;

      const terrain = TERRAIN_MODIFIERS[nextState.terrain] ?? TERRAIN_MODIFIERS.plains;
      const infraFactor = 0.75 + nextState.infrastructure * 0.05;
      const stepCost = 1 / (terrain.moveMult * infraFactor);
      const hostilePenalty = !isAlliedOrOwn(world, countryTag, nextState.controller) ? 0.65 : 0;
      const alt = bestDist + stepCost + hostilePenalty;

      if (alt < (dist[neighborId] ?? Infinity)) {
        dist[neighborId] = alt;
        prev[neighborId] = currentId;
        queue.push(neighborId);
      }
    }
  }

  if (prev[goalStateId] === undefined) return null;

  const path: string[] = [];
  let cursor: string | null = goalStateId;
  while (cursor && cursor !== startStateId) {
    path.push(cursor);
    cursor = prev[cursor] ?? null;
  }
  path.reverse();
  return path;
}

export function getImmediateReachableStates(
  world: GameWorldState,
  countryTag: string,
  fromStateId: string,
): { friendly: string[]; hostile: string[] } {
  const origin = world.states[fromStateId];
  const friendly: string[] = [];
  const hostile: string[] = [];
  if (!origin) return { friendly, hostile };
  const country = world.countries[countryTag];
  for (const nid of origin.neighbors) {
    const st = world.states[nid];
    if (!st) continue;
    if (isAlliedOrOwn(world, countryTag, st.controller)) {
      friendly.push(nid);
    } else if (country && country.atWarWith.includes(st.controller)) {
      hostile.push(nid);
    }
  }
  return { friendly, hostile };
}
