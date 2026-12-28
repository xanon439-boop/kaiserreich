import { formatClockDate, pushLog } from './combat';
import { DirtyFlags } from './types';
import type { GameWorldState, PendingEvent } from './types';

export interface EventActionCallbacks {
  declareWar: (attackerTag: string, defenderTag: string) => boolean;
  annexCountry: (winnerTag: string, victimTag: string) => void;
}

/**
 * Pure Kaiserreich (1936 Europe) Historical & Dynamic Event Chain Evaluator.
 * Triggers authentic KR crises (Black Monday, Second Weltkrieg Alsace Crisis,
 * Savinkov Eastern Ultimatum, Wartime Emergency Mobilization) and pauses cleanly.
 */
export function evaluateDailyEvents(world: GameWorldState): number {
  if (world.pendingEvent || world.peaceConference) return DirtyFlags.NONE;

  const player = world.countries[world.playerTag];
  if (!player || player.capitulated) return DirtyFlags.NONE;

  const hasTriggered = (id: string) => world.triggeredEventIds.includes(id);

  // 1. BLACK MONDAY (February 3, 1936 — Iconic Kaiserreich opening shock!)
  if (!hasTriggered('evt_kr_black_monday') && world.clock.totalHours >= 33 * 24) {
    const isReichspakt = player.faction === 'reichspakt';
    return triggerEvent(world, {
      id: 'evt_kr_black_monday',
      title: '黑色星期一：柏林证券交易所崩盘！',
      body: isReichspakt
        ? '1936 年初春，柏林股市在恐慌中彻底崩盘，迅速席卷整个帝国公约经济圈！内阁必须立刻决定采取强硬财政注资保军工，还是暂缓扩军稳定政治。'
        : '柏林证券交易所爆发史无前例的“黑色星期一”股灾，德意志帝国主导的旧世界秩序剧烈动摇！这正是我们加快重整军备、改变欧洲格局的千载良机。',
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: isReichspakt
        ? [
            {
              id: 'bm_emergency_bailout',
              label: '帝国央行紧急救市，保住军工与要塞建设',
              hint: '政治点数 -35 · 切换「早期动员」· 陆军经验 +12',
              effect: { politicalPower: -35, economyLaw: 'early_mob', armyXp: 12, worldTension: 6 },
            },
            {
              id: 'bm_austerity',
              label: '紧缩财政，积蓄政治与兵员筹码',
              hint: '政治点数 +55 · 可用人力 +10 万',
              effect: { politicalPower: 55, manpower: 100_000, worldTension: 6 },
            },
          ]
        : [
            {
              id: 'bm_seize_moment',
              label: '趁德国虚弱，扩编空军与装甲集群！',
              hint: '战斗机 +50 · 陆军经验 +18 · 紧张度 +6%',
              effect: { addFighters: 50, armyXp: 18, worldTension: 6 },
            },
            {
              id: 'bm_mobilize_industry',
              label: '全面转向早期战争动员',
              hint: '切换「早期动员」· 政治点数 +40',
              effect: { economyLaw: 'early_mob', politicalPower: 40, worldTension: 6 },
            },
          ],
    });
  }

  // 2. Wartime Emergency Mobilization (fires first time player enters war)
  if (
    !hasTriggered('evt_kr_war_mobilization') &&
    player.atWarWith.length > 0 &&
    (player.economyLaw === 'civilian' || player.economyLaw === 'early_mob')
  ) {
    return triggerEvent(world, {
      id: 'evt_kr_war_mobilization',
      title: '第二次世界大战爆发：紧急战时动员令',
      body: `随着 ${player.name} 正式踏入全面战火，总参谋部请求立刻切入战时经济体制，全面提升前线弹药、坦克与战机供给。`,
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'war_econ_now',
          label: '颁布战时经济并紧急补充前线战机',
          hint: '立即切换「战时经济」· 陆军经验 +15 · 战斗机 +30 · 政治点数 -25',
          effect: { economyLaw: 'war_economy', armyXp: 15, addFighters: 30, politicalPower: -25 },
        },
        {
          id: 'preserve_pp',
          label: '优先扩充预备役兵员与政治储备',
          hint: '可用人力 +15 万 · 政治点数 +45 · 陆军经验 +8',
          effect: { manpower: 150_000, politicalPower: 45, armyXp: 8 },
        },
      ],
    });
  }

  // 3. Alsace-Lorraine / Second Weltkrieg Western Flashpoint (day 75+)
  if (
    !hasTriggered('evt_kr_alsace_ultimatum') &&
    world.clock.totalHours >= 75 * 24 &&
    (player.tag === 'GER' || player.tag === 'COF') &&
    world.countries.GER &&
    world.countries.COF &&
    !world.countries.GER.capitulated &&
    !world.countries.COF.capitulated &&
    !player.atWarWith.includes(player.tag === 'GER' ? 'COF' : 'GER')
  ) {
    const rival = player.tag === 'GER' ? 'COF' : 'GER';
    const rivalName = world.countries[rival].name;
    return triggerEvent(world, {
      id: 'evt_kr_alsace_ultimatum',
      title: '阿尔萨斯-洛林危机：莱茵河战云密布',
      body:
        player.tag === 'COF'
          ? '巴黎总工会与红军前线部队已在香槟完成集结。公社高呼收复阿尔萨斯-洛林，是否现在向德意志帝国发出决战最后通牒？'
          : '法兰西公社武装纵队在阿尔萨斯边界频频挑衅，巴黎公开宣称不承认 1919 年和约。帝国统帅部请求皇帝做出最终决断！',
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'weltkrieg_now',
          label: `立即向 ${rivalName} 宣战，引爆第二次世界大战！`,
          hint: `与 ${rivalName} 及其全阵营开战 · 紧张度 +20% · 陆军经验 +20`,
          effect: { declareWarAgainst: rival, worldTension: 20, armyXp: 20 },
        },
        {
          id: 'weltkrieg_fortify',
          label: '暂缓决战，抢修边境要塞与空军基地',
          hint: '边境要塞 +1 级 · 政治点数 +60 · 紧张度 +8%',
          effect: {
            addFortStateId: player.tag === 'GER' ? 'ger_alsace' : 'cof_burgundy',
            addFortLevels: 1,
            politicalPower: 60,
            worldTension: 8,
          },
        },
      ],
    });
  }

  // 4. Savinkov Eastern Ultimatum for Russia / Ukraine / Germany (day 95+)
  if (
    !hasTriggered('evt_kr_eastern_crisis') &&
    world.clock.totalHours >= 95 * 24 &&
    (player.tag === 'RUS' || player.tag === 'UKR') &&
    world.countries.RUS &&
    world.countries.UKR &&
    !world.countries.RUS.capitulated &&
    !world.countries.UKR.capitulated &&
    !world.countries.RUS.atWarWith.includes('UKR')
  ) {
    return triggerEvent(world, {
      id: 'evt_kr_eastern_crisis',
      title: '东欧危机：莫斯科撕毁布列斯特条约',
      body: '鲍里斯·萨文科夫领导的俄罗斯国大军云集斯摩棱斯克与察里津，公开要求收回乌克兰与白鲁塞尼亚。东欧铁壁面临严峻考验！',
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'east_war_now',
          label: player.tag === 'RUS' ? '挥师西进！立刻向乌克兰与帝国公约开战' : '绝不屈服！迎战俄罗斯国进攻',
          hint: '爆发东欧全面战争 · 紧张度 +18% · 陆军经验 +18',
          effect: {
            declareWarAgainst: player.tag === 'RUS' ? 'UKR' : 'RUS',
            worldTension: 18,
            armyXp: 18,
          },
        },
        {
          id: 'east_prepare',
          label: '先扩充预备军与防线火力',
          hint: '人力 +18 万 · 政治点数 +50',
          effect: { manpower: 180_000, politicalPower: 50, worldTension: 8 },
        },
      ],
    });
  }

  return DirtyFlags.NONE;
}

function triggerEvent(world: GameWorldState, evt: PendingEvent): number {
  world.triggeredEventIds.push(evt.id);
  world.pendingEvent = evt;
  world.clock.paused = true;
  pushLog(world, 'system', `凯撒急电：「${evt.title}」等待决断。`);
  return DirtyFlags.EVENT | DirtyFlags.CLOCK | DirtyFlags.LOGS;
}

export function resolvePendingEventChoice(
  world: GameWorldState,
  choiceId: string,
  callbacks: EventActionCallbacks,
): number {
  const evt = world.pendingEvent;
  if (!evt) return DirtyFlags.NONE;
  const choice = evt.choices.find((c) => c.id === choiceId);
  if (!choice) return DirtyFlags.NONE;

  const country = world.countries[evt.countryTag];
  const eff = choice.effect;
  let dirty: number = DirtyFlags.EVENT | DirtyFlags.COUNTRY | DirtyFlags.LOGS;

  if (country) {
    if (eff.politicalPower) {
      country.politicalPower = Math.max(
        0,
        Math.round((country.politicalPower + eff.politicalPower) * 10) / 10,
      );
    }
    if (eff.manpower) country.manpower += eff.manpower;
    if (eff.armyXp) {
      country.armyXp = Math.min(500, Math.round((country.armyXp + eff.armyXp) * 10) / 10);
    }
    if (eff.addFighters) {
      country.stockpile.fighter += eff.addFighters;
      dirty |= DirtyFlags.PRODUCTION | DirtyFlags.AIR_NAVY;
    }
    if (eff.addNavalPower) {
      country.navalPower += eff.addNavalPower;
      dirty |= DirtyFlags.AIR_NAVY;
    }
    if (eff.economyLaw) country.economyLaw = eff.economyLaw;
    if (eff.conscriptionLaw) country.conscriptionLaw = eff.conscriptionLaw;
    if (eff.worldTension) {
      world.worldTension = Math.min(100, Math.max(0, world.worldTension + eff.worldTension));
    }
    if (eff.addFortStateId && eff.addFortLevels && world.states[eff.addFortStateId]) {
      const st = world.states[eff.addFortStateId];
      st.fortLevel = Math.min(5, st.fortLevel + eff.addFortLevels);
      dirty |= DirtyFlags.MAP;
    }
    if (eff.annexOwner) {
      callbacks.annexCountry(country.tag, eff.annexOwner);
      dirty |= DirtyFlags.MAP | DirtyFlags.UNITS | DirtyFlags.DIPLOMACY;
    }
    if (eff.declareWarAgainst) {
      callbacks.declareWar(country.tag, eff.declareWarAgainst);
      dirty |= DirtyFlags.DIPLOMACY;
    }
    pushLog(world, 'system', `事件决断「${evt.title}」→ 选择：${choice.label}`);
  }

  world.pendingEvent = null;
  return dirty;
}
