import { Newspaper } from 'lucide-react';
import { gameEngine, useGameStore } from '../store/gameStore';
import { FlagBadge } from './FlagBadge';

/**
 * Interactive WWII War-Room Event Decision Modal.
 * Subscribes exclusively to `eventRev` so it incurs zero re-render cost during normal ticks.
 */
export function EventModal() {
  useGameStore((s) => s.eventRev);
  const chooseEventOption = useGameStore((s) => s.chooseEventOption);

  const world = gameEngine.getWorld();
  const evt = world.pendingEvent;
  if (!evt) return null;

  const country = world.countries[evt.countryTag];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={evt.title}
        className="hoi-panel w-full max-w-md rounded-lg overflow-hidden border-[#a6853c]"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-[#242c36] via-[#1c232c] to-[#242c36] border-b border-[#6e5a2f] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Newspaper className="w-4 h-4 text-[#e0bd65] shrink-0" />
            <span className="text-[11px] uppercase tracking-widest text-[#d5b15c] font-semibold">
              战区急电 · {evt.dateLabel}
            </span>
          </div>
          <FlagBadge tag={evt.countryTag} color={country?.color} width={28} height={18} />
        </div>

        <div className="p-4 space-y-3">
          <h2 className="font-serif-military text-lg font-bold text-[#f6eedb] leading-snug">
            {evt.title}
          </h2>
          <p className="text-xs sm:text-sm text-[#cbc5b8] leading-relaxed">{evt.body}</p>

          <div className="pt-2 space-y-2">
            {evt.choices.map((choice, idx) => (
              <button
                key={choice.id}
                id={`btn-event-choice-${choice.id}`}
                type="button"
                onClick={() => chooseEventOption(choice.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-md cursor-pointer transition ${
                  idx === 0 ? 'hoi-btn-brass' : 'hoi-btn'
                }`}
              >
                <div className="font-semibold text-sm">{choice.label}</div>
                <div className="text-[11px] opacity-85 mt-0.5">{choice.hint}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
