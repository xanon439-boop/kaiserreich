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
  computeNavalSupremacy,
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
    expect(files.length).toBeGreaterThanOrEqual(10);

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

  it('Kaiserreich 1936 Europe map, shared borders, seaLinks, forts, and asset manifest are valid', () => {
    expect(scenario.scenario).toBe('1936_kaiserreich_europe');
    expect(scenario.states.length).toBeGreaterThanOrEqual(50);
    expect(Object.keys(scenario.countries).length).toBeGreaterThanOrEqual(25);
    expect(scenario.borders?.length ?? 0).toBeGreaterThanOrEqual(90);
    expect(scenario.seaLinks?.length ?? 0).toBeGreaterThanOrEqual(10);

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

    // Authentic KR 1936 borders: Germany holds Alsace-Lorraine & West Prussia; COF holds Paris
    expect(byId.get('ger_alsace')?.owner).toBe('GER');
    expect(byId.get('ger_alsace')?.fortLevel).toBeGreaterThanOrEqual(3);
    expect(byId.get('ger_west_prussia')?.owner).toBe('GER');
    expect(byId.get('cof_paris')?.owner).toBe('COF');
    expect(byId.get('uob_london')?.owner).toBe('UOB');
    expect(manifest.schemaVersion).toBe(1);
  });
});

describe('Layered Clock Settlement (Hourly vs Daily 00:00)', () => {
  it('hourly ticks settle movement without triggering daily production/focus/research until 00:00', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.startFocus('GER', 'ger_black_monday_response')).toBe(true);
    expect(engine.startResearch('GER', 'tech_inf_36')).toBe(true);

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
    expect(w12.countries.GER.activeResearch[0].daysCompleted).toBe(0);
    expect(w12.countries.GER.stockpile.infantry_eq).toBe(eqBefore);
    expect(w12.countries.GER.politicalPower).toBe(ppBefore);

    engine.stepHours(12);
    const w24 = engine.getWorld();
    expect(w24.clock.day).toBe(2);
    expect(w24.clock.hour).toBe(0);
    expect(w24.countries.GER.activeFocus?.daysCompleted).toBe(1);
    expect(w24.countries.GER.activeResearch[0].daysCompleted).toBe(1);
    expect(w24.countries.GER.stockpile.infantry_eq).toBeGreaterThan(eqBefore);
    expect(w24.countries.GER.politicalPower).toBeGreaterThan(ppBefore);
    expect(w24.countries.COF.activeFocus).not.toBeNull();
    expect(w24.statHistory.length).toBeGreaterThanOrEqual(2);
    expect(dirtyMasks.some((m) => (m & DirtyFlags.PRODUCTION) !== 0)).toBe(true);
    expect(dirtyMasks.some((m) => (m & DirtyFlags.TECH) !== 0)).toBe(true);
  });

  it('advances civilian construction queue daily and completes land fort projects', () => {
    const engine = new GameEngine(scenario, 'GER');
    const beforeFort = engine.getWorld().states.ger_rhineland.fortLevel;
    expect(engine.queueConstruction('GER', 'ger_rhineland', 'fort')).toBe(true);

    engine.stepHours(10 * 24);
    expect(engine.getWorld().states.ger_rhineland.fortLevel).toBe(beforeFort + 1);
    expect(engine.getWorld().countries.GER.constructionQueue.length).toBe(0);
  });

  it('completes Kaiserreich National Focus and applies rewards', () => {
    const engine = new GameEngine(scenario, 'GER');
    const ppStart = engine.getWorld().countries.GER.politicalPower;
    const tensionStart = engine.getWorld().worldTension;

    expect(engine.startFocus('GER', 'ger_black_monday_response')).toBe(true);
    engine.stepHours(20 * 24);

    const world = engine.getWorld();
    expect(world.countries.GER.completedFocuses).toContain('ger_black_monday_response');
    expect(world.countries.GER.activeFocus).toBeNull();
    expect(world.countries.GER.politicalPower).toBeGreaterThanOrEqual(ppStart + 110);
    expect(world.worldTension).toBeGreaterThan(tensionStart);
  });
});

describe('Tech Tree, Air Force, Naval Supremacy & Generals', () => {
  it('enforces 3 research slots, mutually exclusive Land Doctrines, and applies tech bonuses', () => {
    const engine = new GameEngine(scenario, 'GER');
    const statsBefore = getEffectiveDivisionStats(engine.getWorld().countries.GER, 'infantry');

    expect(engine.startResearch('GER', 'tech_inf_36')).toBe(true);
    expect(engine.startResearch('GER', 'doc_mobile')).toBe(true);
    // Mutually exclusive doctrines must be rejected!
    expect(engine.startResearch('GER', 'doc_firepower')).toBe(false);
    expect(engine.startResearch('GER', 'doc_deep_battle')).toBe(false);
    // 3rd slot works, 4th slot rejected
    expect(engine.startResearch('GER', 'tech_ind_1')).toBe(true);
    expect(engine.startResearch('GER', 'tech_arm_36')).toBe(false);

    engine.stepHours(35 * 24);
    const ger = engine.getWorld().countries.GER;
    expect(ger.completedTechs).toContain('tech_inf_36');
    expect(ger.completedTechs).toContain('doc_mobile');
    expect(ger.completedTechs).toContain('tech_ind_1');

    const statsAfter = getEffectiveDivisionStats(ger, 'infantry');
    expect(statsAfter.softAttack).toBeGreaterThan(statsBefore.softAttack);
  });

  it('deploys theater Air Wings, applies air superiority + CAS in combat, and updates naval supremacy', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.declareWar('GER', 'COF')).toBe(true);

    // Clear enemy air wings to deterministically verify player air superiority + CAS
    for (const [id, wing] of Object.entries(engine.getWorld().airWings)) {
      if (wing.owner !== 'GER') delete engine.getWorld().airWings[id];
    }

    const fBefore = engine.getWorld().countries.GER.stockpile.fighter;
    expect(engine.deployAirWing('GER', 'ger_alsace', 40, 20)).toBe(true);
    expect(engine.getWorld().countries.GER.stockpile.fighter).toBe(fBefore - 40);

    // Naval supremacy changes when switching patrol zone to English Channel
    const supIdle = computeNavalSupremacy(engine.getWorld(), 'english_channel', 'GER', 'UOB');
    expect(engine.setNavalPatrolZone('GER', 'english_channel')).toBe(true);
    const supPatrol = computeNavalSupremacy(engine.getWorld(), 'english_channel', 'GER', 'UOB');
    expect(supPatrol.attPower).toBeGreaterThan(supIdle.attPower);
    expect(engine.expandNavy('GER')).toBe(true);

    // Assign Historical General (Guderian) to COF Battle Plan and launch attack into cof_burgundy
    const alsaceDivs = Object.values(engine.getWorld().divisions)
      .filter((d) => d.owner === 'GER' && d.stateId === 'ger_alsace')
      .map((d) => d.id);
    expect(alsaceDivs.length).toBeGreaterThan(0);
    expect(engine.createOrUpdateBattlePlan('GER', 'COF', alsaceDivs, 'defend')).toBe(true);
    const guderian = engine.getWorld().countries.GER.generals[0];
    expect(guderian).toBeDefined();
    expect(engine.assignGeneralToPlan('GER', guderian.id, 'COF')).toBe(true);

    expect(engine.orderMoveDivisions(alsaceDivs, 'cof_burgundy')).toBe(true);
    engine.stepHours(2);

    const battle = Object.values(engine.getWorld().battles).find(
      (b) => b.targetStateId === 'cof_burgundy',
    )!;
    expect(battle).toBeDefined();
    expect(battle.airBonusAttPct).toBeGreaterThan(0);
    expect(battle.casDamagePerHour).toBeGreaterThan(0);
    expect(battle.generalBonusAttPct).toBeGreaterThan(0);
  });

  it('dispatches divisions along a multi-hop finger-drawn Spearhead Assault Path', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.declareWar('GER', 'COF')).toBe(true);

    const div = Object.values(engine.getWorld().divisions).find(
      (d) => d.owner === 'GER' && d.stateId === 'ger_alsace',
    )!;
    expect(div).toBeDefined();
    expect(
      engine.orderSpearheadPath([div.id], ['ger_alsace', 'cof_paris', 'cof_normandy']),
    ).toBe(true);

    const updated = engine.getWorld().divisions[div.id];
    expect(updated.order?.isSpearhead).toBe(true);
    expect(updated.order?.path).toEqual(['cof_paris', 'cof_normandy']);
  });
});

describe('Supply BFS, Encirclement, Factions, Events & Peace Conference', () => {
  it('computes BFS supplyParentId from capital and detects encirclement attrition when cut off', () => {
    const engine = new GameEngine(scenario, 'GER');
    const world = engine.getWorld();
    expect(world.states.ger_brandenburg.isEncircled).toBe(false);
    expect(world.states.ger_alsace.supplyParentId).not.toBeNull();

    // Isolate a single state (swi_alps) by temporarily switching its neighbors' controllers away
    // Easier: capture all neighbors of ger_east_prussia by RUS so ger_east_prussia becomes an encircled pocket!
    world.states.ger_west_prussia.controller = 'RUS';
    world.states.bat_riga.controller = 'RUS';
    world.states.pol_east.controller = 'RUS';
    world.states.pol_warsaw.controller = 'RUS';

    const epDiv = Object.values(world.divisions).find(
      (d) => d.owner === 'GER' && d.stateId === 'ger_east_prussia',
    );
    const orgBefore = epDiv?.org ?? 60;

    expect(engine.getWorld().states.ger_east_prussia.isEncircled).toBe(false);
    // Advance 24h to trigger 00:00 supply BFS recompute + 24h more of hourly encirclement attrition
    engine.stepHours(48);
    expect(engine.getWorld().states.ger_east_prussia.isEncircled).toBe(true);
    expect(engine.getWorld().states.ger_east_prussia.supplyLevel).toBeLessThanOrEqual(25);
    if (epDiv) {
      expect(engine.getWorld().divisions[epDiv.id].org).toBeLessThan(orgBefore);
    }
  });

  it('triggers Third Internationale & Reichspakt faction call-to-arms on Second Weltkrieg declaration', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(engine.getWorld().countries.GER.faction).toBe('reichspakt');
    expect(engine.getWorld().countries.COF.faction).toBe('internationale');
    expect(engine.getWorld().countries.UOB.faction).toBe('internationale');
    expect(engine.getWorld().countries.SRI.faction).toBe('internationale');

    expect(engine.declareWar('GER', 'COF')).toBe(true);
    expect(engine.getWorld().countries.GER.atWarWith).toContain('COF');
    expect(engine.getWorld().countries.GER.atWarWith).toContain('UOB');
    expect(engine.getWorld().countries.GER.atWarWith).toContain('SRI');
    expect(engine.getWorld().countries.BEL.atWarWith).toContain('COF');
  });

  it('triggers Black Monday event for Germany and opens interactive Peace Conference on enemy capitulation', () => {
    const engine = new GameEngine(scenario, 'GER');
    // Advance 35 days -> triggers evt_kr_black_monday and pauses clock
    engine.setPaused(false);
    engine.stepHours(35 * 24);
    const evt = engine.getWorld().pendingEvent;
    expect(evt).not.toBeNull();
    expect(evt?.id).toBe('evt_kr_black_monday');
    expect(engine.getWorld().clock.paused).toBe(true);
    expect(engine.chooseEventOption(evt!.choices[0].id)).toBe(true);
    expect(engine.getWorld().pendingEvent).toBeNull();

    // Test interactive Peace Conference by declaring war on neutral Denmark (1 state: den_jutland) and capturing it!
    expect(engine.declareWar('GER', 'DEN')).toBe(true);
    const world = engine.getWorld();
    // Clear Danish defenders & move German divisions from ger_hanover into den_jutland
    for (const [id, d] of Object.entries(world.divisions)) {
      if (d.owner === 'DEN') delete world.divisions[id];
    }
    const hanDivs = Object.values(world.divisions)
      .filter((d) => d.owner === 'GER' && d.stateId === 'ger_hanover')
      .map((d) => d.id);
    expect(engine.orderMoveDivisions(hanDivs, 'den_jutland')).toBe(true);

    for (let h = 0; h < 200; h++) {
      engine.stepHours(1);
      if (engine.getWorld().peaceConference) break;
    }

    const pc = engine.getWorld().peaceConference;
    expect(pc).not.toBeNull();
    expect(pc?.loserTag).toBe('DEN');

    // Choose puppet regime and finalize treaty!
    expect(engine.setAllPeaceDemands('puppet')).toBe(true);
    expect(engine.finalizePeaceConference()).toBe(true);
    expect(engine.getWorld().peaceConference).toBeNull();
    expect(engine.getWorld().countries.DEN.puppetOf).toBe('GER');
    expect(engine.getWorld().countries.DEN.faction).toBe('reichspakt');
    expect(engine.getWorld().countries.DEN.capitulated).toBe(false);
  });

  it('upgrades division template support companies and supports allied transit pathfinding', () => {
    const engine = new GameEngine(scenario, 'GER');
    const before = getEffectiveDivisionStats(engine.getWorld().countries.GER, 'infantry');
    expect(engine.addTemplateSupport('GER', 'infantry', 'engineer_sup')).toBe(true);
    const after = getEffectiveDivisionStats(engine.getWorld().countries.GER, 'infantry');
    expect(after.defense).toBeGreaterThan(before.defense);
    expect(after.fortBusterRatio).toBeGreaterThan(0);

    // GER (Reichspakt) can transit through BEL (Reichspakt) even in peacetime
    const path = findShortestStatePath(engine.getWorld(), 'GER', 'ger_rhineland', 'bel_flanders');
    expect(path).toEqual(['bel_flanders']);
  });
});

describe('JSON Save / Load Serialization (v3)', () => {
  it('round-trips complete v3 simulation state deterministically via JSON', () => {
    const engineA = new GameEngine(scenario, 'GER');
    engineA.startFocus('GER', 'ger_black_monday_response');
    engineA.startResearch('GER', 'tech_inf_36');
    engineA.deployAirWing('GER', 'ger_alsace', 30, 15);
    engineA.setNavalPatrolZone('GER', 'north_sea');
    engineA.queueConstruction('GER', 'ger_brandenburg', 'mil');
    engineA.addTemplateSupport('GER', 'infantry', 'artillery_sup');
    engineA.declareWar('GER', 'COF');
    engineA.stepHours(3 * 24 + 7);

    const savedJson = engineA.exportSaveJson();
    const parsed = JSON.parse(savedJson);
    expect(parsed.schemaVersion).toBe(SAVE_SCHEMA_VERSION);

    const engineB = new GameEngine(scenario, 'COF');
    engineB.importSaveJson(savedJson);

    expect(engineB.getWorld().playerTag).toBe('GER');
    expect(engineB.getWorld().clock).toEqual(engineA.getWorld().clock);
    expect(engineB.getWorld().countries.GER.activeResearch[0]?.techId).toBe('tech_inf_36');
    expect(engineB.getWorld().countries.GER.navalPatrolZone).toBe('north_sea');
    expect(engineB.getWorld().countries.GER.templateUpgrades.infantry).toContain('artillery_sup');
    expect(engineB.getWorld().countries.GER.atWarWith).toContain('COF');
    expect(Object.keys(engineB.getWorld().airWings).length).toBe(
      Object.keys(engineA.getWorld().airWings).length,
    );
  });

  it('rejects corrupted or future-version save payloads cleanly', () => {
    const engine = new GameEngine(scenario, 'GER');
    expect(() => engine.importSaveJson('{not-json')).toThrow();
    expect(() => engine.importSaveJson(JSON.stringify({ schemaVersion: 999 }))).toThrow();
  });
});
