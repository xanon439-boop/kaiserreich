import { useState } from 'react';
import { Anchor, Plane, Ship, Trash2 } from 'lucide-react';
import { SEA_ZONES_META, computeNavalSupremacy } from '../engine';
import type { SeaZoneId } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';

const SEA_ZONE_LIST: SeaZoneId[] = ['english_channel', 'north_sea', 'baltic_sea', 'mediterranean'];

const SEA_ZONE_HINTS: Record<SeaZoneId, string> = {
  english_channel: '覆盖英法跨海登陆线（伦敦 ↔ 诺曼底/低地）',
  north_sea: '覆盖不列颠 ↔ 汉诺威/丹麦/挪威北海航线',
  baltic_sea: '覆盖哥本哈根 ↔ 斯德哥尔摩/芬兰/波罗的海',
  mediterranean: '覆盖意大利 ↔ 科西嘉/巴尔干/奥斯曼海上航线',
};

export function AirNavyPanel() {
  useGameStore((s) => s.airNavyRev);
  useGameStore((s) => s.productionRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.diplomacyRev);

  const deployAirWing = useGameStore((s) => s.deployAirWing);
  const relocateAirWing = useGameStore((s) => s.relocateAirWing);
  const disbandAirWing = useGameStore((s) => s.disbandAirWing);
  const setNavalPatrolZone = useGameStore((s) => s.setNavalPatrolZone);
  const expandNavy = useGameStore((s) => s.expandNavy);

  const [targetAirState, setTargetAirState] = useState<string>('');

  const world = gameEngine.getWorld();
  const country = world.countries[world.playerTag];
  const ownedStates = Object.values(world.states).filter((s) => s.controller === country.tag);
  const effectiveAirState =
    targetAirState && world.states[targetAirState]?.controller === country.tag
      ? targetAirState
      : ownedStates[0]?.id ?? country.capitalStateId;

  const playerWings = Object.values(world.airWings).filter((w) => w.owner === country.tag);
  const fighterStock = Math.floor(country.stockpile.fighter ?? 0);
  const casStock = Math.floor(country.stockpile.cas ?? 0);

  // Pick representative hostile opponent for naval supremacy preview
  const primaryOpponent =
    country.atWarWith[0] ??
    (country.faction === 'internationale'
      ? 'GER'
      : country.faction === 'reichspakt'
        ? 'UOB'
        : 'UOB');

  return (
    <div className="space-y-4">
      {/* SECTION 1: THEATER AIR FORCE */}
      <section className="rounded-md bg-[#131c26] border border-[#2d4054] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#8fd1ff] flex items-center gap-1.5">
            <Plane className="w-4 h-4" />
            战区空军联队（制空权 ±15% + CAS 直接轰炸组织度）
          </h3>
          <div className="text-[11px] tabular-nums text-[#cfd9e3]">
            库存战机：<strong className="text-[#8fd1ff]">{fighterStock}</strong> · CAS：
            <strong className="text-[#f2cc64]">{casStock}</strong>
          </div>
        </div>

        {/* Deploy New Wing Controls */}
        <div className="rounded bg-[#0f161e] border border-[#273647] p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#c5d0dc]">目标机场州（自动覆盖本州及相邻州）：</span>
            <select
              id="select-air-deploy-state"
              value={effectiveAirState}
              onChange={(e) => setTargetAirState(e.target.value)}
              className="bg-[#151f2b] border border-[#34485c] rounded px-2 py-1 text-xs text-[#ece5d5]"
            >
              {ownedStates.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              id="btn-deploy-air-wing"
              type="button"
              disabled={fighterStock <= 0 && casStock <= 0}
              onClick={() =>
                deployAirWing(
                  effectiveAirState,
                  Math.min(40, fighterStock),
                  Math.min(20, casStock),
                )
              }
              className="hoi-btn-brass flex-1 py-1.5 px-3 rounded text-xs font-semibold cursor-pointer"
            >
              部署标准联队 ({Math.min(40, fighterStock)}战 + {Math.min(20, casStock)}CAS)
            </button>
            <button
              id="btn-deploy-all-air"
              type="button"
              disabled={fighterStock <= 0 && casStock <= 0}
              onClick={() => deployAirWing(effectiveAirState, fighterStock, casStock)}
              className="hoi-btn py-1.5 px-3 rounded text-xs font-medium cursor-pointer"
            >
              全部库存出击
            </button>
          </div>
        </div>

        {/* Deployed Wings List */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-[#95a3b3]">
            已部署航空联队 ({playerWings.length})
          </div>
          {playerWings.length === 0 ? (
            <p className="text-xs text-[#7f8c99]">
              当前暂无前线航空联队，请在上方部署或前往「军工产线」增产战斗机/CAS。
            </p>
          ) : (
            playerWings.map((wing) => {
              const st = world.states[wing.stateId];
              return (
                <div
                  key={wing.id}
                  className="rounded bg-[#10171f] border border-[#293847] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#ece5d5]">
                      ✈ 驻地：{st?.name ?? wing.stateId}
                    </div>
                    <div className="text-[11px] text-[#98acc0] tabular-nums">
                      战斗机 {Math.round(wing.fighters)} · CAS 攻击机 {Math.round(wing.cas)} ·
                      覆盖周边 {st?.neighbors.length ?? 0} 州
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="转场目标州"
                      value={wing.stateId}
                      onChange={(e) => relocateAirWing(wing.id, e.target.value)}
                      className="bg-[#15202b] border border-[#34485c] rounded px-1.5 py-1 text-[11px] text-[#dce5ee]"
                    >
                      {ownedStates.map((s) => (
                        <option key={s.id} value={s.id}>
                          转场→{s.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => disbandAirWing(wing.id)}
                      className="p-1 text-[#c76b6b] hover:text-[#f28a8a] cursor-pointer"
                      aria-label="解散联队"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* SECTION 2: NAVAL SUPREMACY & AMPHIBIOUS CORRIDORS */}
      <section className="rounded-md bg-[#121a24] border border-[#2c3d52] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-[#9bc5f0] flex items-center gap-1.5">
              <Anchor className="w-4 h-4" />
              主力舰队与欧洲海域制海权
            </h3>
            <p className="text-[11px] text-[#8f9eab] mt-0.5 tabular-nums">
              我方海军战力 <strong className="text-[#f2cc64]">{country.navalPower}</strong> ·
              巡航海域战力 ×1.35（决定两栖跨海登陆惩罚）
            </p>
          </div>
          <button
            id="btn-expand-navy"
            type="button"
            disabled={country.politicalPower < 45}
            onClick={() => expandNavy()}
            className="hoi-btn-brass px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Ship className="w-3.5 h-3.5" />
            <span>扩建舰队 +22 (45PP)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SEA_ZONE_LIST.map((zone) => {
            const meta = SEA_ZONES_META[zone];
            const isPatrolling = country.navalPatrolZone === zone;
            const sup = computeNavalSupremacy(world, zone, country.tag, primaryOpponent);
            const pct = Math.round(sup.ratio * 100);
            const oppName = world.countries[primaryOpponent]?.name ?? primaryOpponent;
            return (
              <div
                key={zone}
                className={`rounded-md p-2.5 border flex flex-col justify-between gap-2 ${
                  isPatrolling
                    ? 'bg-[#17283b] border-[#5294cc]'
                    : 'bg-[#10161e] border-[#273545]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#edf3f9]">{meta.name}</span>
                    <span
                      className={`tabular-nums ${
                        pct >= 55 ? 'text-[#72d995]' : pct >= 40 ? 'text-[#e6c473]' : 'text-[#f07b7b]'
                      }`}
                    >
                      制海 {pct}%
                    </span>
                  </div>
                  <p className="text-[10px] text-[#8d9aa8] mt-0.5">{SEA_ZONE_HINTS[zone]}</p>
                  <div className="mt-1.5 h-1.5 rounded bg-[#2d1a1c] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#3a7ab8] to-[#63b3ed]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[10px] text-[#9aa8b5] tabular-nums">
                    我方阵营 {sup.attPower} vs {oppName} 阵营 {sup.defPower}
                  </div>
                </div>

                <button
                  id={`btn-patrol-${zone}`}
                  type="button"
                  onClick={() => setNavalPatrolZone(isPatrolling ? null : zone)}
                  className={`py-1 rounded text-xs font-semibold cursor-pointer ${
                    isPatrolling ? 'hoi-btn' : 'hoi-btn-brass'
                  }`}
                >
                  {isPatrolling ? '巡航中（点击返港）' : '派遣主力舰队巡航'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
