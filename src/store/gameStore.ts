import { create } from 'zustand';
import { soundEngine } from '../audio/SoundEngine';
import rawManifest from '../data/asset_manifest.json';
import rawEuropeMap from '../data/map_europe_1936.json';
import { DirtyFlags, GameEngine } from '../engine';
import type {
  AssetManifest,
  BattlePlanMode,
  ConscriptionLawId,
  ConstructionKind,
  DivisionArchetype,
  EconomyLawId,
  EquipmentType,
  GameSpeed,
  MapMode,
  PeaceDemandAction,
  ScenarioMapData,
  SeaZoneId,
  SupportCompanyId,
} from '../engine';
import { AssetLoader } from '../renderer/AssetLoader';

export const EUROPE_1936_SCENARIO = rawEuropeMap as unknown as ScenarioMapData;
export const ASSET_MANIFEST = rawManifest as unknown as AssetManifest;

export const AUTOSAVE_STORAGE_KEY = 'kr_mobile_quicksave_v3';

export const gameEngine = new GameEngine(EUROPE_1936_SCENARIO, 'GER');
export const assetLoader = new AssetLoader(ASSET_MANIFEST);

export type ActiveModal =
  | 'none'
  | 'focus'
  | 'tech'
  | 'production'
  | 'air_navy'
  | 'diplomacy'
  | 'army'
  | 'laws'
  | 'stats'
  | 'save'
  | 'assets'
  | 'logs';

export interface CameraFocusRequest {
  x: number;
  y: number;
  zoom?: number;
  seq: number;
}

export interface GameUiStore {
  screen: 'select' | 'playing';
  mapMode: MapMode;
  selectedStateId: string | null;
  selectedDivisionIds: string[];
  selectedBattleId: string | null;
  commandMoveArmed: boolean;
  spearheadDrawMode: boolean;
  audioMuted: boolean;
  activeModal: ActiveModal;
  toast: { id: number; text: string } | null;
  cameraFocusReq: CameraFocusRequest | null;

  // Fine-grained dirty-flag revision counters
  clockRev: number;
  mapRev: number;
  unitsRev: number;
  countryRev: number;
  combatRev: number;
  focusRev: number;
  techRev: number;
  productionRev: number;
  airNavyRev: number;
  diplomacyRev: number;
  logsRev: number;
  eventRev: number;
  peaceRev: number;
  statsRev: number;

  // Navigation & Selection
  startNewCampaign: (playerTag: string) => void;
  returnToMenu: () => void;
  setMapMode: (mode: MapMode) => void;
  setActiveModal: (modal: ActiveModal) => void;
  selectState: (stateId: string | null) => void;
  selectDivisions: (divisionIds: string[], armMove?: boolean) => void;
  toggleDivisionInSelection: (divisionId: string) => void;
  selectBattle: (battleId: string | null) => void;
  setCommandMoveArmed: (armed: boolean) => void;
  setSpearheadDrawMode: (active: boolean) => void;
  toggleAudioMuted: () => void;
  clearSelection: () => void;
  focusOnState: (stateId: string, zoom?: number) => void;
  showToast: (text: string) => void;

  // Engine Action Wrappers
  togglePaused: () => void;
  setPaused: (paused: boolean) => void;
  setSpeed: (speed: GameSpeed) => void;
  issueMoveOrder: (targetStateId: string) => boolean;
  commitSpearheadOrder: (drawnStateIds: string[]) => boolean;
  haltSelectedDivisions: () => void;
  assignBattlePlan: (enemyTag: string, divisionIds: string[], mode?: BattlePlanMode) => boolean;
  setBattlePlanMode: (enemyTag: string, mode: BattlePlanMode) => boolean;
  assignGeneralToPlan: (generalId: string, enemyTag: string | null) => boolean;
  deleteBattlePlan: (enemyTag: string) => void;
  startFocus: (focusId: string) => boolean;
  startResearch: (techId: string) => boolean;
  adjustProduction: (equipment: EquipmentType, delta: number) => boolean;
  queueConstruction: (stateId: string, kind: ConstructionKind) => boolean;
  cancelConstruction: (taskId: string) => boolean;
  trainDivision: (archetype: DivisionArchetype, deployStateId: string) => boolean;
  addTemplateSupport: (archetype: DivisionArchetype, companyId: SupportCompanyId) => boolean;
  deployAirWing: (stateId: string, fighters: number, cas: number) => boolean;
  relocateAirWing: (wingId: string, targetStateId: string) => boolean;
  disbandAirWing: (wingId: string) => boolean;
  setNavalPatrolZone: (zone: SeaZoneId | null) => boolean;
  expandNavy: () => boolean;
  setConscriptionLaw: (lawId: ConscriptionLawId) => boolean;
  setEconomyLaw: (lawId: EconomyLawId) => boolean;
  inviteToFaction: (targetTag: string) => boolean;
  declareWar: (targetTag: string) => boolean;
  chooseEventOption: (choiceId: string) => boolean;
  setPeaceDemand: (stateId: string, action: PeaceDemandAction) => boolean;
  setAllPeaceDemands: (action: PeaceDemandAction) => boolean;
  finalizePeaceConference: () => boolean;
  quickSaveToBrowser: () => boolean;
  quickLoadFromBrowser: () => boolean;
  importSaveJson: (raw: string) => { ok: boolean; error?: string };
}

let toastSeq = 1;
let focusSeq = 1;

export const useGameStore = create<GameUiStore>((set, get) => {
  gameEngine.subscribe((mask) => {
    const world = gameEngine.getWorld();

    if ((mask & DirtyFlags.EVENT) && world.pendingEvent) {
      soundEngine.playEvent();
    }
    if ((mask & DirtyFlags.PEACE) && world.peaceConference) {
      soundEngine.playComplete();
    }

    set((prev) => {
      const next: Partial<GameUiStore> = {};
      if (mask & DirtyFlags.CLOCK) next.clockRev = prev.clockRev + 1;
      if (mask & DirtyFlags.MAP) next.mapRev = prev.mapRev + 1;
      if (mask & DirtyFlags.UNITS) {
        next.unitsRev = prev.unitsRev + 1;
        const divs = world.divisions;
        const alive = prev.selectedDivisionIds.filter((id) => Boolean(divs[id]));
        if (alive.length !== prev.selectedDivisionIds.length) {
          next.selectedDivisionIds = alive;
          if (alive.length === 0) {
            next.commandMoveArmed = false;
            next.spearheadDrawMode = false;
          }
        }
      }
      if (mask & DirtyFlags.COUNTRY) next.countryRev = prev.countryRev + 1;
      if (mask & DirtyFlags.COMBAT) {
        next.combatRev = prev.combatRev + 1;
        if (prev.selectedBattleId && !world.battles[prev.selectedBattleId]) {
          next.selectedBattleId = null;
        }
      }
      if (mask & DirtyFlags.FOCUS) next.focusRev = prev.focusRev + 1;
      if (mask & DirtyFlags.TECH) next.techRev = prev.techRev + 1;
      if (mask & DirtyFlags.PRODUCTION) next.productionRev = prev.productionRev + 1;
      if (mask & DirtyFlags.AIR_NAVY) next.airNavyRev = prev.airNavyRev + 1;
      if (mask & DirtyFlags.DIPLOMACY) next.diplomacyRev = prev.diplomacyRev + 1;
      if (mask & DirtyFlags.LOGS) next.logsRev = prev.logsRev + 1;
      if (mask & DirtyFlags.EVENT) next.eventRev = prev.eventRev + 1;
      if (mask & DirtyFlags.PEACE) next.peaceRev = prev.peaceRev + 1;
      if (mask & DirtyFlags.STATS) next.statsRev = prev.statsRev + 1;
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
    spearheadDrawMode: false,
    audioMuted: soundEngine.isMuted(),
    activeModal: 'none',
    toast: null,
    cameraFocusReq: null,

    clockRev: 0,
    mapRev: 0,
    unitsRev: 0,
    countryRev: 0,
    combatRev: 0,
    focusRev: 0,
    techRev: 0,
    productionRev: 0,
    airNavyRev: 0,
    diplomacyRev: 0,
    logsRev: 0,
    eventRev: 0,
    peaceRev: 0,
    statsRev: 0,

    startNewCampaign: (playerTag) => {
      soundEngine.playOrder();
      gameEngine.resetScenario(EUROPE_1936_SCENARIO, playerTag);
      const capitalId = gameEngine.getWorld().countries[playerTag]?.capitalStateId ?? null;
      set({
        screen: 'playing',
        selectedStateId: capitalId,
        selectedDivisionIds: [],
        selectedBattleId: null,
        commandMoveArmed: false,
        spearheadDrawMode: false,
        activeModal: 'none',
      });
    },

    returnToMenu: () => {
      gameEngine.setPaused(true);
      set({ screen: 'select', activeModal: 'none', spearheadDrawMode: false });
    },

    setMapMode: (mode) => {
      soundEngine.playClick();
      set({ mapMode: mode });
    },

    setActiveModal: (modal) => {
      soundEngine.playClick();
      set({ activeModal: modal, spearheadDrawMode: false });
    },

    selectState: (stateId) =>
      set({
        selectedStateId: stateId,
        selectedBattleId: null,
      }),

    selectDivisions: (divisionIds, armMove = true) => {
      const world = gameEngine.getWorld();
      const playerOwned = divisionIds.filter((id) => world.divisions[id]?.owner === world.playerTag);
      const firstState = playerOwned.length > 0 ? world.divisions[playerOwned[0]].stateId : null;
      if (playerOwned.length > 0) soundEngine.playClick();
      set({
        selectedDivisionIds: playerOwned,
        selectedStateId: firstState ?? get().selectedStateId,
        selectedBattleId: null,
        commandMoveArmed: playerOwned.length > 0 && armMove,
        spearheadDrawMode: false,
      });
    },

    toggleDivisionInSelection: (divisionId) => {
      const prev = get().selectedDivisionIds;
      const exists = prev.includes(divisionId);
      const next = exists ? prev.filter((id) => id !== divisionId) : [...prev, divisionId];
      set({
        selectedDivisionIds: next,
        commandMoveArmed: next.length > 0,
        spearheadDrawMode: next.length === 0 ? false : get().spearheadDrawMode,
      });
    },

    selectBattle: (battleId) => {
      if (battleId) soundEngine.playClick();
      set({
        selectedBattleId: battleId,
        commandMoveArmed: false,
        spearheadDrawMode: false,
      });
    },

    setCommandMoveArmed: (armed) =>
      set({
        commandMoveArmed: armed,
        spearheadDrawMode: armed ? false : get().spearheadDrawMode,
      }),

    setSpearheadDrawMode: (active) => {
      if (active && get().selectedDivisionIds.length === 0) {
        get().showToast('请先点击我方兵牌选中要突击的师团');
        return;
      }
      soundEngine.playClick();
      set({
        spearheadDrawMode: active,
        commandMoveArmed: false,
      });
    },

    toggleAudioMuted: () => {
      const muted = soundEngine.toggleMuted();
      set({ audioMuted: muted });
      if (!muted) soundEngine.playClick();
      get().showToast(muted ? '已静音战术音效' : '已开启战术音效');
    },

    clearSelection: () =>
      set({
        selectedStateId: null,
        selectedDivisionIds: [],
        selectedBattleId: null,
        commandMoveArmed: false,
        spearheadDrawMode: false,
      }),

    focusOnState: (stateId, zoom) => {
      const st = gameEngine.getWorld().states[stateId];
      if (!st) return;
      set({
        cameraFocusReq: {
          x: st.center[0],
          y: st.center[1],
          zoom,
          seq: ++focusSeq,
        },
      });
    },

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

    togglePaused: () => {
      soundEngine.playClick();
      gameEngine.togglePaused();
    },
    setPaused: (paused) => gameEngine.setPaused(paused),
    setSpeed: (speed) => {
      soundEngine.playClick();
      gameEngine.setSpeed(speed);
    },

    issueMoveOrder: (targetStateId) => {
      const { selectedDivisionIds, showToast } = get();
      if (selectedDivisionIds.length === 0) return false;
      const world = gameEngine.getWorld();
      const targetState = world.states[targetStateId];
      if (!targetState) return false;

      const ok = gameEngine.orderMoveDivisions(selectedDivisionIds, targetStateId);
      if (ok) {
        soundEngine.playOrder();
        const isAttack = targetState.controller !== world.playerTag;
        showToast(
          isAttack
            ? `已命令 ${selectedDivisionIds.length} 个师进攻 ${targetState.name}`
            : `已命令 ${selectedDivisionIds.length} 个师调往 ${targetState.name}`,
        );
        set({ commandMoveArmed: false });
      } else {
        const controllerName =
          world.countries[targetState.controller]?.name ?? targetState.controller;
        showToast(
          targetState.controller !== world.playerTag
            ? `无法进入 ${targetState.name}：尚未与 ${controllerName} 处于战争状态`
            : `无法规划前往 ${targetState.name} 的行军路线`,
        );
      }
      return ok;
    },

    commitSpearheadOrder: (drawnStateIds) => {
      const { selectedDivisionIds, showToast } = get();
      set({ spearheadDrawMode: false });
      if (selectedDivisionIds.length === 0 || drawnStateIds.length < 2) return false;

      const ok = gameEngine.orderSpearheadPath(selectedDivisionIds, drawnStateIds);
      if (ok) {
        soundEngine.playOrder();
        const world = gameEngine.getWorld();
        const targetName =
          world.states[drawnStateIds[drawnStateIds.length - 1]]?.name ??
          drawnStateIds[drawnStateIds.length - 1];
        showToast(
          `突击矛头已下达：${selectedDivisionIds.length} 师经 ${drawnStateIds.length} 州直插 ${targetName}！`,
        );
      } else {
        showToast('突击路线不可通行（请确认沿线归属我方、盟友或交战敌国）');
      }
      return ok;
    },

    haltSelectedDivisions: () => {
      const { selectedDivisionIds, showToast } = get();
      if (selectedDivisionIds.length === 0) return;
      gameEngine.haltDivisions(selectedDivisionIds);
      set({ commandMoveArmed: false, spearheadDrawMode: false });
      showToast('已停止选中部队的当前指令');
    },

    assignBattlePlan: (enemyTag, divisionIds, mode = 'defend') => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.createOrUpdateBattlePlan(tag, enemyTag, divisionIds, mode);
      const enemyName = gameEngine.getWorld().countries[enemyTag]?.name ?? enemyTag;
      if (ok) {
        soundEngine.playOrder();
        get().showToast(
          mode === 'execute'
            ? `已对 ${enemyName} 战线部署 ${divisionIds.length} 师并启动总攻！`
            : `已将 ${divisionIds.length} 师分配至 ${enemyName} 前线自动填线`,
        );
      } else {
        get().showToast(`无法建立对 ${enemyName} 的陆地前线（请确认接壤且有可用师团）`);
      }
      return ok;
    },

    setBattlePlanMode: (enemyTag, mode) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.setBattlePlanMode(tag, enemyTag, mode);
      if (ok) {
        soundEngine.playOrder();
        get().showToast(mode === 'execute' ? '作战计划：全线发起进攻！' : '作战计划：转入前线固守');
      }
      return ok;
    },

    assignGeneralToPlan: (generalId, enemyTag) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.assignGeneralToPlan(tag, generalId, enemyTag);
      if (ok) {
        soundEngine.playClick();
        get().showToast(enemyTag ? '已任命将领统帅该战区作战计划' : '已解除该将领的战线职务');
      }
      return ok;
    },

    deleteBattlePlan: (enemyTag) => {
      const tag = gameEngine.getWorld().playerTag;
      gameEngine.deleteBattlePlan(tag, enemyTag);
      get().showToast('已解散该方向作战计划');
    },

    startFocus: (focusId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.startFocus(tag, focusId);
      if (ok) {
        soundEngine.playClick();
        get().showToast('已启动新国策');
      }
      return ok;
    },

    startResearch: (techId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.startResearch(tag, techId);
      if (ok) {
        soundEngine.playClick();
        get().showToast('已分配科研槽启动新科技研发');
      } else {
        get().showToast('科研槽已满、前置未完成或与已选学说互斥');
      }
      return ok;
    },

    adjustProduction: (equipment, delta) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.adjustProductionLine(tag, equipment, delta);
      if (ok) soundEngine.playClick();
      return ok;
    },

    queueConstruction: (stateId, kind) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.queueConstruction(tag, stateId, kind);
      if (ok) {
        soundEngine.playClick();
        get().showToast('已加入民用工厂建造队列（每日 00:00 施工）');
      } else {
        get().showToast('该州该建筑已达等级上限');
      }
      return ok;
    },

    cancelConstruction: (taskId) => {
      const tag = gameEngine.getWorld().playerTag;
      return gameEngine.cancelConstruction(tag, taskId);
    },

    trainDivision: (archetype, deployStateId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.queueDivisionTraining(tag, archetype, deployStateId);
      if (ok) {
        soundEngine.playClick();
        get().showToast('已加入新师整编队列');
      } else {
        get().showToast('人力或库存装备不足，无法组建该编制');
      }
      return ok;
    },

    addTemplateSupport: (archetype, companyId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.addTemplateSupport(tag, archetype, companyId);
      if (ok) {
        soundEngine.playComplete();
        get().showToast('已成功为编制加装支援连！');
      } else {
        get().showToast('陆军经验不足或已加装此支援连');
      }
      return ok;
    },

    deployAirWing: (stateId, fighters, cas) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.deployAirWing(tag, stateId, fighters, cas);
      if (ok) {
        soundEngine.playOrder();
        const stName = gameEngine.getWorld().states[stateId]?.name ?? stateId;
        get().showToast(`航空联队已进驻 ${stName}（覆盖本州及相邻前线）`);
      } else {
        get().showToast('库存战机不足或目标州不受我方控制');
      }
      return ok;
    },

    relocateAirWing: (wingId, targetStateId) => {
      const ok = gameEngine.relocateAirWing(wingId, targetStateId);
      if (ok) {
        soundEngine.playOrder();
        const stName = gameEngine.getWorld().states[targetStateId]?.name ?? targetStateId;
        get().showToast(`航空联队已转场至 ${stName}`);
      }
      return ok;
    },

    disbandAirWing: (wingId) => {
      const ok = gameEngine.disbandAirWing(wingId);
      if (ok) get().showToast('航空联队已解散，战机退回后备库存');
      return ok;
    },

    setNavalPatrolZone: (zone) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.setNavalPatrolZone(tag, zone);
      if (ok) {
        soundEngine.playOrder();
        get().showToast(zone ? '舰队已出港执行海域制海权巡航' : '舰队已返港待命');
      }
      return ok;
    },

    expandNavy: () => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.expandNavy(tag);
      if (ok) {
        soundEngine.playComplete();
        get().showToast('新主力舰编队服役：舰队战力 +22！');
      } else {
        get().showToast('政治点数不足（需 45 PP）');
      }
      return ok;
    },

    setConscriptionLaw: (lawId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.setConscriptionLaw(tag, lawId);
      if (ok) {
        soundEngine.playClick();
        get().showToast('已颁布新征兵法案');
      } else {
        get().showToast('政治点数不足');
      }
      return ok;
    },

    setEconomyLaw: (lawId) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.setEconomyLaw(tag, lawId);
      if (ok) {
        soundEngine.playClick();
        get().showToast('已切换新经济法案');
      } else {
        get().showToast('政治点数不足或尚未满足紧张度/战时条件');
      }
      return ok;
    },

    inviteToFaction: (targetTag) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.inviteToFaction(tag, targetTag);
      const name = gameEngine.getWorld().countries[targetTag]?.name ?? targetTag;
      if (ok) {
        soundEngine.playComplete();
        get().showToast(`${name} 已加入我方阵营！`);
      } else {
        get().showToast(`邀请 ${name} 失败（需 50 PP 且意识形态相近）`);
      }
      return ok;
    },

    declareWar: (targetTag) => {
      const tag = gameEngine.getWorld().playerTag;
      const ok = gameEngine.declareWar(tag, targetTag);
      if (ok) {
        soundEngine.playWarHorn();
        const name = gameEngine.getWorld().countries[targetTag]?.name ?? targetTag;
        get().showToast(`已正式向 ${name} 宣战！`);
      }
      return ok;
    },

    chooseEventOption: (choiceId) => {
      soundEngine.playClick();
      return gameEngine.chooseEventOption(choiceId);
    },

    setPeaceDemand: (stateId, action) => {
      soundEngine.playClick();
      return gameEngine.setPeaceDemand(stateId, action);
    },

    setAllPeaceDemands: (action) => {
      soundEngine.playClick();
      return gameEngine.setAllPeaceDemands(action);
    },

    finalizePeaceConference: () => {
      const ok = gameEngine.finalizePeaceConference();
      if (ok) {
        soundEngine.playComplete();
        get().showToast('和平条约已正式生效！');
      }
      return ok;
    },

    quickSaveToBrowser: () => {
      try {
        const json = gameEngine.exportSaveJson();
        window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, json);
        soundEngine.playClick();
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
        soundEngine.playClick();
        set({
          screen: 'playing',
          selectedStateId: null,
          selectedDivisionIds: [],
          selectedBattleId: null,
          commandMoveArmed: false,
          spearheadDrawMode: false,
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
        soundEngine.playClick();
        set({
          screen: 'playing',
          selectedStateId: null,
          selectedDivisionIds: [],
          selectedBattleId: null,
          commandMoveArmed: false,
          spearheadDrawMode: false,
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
