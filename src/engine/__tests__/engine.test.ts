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
} from '../index';
import type { AssetManifest, ScenarioMapData } from '../index';

const scenario = rawEuropeMap as unknown as ScenarioMapData;
const manifest = rawManifest as unknown as AssetManifest;

describe('Architecture & Pure Engine Decoupling', () => {
  it('src/engine contains zero React, Zustand, or DOM dependencies', () => {
    const engineDir = join(dirname(fileURLToPath(import.meta.url)), '..');
    const files = readdirSync(engineDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(5);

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

  it('1936 Europe map and asset manifest have valid integrity', () => {
    expect(scenario.states.length).toBeGreaterThanOrEqual(45);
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

    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.flags.GER).toBeDefined();
    expect(manifest.icons.unit_infantry).toBeDefined();
    expect(manifest.leaders.GER).toBeDefined();
  });
});

describe('Layered Clock Settlement (Hourly vs Daily 00:00)', () => {
  it('hourly ticks settle movement without triggering daily production/focus until 00:00', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.startFocus('GER', 'ger_rhineland')).toBe(true);

    const gerBefore = engine.getWorld().countries.GER;
    const eqBefore = gerBefore.stockpile.infantry_eq;
    const ppBefore = gerBefore.politicalPower;

    // Order one division in Hanover to march to Brandenburg
    const hanDiv = Object.values(engine.getWorld().divisions).find(
      (d) => d.owner === 'GER' && d.stateId === 'ger_hanover',
    )!;
    expect(hanDiv).toBeDefined();
    expect(engine.orderMoveDivisions([hanDiv.id], 'ger_brandenburg')).toBe(true);

    // Step 12 hours (still 1936-01-01 12:00)
    const dirtyMasks: number[] = [];
    engine.subscribe((mask) => dirtyMasks.push(mask));
    engine.stepHours(12);

    const w12 = engine.getWorld();
    expect(w12.clock.day).toBe(1);
    expect(w12.clock.hour).toBe(12);
    // Movement progressed hourly
    expect(w12.divisions[hanDiv.id].order?.progress ?? 100).toBeGreaterThan(0);
    // Daily focus & factory output have NOT ticked yet
    expect(w12.countries.GER.activeFocus?.daysCompleted).toBe(0);
    expect(w12.countries.GER.stockpile.infantry_eq).toBe(eqBefore);
    expect(w12.countries.GER.politicalPower).toBe(ppBefore);

    // Step remaining 12 hours -> crosses 00:00 into 1936-01-02!
    engine.stepHours(12);
    const w24 = engine.getWorld();
    expect(w24.clock.day).toBe(2);
    expect(w24.clock.hour).toBe(0);
    expect(w24.countries.GER.activeFocus?.daysCompleted).toBe(1);
    expect(w24.countries.GER.stockpile.infantry_eq).toBeGreaterThan(eqBefore);
    expect(w24.countries.GER.politicalPower).toBeGreaterThan(ppBefore);
    // AI countries also picked focuses on daily 00:00 tick
    expect(w24.countries.FRA.activeFocus).not.toBeNull();
    expect(dirtyMasks.some((m) => (m & DirtyFlags.PRODUCTION) !== 0)).toBe(true);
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

describe('Combat, Occupation, Pathfinding & Training', () => {
  it('resolves multi-division war offensive into enemy territory and captures state', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.declareWar('GER', 'POL')).toBe(true);

    const world0 = engine.getWorld();
    const path = findShortestStatePath(world0, 'GER', 'ger_pomerania', 'pol_danzig');
    expect(path).toEqual(['pol_danzig']);

    // Commit Pomerania, Silesia, and East Prussia forces against Danzig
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

    // Step 2 hours -> battle must start
    engine.stepHours(2);
    expect(Object.keys(engine.getWorld().battles).length).toBeGreaterThan(0);

    // Step up to 240 hours (10 days) -> overwhelming force must capture pol_danzig
    for (let h = 0; h < 240; h++) {
      engine.stepHours(1);
      if (engine.getWorld().states.pol_danzig.controller === 'GER') {
        break;
      }
    }
    expect(engine.getWorld().states.pol_danzig.controller).toBe('GER');
  });

  it('trains and deploys a new division after training days elapse', () => {
    const engine = new GameEngine(scenario, 'GER');
    const beforeCount = engine.getCountrySummary('GER').divisionCount;
    expect(engine.queueDivisionTraining('GER', 'infantry', 'ger_brandenburg')).toBe(true);
    expect(engine.getWorld().countries.GER.trainingQueue.length).toBe(1);

    engine.stepHours(25 * 24);
    expect(engine.getCountrySummary('GER').divisionCount).toBe(beforeCount + 1);
  });
});

describe('JSON Save / Load Serialization', () => {
  it('round-trips complete simulation state deterministically via JSON', () => {
    const engineA = new GameEngine(scenario, 'GER');
    engineA.startFocus('GER', 'ger_four_year_plan');
    engineA.declareWar('GER', 'POL');
    engineA.stepHours(3 * 24 + 7);

    const savedJson = engineA.exportSaveJson();
    const parsed = JSON.parse(savedJson);
    expect(parsed.schemaVersion).toBe(SAVE_SCHEMA_VERSION);

    const engineB = new GameEngine(scenario, 'FRA');
    engineB.importSaveJson(savedJson);

    expect(engineB.getWorld().playerTag).toBe('GER');
    expect(engineB.getWorld().clock).toEqual(engineA.getWorld().clock);
    expect(engineB.getWorld().countries.GER.activeFocus).toEqual(
      engineA.getWorld().countries.GER.activeFocus,
    );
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
