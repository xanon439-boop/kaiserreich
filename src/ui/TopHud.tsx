import {
  Factory,
  Flame,
  Flag,
  FlaskConical,
  Landmark,
  Pause,
  Play,
  Scale,
  Shield,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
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
  useGameStore((s) => s.clockRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.focusRev);
  useGameStore((s) => s.techRev);
  useGameStore((s) => s.diplomacyRev);
  useGameStore((s) => s.productionRev);

  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const togglePaused = useGameStore((s) => s.togglePaused);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);

  const world = gameEngine.getWorld();
  const country = world.countries[world.playerTag];
  const summary = gameEngine.getCountrySummary(world.playerTag);
  const clock = world.clock;

  const dateText = `${clock.year}.${String(clock.month).padStart(2, '0')}.${String(clock.day).padStart(2, '0')}`;
  const hourText = `${String(clock.hour).padStart(2, '0')}:00`;
  const activeFocusDef = country.activeFocus
    ? getFocusById(country.tag, country.activeFocus.focusId)
    : undefined;
  const freeResearchSlots = Math.max(0, country.researchSlots - country.activeResearch.length);

  const toggleModal = (id: typeof activeModal) => {
    setActiveModal(activeModal === id ? 'none' : id);
  };

  return (
    <header className="pointer-events-none fixed top-0 inset-x-0 z-20 flex flex-col gap-1 p-1.5 sm:p-2">
      {/* Row 1: Flag + Core Resources + Clock, Speed & Sound */}
      <div className="pointer-events-auto hoi-panel rounded-md px-2 py-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            id="btn-hud-country"
            type="button"
            onClick={() => toggleModal('laws')}
            className="flex items-center gap-1.5 pr-1.5 border-r border-[#2d3946] cursor-pointer"
            title="打开内政与国家法案"
          >
            <FlagBadge tag={country.tag} color={country.color} width={28} height={18} />
            <span className="font-serif-military font-bold text-xs sm:text-sm text-[#f2ead8] truncate max-w-[76px] sm:max-w-[116px]">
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
            <span className="flex items-center gap-1 text-[#d7d2c6]" title="可用民厂 / 军厂">
              <Factory className="w-3.5 h-3.5 shrink-0 text-[#c9a556]" />
              <span className="font-semibold">
                {summary.availableCiv}/{summary.milFactories}
              </span>
            </span>
            <span
              className="hidden md:flex items-center gap-1 text-[#8fd9a4]"
              title="陆军经验 (用于升级编制支援连)"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">{Math.floor(country.armyXp)}</span>
            </span>
            <span className="hidden sm:flex items-center gap-1 text-[#e08b6f]" title="全球紧张度">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">{Math.round(world.worldTension)}%</span>
            </span>
          </div>
        </div>

        {/* Right: Layered Clock, Speed & Sound Toggle */}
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

          <button
            id="btn-audio-toggle"
            type="button"
            onClick={toggleAudioMuted}
            className="w-7 h-7 rounded bg-[#10161c] border border-[#2b3745] flex items-center justify-center text-[#c9a556] hover:bg-white/10 cursor-pointer shrink-0"
            title={audioMuted ? '开启战术音效' : '静音战术音效'}
            aria-label={audioMuted ? '开启战术音效' : '静音战术音效'}
          >
            {audioMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-[#7f8a96]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#d5b15c]" />
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Compact 6-Button Mobile Grid / Desktop Toolbar (Zero Overflow on 390px) */}
      <div className="pointer-events-auto grid grid-cols-6 sm:flex sm:w-fit items-center gap-1 sm:gap-1.5">
        <button
          id="nav-focus"
          type="button"
          onClick={() => toggleModal('focus')}
          className={`hoi-btn relative overflow-hidden whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'focus' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#d5b15c] shrink-0" />
          <span className="sm:hidden">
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
          id="nav-tech"
          type="button"
          onClick={() => toggleModal('tech')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'tech' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <FlaskConical className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6ec2f7] shrink-0" />
          <span className="sm:hidden">科研</span>
          <span className="hidden sm:inline">
            科研树 ({country.activeResearch.length}/{country.researchSlots})
          </span>
          {freeResearchSlots > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#6ec2f7] shrink-0" aria-hidden="true" />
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
          <Factory className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#c9a556] shrink-0" />
          <span className="sm:hidden">生产</span>
          <span className="hidden sm:inline">生产建造</span>
          {summary.freeMil > 0 && (
            <span className="px-1 rounded bg-[#a6853c] text-[#11161c] text-[10px] font-bold">
              {summary.freeMil}
            </span>
          )}
        </button>

        <button
          id="nav-army"
          type="button"
          onClick={() => toggleModal('army')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'army' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#7cc994] shrink-0" />
          <span className="sm:hidden">陆军</span>
          <span className="hidden sm:inline">陆军将领 ({summary.divisionCount})</span>
        </button>

        <button
          id="nav-laws"
          type="button"
          onClick={() => toggleModal('laws')}
          className={`hoi-btn whitespace-nowrap px-1 sm:px-2.5 py-1.5 rounded text-[11px] sm:text-xs font-medium flex items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer ${
            activeModal === 'laws' ? 'border-[#d5b15c] text-[#f6d98a]' : ''
          }`}
        >
          <Scale className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#b5c7d9] shrink-0" />
          <span className="sm:hidden">内政</span>
          <span className="hidden sm:inline">内政法案</span>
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
            <Swords className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#e65c5c] shrink-0" />
          ) : (
            <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#8cb3d9] shrink-0" />
          )}
          <span>外交</span>
          {country.atWarWith.length > 0 && (
            <span className="px-1 rounded bg-[#b83232] text-white text-[10px] font-bold">
              {country.atWarWith.length}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
