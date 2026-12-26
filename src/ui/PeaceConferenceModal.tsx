import { Check, Crown, Flag, Gavel } from 'lucide-react';
import type { PeaceDemandAction } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';
import { FlagBadge } from './FlagBadge';

const ACTION_OPTIONS: Array<{ id: PeaceDemandAction; label: string; activeClass: string }> = [
  {
    id: 'annex',
    label: '吞并',
    activeClass: 'bg-[#a6853c] text-[#11161c] font-bold border-[#d5b15c]',
  },
  {
    id: 'puppet',
    label: '傀儡',
    activeClass: 'bg-[#2a5478] text-[#e5f3ff] font-bold border-[#5ca0d6]',
  },
  {
    id: 'leave',
    label: '保留',
    activeClass: 'bg-[#2e3842] text-[#e2dfd7] font-bold border-[#677685]',
  },
];

/**
 * Interactive Post-Capitulation Peace Conference Modal.
 * Allows annexing states, establishing loyal puppet regimes, or leaving independent territories.
 */
export function PeaceConferenceModal() {
  useGameStore((s) => s.peaceRev);
  const setPeaceDemand = useGameStore((s) => s.setPeaceDemand);
  const setAllPeaceDemands = useGameStore((s) => s.setAllPeaceDemands);
  const finalizePeaceConference = useGameStore((s) => s.finalizePeaceConference);

  const world = gameEngine.getWorld();
  const pc = world.peaceConference;
  if (!pc) return null;

  const winner = world.countries[pc.winnerTag];
  const loser = world.countries[pc.loserTag];

  let annexCount = 0;
  let puppetCount = 0;
  let leaveCount = 0;
  for (const sid of pc.stateIds) {
    const act = pc.demands[sid] ?? 'annex';
    if (act === 'annex') annexCount += 1;
    else if (act === 'puppet') puppetCount += 1;
    else leaveCount += 1;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="和平会议"
        className="hoi-panel w-full sm:max-w-xl max-h-[88vh] rounded-t-xl sm:rounded-lg flex flex-col overflow-hidden border-[#b59142]"
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-[#242c36] via-[#1c232c] to-[#242c36] border-b border-[#6e5a2f] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gavel className="w-4 h-4 text-[#e0bd65] shrink-0" />
            <div>
              <div className="text-[10px] uppercase tracking-widest text-[#d5b15c] font-semibold">
                PEACE CONFERENCE · 战后秩序重划
              </div>
              <h2 className="font-serif-military text-base font-bold text-[#f6eedb]">
                {loser?.name ?? pc.loserTag} 无条件投降和会
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <FlagBadge tag={pc.winnerTag} color={winner?.color} width={26} height={17} />
            <span className="text-[11px] text-[#9aa3ad]">→</span>
            <FlagBadge tag={pc.loserTag} color={loser?.color} width={26} height={17} />
          </div>
        </div>

        {/* Summary & Quick Presets */}
        <div className="shrink-0 px-4 py-2.5 bg-[#121820] border-b border-[#283442] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 tabular-nums">
            <span className="text-[#e6c473]">吞并 {annexCount} 州</span>
            <span className="text-[#8cc5f2]">傀儡 {puppetCount} 州</span>
            <span className="text-[#9aa3ad]">保留 {leaveCount} 州</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              id="btn-peace-all-annex"
              type="button"
              onClick={() => setAllPeaceDemands('annex')}
              className="hoi-btn px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Flag className="w-3 h-3 text-[#e6c473]" />
              <span>全部吞并</span>
            </button>
            <button
              id="btn-peace-all-puppet"
              type="button"
              onClick={() => setAllPeaceDemands('puppet')}
              className="hoi-btn px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Crown className="w-3 h-3 text-[#8cc5f2]" />
              <span>全境傀儡</span>
            </button>
          </div>
        </div>

        {/* Per-State Allocation List */}
        <div className="flex-1 overflow-y-auto hoi-scroll p-3 space-y-2">
          {pc.stateIds.map((sid) => {
            const st = world.states[sid];
            if (!st) return null;
            const current = pc.demands[sid] ?? 'annex';
            return (
              <div
                key={sid}
                className="rounded-md bg-[#141c24] border border-[#2a3644] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs sm:text-sm text-[#ece5d5] truncate">
                    {st.name}
                  </div>
                  <div className="text-[10px] text-[#8d96a1] tabular-nums">
                    民厂 {st.civFactories} · 军厂 {st.milFactories} · 胜利点 {st.victoryPoints}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {ACTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      id={`btn-peace-${sid}-${opt.id}`}
                      type="button"
                      onClick={() => setPeaceDemand(sid, opt.id)}
                      className={`px-2 py-1 rounded text-[11px] border cursor-pointer transition ${
                        current === opt.id
                          ? opt.activeClass
                          : 'bg-[#10161c] border-[#2e3a48] text-[#98a2ad] hover:text-[#ece5d5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Confirm */}
        <div className="shrink-0 p-3 border-t border-[#2c3846] bg-[#151d26]">
          <button
            id="btn-finalize-peace"
            type="button"
            onClick={() => finalizePeaceConference()}
            className="hoi-btn-brass w-full py-2.5 rounded font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>签署和平条约并立即生效</span>
          </button>
        </div>
      </div>
    </div>
  );
}
