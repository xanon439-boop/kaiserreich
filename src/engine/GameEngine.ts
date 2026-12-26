import { runDailyAiDecisions } from './ai';
import { pushLog, recomputeStateSupply, stepHourlyMovementAndCombat } from './combat';
import { getFocusById } from './focuses';
import { findShortestStatePath } from './pathfinding';
import { deserializeGameState, serializeGameState } from './serialization';
import {
  DIVISION_TEMPLATES,
  DirtyFlags,
  EQUIPMENT_CATALOG,
} from './types';
import type {
  CountryState,
  Division,
  DivisionArchetype,
  EquipmentType,
  GameSpeed,
  GameWorldState,
  ScenarioMapData,
  StateRuntime,
} from './types';

export type EngineDirtyListener = (dirtyMask: number) => void;

const SPEED_MS_PER_HOUR: Record<GameSpeed, number> = {
  1: 750,
  2: 400,
  3: 200,
  4: 95,
  5: 35,
};

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export interface CountrySummary {
  tag: string;
  civFactories: number;
  milFactories: number;
  assignedMil: number;
  freeMil: number;
  divisionCount: number;
  controlledStates: number;
  victoryPoints: number;
}

/**
 * Pure TypeScript Grand Strategy Simulation Engine.
 *
 * Layered Clock Architecture:
 *  - Every in-game HOUR: marching progression, land combat resolution, org recovery.
 *  - Every in-game DAY at 00:00: factory production, equipment reinforcement,
 *    national focus progression, division training, and AI strategic decisions.
 *
 * Zero React or DOM dependencies.
 */
export class GameEngine {
  private world: GameWorldState;
  private accumulatorMs = 0;
  private listeners = new Set<EngineDirtyListener>();

  constructor(scenario: ScenarioMapData, playerTag = 'GER') {
    this.world = this.buildInitialWorld(scenario, playerTag);
  }

  private buildInitialWorld(scenario: ScenarioMapData, requestedPlayerTag: string): GameWorldState {
    const resolvedPlayer = scenario.countries[requestedPlayerTag]
      ? requestedPlayerTag
      : Object.keys(scenario.countries)[0];

    const states: Record<string, StateRuntime> = {};
    const milByCountry: Record<string, number> = {};

    for (const s of scenario.states) {
      states[s.id] = {
        id: s.id,
        hoi4StateId: s.hoi4StateId,
        name: s.name,
        owner: s.owner,
        controller: s.controller,
        cores: [...s.cores],
        terrain: s.terrain,
        infrastructure: s.infrastructure,
        civFactories: s.civFactories,
        milFactories: s.milFactories,
        manpower: s.manpower,
        victoryPoints: s.victoryPoints,
        isCoastal: s.isCoastal,
        center: [s.center[0], s.center[1]],
        polygons: s.polygons.map((poly) => poly.map((pt) => [pt[0], pt[1]] as [number, number])),
        neighbors: [...s.neighbors],
        supplyLevel: 100,
      };
      milByCountry[s.controller] = (milByCountry[s.controller] ?? 0) + s.milFactories;
    }

    const countries: Record<string, CountryState> = {};
    for (const [tag, c] of Object.entries(scenario.countries)) {
      const totalMil = milByCountry[tag] ?? 2;
      const infMil = Math.max(1, Math.round(totalMil * 0.45));
      const artMil = Math.round(totalMil * 0.2);
      const tankMil = Math.round(totalMil * 0.2);
      const supMil = Math.max(0, totalMil - infMil - artMil - tankMil);

      countries[tag] = {
        tag: c.tag,
        name: c.name,
        color: c.color,
        ideology: c.ideology,
        leaderName: c.leaderName,
        capitalStateId: c.capitalStateId,
        playable: c.playable,
        capitulated: false,
        politicalPower: c.startingPoliticalPower,
        manpower: c.startingManpower,
        stability: c.stability,
        warSupport: c.warSupport,
        armyAttackBonus: 0,
        armyDefenseBonus: 0,
        completedFocuses: [],
        activeFocus: null,
        stockpile: {
          infantry_eq: 420,
          artillery: 80,
          medium_tank: tag === 'GER' || tag === 'SOV' || tag === 'FRA' || tag === 'ENG' ? 95 : 25,
          support_eq: 90,
        },
        productionLines: [
          { equipment: 'infantry_eq', assignedMil: infMil, efficiency: 0.72 },
          { equipment: 'artillery', assignedMil: artMil, efficiency: 0.65 },
          { equipment: 'medium_tank', assignedMil: tankMil, efficiency: 0.6 },
          { equipment: 'support_eq', assignedMil: supMil, efficiency: 0.68 },
        ],
        trainingQueue: [],
        atWarWith: [],
        warGoalsAgainst: [],
      };
    }

    const divisions: Record<string, Division> = {};
    let nextId = 1;
    const divOrdinalByCountry: Record<string, number> = {};

    for (const s of scenario.states) {
      const unitList = s.initialDivisions.length > 0 ? s.initialDivisions : ['infantry' as DivisionArchetype];
      for (const arch of unitList) {
        const tmpl = DIVISION_TEMPLATES[arch] ?? DIVISION_TEMPLATES.infantry;
        divOrdinalByCountry[s.controller] = (divOrdinalByCountry[s.controller] ?? 0) + 1;
        const ord = divOrdinalByCountry[s.controller];
        const id = `div_${nextId++}`;
        divisions[id] = {
          id,
          name: `第 ${ord} ${tmpl.name}`,
          owner: s.controller,
          archetype: tmpl.archetype,
          stateId: s.id,
          org: tmpl.maxOrg,
          strength: 100,
          entrenchment: 5,
          order: null,
          inBattleId: null,
        };
      }
    }

    const world: GameWorldState = {
      schemaVersion: 1,
      scenario: scenario.scenario,
      worldWidth: scenario.worldWidth,
      worldHeight: scenario.worldHeight,
      straitLinks: scenario.straitLinks ? scenario.straitLinks.map(([a, b]) => [a, b]) : [],
      playerTag: resolvedPlayer,
      worldTension: 8,
      clock: {
        year: 1936,
        month: 1,
        day: 1,
        hour: 0,
        totalHours: 0,
        paused: true,
        speed: 3,
      },
      countries,
      states,
      divisions,
      battles: {},
      logs: [],
      nextIdCounter: nextId + 10,
    };

    recomputeStateSupply(world);
    pushLog(
      world,
      'system',
      `1936 年欧洲剧本已就绪：你正统帅 ${countries[resolvedPlayer]?.name ?? resolvedPlayer}。点击部队并轻触相邻州下达行军或进攻指令。`,
    );

    return world;
  }

  public subscribe(listener: EngineDirtyListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitDirty(mask: number): void {
    if (mask === DirtyFlags.NONE) return;
    for (const listener of this.listeners) {
      listener(mask);
    }
  }

  public getWorld(): Readonly<GameWorldState> {
    return this.world;
  }

  public resetScenario(scenario: ScenarioMapData, playerTag: string): void {
    this.accumulatorMs = 0;
    this.world = this.buildInitialWorld(scenario, playerTag);
    this.emitDirty(DirtyFlags.ALL);
  }

  public setPaused(paused: boolean): void {
    if (this.world.clock.paused === paused) return;
    this.world.clock.paused = paused;
    if (paused) {
      this.accumulatorMs = 0;
    }
    this.emitDirty(DirtyFlags.CLOCK);
  }

  public togglePaused(): void {
    this.setPaused(!this.world.clock.paused);
  }

  public setSpeed(speed: GameSpeed): void {
    if (this.world.clock.speed === speed) return;
    this.world.clock.speed = speed;
    this.emitDirty(DirtyFlags.CLOCK);
  }

  /**
   * Frame-independent simulation pump called by the animation loop.
   * Caps delta to avoid spiral-of-death after backgrounding a mobile browser tab.
   */
  public advanceRealTime(deltaMs: number): number {
    if (this.world.clock.paused || deltaMs <= 0) {
      return DirtyFlags.NONE;
    }
    const clampedDt = Math.min(250, deltaMs);
    this.accumulatorMs += clampedDt;
    const stepMs = SPEED_MS_PER_HOUR[this.world.clock.speed];

    let totalDirty: number = DirtyFlags.NONE;
    let steps = 0;
    const maxStepsPerFrame = 4;

    while (this.accumulatorMs >= stepMs && steps < maxStepsPerFrame) {
      this.accumulatorMs -= stepMs;
      totalDirty |= this.stepOneHourInternal();
      steps += 1;
    }

    if (totalDirty !== DirtyFlags.NONE) {
      this.emitDirty(totalDirty);
    }
    return totalDirty;
  }

  /**
   * Deterministic manual step (useful for unit tests and step-debugging).
   */
  public stepHours(hours: number): number {
    let totalDirty: number = DirtyFlags.NONE;
    for (let i = 0; i < hours; i++) {
      totalDirty |= this.stepOneHourInternal();
    }
    if (totalDirty !== DirtyFlags.NONE) {
      this.emitDirty(totalDirty);
    }
    return totalDirty;
  }

  private stepOneHourInternal(): number {
    let dirty: number = DirtyFlags.CLOCK;
    const c = this.world.clock;

    c.totalHours += 1;
    c.hour += 1;
    let isNewDay = false;

    if (c.hour >= 24) {
      c.hour = 0;
      c.day += 1;
      isNewDay = true;
      const maxDay = daysInMonth(c.year, c.month);
      if (c.day > maxDay) {
        c.day = 1;
        c.month += 1;
        if (c.month > 12) {
          c.month = 1;
          c.year += 1;
        }
      }
    }

    // Hourly layer: movement, land combat, organization recovery
    const hourlyRes = stepHourlyMovementAndCombat(this.world);
    dirty |= hourlyRes.dirty;

    // Daily 00:00 layer: factories, focus progress, training, reinforcement, AI
    if (isNewDay) {
      dirty |= this.stepDailySettlementInternal();
    }

    return dirty;
  }

  private stepDailySettlementInternal(): number {
    let dirty: number = DirtyFlags.COUNTRY | DirtyFlags.PRODUCTION;

    // 1. Per-country daily economy, equipment production, reinforcement, focus, training
    for (const country of Object.values(this.world.countries)) {
      if (country.capitulated) continue;

      // Political power gain (+2/day idle, +1/day when executing a focus)
      const ppGain = country.activeFocus ? 1.0 : 2.0;
      country.politicalPower = Math.min(2000, Math.round((country.politicalPower + ppGain) * 10) / 10);

      // Daily manpower trickle from controlled states
      let statePop = 0;
      let totalMil = 0;
      for (const st of Object.values(this.world.states)) {
        if (st.controller === country.tag) {
          statePop += st.manpower;
          totalMil += st.milFactories;
        }
      }
      country.manpower += Math.round(statePop * 0.00004);

      // Clamp assigned factories if country lost states
      let assigned = country.productionLines.reduce((s, l) => s + l.assignedMil, 0);
      if (assigned > totalMil) {
        let overflow = assigned - totalMil;
        for (let i = country.productionLines.length - 1; i >= 0 && overflow > 0; i--) {
          const cut = Math.min(country.productionLines[i].assignedMil, overflow);
          country.productionLines[i].assignedMil -= cut;
          overflow -= cut;
        }
      }

      // Equipment factory output & efficiency ramp
      for (const line of country.productionLines) {
        if (line.assignedMil <= 0) continue;
        line.efficiency = Math.min(1.0, line.efficiency + 0.004);
        const baseOut = EQUIPMENT_CATALOG[line.equipment].dailyOutputPerMil;
        const produced = line.assignedMil * baseOut * line.efficiency;
        country.stockpile[line.equipment] = Math.round((country.stockpile[line.equipment] + produced) * 10) / 10;
      }

      // Reinforce damaged divisions from stockpile + manpower
      for (const div of Object.values(this.world.divisions)) {
        if (div.owner !== country.tag || div.strength >= 100) continue;
        const needPct = Math.min(6, 100 - div.strength);
        const mpNeed = Math.round(needPct * 80);
        const eqNeed = Math.round(needPct * 1.2);
        if (country.manpower >= mpNeed && country.stockpile.infantry_eq >= eqNeed) {
          country.manpower -= mpNeed;
          country.stockpile.infantry_eq -= eqNeed;
          div.strength = Math.min(100, Math.round((div.strength + needPct) * 10) / 10);
          dirty |= DirtyFlags.UNITS;
        }
      }

      // Training queue countdown
      for (let i = country.trainingQueue.length - 1; i >= 0; i--) {
        const task = country.trainingQueue[i];
        task.daysRemaining -= 1;
        if (task.daysRemaining <= 0) {
          country.trainingQueue.splice(i, 1);
          const deployState = this.resolveDeployState(country, task.deployStateId);
          if (deployState) {
            this.spawnDivisionInternal(country.tag, task.archetype, deployState.id);
            if (country.tag === this.world.playerTag) {
              pushLog(
                this.world,
                'production',
                `新编 ${DIVISION_TEMPLATES[task.archetype].name} 已部署至 ${deployState.name}。`,
              );
              dirty |= DirtyFlags.LOGS;
            }
            dirty |= DirtyFlags.UNITS;
          }
        }
      }

      // National Focus progression
      if (country.activeFocus) {
        country.activeFocus.daysCompleted += 1;
        dirty |= DirtyFlags.FOCUS;
        if (country.activeFocus.daysCompleted >= country.activeFocus.totalDays) {
          const finishedId = country.activeFocus.focusId;
          country.activeFocus = null;
          if (!country.completedFocuses.includes(finishedId)) {
            country.completedFocuses.push(finishedId);
          }
          dirty |= this.applyFocusEffectsInternal(country, finishedId);
        }
      }
    }

    // 2. Daily AI strategic & tactical decisions
    dirty |= runDailyAiDecisions(this.world, {
      startFocus: (tag, focusId) => this.startFocusInternal(tag, focusId),
      queueTraining: (tag, arch, deployId) => this.queueDivisionTrainingInternal(tag, arch, deployId),
      declareWar: (att, def) => this.declareWarInternal(att, def),
      orderMove: (divIds, targetId) => this.orderMoveDivisionsInternal(divIds, targetId),
    });

    // 3. Recompute supply daily
    recomputeStateSupply(this.world);
    dirty |= DirtyFlags.MAP;

    return dirty;
  }

  private resolveDeployState(country: CountryState, preferredId: string): StateRuntime | null {
    const pref = this.world.states[preferredId];
    if (pref && pref.controller === country.tag) return pref;
    const cap = this.world.states[country.capitalStateId];
    if (cap && cap.controller === country.tag) return cap;
    return Object.values(this.world.states).find((s) => s.controller === country.tag) ?? null;
  }

  private spawnDivisionInternal(
    ownerTag: string,
    archetype: DivisionArchetype,
    stateId: string,
  ): Division {
    const tmpl = DIVISION_TEMPLATES[archetype];
    this.world.nextIdCounter += 1;
    const id = `div_${this.world.nextIdCounter}`;
    const existingCount = Object.values(this.world.divisions).filter((d) => d.owner === ownerTag).length;
    const div: Division = {
      id,
      name: `第 ${existingCount + 1} ${tmpl.name}`,
      owner: ownerTag,
      archetype,
      stateId,
      org: tmpl.maxOrg,
      strength: 100,
      entrenchment: 0,
      order: null,
      inBattleId: null,
    };
    this.world.divisions[id] = div;
    return div;
  }

  private applyFocusEffectsInternal(country: CountryState, focusId: string): number {
    const def = getFocusById(country.tag, focusId);
    if (!def) return DirtyFlags.NONE;

    let dirty: number = DirtyFlags.COUNTRY | DirtyFlags.FOCUS | DirtyFlags.LOGS;
    const eff = def.effect;

    if (eff.politicalPower) country.politicalPower += eff.politicalPower;
    if (eff.manpower) country.manpower += eff.manpower;
    if (eff.worldTension) {
      this.world.worldTension = Math.min(100, Math.max(0, this.world.worldTension + eff.worldTension));
    }
    if (eff.armyAttackBonus) country.armyAttackBonus += eff.armyAttackBonus;
    if (eff.armyDefenseBonus) country.armyDefenseBonus += eff.armyDefenseBonus;

    const capital = this.resolveDeployState(country, country.capitalStateId);
    if (capital) {
      if (eff.addCiv) {
        capital.civFactories += eff.addCiv;
        dirty |= DirtyFlags.MAP;
      }
      if (eff.addMil) {
        capital.milFactories += eff.addMil;
        dirty |= DirtyFlags.MAP | DirtyFlags.PRODUCTION;
      }
      if (eff.spawnDivisions) {
        for (const spec of eff.spawnDivisions) {
          for (let i = 0; i < spec.count; i++) {
            this.spawnDivisionInternal(country.tag, spec.archetype, capital.id);
          }
        }
        dirty |= DirtyFlags.UNITS;
      }
    }

    if (eff.annexStateOwner) {
      const victimTag = eff.annexStateOwner;
      const victim = this.world.countries[victimTag];
      if (victim && !victim.capitulated && victimTag !== this.world.playerTag) {
        victim.capitulated = true;
        for (const st of Object.values(this.world.states)) {
          if (st.owner === victimTag || st.controller === victimTag) {
            st.owner = country.tag;
            st.controller = country.tag;
            if (!st.cores.includes(country.tag)) st.cores.push(country.tag);
          }
        }
        for (const div of Object.values(this.world.divisions)) {
          if (div.owner === victimTag) {
            div.owner = country.tag;
            div.order = null;
          }
        }
        pushLog(this.world, 'war', `${country.name} 通过国策「${def.name}」和平并入了 ${victim.name}！`);
        dirty |= DirtyFlags.MAP | DirtyFlags.UNITS | DirtyFlags.DIPLOMACY;
      }
    }

    if (eff.warGoalAgainst) {
      const target = this.world.countries[eff.warGoalAgainst];
      if (target && !target.capitulated && !country.warGoalsAgainst.includes(eff.warGoalAgainst)) {
        country.warGoalsAgainst.push(eff.warGoalAgainst);
        dirty |= DirtyFlags.DIPLOMACY;
        if (eff.autoDeclareWar) {
          this.declareWarInternal(country.tag, eff.warGoalAgainst);
        }
      }
    }

    if (country.tag === this.world.playerTag) {
      pushLog(this.world, 'focus', `国策完成：「${def.name}」已生效！`);
    }

    return dirty;
  }

  // -------------------------------------------------------------------------
  // Command API (Public methods emit dirty flags immediately)
  // -------------------------------------------------------------------------

  private orderMoveDivisionsInternal(divisionIds: string[], targetStateId: string): boolean {
    let anyIssued = false;
    for (const id of divisionIds) {
      const div = this.world.divisions[id];
      if (!div) continue;
      if (div.stateId === targetStateId) {
        div.order = null;
        continue;
      }
      const path = findShortestStatePath(this.world, div.owner, div.stateId, targetStateId);
      if (!path || path.length === 0) continue;

      // If currently fighting as an attacker in another battle, detach from that battle
      if (div.inBattleId) {
        const battle = this.world.battles[div.inBattleId];
        if (battle && battle.attackerDivisionIds.includes(div.id)) {
          battle.attackerDivisionIds = battle.attackerDivisionIds.filter((d) => d !== div.id);
          div.inBattleId = null;
        } else {
          // Defenders pinned in combat cannot casually march away without routing
          continue;
        }
      }

      div.order = { path, progress: 0 };
      anyIssued = true;
    }
    return anyIssued;
  }

  public orderMoveDivisions(divisionIds: string[], targetStateId: string): boolean {
    const ok = this.orderMoveDivisionsInternal(divisionIds, targetStateId);
    if (ok) {
      this.emitDirty(DirtyFlags.UNITS | DirtyFlags.COMBAT);
    }
    return ok;
  }

  public haltDivisions(divisionIds: string[]): void {
    let changed = false;
    for (const id of divisionIds) {
      const div = this.world.divisions[id];
      if (!div) continue;
      if (div.order) {
        div.order = null;
        changed = true;
      }
      if (div.inBattleId) {
        const battle = this.world.battles[div.inBattleId];
        if (battle && battle.attackerDivisionIds.includes(div.id)) {
          battle.attackerDivisionIds = battle.attackerDivisionIds.filter((d) => d !== div.id);
          div.inBattleId = null;
          changed = true;
        }
      }
    }
    if (changed) {
      this.emitDirty(DirtyFlags.UNITS | DirtyFlags.COMBAT);
    }
  }

  private startFocusInternal(tag: string, focusId: string): boolean {
    const country = this.world.countries[tag];
    if (!country || country.activeFocus) return false;
    const def = getFocusById(tag, focusId);
    if (!def) return false;
    if (country.completedFocuses.includes(focusId)) return false;
    if (!def.prerequisites.every((p) => country.completedFocuses.includes(p))) return false;

    country.activeFocus = {
      focusId: def.id,
      daysCompleted: 0,
      totalDays: def.days,
    };
    return true;
  }

  public startFocus(tag: string, focusId: string): boolean {
    const ok = this.startFocusInternal(tag, focusId);
    if (ok) {
      const def = getFocusById(tag, focusId);
      if (tag === this.world.playerTag && def) {
        pushLog(this.world, 'focus', `开始执行国策：「${def.name}」（需 ${def.days} 天）。`);
      }
      this.emitDirty(DirtyFlags.FOCUS | DirtyFlags.LOGS);
    }
    return ok;
  }

  public adjustProductionLine(tag: string, equipment: EquipmentType, delta: number): boolean {
    const country = this.world.countries[tag];
    if (!country || delta === 0) return false;
    const line = country.productionLines.find((l) => l.equipment === equipment);
    if (!line) return false;

    const summary = this.getCountrySummary(tag);
    if (delta > 0) {
      const add = Math.min(delta, summary.freeMil);
      if (add <= 0) return false;
      line.assignedMil += add;
    } else {
      const sub = Math.min(-delta, line.assignedMil);
      if (sub <= 0) return false;
      line.assignedMil -= sub;
    }
    this.emitDirty(DirtyFlags.PRODUCTION);
    return true;
  }

  private queueDivisionTrainingInternal(
    tag: string,
    archetype: DivisionArchetype,
    deployStateId: string,
  ): boolean {
    const country = this.world.countries[tag];
    if (!country || country.capitulated) return false;
    const tmpl = DIVISION_TEMPLATES[archetype];
    if (country.manpower < tmpl.manpowerCost) return false;

    for (const [eqKey, needed] of Object.entries(tmpl.equipmentCost)) {
      const eq = eqKey as EquipmentType;
      if ((country.stockpile[eq] ?? 0) < (needed ?? 0)) {
        return false;
      }
    }

    const deployState = this.resolveDeployState(country, deployStateId);
    if (!deployState) return false;

    country.manpower -= tmpl.manpowerCost;
    for (const [eqKey, needed] of Object.entries(tmpl.equipmentCost)) {
      const eq = eqKey as EquipmentType;
      country.stockpile[eq] = Math.max(0, Math.round((country.stockpile[eq] - (needed ?? 0)) * 10) / 10);
    }

    this.world.nextIdCounter += 1;
    country.trainingQueue.push({
      id: `train_${this.world.nextIdCounter}`,
      archetype,
      deployStateId: deployState.id,
      daysRemaining: tmpl.trainingDays,
      totalDays: tmpl.trainingDays,
    });
    return true;
  }

  public queueDivisionTraining(
    tag: string,
    archetype: DivisionArchetype,
    deployStateId: string,
  ): boolean {
    const ok = this.queueDivisionTrainingInternal(tag, archetype, deployStateId);
    if (ok) {
      this.emitDirty(DirtyFlags.PRODUCTION | DirtyFlags.COUNTRY);
    }
    return ok;
  }

  public buildInState(
    tag: string,
    stateId: string,
    kind: 'civ' | 'mil' | 'infra',
  ): boolean {
    const country = this.world.countries[tag];
    const state = this.world.states[stateId];
    if (!country || !state || state.controller !== tag) return false;

    const costPp = kind === 'infra' ? 35 : 55;
    if (country.politicalPower < costPp) return false;
    if (kind === 'infra' && state.infrastructure >= 10) return false;

    country.politicalPower = Math.round((country.politicalPower - costPp) * 10) / 10;
    if (kind === 'civ') {
      state.civFactories += 1;
    } else if (kind === 'mil') {
      state.milFactories += 1;
    } else {
      state.infrastructure += 1;
      recomputeStateSupply(this.world);
    }

    const label = kind === 'civ' ? '民用工厂' : kind === 'mil' ? '军用工厂' : '基础设施';
    pushLog(this.world, 'production', `在 ${state.name} 扩建了 1 级${label}（-${costPp} 政治点数）。`);
    this.emitDirty(DirtyFlags.MAP | DirtyFlags.COUNTRY | DirtyFlags.PRODUCTION | DirtyFlags.LOGS);
    return true;
  }

  private declareWarInternal(attackerTag: string, defenderTag: string): boolean {
    if (attackerTag === defenderTag) return false;
    const att = this.world.countries[attackerTag];
    const def = this.world.countries[defenderTag];
    if (!att || !def || att.capitulated || def.capitulated) return false;
    if (att.atWarWith.includes(defenderTag)) return false;

    att.atWarWith.push(defenderTag);
    if (!def.atWarWith.includes(attackerTag)) {
      def.atWarWith.push(attackerTag);
    }
    att.warGoalsAgainst = att.warGoalsAgainst.filter((t) => t !== defenderTag);
    this.world.worldTension = Math.min(100, this.world.worldTension + 12);
    pushLog(this.world, 'war', `战争爆发：${att.name} 正式向 ${def.name} 宣战！`);
    return true;
  }

  public declareWar(attackerTag: string, defenderTag: string): boolean {
    const ok = this.declareWarInternal(attackerTag, defenderTag);
    if (ok) {
      this.emitDirty(DirtyFlags.DIPLOMACY | DirtyFlags.COUNTRY | DirtyFlags.LOGS);
    }
    return ok;
  }

  public getCountrySummary(tag: string): CountrySummary {
    const country = this.world.countries[tag];
    let civFactories = 0;
    let milFactories = 0;
    let controlledStates = 0;
    let victoryPoints = 0;

    for (const st of Object.values(this.world.states)) {
      if (st.controller === tag) {
        civFactories += st.civFactories;
        milFactories += st.milFactories;
        controlledStates += 1;
        victoryPoints += st.victoryPoints;
      }
    }

    const assignedMil = country
      ? country.productionLines.reduce((sum, l) => sum + l.assignedMil, 0)
      : 0;
    const divisionCount = Object.values(this.world.divisions).filter((d) => d.owner === tag).length;

    return {
      tag,
      civFactories,
      milFactories,
      assignedMil,
      freeMil: Math.max(0, milFactories - assignedMil),
      divisionCount,
      controlledStates,
      victoryPoints,
    };
  }

  public exportSaveJson(): string {
    return serializeGameState(this.world);
  }

  public importSaveJson(rawJson: string): void {
    const restored = deserializeGameState(rawJson);
    this.accumulatorMs = 0;
    this.world = restored;
    recomputeStateSupply(this.world);
    this.emitDirty(DirtyFlags.ALL);
  }
}
