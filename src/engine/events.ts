import { formatClockDate, pushLog } from './combat';
import { DirtyFlags } from './types';
import type { GameWorldState, PendingEvent } from './types';

export interface EventActionCallbacks {
  declareWar: (attackerTag: string, defenderTag: string) => boolean;
  annexCountry: (winnerTag: string, victimTag: string) => void;
}

/**
 * Daily 00:00 historical & strategic event evaluator for the player country.
 * Triggers meaningful HOI4-style decisions and pauses the clock so the player
 * can weigh trade-offs cleanly on mobile.
 */
export function evaluateDailyEvents(world: GameWorldState): number {
  if (world.pendingEvent) return DirtyFlags.NONE;

  const player = world.countries[world.playerTag];
  if (!player || player.capitulated) return DirtyFlags.NONE;

  const hasTriggered = (id: string) => world.triggeredEventIds.includes(id);

  // 1. Emergency War Mobilization (fires first time player enters war while still on civilian/early_mob)
  if (
    !hasTriggered('evt_war_mobilization') &&
    player.atWarWith.length > 0 &&
    (player.economyLaw === 'civilian' || player.economyLaw === 'early_mob')
  ) {
    return triggerEvent(world, {
      id: 'evt_war_mobilization',
      title: '全面战争爆发：紧急经济动员令',
      body: `随着 ${player.name} 正式卷入欧洲战火，总参谋部请求立刻颁布紧急战时经济法案，将民用工厂全面转向军工与防务建造。`,
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'war_econ_now',
          label: '颁布战时经济与陆军参谋扩编',
          hint: '立即切换至「战时经济」· 陆军经验 +15 · 政治点数 -25',
          effect: { economyLaw: 'war_economy', armyXp: 15, politicalPower: -25 },
        },
        {
          id: 'preserve_pp',
          label: '稳妥动员，保留政治筹码',
          hint: '政治点数 +45 · 陆军经验 +8',
          effect: { politicalPower: 45, armyXp: 8 },
        },
      ],
    });
  }

  // 2. German Rhineland & Western Tension Event (fires for France / UK when Germany finishes Rhineland)
  if (
    !hasTriggered('evt_rhineland_response') &&
    (player.tag === 'FRA' || player.tag === 'ENG') &&
    world.countries.GER?.completedFocuses.includes('ger_rhineland') &&
    !player.atWarWith.includes('GER')
  ) {
    return triggerEvent(world, {
      id: 'evt_rhineland_response',
      title: '莱茵兰危机：德军进驻非军事区',
      body: '德意志国防军已公然开进莱茵兰非军事区，撕毁了《洛迦诺公约》。内阁正就立即武力干预还是加紧重整军备展开激烈争论。',
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'protest_rearm',
          label: '外交抗议并加速重整军备',
          hint: '切换至「早期动员」· 政治点数 +50 · 陆军经验 +10',
          effect: { economyLaw: 'early_mob', politicalPower: 50, armyXp: 10 },
        },
        {
          id: 'intervene_now',
          label: '绝不姑息！立刻对德国宣战',
          hint: '立即向德意志国宣战（同盟国联手出击）· 紧张度 +10%',
          effect: { declareWarAgainst: 'GER', worldTension: 10, armyXp: 15 },
        },
      ],
    });
  }

  // 3. Sudetenland / Munich Crisis (fires for Germany after Anschluss if Czechoslovakia exists)
  if (
    !hasTriggered('evt_munich_crisis') &&
    player.tag === 'GER' &&
    player.completedFocuses.includes('ger_anschluss') &&
    world.countries.CZE &&
    !world.countries.CZE.capitulated &&
    !player.atWarWith.includes('CZE')
  ) {
    return triggerEvent(world, {
      id: 'evt_munich_crisis',
      title: '慕尼黑会议：苏台德与捷克斯洛伐克危机',
      body: '在完成德奥合并后，波希米亚已陷入三面包围。我们可以借外交施压迫使布拉格屈服，或暂缓脚步以防过早激怒英法同盟。',
      countryTag: 'GER',
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'demand_czech',
          label: '强硬吞并捷克斯洛伐克工业区',
          hint: '直接并入捷克斯洛伐克全境与军工厂 · 紧张度 +15%',
          effect: { annexOwner: 'CZE', worldTension: 15, armyXp: 12 },
        },
        {
          id: 'cautious_buildup',
          label: '暂缓外交冒进，强化齐格菲要塞',
          hint: '莱茵兰陆地要塞 +2 级 · 政治点数 +60',
          effect: { addFortStateId: 'ger_rhineland', addFortLevels: 2, politicalPower: 60 },
        },
      ],
    });
  }

  // 4. General European Rearmament Milestone (day 30+)
  if (!hasTriggered('evt_1936_staff_reforms') && world.clock.totalHours >= 30 * 24) {
    return triggerEvent(world, {
      id: 'evt_1936_staff_reforms',
      title: '1936 年总参谋部演习总结',
      body: '春季大规模军事演习已经结束。参谋部建议把演习经验用于优先升级步兵/装甲编制支援连，或投入预备役兵员征召。',
      countryTag: player.tag,
      dateLabel: formatClockDate(world),
      choices: [
        {
          id: 'focus_doctrine',
          label: '总结战术条令，扩充支援连编制',
          hint: '陆军经验 +22（可立即在「生产与征兵」中升级编制支援连）',
          effect: { armyXp: 22, politicalPower: 25 },
        },
        {
          id: 'focus_reserves',
          label: '优先扩充预备役兵员库',
          hint: '可用人力 +12 万 · 陆军经验 +8',
          effect: { manpower: 120_000, armyXp: 8 },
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
  pushLog(world, 'system', `重大事件：「${evt.title}」等待决断。`);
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
      country.politicalPower = Math.max(0, Math.round((country.politicalPower + eff.politicalPower) * 10) / 10);
    }
    if (eff.manpower) country.manpower += eff.manpower;
    if (eff.armyXp) country.armyXp = Math.min(500, Math.round((country.armyXp + eff.armyXp) * 10) / 10);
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
