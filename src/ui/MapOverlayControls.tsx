import { Crosshair, Globe2, Layers, Minus, PackageCheck, Plus, Truck, X } from 'lucide-react';
import type { MapMode } from '../engine';
import { ASSET_MANIFEST, useGameStore } from '../store/gameStore';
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
  const mapMode = useGameStore((s) => s.mapMode);
  const setMapMode = useGameStore((s) => s.setMapMode);
  const commandMoveArmed = useGameStore((s) => s.commandMoveArmed);
  const selectedDivisionIds = useGameStore((s) => s.selectedDivisionIds);
  const setCommandMoveArmed = useGameStore((s) => s.setCommandMoveArmed);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const toast = useGameStore((s) => s.toast);

  return (
    <>
      {/* Armed Command Banner */}
      {commandMoveArmed && selectedDivisionIds.length > 0 && (
        <div className="fixed top-[98px] sm:top-[92px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[92vw]">
          <div className="bg-[#1b2b22]/95 border border-[#5ba877] text-[#e5f7ea] px-3 py-1.5 rounded-md shadow-lg flex items-center gap-2 text-xs">
            <span className="font-semibold">
              已选中 {selectedDivisionIds.length} 个师 · 轻触绿色/红色高亮州即可行军或进攻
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-[134px] sm:top-[128px] left-1/2 -translate-x-1/2 z-30 pointer-events-none max-w-[90vw]">
          <div className="bg-[#182028]/95 border border-[#c9a556] text-[#f4ecd8] px-3.5 py-1.5 rounded shadow-xl text-xs font-medium text-center">
            {toast.text}
          </div>
        </div>
      )}

      {/* Right-Edge Floating Map Mode & Zoom Controls */}
      <div className="fixed right-2 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-1.5 pointer-events-auto">
        <div className="hoi-panel rounded-md p-1 flex flex-col gap-1">
          {MAP_MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`btn-mapmode-${id}`}
              type="button"
              onClick={() => setMapMode(id)}
              className={`px-2 py-1.5 rounded text-[11px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition ${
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

        <div className="hoi-panel rounded-md p-1 flex flex-col gap-1">
          <button
            id="btn-zoom-in"
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="w-9 h-8 rounded flex items-center justify-center text-[#dce2e8] hover:bg-white/10 cursor-pointer"
            aria-label="放大地图"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            id="btn-zoom-out"
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="w-9 h-8 rounded flex items-center justify-center text-[#dce2e8] hover:bg-white/10 cursor-pointer"
            aria-label="缩小地图"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            id="btn-focus-capital"
            type="button"
            onClick={() => mapRef.current?.focusCapital()}
            className="w-9 h-8 rounded flex items-center justify-center text-[#d5b15c] hover:bg-white/10 cursor-pointer"
            title="定位首都"
            aria-label="定位首都"
          >
            <Crosshair className="w-4 h-4" />
          </button>
        </div>

        <button
          id="btn-hud-assets"
          type="button"
          onClick={() => setActiveModal('assets')}
          className="hoi-panel rounded-md p-1.5 flex flex-col items-center gap-0.5 text-[10px] text-[#a8a194] hover:text-[#ece5d5] cursor-pointer"
          title="查看本地 HOI4 素材提取状态"
        >
          <PackageCheck className="w-3.5 h-3.5 text-[#c9a556]" />
          <span>{ASSET_MANIFEST.source === 'hoi4_local' ? '实材' : '素材'}</span>
        </button>
      </div>
    </>
  );
}
