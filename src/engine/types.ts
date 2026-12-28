/**
 * Pure TypeScript domain types and static gameplay constants for the
 * mobile Kaiserreich (1936 Europe) grand strategy simulation engine.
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

export type IdeologyType =
  | 'paternal_autocrat'
  | 'syndicalist'
  | 'national_populist'
  | 'authoritarian_democrat'
  | 'social_democrat';

export type FactionId =
  | 'reichspakt'
  | 'internationale'
  | 'moscow_accord'
  | 'donau'
  | 'entente';

export type SeaZoneId =
  | 'english_channel'
  | 'north_sea'
  | 'baltic_sea'
  | 'mediterranean';

export type DivisionArchetype = 'infantry' | 'armor' | 'motorized' | 'mountain';

export type SupportCompanyId =
  | 'artillery_sup'
  | 'engineer_sup'
  | 'recon_sup'
  | 'antitank_sup';

export type EquipmentType =
  | 'infantry_eq'
  | 'artillery'
  | 'medium_tank'
  | 'support_eq'
  | 'fighter'
  | 'cas';

export type ConstructionKind = 'civ' | 'mil' | 'infra' | 'fort';

export type ConscriptionLawId = 'volunteer' | 'limited' | 'extensive' | 'all_adults';

export type EconomyLawId = 'civilian' | 'early_mob' | 'war_economy' | 'total_mob';

export type BattlePlanMode = 'defend' | 'execute';

export type AirMissionType = 'air_superiority' | 'cas_support';

export type TechCategory = 'infantry' | 'armor' | 'industry' | 'doctrine';

export type PeaceDemandAction = 'annex' | 'puppet' | 'leave';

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
  EVENT: 1 << 9,
  TECH: 1 << 10,
  AIR_NAVY: 1 << 11,
  PEACE: 1 << 12,
  STATS: 1 << 13,
  ALL: (1 << 14) - 1,
} as const;

export interface FactionMeta {
  id: FactionId;
  name: string;
  color: string;
  leaderTag: string;
}

export const FACTIONS_META: Record<FactionId, FactionMeta> = {
  reichspakt: { id: 'reichspakt', name: '帝国公约', color: '#5b6c75', leaderTag: 'GER' },
  internationale: { id: 'internationale', name: '第三国际', color: '#b83535', leaderTag: 'COF' },
  moscow_accord: { id: 'moscow_accord', name: '莫斯科协定', color: '#3b7348', leaderTag: 'RUS' },
  donau: { id: 'donau', name: '多瑙河邦联', color: '#a89a84', leaderTag: 'AUS' },
  entente: { id: 'entente', name: '协约国', color: '#3e73ab', leaderTag: 'SIC' },
};

export interface SeaZoneMeta {
  id: SeaZoneId;
  name: string;
}

export const SEA_ZONES_META: Record<SeaZoneId, SeaZoneMeta> = {
  english_channel: { id: 'english_channel', name: '英吉利海峡' },
  north_sea: { id: 'north_sea', name: '北海海域' },
  baltic_sea: { id: 'baltic_sea', name: '波罗的海' },
  mediterranean: { id: 'mediterranean', name: '地中海海域' },
};

export interface SeaLink {
  a: string;
  b: string;
  seaZone: SeaZoneId;
}

export interface ConscriptionLawDef {
  id: ConscriptionLawId;
  name: string;
  costPp: number;
  recruitableFactor: number;
  trainingSpeedMult: number;
  description: string;
}

export const CONSCRIPTION_LAWS: Record<ConscriptionLawId, ConscriptionLawDef> = {
  volunteer: {
    id: 'volunteer',
    name: '志愿兵制',
    costPp: 0,
    recruitableFactor: 0.015,
    trainingSpeedMult: 1.0,
    description: '基础募兵比例 1.5%，无训练惩罚。',
  },
  limited: {
    id: 'limited',
    name: '有限征兵',
    costPp: 75,
    recruitableFactor: 0.025,
    trainingSpeedMult: 1.0,
    description: '募兵比例提升至 2.5%，适合战前扩军。',
  },
  extensive: {
    id: 'extensive',
    name: '广泛征兵',
    costPp: 110,
    recruitableFactor: 0.05,
    trainingSpeedMult: 0.92,
    description: '募兵比例 5.0%，大幅充实前线预备兵源。',
  },
  all_adults: {
    id: 'all_adults',
    name: '全民动员',
    costPp: 150,
    recruitableFactor: 0.1,
    trainingSpeedMult: 0.85,
    description: '募兵比例 10%，面向第二次世界大战的极限动员。',
  },
};

export interface EconomyLawDef {
  id: EconomyLawId;
  name: string;
  costPp: number;
  consumerGoodsRatio: number;
  milOutputMult: number;
  constructionSpeedMult: number;
  minTension: number;
  description: string;
}

export const ECONOMY_LAWS: Record<EconomyLawId, EconomyLawDef> = {
  civilian: {
    id: 'civilian',
    name: '民用经济',
    costPp: 0,
    consumerGoodsRatio: 0.35,
    milOutputMult: 0.9,
    constructionSpeedMult: 0.9,
    minTension: 0,
    description: '35% 消费品占用，和平时期基础产能。',
  },
  early_mob: {
    id: 'early_mob',
    name: '早期动员',
    costPp: 75,
    consumerGoodsRatio: 0.25,
    milOutputMult: 1.0,
    constructionSpeedMult: 1.05,
    minTension: 5,
    description: '25% 消费品占用，工业建造与军工小幅提速。',
  },
  war_economy: {
    id: 'war_economy',
    name: '战时经济',
    costPp: 110,
    consumerGoodsRatio: 0.18,
    milOutputMult: 1.18,
    constructionSpeedMult: 1.25,
    minTension: 15,
    description: '18% 消费品占用，军工产出 +18%，建造速度 +25%。',
  },
  total_mob: {
    id: 'total_mob',
    name: '总动员',
    costPp: 150,
    consumerGoodsRatio: 0.1,
    milOutputMult: 1.32,
    constructionSpeedMult: 1.4,
    minTension: 35,
    description: '10% 消费品占用，军工产出 +32%，建造速度 +40%。',
  },
};

export interface SupportCompanyDef {
  id: SupportCompanyId;
  name: string;
  xpCost: number;
  softAttackBonus: number;
  hardAttackBonus: number;
  defenseBonus: number;
  breakthroughBonus: number;
  speedBonus: number;
  entrenchBonus: number;
  fortBusterRatio: number;
  description: string;
}

export const SUPPORT_COMPANIES: Record<SupportCompanyId, SupportCompanyDef> = {
  artillery_sup: {
    id: 'artillery_sup',
    name: '支援炮兵连',
    xpCost: 10,
    softAttackBonus: 6,
    hardAttackBonus: 1,
    defenseBonus: 2,
    breakthroughBonus: 2,
    speedBonus: 0,
    entrenchBonus: 0,
    fortBusterRatio: 0,
    description: '软攻 +6、防御 +2，显著增强火力压制。',
  },
  engineer_sup: {
    id: 'engineer_sup',
    name: '工兵连',
    xpCost: 10,
    softAttackBonus: 1,
    hardAttackBonus: 0,
    defenseBonus: 5,
    breakthroughBonus: 3,
    speedBonus: 0,
    entrenchBonus: 8,
    fortBusterRatio: 0.45,
    description: '壕沟上限 +8%、防御 +5，攻打陆地要塞惩罚减半。',
  },
  recon_sup: {
    id: 'recon_sup',
    name: '侦察连',
    xpCost: 8,
    softAttackBonus: 1,
    hardAttackBonus: 0,
    defenseBonus: 2,
    breakthroughBonus: 4,
    speedBonus: 0.35,
    entrenchBonus: 0,
    fortBusterRatio: 0,
    description: '行军速度提升、突破 +4，强化机动穿插。',
  },
  antitank_sup: {
    id: 'antitank_sup',
    name: '反坦克炮连',
    xpCost: 12,
    softAttackBonus: 1,
    hardAttackBonus: 10,
    defenseBonus: 4,
    breakthroughBonus: 1,
    speedBonus: 0,
    entrenchBonus: 0,
    fortBusterRatio: 0,
    description: '硬攻 +10、防御 +4，有效反制敌方装甲集群。',
  },
};

export interface ConstructionMeta {
  kind: ConstructionKind;
  name: string;
  cost: number;
  maxLevel?: number;
}

export const CONSTRUCTION_CATALOG: Record<ConstructionKind, ConstructionMeta> = {
  civ: { kind: 'civ', name: '民用工厂', cost: 110 },
  mil: { kind: 'mil', name: '军用工厂', cost: 85 },
  infra: { kind: 'infra', name: '基础设施', cost: 55, maxLevel: 10 },
  fort: { kind: 'fort', name: '陆地要塞', cost: 50, maxLevel: 5 },
};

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

export interface SharedBorder {
  a: string;
  b: string;
  segments: Array<Array<[number, number]>>;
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
  fortLevel?: number;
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
  faction?: FactionId | null;
  navalPower?: number;
}

export interface ScenarioMapData {
  schemaVersion: number;
  source: 'hoi4_local' | 'procedural_fallback';
  scenario: string;
  scenarioTitle?: string;
  startDate: string;
  worldWidth: number;
  worldHeight: number;
  straitLinks?: Array<[string, string]>;
  seaLinks?: SeaLink[];
  borders?: SharedBorder[];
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
  plains: { label: '平原', moveMult: 1.0, attackMult: 1.0, defenseMult: 1.0, supplyCap: 12, color: '#7c8c5e' },
  forest: { label: '森林', moveMult: 0.78, attackMult: 0.85, defenseMult: 1.15, supplyCap: 10, color: '#466444' },
  hills: { label: '丘陵', moveMult: 0.72, attackMult: 0.8, defenseMult: 1.25, supplyCap: 9, color: '#8f7d59' },
  mountain: { label: '山地', moveMult: 0.52, attackMult: 0.62, defenseMult: 1.5, supplyCap: 6, color: '#6b6461' },
  urban: { label: '城市', moveMult: 0.9, attackMult: 0.75, defenseMult: 1.35, supplyCap: 16, color: '#85898f' },
  marsh: { label: '沼泽', moveMult: 0.58, attackMult: 0.72, defenseMult: 1.2, supplyCap: 7, color: '#4c6662' },
  desert: { label: '沙漠', moveMult: 0.85, attackMult: 0.95, defenseMult: 0.95, supplyCap: 5, color: '#b89f6d' },
  jungle: { label: '丛林', moveMult: 0.55, attackMult: 0.7, defenseMult: 1.3, supplyCap: 6, color: '#32593a' },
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
  category: 'land' | 'air';
}

export const EQUIPMENT_CATALOG: Record<EquipmentType, EquipmentMeta> = {
  infantry_eq: { type: 'infantry_eq', name: '步兵装备', dailyOutputPerMil: 7.5, category: 'land' },
  artillery: { type: 'artillery', name: '牵引火炮', dailyOutputPerMil: 2.4, category: 'land' },
  medium_tank: { type: 'medium_tank', name: '中型坦克', dailyOutputPerMil: 1.8, category: 'land' },
  support_eq: { type: 'support_eq', name: '支援装备', dailyOutputPerMil: 3.0, category: 'land' },
  fighter: { type: 'fighter', name: '战斗机', dailyOutputPerMil: 1.35, category: 'air' },
  cas: { type: 'cas', name: '近距支援机 (CAS)', dailyOutputPerMil: 1.1, category: 'air' },
};

export interface TechEffect {
  infantrySoftAttackMult?: number;
  infantryDefenseMult?: number;
  armorAttackMult?: number;
  armorBreakthroughMult?: number;
  armorSpeedMult?: number;
  factoryOutputMult?: number;
  constructionSpeedMult?: number;
  maxOrgBonus?: number;
  armyAttackBonus?: number;
  armyDefenseBonus?: number;
}

export interface TechDef {
  id: string;
  name: string;
  category: TechCategory;
  tier: number;
  days: number;
  prerequisites: string[];
  exclusiveWith?: string[];
  description: string;
  effect: TechEffect;
}

export interface ActiveResearch {
  techId: string;
  daysCompleted: number;
  totalDays: number;
}

export interface General {
  id: string;
  name: string;
  title: string;
  attack: number; // 1..5
  defense: number; // 1..5
  logistics: number; // 1..5
  xp: number;
  assignedPlanEnemyTag: string | null;
}

export interface AirWing {
  id: string;
  owner: string;
  stateId: string;
  fighters: number;
  cas: number;
  mission: AirMissionType;
}

export interface MoveOrder {
  path: string[];
  progress: number;
  isSpearhead?: boolean;
}

export interface Division {
  id: string;
  name: string;
  owner: string;
  archetype: DivisionArchetype;
  stateId: string;
  org: number;
  strength: number;
  entrenchment: number;
  order: MoveOrder | null;
  inBattleId: string | null;
}

export interface LandBattle {
  id: string;
  attackerTag: string;
  defenderTag: string;
  originStateId: string;
  originStateIds: string[];
  targetStateId: string;
  attackerDivisionIds: string[];
  defenderDivisionIds: string[];
  progress: number;
  hoursElapsed: number;
  attackerDamageDealt: number;
  defenderDamageDealt: number;
  flankingBonusPct: number;
  fortPenaltyPct: number;
  airBonusAttPct: number;
  casDamagePerHour: number;
  amphibiousPenaltyPct: number;
  generalBonusAttPct: number;
  generalBonusDefPct: number;
}

export interface TrainingTask {
  id: string;
  archetype: DivisionArchetype;
  deployStateId: string;
  daysRemaining: number;
  totalDays: number;
}

export interface ConstructionTask {
  id: string;
  stateId: string;
  kind: ConstructionKind;
  progress: number;
  totalCost: number;
}

export interface BattlePlan {
  id: string;
  enemyTag: string;
  mode: BattlePlanMode;
  assignedDivisionIds: string[];
  frontlineStateIds: string[];
  generalId: string | null;
}

export interface ProductionLine {
  equipment: EquipmentType;
  assignedMil: number;
  efficiency: number;
}

export interface FocusEffect {
  politicalPower?: number;
  manpower?: number;
  addCiv?: number;
  addMil?: number;
  addFortStateId?: string;
  addFortLevels?: number;
  addNavalPower?: number;
  addFighters?: number;
  addCas?: number;
  worldTension?: number;
  armyAttackBonus?: number;
  armyDefenseBonus?: number;
  armyXp?: number;
  spawnDivisions?: Array<{ archetype: DivisionArchetype; count: number }>;
  warGoalAgainst?: string;
  autoDeclareWar?: boolean;
  annexStateOwner?: string;
  inviteFactionTag?: string;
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

export interface EventChoiceEffect {
  politicalPower?: number;
  manpower?: number;
  armyXp?: number;
  worldTension?: number;
  economyLaw?: EconomyLawId;
  conscriptionLaw?: ConscriptionLawId;
  declareWarAgainst?: string;
  addFortStateId?: string;
  addFortLevels?: number;
  addFighters?: number;
  addNavalPower?: number;
  annexOwner?: string;
  stabilityDelta?: number;
}

export interface EventChoice {
  id: string;
  label: string;
  hint: string;
  effect: EventChoiceEffect;
}

export interface PendingEvent {
  id: string;
  title: string;
  body: string;
  countryTag: string;
  dateLabel: string;
  choices: EventChoice[];
}

export interface PeaceConference {
  id: string;
  winnerTag: string;
  loserTag: string;
  stateIds: string[];
  warScore: number;
  demands: Record<string, PeaceDemandAction>;
}

export interface WarStats {
  casualties: number;
  equipmentLost: number;
  divisionsDestroyed: number;
  statesCaptured: number;
}

export interface DailyStatSnapshot {
  dayLabel: string;
  byCountry: Record<
    string,
    {
      factories: number;
      divisions: number;
      states: number;
      casualties: number;
    }
  >;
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
  puppetOf: string | null;
  faction: FactionId | null;
  conscriptionLaw: ConscriptionLawId;
  economyLaw: EconomyLawId;
  politicalPower: number;
  manpower: number;
  armyXp: number;
  navalPower: number;
  navalPatrolZone: SeaZoneId | null;
  stability: number;
  warSupport: number;
  armyAttackBonus: number;
  armyDefenseBonus: number;
  researchSlots: number;
  completedTechs: string[];
  activeResearch: ActiveResearch[];
  generals: General[];
  templateUpgrades: Record<DivisionArchetype, SupportCompanyId[]>;
  completedFocuses: string[];
  activeFocus: ActiveFocusState | null;
  stockpile: Record<EquipmentType, number>;
  productionLines: ProductionLine[];
  constructionQueue: ConstructionTask[];
  trainingQueue: TrainingTask[];
  battlePlans: BattlePlan[];
  atWarWith: string[];
  warGoalsAgainst: string[];
  warStats: WarStats;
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
  fortLevel: number;
  manpower: number;
  victoryPoints: number;
  isCoastal: boolean;
  center: [number, number];
  polygons: Array<Array<[number, number]>>;
  neighbors: string[];
  supplyLevel: number;
  supplyParentId: string | null;
  isEncircled: boolean;
}

export interface GameClockState {
  year: number;
  month: number;
  day: number;
  hour: number;
  totalHours: number;
  paused: boolean;
  speed: GameSpeed;
}

export interface GameLogEntry {
  id: string;
  dateLabel: string;
  category: 'war' | 'focus' | 'combat' | 'production' | 'system' | 'tech' | 'air';
  message: string;
}

export interface GameWorldState {
  schemaVersion: number;
  scenario: string;
  worldWidth: number;
  worldHeight: number;
  straitLinks: Array<[string, string]>;
  seaLinks: SeaLink[];
  borders: SharedBorder[];
  playerTag: string;
  worldTension: number;
  clock: GameClockState;
  countries: Record<string, CountryState>;
  states: Record<string, StateRuntime>;
  divisions: Record<string, Division>;
  airWings: Record<string, AirWing>;
  battles: Record<string, LandBattle>;
  pendingEvent: PendingEvent | null;
  peaceConference: PeaceConference | null;
  triggeredEventIds: string[];
  statHistory: DailyStatSnapshot[];
  logs: GameLogEntry[];
  nextIdCounter: number;
}

export interface SaveGamePayload {
  schemaVersion: number;
  savedAt: string;
  world: GameWorldState;
}
