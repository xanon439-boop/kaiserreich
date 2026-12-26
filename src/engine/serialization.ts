import { createInitialGeneralsForCountry } from './generals';
import type { GameWorldState, SaveGamePayload } from './types';

export const SAVE_SCHEMA_VERSION = 3;

export function serializeGameState(world: GameWorldState): string {
  const payload: SaveGamePayload = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    world,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Deserialize v3 (and seamlessly migrate legacy v1/v2) JSON save payloads with
 * strict structural validation.
 */
export function deserializeGameState(rawJson: string): GameWorldState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`存档 JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('存档格式无效：根节点必须是对象。');
  }

  const candidate = parsed as Partial<SaveGamePayload>;
  if (
    candidate.schemaVersion !== SAVE_SCHEMA_VERSION &&
    candidate.schemaVersion !== 2 &&
    candidate.schemaVersion !== 1
  ) {
    throw new Error(
      `不支持的存档版本：期望 v1-v${SAVE_SCHEMA_VERSION}，收到 v${String(candidate.schemaVersion)}。`,
    );
  }

  const world = candidate.world;
  if (
    !world ||
    typeof world !== 'object' ||
    !world.clock ||
    !world.countries ||
    !world.states ||
    !world.divisions ||
    !world.battles ||
    typeof world.playerTag !== 'string'
  ) {
    throw new Error('存档内容缺少核心世界状态字段（clock/countries/states/divisions/battles）。');
  }

  if (!world.countries[world.playerTag]) {
    throw new Error(`存档玩家国家 ${world.playerTag} 不存在。`);
  }

  const cloned = JSON.parse(JSON.stringify(world)) as GameWorldState;

  cloned.schemaVersion = SAVE_SCHEMA_VERSION;
  cloned.borders ??= [];
  cloned.seaLinks ??= [];
  cloned.airWings ??= {};
  cloned.pendingEvent ??= null;
  cloned.peaceConference ??= null;
  cloned.triggeredEventIds ??= [];
  cloned.statHistory ??= [];

  for (const st of Object.values(cloned.states)) {
    st.fortLevel ??= 0;
    st.supplyParentId ??= null;
    st.isEncircled ??= false;
  }
  for (const c of Object.values(cloned.countries)) {
    c.faction ??= null;
    c.puppetOf ??= null;
    c.conscriptionLaw ??= 'limited';
    c.economyLaw ??= 'early_mob';
    c.armyXp ??= 15;
    c.navalPower ??= 20;
    c.navalPatrolZone ??= null;
    c.researchSlots ??= c.playable ? 3 : 2;
    c.completedTechs ??= [];
    c.activeResearch ??= [];
    c.generals ??= createInitialGeneralsForCountry(c.tag, c.name);
    c.templateUpgrades ??= { infantry: [], armor: [], motorized: [], mountain: [] };
    c.constructionQueue ??= [];
    c.battlePlans ??= [];
    c.stockpile.fighter ??= 40;
    c.stockpile.cas ??= 20;
    c.warStats ??= { casualties: 0, equipmentLost: 0, divisionsDestroyed: 0, statesCaptured: 0 };
    for (const p of c.battlePlans) {
      p.generalId ??= null;
    }
  }
  for (const b of Object.values(cloned.battles)) {
    b.originStateIds ??= [b.originStateId];
    b.flankingBonusPct ??= 0;
    b.fortPenaltyPct ??= 0;
    b.airBonusAttPct ??= 0;
    b.casDamagePerHour ??= 0;
    b.amphibiousPenaltyPct ??= 0;
    b.generalBonusAttPct ??= 0;
    b.generalBonusDefPct ??= 0;
  }

  return cloned;
}
