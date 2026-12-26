import type { GameWorldState, SaveGamePayload } from './types';

export const SAVE_SCHEMA_VERSION = 2;

export function serializeGameState(world: GameWorldState): string {
  const payload: SaveGamePayload = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    world,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Deserialize v2 (and seamlessly migrate legacy v1) JSON save payloads with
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
  if (candidate.schemaVersion !== SAVE_SCHEMA_VERSION && candidate.schemaVersion !== 1) {
    throw new Error(
      `不支持的存档版本：期望 v1/v${SAVE_SCHEMA_VERSION}，收到 v${String(candidate.schemaVersion)}。`,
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

  // Migrate any v1 defaults cleanly
  cloned.schemaVersion = SAVE_SCHEMA_VERSION;
  cloned.borders ??= [];
  cloned.pendingEvent ??= null;
  cloned.triggeredEventIds ??= [];

  for (const st of Object.values(cloned.states)) {
    st.fortLevel ??= 0;
  }
  for (const c of Object.values(cloned.countries)) {
    c.faction ??= null;
    c.conscriptionLaw ??= 'limited';
    c.economyLaw ??= 'early_mob';
    c.armyXp ??= 10;
    c.templateUpgrades ??= { infantry: [], armor: [], motorized: [], mountain: [] };
    c.constructionQueue ??= [];
    c.battlePlans ??= [];
  }
  for (const b of Object.values(cloned.battles)) {
    b.originStateIds ??= [b.originStateId];
    b.flankingBonusPct ??= 0;
    b.fortPenaltyPct ??= 0;
  }

  return cloned;
}
