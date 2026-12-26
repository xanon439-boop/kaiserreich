/**
 * Pure TypeScript domain types and static gameplay constants for the
 * mobile HOI4-inspired grand strategy engine.
 *
 * STRICT RULE: Zero React / DOM / browser imports allowed in `src/engine/`.
 */

export type TerrainType =
  | 'plains'
  | 'forest'
  | 'hills'
  | 'mountain'
  | 'urban'
  | 'marsh'
  | 'desert'
  | 'jungle';

export type IdeologyType = 'fascism' | 'communism' | 'democratic' | 'neutrality';

export type DivisionArchetype = 'infantry' | 'armor' | 'motorized' | 'mountain';

export type EquipmentType = 'infantry_eq' | 'artillery' | 'medium_tank' | 'support_eq';

export type MapMode = 'political' | 'terrain' | 'supply';

export type GameSpeed = 1 | 2 | 3 | 4 | 5;

export const DirtyFlags = {
  NONE: 0,
  CLOCK: 1 << 0,
  MAP: 1 << 1,
  UNITS: 1 << 2,
  COUNTRY: 1 << 3,
  COMBAT: 1 << 4,
  FOCUS: 1 << 5,
  PRODUCTION: 1 << 6,
  DIPLOMACY: 1 << 7,
  LOGS: 1 << 8,
  ALL: (1 << 9) - 1,
} as const;

export interface AssetEntry {
  url: string | null;
  width?: number;
  height?: number;
  available: boolean;
}

export interface AssetManifest {
  schemaVersion: number;
  source: 'hoi4_local' | 'procedural_fallback';
  generatedAt: string;
  imageFormat: 'webp' | 'png';
  baseUrl: string;
  flags: Record<string, AssetEntry>;
  icons: Record<string, AssetEntry>;
  leaders: Record<string, AssetEntry>;
  missing: Array<{
    category: string;
    key: string;
    tried: string[];
    reason: string;
  }>;
  stats: {
    extracted: number;
    missing: number;
  };
}

export interface ScenarioStateData {
  id: string;
  hoi4StateId: number;
  name: string;
  owner: string;
  controller: string;
  cores: string[];
  terrain: TerrainType;
  infrastructure: number;
  civFactories: number;
  milFactories: number;
  manpower: number;
  victoryPoints: number;
  isCoastal: boolean;
  center: [number, number];
  polygons: Array<Array<[number, number]>>;
  neighbors: string[];
  initialDivisions: DivisionArchetype[];
}

export interface ScenarioCountryData {
  tag: string;
  name: string;
  color: string;
  ideology: IdeologyType;
  leaderName: string;
  capitalStateId: string;
  startingPoliticalPower: number;
  startingManpower: number;
  stability: number;
  warSupport: number;
  playable: boolean;
}

export interface ScenarioMapData {
  schemaVersion: number;
  source: 'hoi4_local' | 'procedural_fallback';
  scenario: string;
  startDate: string;
  worldWidth: number;
  worldHeight: number;
  straitLinks?: Array<[string, string]>;
  countries: Record<string, ScenarioCountryData>;
  states: ScenarioStateData[];
}

export interface TerrainModifier {
  label: string;
  moveMult: number;
  attackMult: number;
  defenseMult: number;
  supplyCap: number;
  color: string;
}

export const TERRAIN_MODIFIERS: Record<TerrainType, TerrainModifier> = {
  plains: {
    label: '平原',
    moveMult: 1.0,
    attackMult: 1.0,
    defenseMult: 1.0,
    supplyCap: 12,
    color: '#7c8c5e',
  },
  forest: {
    label: '森林',
    moveMult: 0.78,
    attackMult: 0.85,
    defenseMult: 1.15,
    supplyCap: 10,
    color: '#466444',
  },
  hills: {
    label: '丘陵',
    moveMult: 0.72,
    attackMult: 0.8,
    defenseMult: 1.25,
    supplyCap: 9,
    color: '#8f7d59',
  },
  mountain: {
    label: '山地',
    moveMult: 0.52,
    attackMult: 0.62,
    defenseMult: 1.5,
    supplyCap: 6,
    color: '#6b6461',
  },
  urban: {
    label: '城市',
    moveMult: 0.9,
    attackMult: 0.75,
    defenseMult: 1.35,
    supplyCap: 16,
    color: '#85898f',
  },
  marsh: {
    label: '沼泽',
    moveMult: 0.58,
    attackMult: 0.72,
    defenseMult: 1.2,
    supplyCap: 7,
    color: '#4c6662',
  },
  desert: {
    label: '沙漠',
    moveMult: 0.85,
    attackMult: 0.95,
    defenseMult: 0.95,
    supplyCap: 5,
    color: '#b89f6d',
  },
  jungle: {
    label: '丛林',
    moveMult: 0.55,
    attackMult: 0.7,
    defenseMult: 1.3,
    supplyCap: 6,
    color: '#32593a',
  },
};

export interface DivisionTemplate {
  archetype: DivisionArchetype;
  name: string;
  shortCode: string;
  iconKey: string;
  maxOrg: number;
  softAttack: number;
  hardAttack: number;
  defense: number;
  breakthrough: number;
  /** Base km/h-like abstract progress per hour (100 progress = cross 1 state). */
  speed: number;
  manpowerCost: number;
  equipmentCost: Partial<Record<EquipmentType, number>>;
  trainingDays: number;
  mountainBonus?: number;
}

export const DIVISION_TEMPLATES: Record<DivisionArchetype, DivisionTemplate> = {
  infantry: {
    archetype: 'infantry',
    name: '步兵师',
    shortCode: 'INF',
    iconKey: 'unit_infantry',
    maxOrg: 60,
    softAttack: 18,
    hardAttack: 4,
    defense: 28,
    breakthrough: 9,
    speed: 2.2,
    manpowerCost: 10_000,
    equipmentCost: { infantry_eq: 120, artillery: 20, support_eq: 15 },
    trainingDays: 25,
  },
  armor: {
    archetype: 'armor',
    name: '装甲师',
    shortCode: 'ARM',
    iconKey: 'unit_armor',
    maxOrg: 45,
    softAttack: 26,
    hardAttack: 22,
    defense: 20,
    breakthrough: 36,
    speed: 3.9,
    manpowerCost: 8_500,
    equipmentCost: { infantry_eq: 60, medium_tank: 60, support_eq: 25 },
    trainingDays: 38,
  },
  motorized: {
    archetype: 'motorized',
    name: '摩托化步兵师',
    shortCode: 'MOT',
    iconKey: 'unit_motorized',
    maxOrg: 55,
    softAttack: 20,
    hardAttack: 6,
    defense: 24,
    breakthrough: 16,
    speed: 3.4,
    manpowerCost: 9_500,
    equipmentCost: { infantry_eq: 110, artillery: 18, support_eq: 20 },
    trainingDays: 30,
  },
  mountain: {
    archetype: 'mountain',
    name: '山地步兵师',
    shortCode: 'MTN',
    iconKey: 'unit_mountain',
    maxOrg: 66,
    softAttack: 19,
    hardAttack: 4,
    defense: 32,
    breakthrough: 12,
    speed: 2.35,
    manpowerCost: 9_000,
    equipmentCost: { infantry_eq: 130, support_eq: 25 },
    trainingDays: 32,
    mountainBonus: 1.35,
  },
};

export interface EquipmentMeta {
  type: EquipmentType;
  name: string;
  dailyOutputPerMil: number;
}

export const EQUIPMENT_CATALOG: Record<EquipmentType, EquipmentMeta> = {
  infantry_eq: { type: 'infantry_eq', name: '步兵装备', dailyOutputPerMil: 7.5 },
  artillery: { type: 'artillery', name: '牵引火炮', dailyOutputPerMil: 2.4 },
  medium_tank: { type: 'medium_tank', name: '中型坦克', dailyOutputPerMil: 1.8 },
  support_eq: { type: 'support_eq', name: '支援装备', dailyOutputPerMil: 3.0 },
};

export interface MoveOrder {
  path: string[];
  progress: number; // 0..100 towards path[0]
}

export interface Division {
  id: string;
  name: string;
  owner: string;
  archetype: DivisionArchetype;
  stateId: string;
  org: number; // 0..maxOrg
  strength: number; // 0..100 (%)
  entrenchment: number; // 0..20 (%)
  order: MoveOrder | null;
  inBattleId: string | null;
}

export interface LandBattle {
  id: string;
  attackerTag: string;
  defenderTag: string;
  originStateId: string;
  targetStateId: string;
  attackerDivisionIds: string[];
  defenderDivisionIds: string[];
  /** 0 (defender victory) .. 100 (attacker victory); starts at 50 */
  progress: number;
  hoursElapsed: number;
  attackerDamageDealt: number;
  defenderDamageDealt: number;
}

export interface TrainingTask {
  id: string;
  archetype: DivisionArchetype;
  deployStateId: string;
  daysRemaining: number;
  totalDays: number;
}

export interface ProductionLine {
  equipment: EquipmentType;
  assignedMil: number;
  efficiency: number; // 0.5..1.0
}

export interface FocusEffect {
  politicalPower?: number;
  manpower?: number;
  addCiv?: number;
  addMil?: number;
  worldTension?: number;
  armyAttackBonus?: number;
  armyDefenseBonus?: number;
  spawnDivisions?: Array<{ archetype: DivisionArchetype; count: number }>;
  warGoalAgainst?: string;
  autoDeclareWar?: boolean;
  annexStateOwner?: string;
}

export interface NationalFocusDef {
  id: string;
  name: string;
  description: string;
  iconKey: string;
  days: number;
  prerequisites: string[];
  row: number;
  col: number;
  effect: FocusEffect;
}

export interface ActiveFocusState {
  focusId: string;
  daysCompleted: number;
  totalDays: number;
}

export interface CountryState {
  tag: string;
  name: string;
  color: string;
  ideology: IdeologyType;
  leaderName: string;
  capitalStateId: string;
  playable: boolean;
  capitulated: boolean;
  politicalPower: number;
  manpower: number;
  stability: number;
  warSupport: number;
  armyAttackBonus: number;
  armyDefenseBonus: number;
  completedFocuses: string[];
  activeFocus: ActiveFocusState | null;
  stockpile: Record<EquipmentType, number>;
  productionLines: ProductionLine[];
  trainingQueue: TrainingTask[];
  atWarWith: string[];
  warGoalsAgainst: string[];
}

export interface StateRuntime {
  id: string;
  hoi4StateId: number;
  name: string;
  owner: string;
  controller: string;
  cores: string[];
  terrain: TerrainType;
  infrastructure: number;
  civFactories: number;
  milFactories: number;
  manpower: number;
  victoryPoints: number;
  isCoastal: boolean;
  center: [number, number];
  polygons: Array<Array<[number, number]>>;
  neighbors: string[];
  supplyLevel: number; // 0..100 computed dynamically
}

export interface GameClockState {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  totalHours: number;
  paused: boolean;
  speed: GameSpeed;
}

export interface GameLogEntry {
  id: string;
  dateLabel: string;
  category: 'war' | 'focus' | 'combat' | 'production' | 'system';
  message: string;
}

export interface GameWorldState {
  schemaVersion: number;
  scenario: string;
  worldWidth: number;
  worldHeight: number;
  straitLinks: Array<[string, string]>;
  playerTag: string;
  worldTension: number; // 0..100
  clock: GameClockState;
  countries: Record<string, CountryState>;
  states: Record<string, StateRuntime>;
  divisions: Record<string, Division>;
  battles: Record<string, LandBattle>;
  logs: GameLogEntry[];
  nextIdCounter: number;
}

export interface SaveGamePayload {
  schemaVersion: number;
  savedAt: string;
  world: GameWorldState;
}
