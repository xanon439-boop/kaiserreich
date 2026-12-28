import type { CountryState, TechDef } from './types';

/**
 * 12-node mobile-tuned HOI4 / Kaiserreich Technology Tree across 4 pillars:
 *  - Infantry Weapons (1936 -> 1939 -> 1942)
 *  - Armor & Artillery (1936 -> 1939 -> 1942)
 *  - Industrial Engineering (Machine Tools -> Dispersed -> Concentrated)
 *  - Mutually-Exclusive Land Doctrines (Mobile Warfare / Superior Firepower / Deep Battle)
 */
export const TECH_TREE: TechDef[] = [
  // Infantry Branch
  {
    id: 'tech_inf_36',
    name: '1936 制式步兵装备',
    category: 'infantry',
    tier: 1,
    days: 28,
    prerequisites: [],
    description: '配发新式轻机枪与迫击炮，步兵软攻 +12%、防御 +8%。',
    effect: { infantrySoftAttackMult: 0.12, infantryDefenseMult: 0.08 },
  },
  {
    id: 'tech_inf_39',
    name: '1939 冲锋枪与反装甲班',
    category: 'infantry',
    tier: 2,
    days: 38,
    prerequisites: ['tech_inf_36'],
    description: '全面换装近战自动火器，步兵软攻 +16%、防御 +10%。',
    effect: { infantrySoftAttackMult: 0.16, infantryDefenseMult: 0.1 },
  },
  {
    id: 'tech_inf_42',
    name: '1942 突击步枪体系',
    category: 'infantry',
    tier: 3,
    days: 45,
    prerequisites: ['tech_inf_39'],
    description: '单兵火力代差跃升，步兵软攻 +20%、防御 +14%。',
    effect: { infantrySoftAttackMult: 0.2, infantryDefenseMult: 0.14 },
  },

  // Armor & Artillery Branch
  {
    id: 'tech_arm_36',
    name: '1936 中型坦克底盘',
    category: 'armor',
    tier: 1,
    days: 30,
    prerequisites: [],
    description: '完善倾斜装甲与无线电协同，装甲攻击 +14%、突破 +15%。',
    effect: { armorAttackMult: 0.14, armorBreakthroughMult: 0.15 },
  },
  {
    id: 'tech_arm_39',
    name: '1939 长管反坦克炮与重坦',
    category: 'armor',
    tier: 2,
    days: 40,
    prerequisites: ['tech_arm_36'],
    description: '主炮口径升级与大马力发动机，装甲攻击 +18%、突破 +18%、速度 +10%。',
    effect: { armorAttackMult: 0.18, armorBreakthroughMult: 0.18, armorSpeedMult: 0.1 },
  },
  {
    id: 'tech_arm_42',
    name: '1942 主战装甲突击体系',
    category: 'armor',
    tier: 3,
    days: 48,
    prerequisites: ['tech_arm_39'],
    description: '决战型重甲突击集群，装甲攻击 +22%、突破 +22%、速度 +12%。',
    effect: { armorAttackMult: 0.22, armorBreakthroughMult: 0.22, armorSpeedMult: 0.12 },
  },

  // Industry Branch
  {
    id: 'tech_ind_1',
    name: '标准化机床流水线',
    category: 'industry',
    tier: 1,
    days: 26,
    prerequisites: [],
    description: '军工产出效率 +12%、民厂建造速度 +10%。',
    effect: { factoryOutputMult: 0.12, constructionSpeedMult: 0.1 },
  },
  {
    id: 'tech_ind_2',
    name: '战时集中工业体系',
    category: 'industry',
    tier: 2,
    days: 36,
    prerequisites: ['tech_ind_1'],
    description: '军工产出效率 +16%、民厂建造速度 +14%。',
    effect: { factoryOutputMult: 0.16, constructionSpeedMult: 0.14 },
  },
  {
    id: 'tech_ind_3',
    name: '全自动军械总装线',
    category: 'industry',
    tier: 3,
    days: 44,
    prerequisites: ['tech_ind_2'],
    description: '军工产出效率 +20%、民厂建造速度 +18%。',
    effect: { factoryOutputMult: 0.2, constructionSpeedMult: 0.18 },
  },

  // Mutually-Exclusive Land Doctrines
  {
    id: 'doc_mobile',
    name: '机动战学说',
    category: 'doctrine',
    tier: 1,
    days: 34,
    prerequisites: [],
    exclusiveWith: ['doc_firepower', 'doc_deep_battle'],
    description: '【三选一】装甲突破 +25%、装甲速度 +15%、全军进攻 +8%。',
    effect: { armorBreakthroughMult: 0.25, armorSpeedMult: 0.15, armyAttackBonus: 0.08 },
  },
  {
    id: 'doc_firepower',
    name: '优势火力主义',
    category: 'doctrine',
    tier: 1,
    days: 34,
    prerequisites: [],
    exclusiveWith: ['doc_mobile', 'doc_deep_battle'],
    description: '【三选一】步兵软攻 +20%、全军进攻 +12%、全军防御 +8%。',
    effect: { infantrySoftAttackMult: 0.2, armyAttackBonus: 0.12, armyDefenseBonus: 0.08 },
  },
  {
    id: 'doc_deep_battle',
    name: '大纵深战役学说',
    category: 'doctrine',
    tier: 1,
    days: 34,
    prerequisites: [],
    exclusiveWith: ['doc_mobile', 'doc_firepower'],
    description: '【三选一】全军最大组织度 +10、全军防御 +14%、全军进攻 +6%。',
    effect: { maxOrgBonus: 10, armyDefenseBonus: 0.14, armyAttackBonus: 0.06 },
  },
];

export interface AggregatedTechModifiers {
  infantrySoftAttackMult: number;
  infantryDefenseMult: number;
  armorAttackMult: number;
  armorBreakthroughMult: number;
  armorSpeedMult: number;
  factoryOutputMult: number;
  constructionSpeedMult: number;
  maxOrgBonus: number;
  armyAttackBonus: number;
  armyDefenseBonus: number;
}

export function getTechById(techId: string): TechDef | undefined {
  return TECH_TREE.find((t) => t.id === techId);
}

export function getCountryTechModifiers(country: CountryState | undefined): AggregatedTechModifiers {
  const res: AggregatedTechModifiers = {
    infantrySoftAttackMult: 1,
    infantryDefenseMult: 1,
    armorAttackMult: 1,
    armorBreakthroughMult: 1,
    armorSpeedMult: 1,
    factoryOutputMult: 1,
    constructionSpeedMult: 1,
    maxOrgBonus: 0,
    armyAttackBonus: 0,
    armyDefenseBonus: 0,
  };
  if (!country) return res;

  for (const tid of country.completedTechs) {
    const def = getTechById(tid);
    if (!def) continue;
    const e = def.effect;
    if (e.infantrySoftAttackMult) res.infantrySoftAttackMult += e.infantrySoftAttackMult;
    if (e.infantryDefenseMult) res.infantryDefenseMult += e.infantryDefenseMult;
    if (e.armorAttackMult) res.armorAttackMult += e.armorAttackMult;
    if (e.armorBreakthroughMult) res.armorBreakthroughMult += e.armorBreakthroughMult;
    if (e.armorSpeedMult) res.armorSpeedMult += e.armorSpeedMult;
    if (e.factoryOutputMult) res.factoryOutputMult += e.factoryOutputMult;
    if (e.constructionSpeedMult) res.constructionSpeedMult += e.constructionSpeedMult;
    if (e.maxOrgBonus) res.maxOrgBonus += e.maxOrgBonus;
    if (e.armyAttackBonus) res.armyAttackBonus += e.armyAttackBonus;
    if (e.armyDefenseBonus) res.armyDefenseBonus += e.armyDefenseBonus;
  }

  return res;
}
