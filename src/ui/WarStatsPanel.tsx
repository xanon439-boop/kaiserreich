import { useState } from 'react';
import { BarChart3, Skull, Swords, TrendingUp } from 'lucide-react';
import { FACTIONS_META } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';
import { FlagBadge } from './FlagBadge';

function formatCasualties(n: number): string {
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}万`;
  return n.toLocaleString();
}

export function WarStatsPanel() {
  useGameStore((s) => s.statsRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.combatRev);

  const [metric, setMetric] = useState<'factories' | 'divisions'>('factories');

  const world = gameEngine.getWorld();
  const player = world.countries[world.playerTag];
  const stats = player.warStats;

  // Select top 5 major powers (always include player)
  const majors = Object.values(world.countries)
    .filter((c) => !c.capitulated || c.tag === player.tag)
    .map((c) => ({ country: c, sum: gameEngine.getCountrySummary(c.tag) }))
    .sort((a, b) => b.sum.civFactories + b.sum.milFactories - (a.sum.civFactories + a.sum.milFactories));

  const chartTags = Array.from(
    new Set([player.tag, ...majors.slice(0, 5).map((m) => m.country.tag)]),
  ).slice(0, 5);

  const history = world.statHistory;
  const svgW = 520;
  const svgH = 160;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  let maxVal = 10;
  for (const snap of history) {
    for (const tag of chartTags) {
      const v = snap.byCountry[tag]?.[metric] ?? 0;
      if (v > maxVal) maxVal = v;
    }
  }
  maxVal = Math.ceil(maxVal * 1.15);

  const xFor = (idx: number) => {
    if (history.length <= 1) return padL + plotW * 0.5;
    return padL + (idx / (history.length - 1)) * plotW;
  };
  const yFor = (val: number) => padT + plotH - (val / Math.max(1, maxVal)) * plotH;

  return (
    <div className="space-y-4">
      {/* Player War Ledger KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
        <div className="rounded-md bg-[#161c24] border border-[#2d3947] p-2.5">
          <div className="text-[10px] text-[#98a2ad] flex items-center justify-center gap-1">
            <Skull className="w-3 h-3 text-[#f07575]" />
            累计阵亡人力
          </div>
          <div className="text-base font-bold text-[#fca5a5] mt-0.5">
            {formatCasualties(stats.casualties)}
          </div>
        </div>
        <div className="rounded-md bg-[#161c24] border border-[#2d3947] p-2.5">
          <div className="text-[10px] text-[#98a2ad] flex items-center justify-center gap-1">
            <Swords className="w-3 h-3 text-[#72d995]" />
            歼灭敌军师团
          </div>
          <div className="text-base font-bold text-[#7ee8a3] mt-0.5">
            {stats.divisionsDestroyed} 师
          </div>
        </div>
        <div className="rounded-md bg-[#161c24] border border-[#2d3947] p-2.5">
          <div className="text-[10px] text-[#98a2ad]">损失步兵装备</div>
          <div className="text-base font-bold text-[#e6c473] mt-0.5">
            {Math.round(stats.equipmentLost).toLocaleString()}
          </div>
        </div>
        <div className="rounded-md bg-[#161c24] border border-[#2d3947] p-2.5">
          <div className="text-[10px] text-[#98a2ad]">战役夺取州数</div>
          <div className="text-base font-bold text-[#95c9f5] mt-0.5">
            {stats.statesCaptured} 州
          </div>
        </div>
      </section>

      {/* SVG Power Trend Chart */}
      <section className="rounded-md bg-[#121921] border border-[#2b3745] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#e6c473] flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4" />
            列强国力演变曲线（每日快照）
          </h3>
          <div className="flex items-center gap-1 bg-[#0c1117] p-0.5 rounded border border-[#273340]">
            <button
              id="btn-chart-factories"
              type="button"
              onClick={() => setMetric('factories')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                metric === 'factories' ? 'bg-[#a6853c] text-[#11161c]' : 'text-[#9aa3ad]'
              }`}
            >
              工厂总数
            </button>
            <button
              id="btn-chart-divisions"
              type="button"
              onClick={() => setMetric('divisions')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                metric === 'divisions' ? 'bg-[#a6853c] text-[#11161c]' : 'text-[#9aa3ad]'
              }`}
            >
              现役师团
            </button>
          </div>
        </div>

        <div className="w-full overflow-hidden rounded bg-[#0c1116] border border-[#222d38] p-1">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-36 sm:h-40 block"
            role="img"
            aria-label="列强国力趋势图"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              const val = Math.round(maxVal * frac);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="#222e3b"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 5}
                    y={y + 3}
                    textAnchor="end"
                    fill="#7e8a97"
                    fontSize="9"
                    fontFamily="ui-monospace, monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Country lines */}
            {chartTags.map((tag) => {
              const c = world.countries[tag];
              if (!c || history.length === 0) return null;
              const points = history
                .map((snap, idx) => `${xFor(idx).toFixed(1)},${yFor(snap.byCountry[tag]?.[metric] ?? 0).toFixed(1)}`)
                .join(' ');
              const lastSnap = history[history.length - 1];
              const lastVal = lastSnap.byCountry[tag]?.[metric] ?? 0;
              return (
                <g key={tag}>
                  {history.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke={c.color}
                      strokeWidth={tag === player.tag ? 2.6 : 1.7}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={points}
                    />
                  )}
                  <circle
                    cx={xFor(history.length - 1)}
                    cy={yFor(lastVal)}
                    r={tag === player.tag ? 3.5 : 2.5}
                    fill={c.color}
                    stroke="#0c1116"
                    strokeWidth="1"
                  />
                </g>
              );
            })}

            {/* X-axis start & end dates */}
            {history.length > 0 && (
              <>
                <text x={padL} y={svgH - 6} fill="#7e8a97" fontSize="9" fontFamily="ui-monospace, monospace">
                  {history[0].dayLabel}
                </text>
                <text
                  x={svgW - padR}
                  y={svgH - 6}
                  textAnchor="end"
                  fill="#7e8a97"
                  fontSize="9"
                  fontFamily="ui-monospace, monospace"
                >
                  {history[history.length - 1].dayLabel}
                </text>
              </>
            )}
          </svg>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
          {chartTags.map((tag) => {
            const c = world.countries[tag];
            if (!c) return null;
            const lastVal = history[history.length - 1]?.byCountry[tag]?.[metric] ?? 0;
            return (
              <span key={tag} className="inline-flex items-center gap-1.5 text-[#d8d3c5] tabular-nums">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                <span>{c.name}</span>
                <strong className="text-[#e6c473]">{lastVal}</strong>
              </span>
            );
          })}
        </div>
      </section>

      {/* Great Powers Comparison Ledger */}
      <section className="space-y-1.5">
        <div className="text-xs font-semibold text-[#9aa3ae] flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-[#c9a556]" />
          <span>欧洲列强军力与战损总表</span>
        </div>
        <div className="overflow-x-auto rounded border border-[#273340]">
          <table className="w-full text-left text-[11px] tabular-nums">
            <thead className="bg-[#121922] text-[#98a2ad] border-b border-[#273340]">
              <tr>
                <th className="py-1.5 px-2">国家</th>
                <th className="py-1.5 px-2 text-right">工厂</th>
                <th className="py-1.5 px-2 text-right">师团</th>
                <th className="py-1.5 px-2 text-right">海军</th>
                <th className="py-1.5 px-2 text-right">阵亡</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2934] bg-[#0f151c]">
              {majors.slice(0, 10).map(({ country: c, sum }) => (
                <tr key={c.tag} className={c.tag === player.tag ? 'bg-[#1a2520]' : ''}>
                  <td className="py-1.5 px-2">
                    <div className="flex items-center gap-1.5">
                      <FlagBadge tag={c.tag} color={c.color} width={18} height={12} />
                      <span className="font-semibold text-[#ece5d5] truncate max-w-[92px]">
                        {c.name}
                      </span>
                      {c.faction && (
                        <span
                          className="hidden sm:inline text-[9px] px-1 rounded text-white"
                          style={{ backgroundColor: FACTIONS_META[c.faction].color }}
                        >
                          {FACTIONS_META[c.faction].name}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#e6c473] font-semibold">
                    {sum.civFactories + sum.milFactories}
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#85cf9a]">{sum.divisionCount}</td>
                  <td className="py-1.5 px-2 text-right text-[#95c9f5]">{c.navalPower}</td>
                  <td className="py-1.5 px-2 text-right text-[#f09292]">
                    {formatCasualties(c.warStats.casualties)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
