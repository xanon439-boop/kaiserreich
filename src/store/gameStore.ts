import { create } from 'zustand';
import rawManifest from '../data/asset_manifest.json';
import rawEuropeMap from '../data/map_europe_1936.json';
import { DirtyFlags, GameEngine } from '../engine';
import type {
  AssetManifest,
  DivisionArchetype,
  EquipmentType,
  GameSpeed,
  MapMode,
  ScenarioMapData,
} from '../engine';
import { AssetLoader } from '../renderer/AssetLoader';

export const EUROPE_1936_SCENARIO = rawEuropeMap as unknown as ScenarioMapData;
export const ASSET_MANIFEST = rawManifest as unknown as AssetManifest;

export const AUTOSAVE_STORAGE_KEY = 'hoi4_mobile_mvp_quicksave_v1';

// Engine and AssetLoader live outside Zustand reactive diffing so the 60fps Canvas
// reads simulation state directly with zero React overhead.
export const gameEngine = new GameEngine(EUROPE_1936_SCENARIO, 'GER');
export const assetLoader = new AssetLoader(ASSET_MANIFEST);

export type ActiveModal = 'none' | 'focus' | 'production' | 'diplomacy' | 'save' | 'assets' | 'logs';

export interface GameUiStore {
  screen: 'select' | 'playing';
  mapMode: MapMode;
  selectedStateId: string | null;
  selectedDivisionIds: string[];
  selectedBattleId: string | null;
  commandMoveArmed: boolean;
  activeModal: ActiveModal;
  toast: { id: number; text: string } | null;

  // Fine-grained dirty-flag revision counters: UI components subscribe ONLY to the
  // slice they display, preventing unnecessary React renders during simulation ticks.
  clockRev: number;
  mapRev: number;
  unitsRev: number;
  countryRev: number;
  combatRev: number;
  focusRev: number;
  productionRev: number;
  diplomacyRev: number;
  logsRev: number;

  // Navigation & Selection
  startNewCampaign: (playerTag: string) => void;
  returnToMenu: () => void;
  setMapMode: (mode: MapMode) => void;
  setActiveModal: (modal: ActiveModal) => void;
  selectState: (stateId: string | null) => void;
  selectDivisions: (divisionIds: string[], armMove?: boolean) => void;
  selectBattle: (battleId: string | null) => void;
  setCommandMoveArmed: (armed: boolean) => void;
  clearSelection: () => void;
  showToast: (text: string) => void;

  // Engine Action Wrappers
  togglePaused: () => void;
  setPaused: (paused: boolean) => void;
  setSpeed: (speed: GameSpeed) => void;
  issueMoveOrder: (targetStateId: string) => boolean;
  haltSelectedDivisions: () => void;
  startFocus: (focusId: string) => boolean;
  adjustProduction: (equipment: EquipmentType, delta: number) => boolean;
  trainDivision: (archetype: DivisionArchetype, deployStateId: string) => boolean;
  buildInState: (stateId: string, kind: 'civ' | 'mil' | 'infra') => boolean;
  declareWar: (targetTag: string) => boolean;
  quickSaveToBrowser: () => boolean;
  quickLoadFromBrowser: () => boolean;
  importSaveJson: (raw: string) => { ok: boolean; error?: string };
}

let toastSeq = 1;

export const useGameStore = create<GameUiStore>((set, get) => {
  // Bridge engine dirty flags -> granular Zustand slice counters
  gameEngine.subscribe((mask) => {
    set((prev) => {
      const next: Partial<GameUiStore> = {};
      if (mask & DirtyFlags.CLOCK) next.clockRev = prev.clockRev + 1;
      if (mask & DirtyFlags.MAP) next.mapRev = prev.mapRev + 1;
      if (mask & DirtyFlags.UNITS) {
        next.unitsRev = prev.unitsRev + 1;
        // Prune any disbanded divisions from selection
        const divs = gameEngine.getWorld().divisions;
        const alive = prev.selectedDivisionIds.filter((id) => Boolean(divs[id]));
        if (alive.length !== prev.selectedDivisionIds.length) {
          next.selectedDivisionIds = alive;
          if (alive.length === 0) next.commandMoveArmed = false;
        }
      }
      if (mask & DirtyFlags.COUNTRY) next.countryRev = prev.countryRev + 1;
      if (mask & DirtyFlags.COMBAT) {
        next.combatRev = prev.combatRev + 1;
        if (prev.selectedBattleId && !gameEngine.getWorld().battles[prev.selectedBattleId]) {
          next.selectedBattleId = null;
        }
      }
      if (mask & DirtyFlags.FOCUS) next.focusRev = prev.focusRev + 1;
      if (mask & DirtyFlags.PRODUCTION) next.productionRev = prev.productionRev + 1;
      if (mask & DirtyFlags.DIPLOMACY) next.diplomacyRev = prev.diplomacyRev + 1;
      if (mask & DirtyFlags.LOGS) next.logsRev = prev.logsRev + 1;
      return next;
    });
  });

  return {
    screen: 'select',
    mapMode: 'political',
    selectedStateId: null,
    selectedDivisionIds: [],
    selectedBattleId: null,
    commandMoveArmed: false,
    activeModal: 'none',
    toast: null,

    clockRev: 0,
    mapRev: 0,
    unitsRev: 0,
    countryRev: 0,
    combatRev: 0,
    focusRev: 0,
    productionRev: 0,
    diplomacyRev: 0,
    logsRev: 0,

    startNewCampaign: (playerTag) => {
      gameEngine.resetScenario(EUROPE_1936_SCENARIO, playerTag);
      const capitalId = gameEngine.getWorld().countries[playerTag]?.capitalStateId ?? null;
      set({
        screen: 'playing',
        selectedStateId: capitalId,
        selectedDivisionIds: [],
        selectedBattleId: null,
        commandMoveArmed: false,
        activeModal: 'none',
      });
    },

    returnToMenu: () => {
      gameEngine.setPaused(true);
      set({ screen: 'select', activeModal: 'none' });
    },

    setMapMode: (mode) => set({ mapMode: mode }),

    setActiveModal: (modal) => set({ activeModal: modal }),

    selectState: (stateId) =>
      set({
        selectedStateId: stateId,
        selectedBattleId: null,
      }),

    selectDivisions: (divisionIds, armMove = true) => {
      const world = gameEngine.getWorld();
      const playerOwned = divisionIds.filter((id) => world.divisions[id]?.owner === world.playerTag);
      const firstState = playerOwned.length > 0 ? world.divisions[playerOwned[0]].stateId : null;
      set({
        selectedDivisionIds: playerOwned,
        selectedStateId: firstState ?? get().selectedStateId,
        selectedBattleId: null,
        commandMoveArmed: playerOwned.length > 0 && armMove,
      });
    },

    selectBattle: (battleId) =>
      set({
        selectedBattleId: battleId,
        commandMoveArmed: false,
      }),

    setCommandMoveArmed: (armed) => set({ commandMoveArmed: armed }),

    clearSelection: () =>
      set({
        selectedStateId: null,
        selectedDivisionIds: [],
        selectedBattleId: null,
        commandMoveArmed: false,
      }),

    showToast: (text) => {
      const id = ++toastSeq;
      set({ toast: { id, text } });
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          if (get().toast?.id === id) {
            set({ toast: null });
          }
        }, 2600);
      }
    },

    togglePaused: () => gameEngine.togglePaused(),
    setPaused: (paused) => gameEngine.setPaused(paused),
    setSpeed: (speed) => gameEngine.setSpeed(speed),

    issueMoveOrder: (targetStateId) => {
      const { selectedDivisionIds, showToast } = get();
      if (selectedDivisionIds.length === 0) return false;
      const world = gameEngine.getWorld();
      const targetState = world.states[targetStateId];
      if (!targetState) return false;

      const ok = gameEngine.orderMoveDivisions(selectedDivisionIds, targetStateId);
      if (ok) {
        const isAttack = targetState.controller !== world.playerTag;
        showToast(
          isAttack
            ? `已命令 ${selectedDivisionIds.length} 个师进攻 ${targetState.name}`
            : `已命令 ${selectedDivisionIds.length} 个师调往 ${targetState.name}`,
        );
        set({ commandMoveArmed: false });
      } else {
        const controllerName = world.countries[targetState.controller]?.name ?? targetState.controller;
        showToast(
          targetState.controller !== world.playerTag
            ? `无法进入 ${targetState.name}：尚未与 ${controllerName} 处于战争状态`
            : `无法规划前往 ${targetState.name} 的行军路线`,
        );
      }
      return ok;
    },

    haltSelectedDivisions: () => {
      const { selectedDivisionIds, showToast } = get();
      if (selectedDivisionIds.length === 0) return;
      gameEngine.haltDivisions(selectedDivisionIds);
      set({ commandMoveArmed: false });
      showToast('已停止选中部队的当前指令');
    },

    startFocus: (focusId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.startFocus(tag, focusId);
      if (ok) get().showToast('已启动新国策');
      return ok;
    },

    adjustProduction: (equipment, delta) => {
      const tag = gameEngine.getWorld().playerTag;
      return gameEngine.adjustProductionLine(tag, equipment, delta);
    },

    trainDivision: (archetype, deployStateId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.queueDivisionTraining(tag, archetype, deployStateId);
      if (ok) get().showToast('已加入新师训练队列');
      else get().showToast('人力或库存装备不足，无法组建该编制');
      return ok;
    },

    buildInState: (stateId, kind) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.buildInState(tag, stateId, kind);
      if (ok) get().showToast('扩建项目已立即投入运作');
      else get().showToast('政治点数不足或已达上限');
      return ok;
    },

    declareWar: (targetTag) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.declareWar(tag, targetTag);
      if (ok) {
        const name = gameEngine.getWorld().countries[targetTag]?.name ?? targetTag;
        get().showToast(`已正式向 ${name} 宣战！`);
      }
      return ok;
    },

    quickSaveToBrowser: () => {
      try {
        const json = gameEngine.exportSaveJson();
        window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, json);
        get().showToast('已快速保存至本地浏览器存档');
        return true;
      } catch {
        get().showToast('保存失败：浏览器本地存储不可用');
        return false;
      }
    },

    quickLoadFromBrowser: () => {
      try {
        const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
        if (!raw) {
          get().showToast('尚未找到快速存档');
          return false;
        }
        gameEngine.importSaveJson(raw);
        set({
          screen: 'playing',
          selectedStateId: null,
          selectedDivisionIds: [],
          selectedBattleId: null,
          commandMoveArmed: false,
          activeModal: 'none',
        });
        get().showToast('已恢复快速存档');
        return true;
      } catch {
        get().showToast('读取存档失败：数据已损坏');
        return false;
      }
    },

    importSaveJson: (raw) => {
      try {
        gameEngine.importSaveJson(raw);
        set({
          screen: 'playing',
          selectedStateId: null,
          selectedDivisionIds: [],
          selectedBattleId: null,
          commandMoveArmed: false,
          activeModal: 'none',
        });
        get().showToast('JSON 存档导入成功');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
  };
});
