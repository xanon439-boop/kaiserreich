import type { General } from './types';

interface GeneralSeed {
  id: string;
  name: string;
  title: string;
  attack: number;
  defense: number;
  logistics: number;
}

const KR_GENERALS: Record<string, GeneralSeed[]> = {
  GER: [
    { id: 'gen_ger_guderian', name: '海因茨·古德里安', title: '装甲突击大师', attack: 5, defense: 3, logistics: 4 },
    { id: 'gen_ger_manstein', name: '埃里希·冯·曼施坦因', title: '总参谋部鬼才', attack: 5, defense: 4, logistics: 4 },
    { id: 'gen_ger_rommel', name: '埃尔温·隆美尔', title: '机动穿插名将', attack: 4, defense: 3, logistics: 5 },
  ],
  COF: [
    { id: 'gen_cof_makhno', name: '内斯托尔·马赫诺', title: '黑军机动统帅', attack: 5, defense: 3, logistics: 4 },
    { id: 'gen_cof_gamelin', name: '莫里斯·甘末林', title: '公社陆军总司令', attack: 3, defense: 5, logistics: 4 },
    { id: 'gen_cof_delattre', name: '让·德拉特尔', title: '强攻步兵专家', attack: 4, defense: 4, logistics: 3 },
  ],
  UOB: [
    { id: 'gen_uob_hobart', name: '珀西·霍巴特', title: '皇家工团装甲师长', attack: 5, defense: 3, logistics: 4 },
    { id: 'gen_uob_lawrence', name: '托马斯·劳伦斯', title: '奇袭登陆指挥官', attack: 4, defense: 3, logistics: 5 },
    { id: 'gen_uob_montgomery', name: '伯纳德·蒙哥马利', title: '稳健防御统帅', attack: 3, defense: 5, logistics: 4 },
  ],
  RUS: [
    { id: 'gen_rus_wrangel', name: '彼得·弗兰格尔', title: '黑男爵元帅', attack: 5, defense: 4, logistics: 4 },
    { id: 'gen_rus_denikin', name: '安东·邓尼金', title: '俄罗斯白军元帅', attack: 4, defense: 4, logistics: 4 },
    { id: 'gen_rus_markov', name: '谢尔盖·马尔科夫', title: '突击集群指挥官', attack: 4, defense: 3, logistics: 3 },
  ],
  AUS: [
    { id: 'gen_aus_eugen', name: '欧根大公', title: '帝国陆军元帅', attack: 4, defense: 5, logistics: 4 },
    { id: 'gen_aus_boroevic', name: '斯韦托扎尔·博罗耶维奇', title: '山地防线之狮', attack: 3, defense: 5, logistics: 4 },
  ],
  SRI: [
    { id: 'gen_sri_garibaldi', name: '路易吉·隆哥', title: '赤卫突击统帅', attack: 4, defense: 3, logistics: 3 },
    { id: 'gen_sri_messe', name: '乔瓦尼·梅塞', title: '快速纵队名将', attack: 4, defense: 4, logistics: 4 },
  ],
  UKR: [
    { id: 'gen_ukr_omelianovych', name: '米哈伊洛·帕夫连科', title: '第聂伯防线统帅', attack: 3, defense: 4, logistics: 4 },
  ],
  POL: [
    { id: 'gen_pol_sikorski', name: '瓦迪斯瓦夫·西科尔斯基', title: '王国陆军总监', attack: 4, defense: 4, logistics: 3 },
  ],
  OTT: [
    { id: 'gen_ott_kemal', name: '穆斯塔法·凯末尔', title: '帝国铁血帕夏', attack: 5, defense: 5, logistics: 4 },
  ],
  SPR: [
    { id: 'gen_spr_franco', name: '弗朗西斯科·佛朗哥', title: '王国远征军统帅', attack: 4, defense: 4, logistics: 3 },
  ],
};

export function createInitialGeneralsForCountry(tag: string, countryName: string): General[] {
  const seeds = KR_GENERALS[tag];
  if (seeds && seeds.length > 0) {
    return seeds.map((s) => ({
      ...s,
      xp: 0,
      assignedPlanEnemyTag: null,
    }));
  }
  return [
    {
      id: `gen_${tag.toLowerCase()}_1`,
      name: `${countryName}参谋总长`,
      title: '前线指挥官',
      attack: 3,
      defense: 3,
      logistics: 3,
      xp: 0,
      assignedPlanEnemyTag: null,
    },
  ];
}
