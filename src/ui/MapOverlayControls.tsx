import {
  BarChart3,
  Crosshair,
  Globe2,
  Layers,
  Minus,
  Plane,
  Play,
  Plus,
  Save,
  ScrollText,
  Square,
  Swords,
  Truck,
  X,
} from 'lucide-react';
import type { MapMode } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';
import type { MapCanvasHandle } from './MapCanvas';

interface MapOverlayControlsProps {
  mapRef: React.RefObject<MapCanvasHandle | null>;
}

const MAP_MODES: Array<{ id: MapMode; label: string; icon: typeof Globe2 }> = [
  { id: 'political', label: '政治', icon: Globe2 },
  { id: 'terrain', label: '地形', icon: Layers },
  { id: 'supply', label: '补给', icon: Truck },
];

export function MapOverlayControls({ mapRef }: MapOverlayControlsProps) {
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.diplomacyRev);
  useGameStore((s) => s.unitsRev);

  const mapMode = useGameStore((s) => s.mapMode);
  const setMapMode = useGameStore((s) => s.setMapMode);
  const commandMoveArmed = useGameStore((s) => s.commandMoveArmed);
  const spearheadDrawMode = useGameStore((s) => s.spearheadDrawMode);
  const selectedDivisionIds = useGameStore((s) => s.selectedDivisionIds);
  const setCommandMoveArmed = useGameStore((s) => s.setCommandMoveArmed);
  const setSpearheadDrawMode = useGameStore((s) => s.setSpearheadDrawMode);
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const assignBattlePlan = useGameStore((s) => s.assignBattlePlan);
  const setBattlePlanMode = useGameStore((s) => s.setBattlePlanMode);
  const toast = useGameStore((s) => s.toast);

  const world = gameEngine.getWorld();
  const player = world.countries[world.playerTag];
  const activePlans = player?.battlePlans ?? [];
  const primaryWarEnemy = player?.atWarWith[0] ?? null;
  const primaryPlan = primaryWarEnemy
    ? activePlans.find((p) => p.enemyTag === primaryWarEnemy)
    : activePlans[0];

  const handleQuickFrontline = () => {
    if (!primaryWarEnemy) return;
    const allPlayerDivs = Object.values(world.divisions)
      .filter((d) => d.owner === world.playerTag)
      .map((d) => d.id);
    assignBattlePlan(primaryWarEnemy, allPlayerDivs, 'defend');
  };

  return (
    <>
      {/* Spearhead Gesture Draw Banner */}
      {spearheadDrawMode && selectedDivisionIds.length > 0 && (
        <div className="fixed top-[102px] sm:top-[92px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[92vw]">
          <div className="bg-[#332711]/95 border border-[#e6be4c] text-[#fff3cc] px-3 py-1.5 rounded-md shadow-lg flex items-center gap-2 text-xs">
            <span className="font-semibold">
              划定突击矛头 ({selectedDivisionIds.length} 师) · 单指划过目标州松手执行
            </span>
            <button
              id="btn-cancel-spearhead"
              type="button"
              onClick={() => setSpearheadDrawMode(false)}
              className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
              aria-label="取消突击划线"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Armed Command Banner */}
      {!spearheadDrawMode && commandMoveArmed && selectedDivisionIds.length > 0 && (
        <div className="fixed top-[102px] sm:top-[92px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[92vw]">
          <div className="bg-[#1b2b22]/95 border border-[#5ba877] text-[#e5f7ea] px-3 py-1.5 rounded-md shadow-lg flex items-center gap-2 text-xs">
            <span className="font-semibold">
              已选 {selectedDivisionIds.length} 师 · 轻触高亮州行军或进攻
            </span>
            <button
              type="button"
              onClick={() => setCommandMoveArmed(false)}
              className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
              aria-label="取消行军模式"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Wartime Frontline Bar */}
      {(primaryWarEnemy || primaryPlan) && !commandMoveArmed && !spearheadDrawMode && (
        <div className="fixed top-[102px] sm:top-[92px] left-2 z-20 pointer-events-auto">
          <div className="hoi-panel rounded-md px-2 py-1 flex items-center gap-1.5 text-[11px]">
            <Swords className="w-3.5 h-3.5 text-[#e65c5c] shrink-0" />
            {primaryPlan ? (
              <>
                <span className="text-[#ece5d5] font-medium whitespace-nowrap">
                  对{world.countries[primaryPlan.enemyTag]?.name ?? primaryPlan.enemyTag}战线 (
                  {primaryPlan.assignedDivisionIds.length}师)
                </span>
                {primaryPlan.mode === 'execute' ? (
                  <button
                    id="btn-quick-plan-stop"
                    type="button"
                    onClick={() => setBattlePlanMode(primaryPlan.enemyTag, 'defend')}
                    className="hoi-btn px-2 py-0.5 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Square className="w-2.5 h-2.5 fill-current text-[#e6c473]" />
                    <span>转固守</span>
                  </button>
                ) : (
                  <button
                    id="btn-quick-plan-execute"
                    type="button"
                    onClick={() => setBattlePlanMode(primaryPlan.enemyTag, 'execute')}
                    className="hoi-btn-brass px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>全线总攻</span>
                  </button>
                )}
              </>
            ) : (
              <button
                id="btn-quick-assign-frontline"
                type="button"
                onClick={handleQuickFrontline}
                className="hoi-btn-brass px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                一键对{world.countries[primaryWarEnemy!]?.name ?? primaryWarEnemy}填线
              </button>
            )}
          </div>
        </div>
      )}

      {/* Supply View Legend */}
      {mapMode === 'supply' && !spearheadDrawMode && !commandMoveArmed && (
        <div className="fixed top-[138px] sm:top-[128px] left-2 z-10 pointer-events-none">
          <div className="hoi-panel rounded px-2 py-1 text-[10px] text-[#c7d4df] flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#6ee8a8]" />
              首都补给线
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#e85454]" />
              断补被围
            </span>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-[146px] sm:top-[136px] left-1/2 -translate-x-1/2 z-30 pointer-events-none max-w-[90vw]">
          <div className="bg-[#182028]/95 border border-[#c9a556] text-[#f4ecd8] px-3.5 py-1.5 rounded shadow-xl text-xs font-medium text-center">
            {toast.text}
          </div>
        </div>
      )}

      {/* Right-Edge Compact Map Mode, Zoom & War-Room Controls (anchored cleanly above BottomDrawer) */}
      <div className="fixed right-1.5 sm:right-2 top-[112px] sm:top-1/2 sm:-translate-y-1/2 z-10 flex flex-col gap-1.5 pointer-events-auto">
        <div className="hoi-panel rounded-md p-1 flex flex-col gap-0.5">
          {MAP_MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`btn-mapmode-${id}`}
              type="button"
              onClick={() => setMapMode(id)}
              className={`w-9 py-1 rounded text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition ${
                mapMode === id
                  ? 'bg-[#a6853c] text-[#11161c] font-bold'
                  : 'text-[#b5bcc4] hover:bg-white/5'
              }`}
              title={`${label}视图`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="hoi-panel rounded-md p-1 flex flex-col gap-0.5">
          <button
            id="btn-zoom-in"
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="w-9 h-7 rounded flex items-center justify-center text-[#dce2e8] hover:bg-white/10 cursor-pointer"
            aria-label="放大地图"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-zoom-out"
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="w-9 h-7 rounded flex items-center justify-center text-[#dce2e8] hover:bg-white/10 cursor-pointer"
            aria-label="缩小地图"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-focus-capital"
            type="button"
            onClick={() => mapRef.current?.focusCapital()}
            className="w-9 h-7 rounded flex items-center justify-center text-[#d5b15c] hover:bg-white/10 cursor-pointer"
            title="定位首都"
            aria-label="定位首都"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="hoi-panel rounded-md p-1 flex flex-col gap-0.5">
          <button
            id="nav-air-navy"
            type="button"
            onClick={() => setActiveModal(activeModal === 'air_navy' ? 'none' : 'air_navy')}
            className={`w-9 py-1 rounded flex flex-col items-center gap-0.5 text-[10px] cursor-pointer ${
              activeModal === 'air_navy'
                ? 'bg-[#2a394a] text-[#9ad0ff] font-semibold'
                : 'text-[#b5bcc4] hover:text-[#ece5d5] hover:bg-white/5'
            }`}
            title="战区空军联队与制海权"
          >
            <Plane className="w-3.5 h-3.5 text-[#7cc3fa]" />
            <span>空海</span>
          </button>
          <button
            id="nav-stats"
            type="button"
            onClick={() => setActiveModal(activeModal === 'stats' ? 'none' : 'stats')}
            className={`w-9 py-1 rounded flex flex-col items-center gap-0.5 text-[10px] cursor-pointer ${
              activeModal === 'stats'
                ? 'bg-[#2a394a] text-[#f3d485] font-semibold'
                : 'text-[#b5bcc4] hover:text-[#ece5d5] hover:bg-white/5'
            }`}
            title="战损统计与国力曲线"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#85cf9a]" />
            <span>统计</span>
          </button>
          <button
            id="nav-logs"
            type="button"
            onClick={() => setActiveModal(activeModal === 'logs' ? 'none' : 'logs')}
            className={`w-9 py-1 rounded flex flex-col items-center gap-0.5 text-[10px] cursor-pointer ${
              activeModal === 'logs'
                ? 'bg-[#2a394a] text-[#f3d485] font-semibold'
                : 'text-[#b5bcc4] hover:text-[#ece5d5] hover:bg-white/5'
            }`}
            title="查看战区战报"
          >
            <ScrollText className="w-3.5 h-3.5 text-[#c9a556]" />
            <span>战报</span>
          </button>
          <button
            id="nav-save"
            type="button"
            onClick={() => setActiveModal(activeModal === 'save' ? 'none' : 'save')}
            className={`w-9 py-1 rounded flex flex-col items-center gap-0.5 text-[10px] cursor-pointer ${
              activeModal === 'save'
                ? 'bg-[#2a394a] text-[#f3d485] font-semibold'
                : 'text-[#b5bcc4] hover:text-[#ece5d5] hover:bg-white/5'
            }`}
            title="存档与读档"
          >
            <Save className="w-3.5 h-3.5 text-[#b7c0c9]" />
            <span>存档</span>
          </button>
        </div>
      </div>
    </>
  );
}
