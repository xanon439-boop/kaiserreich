import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import rawManifest from '../../data/asset_manifest.json';
import rawEuropeMap from '../../data/map_europe_1936.json';
import {
  DirtyFlags,
  GameEngine,
  SAVE_SCHEMA_VERSION,
  findShortestStatePath,
  getEffectiveDivisionStats,
} from '../index';
import type { AssetManifest, ScenarioMapData } from '../index';

const scenario = rawEuropeMap as unknown as ScenarioMapData;
const manifest = rawManifest as unknown as AssetManifest;

describe('Architecture & Pure Engine Decoupling', () => {
  it('src/engine contains zero React, Zustand, or DOM dependencies', () => {
    const engineDir = join(dirname(fileURLToPath(import.meta.url)), '..');
    const files = readdirSync(engineDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(7);

    const forbiddenPatterns = [
      /from\s+['"]react['"]/,
      /from\s+['"]react-dom['"]/,
      /from\s+['"]zustand['"]/,
      /\bwindow\./,
      /\bdocument\./,
      /\bHTMLElement\b/,
    ];

    for (const file of files) {
      const content = readFileSync(join(engineDir, file), 'utf-8');
      for (const rx of forbiddenPatterns) {
        expect(content, `${file} must not match ${rx}`).not.toMatch(rx);
      }
    }
  });

  it('1936 Europe map, shared borders, forts, and asset manifest have valid integrity', () => {
    expect(scenario.states.length).toBeGreaterThanOrEqual(45);
    expect(scenario.borders?.length ?? 0).toBeGreaterThanOrEqual(80);
    const byId = new Map(scenario.states.map((s) => [s.id, s]));

    for (const st of scenario.states) {
      expect(scenario.countries[st.owner], `Country ${st.owner} missing`).toBeDefined();
      expect(st.polygons.length).toBeGreaterThan(0);
      expect(st.polygons[0].length).toBeGreaterThanOrEqual(3);
      for (const n of st.neighbors) {
        const neighbor = byId.get(n);
        expect(neighbor, `Neighbor ${n} of ${st.id} missing`).toBeDefined();
        expect(neighbor!.neighbors).toContain(st.id);
      }
    }

    // Maginot Line & Sudeten forts present
    expect(byId.get('fra_alsace')?.fortLevel).toBeGreaterThanOrEqual(3);
    expect(byId.get('cze_bohemia')?.fortLevel).toBeGreaterThanOrEqual(1);
    expect(manifest.schemaVersion).toBe(1);
  });
});

describe('Layered Clock Settlement (Hourly vs Daily 00:00)', () => {
  it('hourly ticks settle movement without triggering daily production/focus until 00:00', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.startFocus('GER', 'ger_rhineland')).toBe(true);

    const gerBefore = engine.getWorld().countries.GER;
    const eqBefore = gerBefore.stockpile.infantry_eq;
    const ppBefore = gerBefore.politicalPower;

    const hanDiv = Object.values(engine.getWorld().divisions).find(
      (d) => d.owner === 'GER' && d.stateId === 'ger_hanover',
    )!;
    expect(hanDiv).toBeDefined();
    expect(engine.orderMoveDivisions([hanDiv.id], 'ger_brandenburg')).toBe(true);

    const dirtyMasks: number[] = [];
    engine.subscribe((mask) => dirtyMasks.push(mask));
    engine.stepHours(12);

    const w12 = engine.getWorld();
    expect(w12.clock.day).toBe(1);
    expect(w12.clock.hour).toBe(12);
    expect(w12.divisions[hanDiv.id].order?.progress ?? 100).toBeGreaterThan(0);
    expect(w12.countries.GER.activeFocus?.daysCompleted).toBe(0);
    expect(w12.countries.GER.stockpile.infantry_eq).toBe(eqBefore);
    expect(w12.countries.GER.politicalPower).toBe(ppBefore);

    engine.stepHours(12);
    const w24 = engine.getWorld();
    expect(w24.clock.day).toBe(2);
    expect(w24.clock.hour).toBe(0);
    expect(w24.countries.GER.activeFocus?.daysCompleted).toBe(1);
    expect(w24.countries.GER.stockpile.infantry_eq).toBeGreaterThan(eqBefore);
    expect(w24.countries.GER.politicalPower).toBeGreaterThan(ppBefore);
    expect(w24.countries.FRA.activeFocus).not.toBeNull();
    expect(dirtyMasks.some((m) => (m & DirtyFlags.PRODUCTION) !== 0)).toBe(true);
  });

  it('advances civilian construction queue daily and completes land fort / factory projects', () => {
    const engine = new GameEngine(scenario, 'GER');
    const beforeFort = engine.getWorld().states.ger_rhineland.fortLevel;
    expect(engine.queueConstruction('GER', 'ger_rhineland', 'fort')).toBe(true);
    expect(engine.getWorld().countries.GER.constructionQueue.length).toBe(1);

    // 10 days of German CIV capacity completes 1 fort level (cost 50)
    engine.stepHours(10 * 24);
    expect(engine.getWorld().states.ger_rhineland.fortLevel).toBe(beforeFort + 1);
    expect(engine.getWorld().countries.GER.constructionQueue.length).toBe(0);
  });

  it('completes National Focus and applies gameplay rewards', () => {
    const engine = new GameEngine(scenario, 'GER');
    const ppStart = engine.getWorld().countries.GER.politicalPower;
    const tensionStart = engine.getWorld().worldTension;

    expect(engine.startFocus('GER', 'ger_rhineland')).toBe(true);
    engine.stepHours(20 * 24);

    const world = engine.getWorld();
    expect(world.countries.GER.completedFocuses).toContain('ger_rhineland');
    expect(world.countries.GER.activeFocus).toBeNull();
    expect(world.countries.GER.politicalPower).toBeGreaterThanOrEqual(ppStart + 120);
    expect(world.worldTension).toBeGreaterThan(tensionStart);
  });
});

describe('Combat, Flanking, Forts, Support Companies & Battle Plans', () => {
  it('supports multi-direction flanking battles, Army XP gains, and state capture', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.declareWar('GER', 'POL')).toBe(true);

    const world0 = engine.getWorld();
    const xpBefore = world0.countries.GER.armyXp;
    const path = findShortestStatePath(world0, 'GER', 'ger_pomerania', 'pol_danzig');
    expect(path).toEqual(['pol_danzig']);

    // Attack pol_danzig from 3 separate bordering states -> multi-direction flanking!
    const attackers = Object.values(world0.divisions)
      .filter(
        (d) =>
          d.owner === 'GER' &&
          (d.stateId === 'ger_pomerania' ||
            d.stateId === 'ger_silesia' ||
            d.stateId === 'ger_east_prussia'),
      )
      .map((d) => d.id);
    expect(attackers.length).toBeGreaterThanOrEqual(4);
    expect(engine.orderMoveDivisions(attackers, 'pol_danzig')).toBe(true);

    engine.stepHours(2);
    const battles = Object.values(engine.getWorld().battles);
    expect(battles.length).toBeGreaterThan(0);
    const danzigBattle = battles.find((b) => b.targetStateId === 'pol_danzig')!;
    expect(danzigBattle).toBeDefined();
    expect(danzigBattle.originStateIds.length).toBeGreaterThanOrEqual(2);
    expect(danzigBattle.flankingBonusPct).toBeGreaterThan(0);
    expect(engine.getWorld().countries.GER.armyXp).toBeGreaterThan(xpBefore);

    for (let h = 0; h < 240; h++) {
      engine.stepHours(1);
      if (engine.getWorld().states.pol_danzig.controller === 'GER') {
        break;
      }
    }
    expect(engine.getWorld().states.pol_danzig.controller).toBe('GER');
  });

  it('upgrades division template stats with Army XP support companies', () => {
    const engine = new GameEngine(scenario, 'GER');
    const before = getEffectiveDivisionStats(engine.getWorld().countries.GER, 'infantry');
    expect(engine.addTemplateSupport('GER', 'infantry', 'engineer_sup')).toBe(true);
    const after = getEffectiveDivisionStats(engine.getWorld().countries.GER, 'infantry');
    expect(after.defense).toBeGreaterThan(before.defense);
    expect(after.maxEntrenchment).toBeGreaterThan(before.maxEntrenchment);
    expect(after.fortBusterRatio).toBeGreaterThan(0);
  });

  it('creates Frontline Battle Plan, fills border, and executes coordinated war advance', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.declareWar('GER', 'POL')).toBe(true);
    const allGerDivs = Object.values(engine.getWorld().divisions)
      .filter((d) => d.owner === 'GER')
      .map((d) => d.id);

    expect(engine.createOrUpdateBattlePlan('GER', 'POL', allGerDivs, 'execute')).toBe(true);
    expect(engine.getWorld().countries.GER.battlePlans.length).toBe(1);
    const anyOrdered = Object.values(engine.getWorld().divisions).some(
      (d) => d.owner === 'GER' && d.order !== null,
    );
    expect(anyOrdered).toBe(true);
  });

  it('trains and deploys a new division after training days elapse', () => {
    const engine = new GameEngine(scenario, 'GER');
    const beforeCount = engine.getCountrySummary('GER').divisionCount;
    expect(engine.queueDivisionTraining('GER', 'infantry', 'ger_brandenburg')).toBe(true);
    expect(engine.getWorld().countries.GER.trainingQueue.length).toBe(1);

    engine.stepHours(26 * 24);
    expect(engine.getCountrySummary('GER').divisionCount).toBe(beforeCount + 1);
  });
});

describe('Factions, Laws & Historical Events', () => {
  it('triggers Allied faction defensive call-to-arms when France is attacked', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.getWorld().countries.FRA.faction).toBe('allies');
    expect(engine.getWorld().countries.ENG.faction).toBe('allies');

    expect(engine.declareWar('GER', 'FRA')).toBe(true);
    expect(engine.getWorld().countries.GER.atWarWith).toContain('FRA');
    expect(engine.getWorld().countries.GER.atWarWith).toContain('ENG');
    expect(engine.getWorld().countries.ENG.atWarWith).toContain('GER');
  });

  it('enacts Conscription & Economy laws and resolves wartime emergency event', () => {
    const engine = new GameEngine(scenario, 'GER');
    const mpBefore = engine.getWorld().countries.GER.manpower;
    // Give PP so both laws can be tested cleanly
    engine.stepHours(25 * 24);
    expect(engine.setConscriptionLaw('GER', 'extensive')).toBe(true);
    expect(engine.getWorld().countries.GER.manpower).toBeGreaterThan(mpBefore);

    // Declare war -> on next 00:00 triggers evt_war_mobilization and pauses clock
    expect(engine.declareWar('GER', 'POL')).toBe(true);
    engine.setPaused(false);
    engine.stepHours(24);
    const evt = engine.getWorld().pendingEvent;
    expect(evt).not.toBeNull();
    expect(engine.getWorld().clock.paused).toBe(true);

    expect(engine.chooseEventOption(evt!.choices[0].id)).toBe(true);
    expect(engine.getWorld().pendingEvent).toBeNull();
  });
});

describe('JSON Save / Load Serialization', () => {
  it('round-trips complete v2 simulation state deterministically via JSON', () => {
    const engineA = new GameEngine(scenario, 'GER');
    engineA.startFocus('GER', 'ger_four_year_plan');
    engineA.queueConstruction('GER', 'ger_brandenburg', 'mil');
    engineA.addTemplateSupport('GER', 'infantry', 'artillery_sup');
    engineA.declareWar('GER', 'POL');
    engineA.stepHours(3 * 24 + 7);

    const savedJson = engineA.exportSaveJson();
    const parsed = JSON.parse(savedJson);
    expect(parsed.schemaVersion).toBe(SAVE_SCHEMA_VERSION);

    const engineB = new GameEngine(scenario, 'FRA');
    engineB.importSaveJson(savedJson);

    expect(engineB.getWorld().playerTag).toBe('GER');
    expect(engineB.getWorld().clock).toEqual(engineA.getWorld().clock);
    expect(engineB.getWorld().countries.GER.templateUpgrades.infantry).toContain('artillery_sup');
    expect(engineB.getWorld().countries.GER.atWarWith).toContain('POL');
    expect(Object.keys(engineB.getWorld().divisions).length).toBe(
      Object.keys(engineA.getWorld().divisions).length,
    );
  });

  it('rejects corrupted or wrong-version save payloads cleanly', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(() => engine.importSaveJson('{not-json')).toThrow();
    expect(() => engine.importSaveJson(JSON.stringify({ schemaVersion: 999 }))).toThrow();
  });
});
