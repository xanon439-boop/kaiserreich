import { runDailyAiDecisions } from './ai';
import {
  computeFrontlineStates,
  stepBattlePlansForCountry,
  syncAllBattlePlans,
} from './battlePlan';
import { pushLog, recomputeStateSupply, stepHourlyMovementAndCombat } from './combat';
import { evaluateDailyEvents, resolvePendingEventChoice } from './events';
import { getFocusById } from './focuses';
import { createInitialGeneralsForCountry } from './generals';
import { canEnterState, findShortestStatePath } from './pathfinding';
import { SAVE_SCHEMA_VERSION, deserializeGameState, serializeGameState } from './serialization';
import { getCountryTechModifiers, getTechById } from './tech';
import {
  CONSCRIPTION_LAWS,
  CONSTRUCTION_CATALOG,
  DIVISION_TEMPLATES,
  DirtyFlags,
  ECONOMY_LAWS,
  EQUIPMENT_CATALOG,
  FACTIONS_META,
  SEA_ZONES_META,
  SUPPORT_COMPANIES,
} from './types';
import type {
  BattlePlanMode,
  ConscriptionLawId,
  ConstructionKind,
  CountryState,
  Division,
  DivisionArchetype,
  EconomyLawId,
  EquipmentType,
  GameSpeed,
  GameWorldState,
  PeaceDemandAction,
  ScenarioMapData,
  SeaZoneId,
  StateRuntime,
  SupportCompanyId,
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
  availableCiv: number;
  milFactories: number;
  assignedMil: number;
  freeMil: number;
  divisionCount: number;
  deployedFighters: number;
  deployedCas: number;
  controlledStates: number;
  victoryPoints: number;
}

/**
 * Pure TypeScript Kaiserreich (1936 Europe) Grand Strategy Simulation Engine.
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
        fortLevel: s.fortLevel ?? 0,
        manpower: s.manpower,
        victoryPoints: s.victoryPoints,
        isCoastal: s.isCoastal,
        center: [s.center[0], s.center[1]],
        polygons: s.polygons.map((poly) => poly.map((pt) => [pt[0], pt[1]] as [number, number])),
        neighbors: [...s.neighbors],
        supplyLevel: 100,
        supplyParentId: null,
        isEncircled: false,
      };
      milByCountry[s.controller] = (milByCountry[s.controller] ?? 0) + s.milFactories;
    }

    const countries: Record<string, CountryState> = {};
    const airWings: GameWorldState['airWings'] = {};
    let nextId = 1;

    for (const [tag, c] of Object.entries(scenario.countries)) {
      const totalMil = milByCountry[tag] ?? 2;
      const infMil = Math.max(1, Math.round(totalMil * 0.35));
      const artMil = Math.round(totalMil * 0.14);
      const tankMil = Math.round(totalMil * 0.16);
      const supMil = Math.round(totalMil * 0.13);
      const figMil = Math.round(totalMil * 0.12);
      const casMil = Math.max(0, totalMil - infMil - artMil - tankMil - supMil - figMil);

      const isMajor = tag === 'GER' || tag === 'COF' || tag === 'UOB' || tag === 'RUS' || tag === 'AUS';
      const defaultEconomy: EconomyLawId =
        tag === 'COF' || tag === 'RUS' || tag === 'UOB' ? 'early_mob' : 'civilian';
      const defaultConscription: ConscriptionLawId = isMajor ? 'limited' : 'volunteer';
      const defaultSeaZone: SeaZoneId | null =
        tag === 'GER'
          ? 'north_sea'
          : tag === 'UOB' || tag === 'COF'
            ? 'english_channel'
            : tag === 'SRI' || tag === 'SIC' || tag === 'ITA' || tag === 'OTT'
              ? 'mediterranean'
              : tag === 'RUS' || tag === 'SWE'
                ? 'baltic_sea'
                : null;

      countries[tag] = {
        tag: c.tag,
        name: c.name,
        color: c.color,
        ideology: c.ideology,
        leaderName: c.leaderName,
        capitalStateId: c.capitalStateId,
        playable: c.playable,
        capitulated: false,
        puppetOf: null,
        faction: c.faction ?? null,
        conscriptionLaw: defaultConscription,
        economyLaw: defaultEconomy,
        politicalPower: c.startingPoliticalPower,
        manpower: c.startingManpower,
        armyXp: isMajor ? 18 : 10,
        navalPower: c.navalPower ?? 20,
        navalPatrolZone: defaultSeaZone,
        stability: c.stability,
        warSupport: c.warSupport,
        armyAttackBonus: 0,
        armyDefenseBonus: 0,
        researchSlots: isMajor ? 3 : 2,
        completedTechs: [],
        activeResearch: [],
        generals: createInitialGeneralsForCountry(c.tag, c.name),
        templateUpgrades: {
          infantry: [],
          armor: [],
          motorized: [],
          mountain: [],
        },
        completedFocuses: [],
        activeFocus: null,
        stockpile: {
          infantry_eq: 460,
          artillery: 95,
          medium_tank: isMajor ? 110 : 30,
          support_eq: 110,
          fighter: isMajor ? 90 : 25,
          cas: isMajor ? 50 : 10,
        },
        productionLines: [
          { equipment: 'infantry_eq', assignedMil: infMil, efficiency: 0.72 },
          { equipment: 'artillery', assignedMil: artMil, efficiency: 0.65 },
          { equipment: 'medium_tank', assignedMil: tankMil, efficiency: 0.6 },
          { equipment: 'support_eq', assignedMil: supMil, efficiency: 0.68 },
          { equipment: 'fighter', assignedMil: figMil, efficiency: 0.64 },
          { equipment: 'cas', assignedMil: casMil, efficiency: 0.62 },
        ],
        constructionQueue: [],
        trainingQueue: [],
        battlePlans: [],
        atWarWith: [],
        warGoalsAgainst: [],
        warStats: {
          casualties: 0,
          equipmentLost: 0,
          divisionsDestroyed: 0,
          statesCaptured: 0,
        },
      };

      // Give majors an initial deployed home Air Wing over capital/frontline
      if (isMajor && states[c.capitalStateId]) {
        const wid = `wing_${nextId++}`;
        const fDeploy = 50;
        const cDeploy = 25;
        countries[tag].stockpile.fighter -= fDeploy;
        countries[tag].stockpile.cas -= cDeploy;
        airWings[wid] = {
          id: wid,
          owner: tag,
          stateId: c.capitalStateId,
          fighters: fDeploy,
          cas: cDeploy,
          mission: 'air_superiority',
        };
      }
    }

    const divisions: Record<string, Division> = {};
    const divOrdinalByCountry: Record<string, number> = {};

    for (const s of scenario.states) {
      const unitList =
        s.initialDivisions.length > 0 ? s.initialDivisions : ['infantry' as DivisionArchetype];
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
      schemaVersion: SAVE_SCHEMA_VERSION,
      scenario: scenario.scenario,
      worldWidth: scenario.worldWidth,
      worldHeight: scenario.worldHeight,
      straitLinks: scenario.straitLinks ? scenario.straitLinks.map(([a, b]) => [a, b]) : [],
      seaLinks: scenario.seaLinks ? scenario.seaLinks.map((l) => ({ ...l })) : [],
      borders: scenario.borders
        ? scenario.borders.map((b) => ({
            a: b.a,
            b: b.b,
            segments: b.segments.map((seg) => seg.map((pt) => [pt[0], pt[1]] as [number, number])),
          }))
        : [],
      playerTag: resolvedPlayer,
      worldTension: 10,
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
      airWings,
      battles: {},
      pendingEvent: null,
      peaceConference: null,
      triggeredEventIds: [],
      statHistory: [],
      logs: [],
      nextIdCounter: nextId + 10,
    };

    recomputeStateSupply(world);
    this.recordDailySnapshotInternal(world);
    pushLog(
      world,
      'system',
      `《凯撒世界 · 1936》已就绪：你正统帅 ${countries[resolvedPlayer]?.name ?? resolvedPlayer}。可点选兵牌微操、按住「画箭头」拖出突击路线，或在「陆军与战线」一键布置名将战线。`,
    );

    return world;
  }

  private recordDailySnapshotInternal(world: GameWorldState): void {
    const trackedTags = Array.from(
      new Set([world.playerTag, 'GER', 'COF', 'UOB', 'RUS', 'AUS', 'SRI']),
    ).filter((t) => Boolean(world.countries[t]));

    const byCountry: Record<
      string,
      { factories: number; divisions: number; states: number; casualties: number }
    > = {};

    for (const tag of trackedTags) {
      let factories = 0;
      let stCount = 0;
      for (const st of Object.values(world.states)) {
        if (st.controller === tag) {
          factories += st.civFactories + st.milFactories;
          stCount += 1;
        }
      }
      const divs = Object.values(world.divisions).filter((d) => d.owner === tag).length;
      byCountry[tag] = {
        factories,
        divisions: divs,
        states: stCount,
        casualties: world.countries[tag].warStats.casualties,
      };
    }

    const label = `${world.clock.month}/${world.clock.day}`;
    world.statHistory.push({ dayLabel: label, byCountry });
    if (world.statHistory.length > 90) {
      world.statHistory.shift();
    }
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
    if (!paused && (this.world.pendingEvent || this.world.peaceConference)) return;
    this.world.clock.paused = paused;
    if (paused) this.accumulatorMs = 0;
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

  public advanceRealTime(deltaMs: number): number {
    if (
      this.world.clock.paused ||
      this.world.pendingEvent ||
      this.world.peaceConference ||
      deltaMs <= 0
    ) {
      return DirtyFlags.NONE;
    }
    const clampedDt = Math.min(250, deltaMs);
    this.accumulatorMs += clampedDt;
    const stepMs = SPEED_MS_PER_HOUR[this.world.clock.speed];

    let totalDirty: number = DirtyFlags.NONE;
    let steps = 0;
    const maxStepsPerFrame = 4;

    while (
      this.accumulatorMs >= stepMs &&
      steps < maxStepsPerFrame &&
      !this.world.pendingEvent &&
      !this.world.peaceConference
    ) {
      this.accumulatorMs -= stepMs;
      totalDirty |= this.stepOneHourInternal();
      steps += 1;
    }

    if (totalDirty !== DirtyFlags.NONE) {
      this.emitDirty(totalDirty);
    }
    return totalDirty;
  }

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

    const hourlyRes = stepHourlyMovementAndCombat(this.world);
    dirty |= hourlyRes.dirty;

    if (isNewDay) {
      dirty |= this.stepDailySettlementInternal();
    }

    return dirty;
  }

  private stepDailySettlementInternal(): number {
    let dirty: number = DirtyFlags.COUNTRY | DirtyFlags.PRODUCTION | DirtyFlags.STATS;

    for (const country of Object.values(this.world.countries)) {
      if (country.capitulated) continue;

      const econLaw = ECONOMY_LAWS[country.economyLaw] ?? ECONOMY_LAWS.civilian;
      const consLaw = CONSCRIPTION_LAWS[country.conscriptionLaw] ?? CONSCRIPTION_LAWS.limited;
      const techMod = getCountryTechModifiers(country);

      const ppGain = country.activeFocus ? 1.0 : 2.0;
      country.politicalPower = Math.min(2000, Math.round((country.politicalPower + ppGain) * 10) / 10);
      country.armyXp = Math.min(500, Math.round((country.armyXp + 0.15) * 100) / 100);

      let statePop = 0;
      let totalCiv = 0;
      let totalMil = 0;
      for (const st of Object.values(this.world.states)) {
        if (st.controller === country.tag) {
          statePop += st.manpower;
          totalCiv += st.civFactories;
          totalMil += st.milFactories;
        }
      }

      country.manpower += Math.round(statePop * consLaw.recruitableFactor * 0.0018);

      // Civilian Construction Queue
      const usableCiv = Math.max(1, Math.floor(totalCiv * (1 - econLaw.consumerGoodsRatio)));
      const buildSpeedMult = econLaw.constructionSpeedMult * techMod.constructionSpeedMult;
      let remainingBuildPower = usableCiv * 1.15 * buildSpeedMult;
      let queueIdx = 0;
      while (remainingBuildPower > 0.01 && queueIdx < country.constructionQueue.length) {
        const task = country.constructionQueue[queueIdx];
        const targetState = this.world.states[task.stateId];
        if (!targetState || targetState.controller !== country.tag) {
          country.constructionQueue.splice(queueIdx, 1);
          continue;
        }
        const alloc = Math.min(remainingBuildPower, 15 * 1.15 * buildSpeedMult);
        task.progress += alloc;
        remainingBuildPower -= alloc;
        if (task.progress >= task.totalCost) {
          country.constructionQueue.splice(queueIdx, 1);
          this.finishConstructionTaskInternal(country, targetState, task.kind);
          dirty |= DirtyFlags.MAP | DirtyFlags.LOGS;
        } else {
          queueIdx += 1;
        }
      }

      // Clamp military factories if states lost
      const assigned = country.productionLines.reduce((s, l) => s + l.assignedMil, 0);
      if (assigned > totalMil) {
        let overflow = assigned - totalMil;
        for (let i = country.productionLines.length - 1; i >= 0 && overflow > 0; i--) {
          const cut = Math.min(country.productionLines[i].assignedMil, overflow);
          country.productionLines[i].assignedMil -= cut;
          overflow -= cut;
        }
      }

      // Military equipment & aircraft production
      const outputMult = econLaw.milOutputMult * techMod.factoryOutputMult;
      for (const line of country.productionLines) {
        if (line.assignedMil <= 0) continue;
        line.efficiency = Math.min(1.0, line.efficiency + 0.004);
        const baseOut = EQUIPMENT_CATALOG[line.equipment].dailyOutputPerMil;
        const produced = line.assignedMil * baseOut * line.efficiency * outputMult;
        country.stockpile[line.equipment] =
          Math.round((country.stockpile[line.equipment] + produced) * 10) / 10;
      }

      // Reinforce damaged divisions
      for (const div of Object.values(this.world.divisions)) {
        if (div.owner !== country.tag || div.strength >= 100) continue;
        if (this.world.states[div.stateId]?.isEncircled) continue;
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

      // Refill deployed air wings from aircraft stockpile
      for (const wing of Object.values(this.world.airWings)) {
        if (wing.owner !== country.tag) continue;
        const st = this.world.states[wing.stateId];
        if (!st || st.controller !== country.tag) {
          // Relocate wing back to capital if airfield captured
          wing.stateId = country.capitalStateId;
        }
        if (wing.fighters < 100 && country.stockpile.fighter >= 2) {
          const add = Math.min(4, 100 - wing.fighters, Math.floor(country.stockpile.fighter));
          if (add > 0) {
            wing.fighters += add;
            country.stockpile.fighter -= add;
            dirty |= DirtyFlags.AIR_NAVY;
          }
        }
        if (wing.cas < 80 && country.stockpile.cas >= 2) {
          const add = Math.min(3, 80 - wing.cas, Math.floor(country.stockpile.cas));
          if (add > 0) {
            wing.cas += add;
            country.stockpile.cas -= add;
            dirty |= DirtyFlags.AIR_NAVY;
          }
        }
      }

      // Training queue countdown
      for (let i = country.trainingQueue.length - 1; i >= 0; i--) {
        const task = country.trainingQueue[i];
        task.daysRemaining -= consLaw.trainingSpeedMult;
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

      // Technology Research progression
      for (let i = country.activeResearch.length - 1; i >= 0; i--) {
        const r = country.activeResearch[i];
        r.daysCompleted += 1;
        dirty |= DirtyFlags.TECH;
        if (r.daysCompleted >= r.totalDays) {
          country.activeResearch.splice(i, 1);
          if (!country.completedTechs.includes(r.techId)) {
            country.completedTechs.push(r.techId);
          }
          if (country.tag === this.world.playerTag) {
            const def = getTechById(r.techId);
            pushLog(this.world, 'tech', `科研突破：「${def?.name ?? r.techId}」研发完成！`);
            dirty |= DirtyFlags.LOGS;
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

    syncAllBattlePlans(this.world);
    dirty |= stepBattlePlansForCountry(this.world, this.world.playerTag, (divIds, targetId) =>
      this.orderMoveDivisionsInternal(divIds, targetId),
    );

    dirty |= runDailyAiDecisions(this.world, {
      startFocus: (tag, focusId) => this.startFocusInternal(tag, focusId),
      startResearch: (tag, techId) => this.startResearchInternal(tag, techId),
      deployAirWing: (tag, stateId, fighters, cas) =>
        this.deployAirWingInternal(tag, stateId, fighters, cas),
      queueTraining: (tag, arch, deployId) => this.queueDivisionTrainingInternal(tag, arch, deployId),
      declareWar: (att, def) => this.declareWarInternal(att, def),
      orderMove: (divIds, targetId) => this.orderMoveDivisionsInternal(divIds, targetId),
    });

    dirty |= evaluateDailyEvents(this.world);

    recomputeStateSupply(this.world);
    this.recordDailySnapshotInternal(this.world);
    dirty |= DirtyFlags.MAP;

    return dirty;
  }

  private finishConstructionTaskInternal(
    country: CountryState,
    state: StateRuntime,
    kind: ConstructionKind,
  ): void {
    if (kind === 'civ') state.civFactories += 1;
    else if (kind === 'mil') state.milFactories += 1;
    else if (kind === 'infra') state.infrastructure = Math.min(10, state.infrastructure + 1);
    else if (kind === 'fort') state.fortLevel = Math.min(5, state.fortLevel + 1);
    if (country.tag === this.world.playerTag) {
      pushLog(
        this.world,
        'production',
        `竣工：${state.name} 的 ${CONSTRUCTION_CATALOG[kind].name} 建设完成！`,
      );
    }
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

  private annexCountryInternal(winnerTag: string, victimTag: string): void {
    const winner = this.world.countries[winnerTag];
    const victim = this.world.countries[victimTag];
    if (!winner || !victim || victim.capitulated || victimTag === this.world.playerTag) return;

    victim.capitulated = true;
    victim.atWarWith = [];
    victim.battlePlans = [];
    for (const st of Object.values(this.world.states)) {
      if (st.owner === victimTag || st.controller === victimTag) {
        st.owner = winnerTag;
        st.controller = winnerTag;
        if (!st.cores.includes(winnerTag)) st.cores.push(winnerTag);
      }
    }
    for (const div of Object.values(this.world.divisions)) {
      if (div.owner === victimTag) {
        div.owner = winnerTag;
        div.order = null;
      }
    }
    for (const c of Object.values(this.world.countries)) {
      c.atWarWith = c.atWarWith.filter((t) => t !== victimTag);
    }
    pushLog(this.world, 'war', `${winner.name} 正式吞并了 ${victim.name}！`);
  }

  private applyFocusEffectsInternal(country: CountryState, focusId: string): number {
    const def = getFocusById(country.tag, focusId);
    if (!def) return DirtyFlags.NONE;

    let dirty: number = DirtyFlags.COUNTRY | DirtyFlags.FOCUS | DirtyFlags.LOGS;
    const eff = def.effect;

    if (eff.politicalPower) country.politicalPower += eff.politicalPower;
    if (eff.manpower) country.manpower += eff.manpower;
    if (eff.armyXp) country.armyXp = Math.min(500, country.armyXp + eff.armyXp);
    if (eff.addNavalPower) {
      country.navalPower += eff.addNavalPower;
      dirty |= DirtyFlags.AIR_NAVY;
    }
    if (eff.addFighters) {
      country.stockpile.fighter += eff.addFighters;
      dirty |= DirtyFlags.PRODUCTION | DirtyFlags.AIR_NAVY;
    }
    if (eff.addCas) {
      country.stockpile.cas += eff.addCas;
      dirty |= DirtyFlags.PRODUCTION | DirtyFlags.AIR_NAVY;
    }
    if (eff.worldTension) {
      this.world.worldTension = Math.min(100, Math.max(0, this.world.worldTension + eff.worldTension));
    }
    if (eff.armyAttackBonus) country.armyAttackBonus += eff.armyAttackBonus;
    if (eff.armyDefenseBonus) country.armyDefenseBonus += eff.armyDefenseBonus;

    if (eff.addFortStateId && eff.addFortLevels && this.world.states[eff.addFortStateId]) {
      const fst = this.world.states[eff.addFortStateId];
      if (fst.controller === country.tag) {
        fst.fortLevel = Math.min(5, fst.fortLevel + eff.addFortLevels);
        dirty |= DirtyFlags.MAP;
      }
    }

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
      this.annexCountryInternal(country.tag, eff.annexStateOwner);
      dirty |= DirtyFlags.MAP | DirtyFlags.UNITS | DirtyFlags.DIPLOMACY;
    }

    if (eff.inviteFactionTag && country.faction) {
      const target = this.world.countries[eff.inviteFactionTag];
      if (target && !target.capitulated && !target.faction) {
        target.faction = country.faction;
        pushLog(
          this.world,
          'war',
          `${target.name} 响应「${def.name}」正式加入 ${FACTIONS_META[country.faction].name}！`,
        );
        dirty |= DirtyFlags.DIPLOMACY;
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
  // Public Command API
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

      if (div.inBattleId) {
        const battle = this.world.battles[div.inBattleId];
        if (battle && battle.attackerDivisionIds.includes(div.id)) {
          battle.attackerDivisionIds = battle.attackerDivisionIds.filter((d) => d !== div.id);
          div.inBattleId = null;
        } else {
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

  /**
   * Dispatch selected divisions along a player-drawn Spearhead multi-hop gesture path.
   */
  public orderSpearheadPath(divisionIds: string[], drawnStateIds: string[]): boolean {
    if (divisionIds.length === 0 || drawnStateIds.length === 0) return false;
    let anyIssued = false;

    for (const id of divisionIds) {
      const div = this.world.divisions[id];
      if (!div) continue;

      // Strip starting state if player's stroke began inside the division's current state
      const tail = drawnStateIds[0] === div.stateId ? drawnStateIds.slice(1) : [...drawnStateIds];
      if (tail.length === 0) continue;

      // Build continuous valid path: bridge from div.stateId to tail[0], then validate consecutive hops
      const prefix = findShortestStatePath(this.world, div.owner, div.stateId, tail[0]);
      if (!prefix || prefix.length === 0) continue;

      const fullPath = [...prefix];
      let prevId = fullPath[fullPath.length - 1];
      for (let i = 1; i < tail.length; i++) {
        const hopId = tail[i];
        const prevSt = this.world.states[prevId];
        const hopSt = this.world.states[hopId];
        if (!prevSt || !hopSt) break;
        if (!canEnterState(this.world, div.owner, hopSt)) break;
        if (prevSt.neighbors.includes(hopId)) {
          fullPath.push(hopId);
          prevId = hopId;
        } else {
          const bridge = findShortestStatePath(this.world, div.owner, prevId, hopId);
          if (!bridge || bridge.length === 0) break;
          fullPath.push(...bridge);
          prevId = fullPath[fullPath.length - 1];
        }
      }

      if (div.inBattleId) {
        const battle = this.world.battles[div.inBattleId];
        if (battle && battle.attackerDivisionIds.includes(div.id)) {
          battle.attackerDivisionIds = battle.attackerDivisionIds.filter((d) => d !== div.id);
          div.inBattleId = null;
        } else {
          continue;
        }
      }

      div.order = { path: fullPath, progress: 0, isSpearhead: true };
      anyIssued = true;
    }

    if (anyIssued) {
      this.emitDirty(DirtyFlags.UNITS | DirtyFlags.COMBAT);
    }
    return anyIssued;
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

  public createOrUpdateBattlePlan(
    tag: string,
    enemyTag: string,
    divisionIds: string[],
    mode: BattlePlanMode = 'defend',
  ): boolean {
    const country = this.world.countries[tag];
    const enemy = this.world.countries[enemyTag];
    if (!country || !enemy || enemy.capitulated) return false;

    const frontline = computeFrontlineStates(this.world, tag, enemyTag);
    if (frontline.length === 0) return false;

    const validDivIds = divisionIds.filter((id) => this.world.divisions[id]?.owner === tag);
    if (validDivIds.length === 0) return false;

    for (const plan of country.battlePlans) {
      plan.assignedDivisionIds = plan.assignedDivisionIds.filter((id) => !validDivIds.includes(id));
    }

    const existing = country.battlePlans.find((p) => p.enemyTag === enemyTag);
    if (existing) {
      existing.assignedDivisionIds = Array.from(
        new Set([...existing.assignedDivisionIds, ...validDivIds]),
      );
      existing.frontlineStateIds = frontline;
      existing.mode = mode;
    } else {
      // Auto-assign first idle general to the new battle plan!
      const freeGen = country.generals.find((g) => !g.assignedPlanEnemyTag) ?? null;
      if (freeGen) freeGen.assignedPlanEnemyTag = enemyTag;

      this.world.nextIdCounter += 1;
      country.battlePlans.push({
        id: `plan_${this.world.nextIdCounter}`,
        enemyTag,
        mode,
        assignedDivisionIds: validDivIds,
        frontlineStateIds: frontline,
        generalId: freeGen?.id ?? null,
      });
    }

    stepBattlePlansForCountry(this.world, tag, (dIds, targetId) =>
      this.orderMoveDivisionsInternal(dIds, targetId),
    );
    this.emitDirty(DirtyFlags.UNITS | DirtyFlags.COUNTRY | DirtyFlags.MAP);
    return true;
  }

  public setBattlePlanMode(tag: string, enemyTag: string, mode: BattlePlanMode): boolean {
    const country = this.world.countries[tag];
    if (!country) return false;
    const plan = country.battlePlans.find((p) => p.enemyTag === enemyTag);
    if (!plan) return false;
    plan.mode = mode;
    if (mode === 'execute') {
      stepBattlePlansForCountry(this.world, tag, (dIds, targetId) =>
        this.orderMoveDivisionsInternal(dIds, targetId),
      );
    }
    this.emitDirty(DirtyFlags.UNITS | DirtyFlags.COUNTRY | DirtyFlags.MAP);
    return true;
  }

  public assignGeneralToPlan(tag: string, generalId: string, enemyTag: string | null): boolean {
    const country = this.world.countries[tag];
    if (!country) return false;
    const gen = country.generals.find((g) => g.id === generalId);
    if (!gen) return false;

    // Clear previous assignment
    for (const p of country.battlePlans) {
      if (p.generalId === generalId) p.generalId = null;
    }
    gen.assignedPlanEnemyTag = enemyTag;

    if (enemyTag) {
      for (const other of country.generals) {
        if (other.id !== generalId && other.assignedPlanEnemyTag === enemyTag) {
          other.assignedPlanEnemyTag = null;
        }
      }
      const plan = country.battlePlans.find((p) => p.enemyTag === enemyTag);
      if (plan) plan.generalId = generalId;
    }

    this.emitDirty(DirtyFlags.COUNTRY | DirtyFlags.UNITS);
    return true;
  }

  public deleteBattlePlan(tag: string, enemyTag: string): void {
    const country = this.world.countries[tag];
    if (!country) return;
    for (const g of country.generals) {
      if (g.assignedPlanEnemyTag === enemyTag) g.assignedPlanEnemyTag = null;
    }
    country.battlePlans = country.battlePlans.filter((p) => p.enemyTag !== enemyTag);
    this.emitDirty(DirtyFlags.COUNTRY | DirtyFlags.MAP);
  }

  private startResearchInternal(tag: string, techId: string): boolean {
    const country = this.world.countries[tag];
    const def = getTechById(techId);
    if (!country || !def) return false;
    if (country.activeResearch.length >= country.researchSlots) return false;
    if (country.completedTechs.includes(techId)) return false;
    if (country.activeResearch.some((r) => r.techId === techId)) return false;
    if (!def.prerequisites.every((p) => country.completedTechs.includes(p))) return false;
    if (
      (def.exclusiveWith ?? []).some(
        (ex) =>
          country.completedTechs.includes(ex) ||
          country.activeResearch.some((r) => r.techId === ex),
      )
    ) {
      return false;
    }

    country.activeResearch.push({
      techId: def.id,
      daysCompleted: 0,
      totalDays: def.days,
    });
    return true;
  }

  public startResearch(tag: string, techId: string): boolean {
    const ok = this.startResearchInternal(tag, techId);
    if (ok) {
      const def = getTechById(techId);
      if (tag === this.world.playerTag && def) {
        pushLog(this.world, 'tech', `启动科研项目：「${def.name}」（需 ${def.days} 天）。`);
      }
      this.emitDirty(DirtyFlags.TECH | DirtyFlags.LOGS);
    }
    return ok;
  }

  private deployAirWingInternal(
    tag: string,
    stateId: string,
    fighters: number,
    cas: number,
  ): boolean {
    const country = this.world.countries[tag];
    const state = this.world.states[stateId];
    if (!country || !state || state.controller !== tag) return false;
    const f = Math.max(0, Math.min(Math.floor(country.stockpile.fighter), Math.floor(fighters)));
    const c = Math.max(0, Math.min(Math.floor(country.stockpile.cas), Math.floor(cas)));
    if (f <= 0 && c <= 0) return false;

    country.stockpile.fighter = Math.max(0, Math.round((country.stockpile.fighter - f) * 10) / 10);
    country.stockpile.cas = Math.max(0, Math.round((country.stockpile.cas - c) * 10) / 10);

    // Merge into existing wing in same state if present
    const existing = Object.values(this.world.airWings).find(
      (w) => w.owner === tag && w.stateId === stateId,
    );
    if (existing) {
      existing.fighters += f;
      existing.cas += c;
    } else {
      this.world.nextIdCounter += 1;
      const wid = `wing_${this.world.nextIdCounter}`;
      this.world.airWings[wid] = {
        id: wid,
        owner: tag,
        stateId,
        fighters: f,
        cas: c,
        mission: c > f ? 'cas_support' : 'air_superiority',
      };
    }
    return true;
  }

  public deployAirWing(tag: string, stateId: string, fighters: number, cas: number): boolean {
    const ok = this.deployAirWingInternal(tag, stateId, fighters, cas);
    if (ok) {
      const stName = this.world.states[stateId]?.name ?? stateId;
      if (tag === this.world.playerTag) {
        pushLog(this.world, 'air', `航空联队已部署至 ${stName}（战机 ${fighters} / CAS ${cas}）。`);
      }
      this.emitDirty(DirtyFlags.AIR_NAVY | DirtyFlags.PRODUCTION | DirtyFlags.LOGS);
    }
    return ok;
  }

  public relocateAirWing(wingId: string, targetStateId: string): boolean {
    const wing = this.world.airWings[wingId];
    const target = this.world.states[targetStateId];
    if (!wing || !target || target.controller !== wing.owner) return false;
    wing.stateId = targetStateId;
    this.emitDirty(DirtyFlags.AIR_NAVY | DirtyFlags.MAP);
    return true;
  }

  public disbandAirWing(wingId: string): boolean {
    const wing = this.world.airWings[wingId];
    if (!wing) return false;
    const country = this.world.countries[wing.owner];
    if (country) {
      country.stockpile.fighter += Math.floor(wing.fighters);
      country.stockpile.cas += Math.floor(wing.cas);
    }
    delete this.world.airWings[wingId];
    this.emitDirty(DirtyFlags.AIR_NAVY | DirtyFlags.PRODUCTION);
    return true;
  }

  public setNavalPatrolZone(tag: string, zone: SeaZoneId | null): boolean {
    const country = this.world.countries[tag];
    if (!country) return false;
    country.navalPatrolZone = zone;
    if (tag === this.world.playerTag && zone) {
      pushLog(this.world, 'air', `主力舰队已调往 ${SEA_ZONES_META[zone].name} 执行制海权巡航。`);
    }
    this.emitDirty(DirtyFlags.AIR_NAVY | DirtyFlags.LOGS);
    return true;
  }

  public expandNavy(tag: string): boolean {
    const country = this.world.countries[tag];
    if (!country || country.politicalPower < 45) return false;
    country.politicalPower = Math.round((country.politicalPower - 45) * 10) / 10;
    country.navalPower += 22;
    if (tag === this.world.playerTag) {
      pushLog(this.world, 'production', `皇家造船厂新下水主力编队：舰队战力 +22（-45 PP）。`);
    }
    this.emitDirty(DirtyFlags.AIR_NAVY | DirtyFlags.COUNTRY | DirtyFlags.LOGS);
    return true;
  }

  public setPeaceDemand(stateId: string, action: PeaceDemandAction): boolean {
    const pc = this.world.peaceConference;
    if (!pc || !pc.stateIds.includes(stateId)) return false;
    pc.demands[stateId] = action;
    this.emitDirty(DirtyFlags.PEACE);
    return true;
  }

  public setAllPeaceDemands(action: PeaceDemandAction): boolean {
    const pc = this.world.peaceConference;
    if (!pc) return false;
    for (const sid of pc.stateIds) {
      pc.demands[sid] = action;
    }
    this.emitDirty(DirtyFlags.PEACE);
    return true;
  }

  public finalizePeaceConference(): boolean {
    const pc = this.world.peaceConference;
    if (!pc) return false;

    const winner = this.world.countries[pc.winnerTag];
    const loser = this.world.countries[pc.loserTag];
    if (!winner || !loser) {
      this.world.peaceConference = null;
      this.emitDirty(DirtyFlags.PEACE);
      return false;
    }

    let annexed = 0;
    let puppeted = 0;
    let left = 0;
    const puppetStates: string[] = [];

    for (const sid of pc.stateIds) {
      const st = this.world.states[sid];
      if (!st) continue;
      const action = pc.demands[sid] ?? 'annex';
      if (action === 'annex') {
        st.owner = winner.tag;
        st.controller = winner.tag;
        annexed += 1;
      } else if (action === 'puppet') {
        st.owner = loser.tag;
        st.controller = loser.tag;
        puppetStates.push(sid);
        puppeted += 1;
      } else {
        st.owner = loser.tag;
        st.controller = loser.tag;
        left += 1;
      }
    }

    if (puppetStates.length > 0) {
      loser.capitulated = false;
      loser.puppetOf = winner.tag;
      loser.faction = winner.faction;
      loser.ideology = winner.ideology;
      loser.atWarWith = [...winner.atWarWith];
      loser.capitalStateId = puppetStates.includes(loser.capitalStateId)
        ? loser.capitalStateId
        : puppetStates[0];
      // Spawn 2 loyal garrison divisions for the new puppet state
      this.spawnDivisionInternal(loser.tag, 'infantry', loser.capitalStateId);
      this.spawnDivisionInternal(loser.tag, 'infantry', loser.capitalStateId);
    } else if (left > 0) {
      loser.capitulated = false;
      loser.atWarWith = [];
    } else {
      loser.capitulated = true;
    }

    pushLog(
      this.world,
      'war',
      `和约签署：对 ${loser.name} 吞并 ${annexed} 州、建立傀儡 ${puppeted} 州、保留独立 ${left} 州！`,
    );

    this.world.peaceConference = null;
    recomputeStateSupply(this.world);
    this.emitDirty(DirtyFlags.ALL);
    return true;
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

  public queueConstruction(tag: string, stateId: string, kind: ConstructionKind): boolean {
    const country = this.world.countries[tag];
    const state = this.world.states[stateId];
    if (!country || !state || state.controller !== tag) return false;

    const meta = CONSTRUCTION_CATALOG[kind];
    const pendingSame = country.constructionQueue.filter(
      (t) => t.stateId === stateId && t.kind === kind,
    ).length;

    if (kind === 'infra' && state.infrastructure + pendingSame >= (meta.maxLevel ?? 10)) return false;
    if (kind === 'fort' && state.fortLevel + pendingSame >= (meta.maxLevel ?? 5)) return false;

    this.world.nextIdCounter += 1;
    country.constructionQueue.push({
      id: `build_${this.world.nextIdCounter}`,
      stateId,
      kind,
      progress: 0,
      totalCost: meta.cost,
    });
    this.emitDirty(DirtyFlags.PRODUCTION | DirtyFlags.MAP);
    return true;
  }

  public cancelConstruction(tag: string, taskId: string): boolean {
    const country = this.world.countries[tag];
    if (!country) return false;
    const before = country.constructionQueue.length;
    country.constructionQueue = country.constructionQueue.filter((t) => t.id !== taskId);
    if (country.constructionQueue.length !== before) {
      this.emitDirty(DirtyFlags.PRODUCTION);
      return true;
    }
    return false;
  }

  public setConscriptionLaw(tag: string, lawId: ConscriptionLawId): boolean {
    const country = this.world.countries[tag];
    const def = CONSCRIPTION_LAWS[lawId];
    if (!country || !def || country.conscriptionLaw === lawId) return false;
    if (country.politicalPower < def.costPp) return false;

    const prevDef = CONSCRIPTION_LAWS[country.conscriptionLaw];
    country.politicalPower = Math.round((country.politicalPower - def.costPp) * 10) / 10;
    country.conscriptionLaw = lawId;

    if (def.recruitableFactor > prevDef.recruitableFactor) {
      let totalPop = 0;
      for (const st of Object.values(this.world.states)) {
        if (st.controller === tag) totalPop += st.manpower;
      }
      country.manpower += Math.round(
        totalPop * (def.recruitableFactor - prevDef.recruitableFactor) * 0.45,
      );
    }

    if (tag === this.world.playerTag) {
      pushLog(this.world, 'system', `已颁布新征兵法案：「${def.name}」（-${def.costPp} PP）。`);
    }
    this.emitDirty(DirtyFlags.COUNTRY | DirtyFlags.LOGS);
    return true;
  }

  public setEconomyLaw(tag: string, lawId: EconomyLawId): boolean {
    const country = this.world.countries[tag];
    const def = ECONOMY_LAWS[lawId];
    if (!country || !def || country.economyLaw === lawId) return false;
    if (country.politicalPower < def.costPp) return false;
    const atWar = country.atWarWith.length > 0;
    if (!atWar && this.world.worldTension < def.minTension) return false;

    country.politicalPower = Math.round((country.politicalPower - def.costPp) * 10) / 10;
    country.economyLaw = lawId;
    if (tag === this.world.playerTag) {
      pushLog(this.world, 'production', `已切换经济法案：「${def.name}」（-${def.costPp} PP）。`);
    }
    this.emitDirty(DirtyFlags.COUNTRY | DirtyFlags.PRODUCTION | DirtyFlags.LOGS);
    return true;
  }

  public addTemplateSupport(
    tag: string,
    archetype: DivisionArchetype,
    companyId: SupportCompanyId,
  ): boolean {
    const country = this.world.countries[tag];
    const comp = SUPPORT_COMPANIES[companyId];
    if (!country || !comp) return false;
    const list = country.templateUpgrades[archetype];
    if (list.includes(companyId)) return false;
    if (country.armyXp < comp.xpCost) return false;

    country.armyXp = Math.round((country.armyXp - comp.xpCost) * 100) / 100;
    list.push(companyId);
    if (tag === this.world.playerTag) {
      pushLog(
        this.world,
        'production',
        `${DIVISION_TEMPLATES[archetype].name} 编制已加装「${comp.name}」（-${comp.xpCost} XP）。`,
      );
    }
    this.emitDirty(DirtyFlags.COUNTRY | DirtyFlags.PRODUCTION | DirtyFlags.UNITS | DirtyFlags.LOGS);
    return true;
  }

  public inviteToFaction(leaderTag: string, targetTag: string): boolean {
    const leader = this.world.countries[leaderTag];
    const target = this.world.countries[targetTag];
    if (!leader || !target || !leader.faction || target.faction || target.capitulated) return false;
    if (leader.atWarWith.includes(targetTag)) return false;
    if (leader.politicalPower < 50) return false;

    const compatible =
      leader.ideology === target.ideology ||
      target.ideology === 'authoritarian_democrat' ||
      target.ideology === 'paternal_autocrat' ||
      (leader.faction === 'internationale' && target.ideology === 'syndicalist');
    if (!compatible) return false;

    leader.politicalPower = Math.round((leader.politicalPower - 50) * 10) / 10;
    target.faction = leader.faction;

    for (const enemyTag of leader.atWarWith) {
      if (!target.atWarWith.includes(enemyTag)) {
        target.atWarWith.push(enemyTag);
        const enemy = this.world.countries[enemyTag];
        if (enemy && !enemy.atWarWith.includes(targetTag)) {
          enemy.atWarWith.push(targetTag);
        }
      }
    }

    pushLog(
      this.world,
      'war',
      `${target.name} 接受邀请加入了 ${FACTIONS_META[leader.faction].name}！`,
    );
    this.emitDirty(DirtyFlags.DIPLOMACY | DirtyFlags.COUNTRY | DirtyFlags.LOGS);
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
      if ((country.stockpile[eq] ?? 0) < (needed ?? 0)) return false;
    }

    const deployState = this.resolveDeployState(country, deployStateId);
    if (!deployState) return false;

    country.manpower -= tmpl.manpowerCost;
    for (const [eqKey, needed] of Object.entries(tmpl.equipmentCost)) {
      const eq = eqKey as EquipmentType;
      country.stockpile[eq] = Math.max(
        0,
        Math.round((country.stockpile[eq] - (needed ?? 0)) * 10) / 10,
      );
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

  public buildInState(tag: string, stateId: string, kind: ConstructionKind): boolean {
    return this.queueConstruction(tag, stateId, kind);
  }

  private linkWarPair(tagA: string, tagB: string): boolean {
    if (tagA === tagB) return false;
    const a = this.world.countries[tagA];
    const b = this.world.countries[tagB];
    if (!a || !b || a.capitulated || b.capitulated) return false;
    if (a.faction && a.faction === b.faction) return false;
    if (a.atWarWith.includes(tagB)) return false;
    a.atWarWith.push(tagB);
    if (!b.atWarWith.includes(tagA)) b.atWarWith.push(tagA);
    return true;
  }

  private declareWarInternal(attackerTag: string, defenderTag: string): boolean {
    const att = this.world.countries[attackerTag];
    const def = this.world.countries[defenderTag];
    if (!att || !def || att.capitulated || def.capitulated) return false;
    if (!this.linkWarPair(attackerTag, defenderTag)) return false;

    att.warGoalsAgainst = att.warGoalsAgainst.filter((t) => t !== defenderTag);
    this.world.worldTension = Math.min(100, this.world.worldTension + 12);
    pushLog(this.world, 'war', `战争爆发：${att.name} 正式向 ${def.name} 宣战！`);

    // Defensive Faction Call-to-Arms
    if (def.faction) {
      for (const ally of Object.values(this.world.countries)) {
        if (ally.tag !== defenderTag && ally.faction === def.faction && !ally.capitulated) {
          if (this.linkWarPair(attackerTag, ally.tag)) {
            pushLog(
              this.world,
              'war',
              `同盟协防：${ally.name} 履行 ${FACTIONS_META[def.faction].name} 盟约对 ${att.name} 宣战！`,
            );
          }
        }
      }
    }

    // Offensive Faction Call-to-Arms
    if (att.faction) {
      for (const ally of Object.values(this.world.countries)) {
        if (ally.tag !== attackerTag && ally.faction === att.faction && !ally.capitulated) {
          if (this.linkWarPair(ally.tag, defenderTag)) {
            pushLog(
              this.world,
              'war',
              `同盟参战：${ally.name} 响应 ${FACTIONS_META[att.faction].name} 召唤向 ${def.name} 宣战！`,
            );
          }
        }
      }
    }

    return true;
  }

  public declareWar(attackerTag: string, defenderTag: string): boolean {
    const ok = this.declareWarInternal(attackerTag, defenderTag);
    if (ok) {
      this.emitDirty(DirtyFlags.DIPLOMACY | DirtyFlags.COUNTRY | DirtyFlags.LOGS);
    }
    return ok;
  }

  public chooseEventOption(choiceId: string): boolean {
    if (!this.world.pendingEvent) return false;
    const dirty = resolvePendingEventChoice(this.world, choiceId, {
      declareWar: (att, def) => this.declareWarInternal(att, def),
      annexCountry: (win, vic) => this.annexCountryInternal(win, vic),
    });
    if (dirty !== DirtyFlags.NONE) {
      this.emitDirty(dirty);
      return true;
    }
    return false;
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

    const econLaw = country ? ECONOMY_LAWS[country.economyLaw] : ECONOMY_LAWS.civilian;
    const availableCiv = Math.max(0, Math.floor(civFactories * (1 - econLaw.consumerGoodsRatio)));

    const assignedMil = country
      ? country.productionLines.reduce((sum, l) => sum + l.assignedMil, 0)
      : 0;
    const divisionCount = Object.values(this.world.divisions).filter((d) => d.owner === tag).length;

    let deployedFighters = 0;
    let deployedCas = 0;
    for (const w of Object.values(this.world.airWings)) {
      if (w.owner === tag) {
        deployedFighters += Math.round(w.fighters);
        deployedCas += Math.round(w.cas);
      }
    }

    return {
      tag,
      civFactories,
      availableCiv,
      milFactories,
      assignedMil,
      freeMil: Math.max(0, milFactories - assignedMil),
      divisionCount,
      deployedFighters,
      deployedCas,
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
    syncAllBattlePlans(this.world);
    this.emitDirty(DirtyFlags.ALL);
  }
}
