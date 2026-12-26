import {
  Factory,
  Flame,
  Flag,
  Pause,
  Play,
  Save,
  ScrollText,
  Sparkles,
  Swords,
  Users,
  Landmark,
} from 'lucide-react';
import { getFocusById } from '../engine';
import type { GameSpeed } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';
import { FlagBadge } from './FlagBadge';

function formatManpower(mp: number): string {
  if (mp >= 1_000_000) return `${(mp / 1_000_000).toFixed(2)}M`;
  if (mp >= 10_000) return `${(mp / 10_000).toFixed(1)}万`;
  return String(mp);
}

export function TopHud() {
  // Granular subscriptions: only re-render when relevant engine dirty flags fire
  useGameStore((s) => s.clockRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.focusRev);
  useGameStore((s) => s.diplomacyRev);

  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const togglePaused = useGameStore((s) => s.togglePaused);
  const setSpeed = useGameStore((s) => s.setSpeed);

  const world = gameEngine.getWorld();
  const country = world.countries[world.playerTag];
  const summary = gameEngine.getCountrySummary(world.playerTag);
  const clock = world.clock;

  const dateText = `${clock.year}.${String(clock.month).padStart(2, '0')}.${String(clock.day).padStart(2, '0')}`;
  const hourText = `${String(clock.hour).padStart(2, '0')}:00`;
  const activeFocusDef = country.activeFocus
    ? getFocusById(country.tag, country.activeFocus.focusId)
    : undefined;

  const toggleModal = (id: typeof activeModal) => {
    setActiveModal(activeModal === id ? 'none' : id);
  };

  return (
    <header className="pointer-events-none fixed top-0 inset-x-0 z-20 flex flex-col gap-1 p-1.5 sm:p-2">
      {/* Row 1: Flag + Core Resources + Clock & Speed */}
      <div className="pointer-events-auto hoi-panel rounded-md px-2 py-1.5 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
        {/* Left: Nation Identity + Key Counters */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            id="btn-hud-country"
            type="button"
            onClick={() => toggleModal('focus')}
            className="flex items-center gap-1.5 pr-1.5 border-r border-[#2d3946] cursor-pointer"
            title="打开国家与国策面板"
          >
            <FlagBadge tag={country.tag} color={country.color} width={30} height={19} />
            <span className="font-serif-military font-bold text-xs sm:text-sm text-[#f2ead8] truncate max-w-[82px] sm:max-w-[120px]">
              {country.name}
            </span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs tabular-nums">
            <span className="flex items-center gap-1 text-[#e6c473]" title="政治点数 (PP)">
              <Landmark className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">{Math.floor(country.politicalPower)}</span>
            </span>
            <span className="flex items-center gap-1 text-[#d7d2c6]" title="可用人力">
              <Users className="w-3.5 h-3.5 shrink-0 text-[#9db4c7]" />
              <span className="font-semibold">{formatManpower(country.manpower)}</span>
            </span>
            <span className="flex items-center gap-1 text-[#d7d2c6]" title="民用工厂 / 军用工厂">
              <Factory className="w-3.5 h-3.5 shrink-0 text-[#c9a556]" />
              <span className="font-semibold">
                {summary.civFactories}/{summary.milFactories}
              </span>
            </span>
            <span className="hidden xs:flex sm:flex items-center gap-1 text-[#e08b6f]" title="全球紧张度">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">{Math.round(world.worldTension)}%</span>
            </span>
          </div>
        </div>

        {/* Right: Layered Clock & Speed Controls */}
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            id="btn-clock-toggle"
            type="button"
            onClick={togglePaused}
            className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer border transition ${
              clock.paused
                ? 'bg-[#4f2424] border-[#b84444] text-[#ffd7d7]'
                : 'bg-[#1d3829] border-[#458a60] text-[#d9ffe6]'
            }`}
            title="暂停 / 继续 (空格键)"
          >
            {clock.paused ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5 fill-current" />
            )}
            <span className="tabular-nums tracking-tight">
              {dateText} <span className="text-[11px] opacity-85">{hourText}</span>
            </span>
          </button>

          <div className="flex items-center bg-[#10161c] border border-[#2b3745] rounded p-0.5">
            {([1, 2, 3, 4, 5] as GameSpeed[]).map((spd) => (
              <button
                key={spd}
                id={`btn-speed-${spd}`}
                type="button"
                onClick={() => setSpeed(spd)}
                className={`w-6 h-6 rounded-sm text-[11px] font-bold tabular-nums cursor-pointer transition ${
                  clock.speed >= spd
                    ? 'bg-[#b59142] text-[#11161c]'
                    : 'text-[#6c7682] hover:text-[#cfd5dc]'
                }`}
                title={`速度 ${spd}x`}
              >
                {spd}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Compact Zero-Overflow Management Action Strip */}
      <div className="pointer-events-auto grid grid-cols-5 sm:flex sm:w-fit items-center gap-1 sm:gap-1.5">
        <button
          id="nav-focus"
          type="button"
          onClick={() => toggleModal('focus')}
          className={`hoi-btn relative overflow-hidden whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
            activeModal === 'focus' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#d5b15c] shrink-0" />
          <span className="sm:hidden truncate">
            {country.activeFocus
              ? `${country.activeFocus.daysCompleted}/${country.activeFocus.totalDays}`
              : '国策'}
          </span>
          <span className="hidden sm:inline truncate">
            {activeFocusDef && country.activeFocus
              ? `${activeFocusDef.name} (${country.activeFocus.daysCompleted}/${country.activeFocus.totalDays}日)`
              : '选择国策'}
          </span>
          {!country.activeFocus && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#e3b94f] shrink-0" aria-hidden="true" />
          )}
          {country.activeFocus && (
            <span
              className="absolute bottom-0 left-0 h-[2px] bg-[#53b875]"
              style={{
                width: `${Math.min(
                  100,
                  (country.activeFocus.daysCompleted / country.activeFocus.totalDays) * 100,
                )}%`,
              }}
            />
          )}
        </button>

        <button
          id="nav-production"
          type="button"
          onClick={() => toggleModal('production')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'production' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <Factory className="w-3.5 h-3.5 text-[#c9a556] shrink-0" />
          <span className="sm:hidden">生产</span>
          <span className="hidden sm:inline">生产与征兵</span>
          {summary.freeMil > 0 && (
            <span className="px-1 rounded bg-[#a6853c] text-[#11161c] text-[10px] font-bold">
              +{summary.freeMil}
            </span>
          )}
        </button>

        <button
          id="nav-diplomacy"
          type="button"
          onClick={() => toggleModal('diplomacy')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'diplomacy' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          {country.atWarWith.length > 0 ? (
            <Swords className="w-3.5 h-3.5 text-[#e65c5c] shrink-0" />
          ) : (
            <Flag className="w-3.5 h-3.5 text-[#8cb3d9] shrink-0" />
          )}
          <span>外交</span>
          {country.atWarWith.length > 0 && (
            <span className="px-1 rounded bg-[#b83232] text-white text-[10px] font-bold">
              {country.atWarWith.length}
            </span>
          )}
        </button>

        <button
          id="nav-logs"
          type="button"
          onClick={() => toggleModal('logs')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'logs' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <ScrollText className="w-3.5 h-3.5 text-[#a8a194] shrink-0" />
          <span>战报</span>
        </button>

        <button
          id="nav-save"
          type="button"
          onClick={() => toggleModal('save')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'save' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <Save className="w-3.5 h-3.5 text-[#a8a194] shrink-0" />
          <span className="sm:hidden">存档</span>
          <span className="hidden sm:inline">存读档</span>
        </button>
      </div>
    </header>
  );
}
