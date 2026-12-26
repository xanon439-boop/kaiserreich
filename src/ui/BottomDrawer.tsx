import {
  AlertTriangle,
  Building2,
  Castle,
  Factory,
  Navigation,
  OctagonX,
  PencilLine,
  Plane,
  ShieldAlert,
  Swords,
  Truck,
  X,
} from 'lucide-react';
import { DIVISION_TEMPLATES, TERRAIN_MODIFIERS } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';
import { FlagBadge } from './FlagBadge';

export function BottomDrawer() {
  useGameStore((s) => s.mapRev);
  useGameStore((s) => s.unitsRev);
  useGameStore((s) => s.combatRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.productionRev);
  useGameStore((s) => s.airNavyRev);

  const selectedStateId = useGameStore((s) => s.selectedStateId);
  const selectedDivisionIds = useGameStore((s) => s.selectedDivisionIds);
  const selectedBattleId = useGameStore((s) => s.selectedBattleId);
  const commandMoveArmed = useGameStore((s) => s.commandMoveArmed);
  const spearheadDrawMode = useGameStore((s) => s.spearheadDrawMode);

  const selectDivisions = useGameStore((s) => s.selectDivisions);
  const toggleDivisionInSelection = useGameStore((s) => s.toggleDivisionInSelection);
  const setCommandMoveArmed = useGameStore((s) => s.setCommandMoveArmed);
  const setSpearheadDrawMode = useGameStore((s) => s.setSpearheadDrawMode);
  const haltSelectedDivisions = useGameStore((s) => s.haltSelectedDivisions);
  const queueConstruction = useGameStore((s) => s.queueConstruction);
  const deployAirWing = useGameStore((s) => s.deployAirWing);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const declareWar = useGameStore((s) => s.declareWar);
  const clearSelection = useGameStore((s) => s.clearSelection);

  const world = gameEngine.getWorld();
  const playerCountry = world.countries[world.playerTag];

  // Priority 1: Active Battle Inspector (combined arms breakdown!)
  if (selectedBattleId && world.battles[selectedBattleId]) {
    const battle = world.battles[selectedBattleId];
    const attCountry = world.countries[battle.attackerTag];
    const defCountry = world.countries[battle.defenderTag];
    const targetState = world.states[battle.targetStateId];
    const terrain = targetState ? TERRAIN_MODIFIERS[targetState.terrain] : TERRAIN_MODIFIERS.plains;

    return (
      <aside className="fixed bottom-2 inset-x-2 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-20 pointer-events-auto">
        <div className="hoi-panel rounded-lg p-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2b3745]">
            <div className="flex flex-wrap items-center gap-1.5">
              <Swords className="w-4 h-4 text-[#e05b5b]" />
              <h3 className="font-bold text-sm text-[#f4ecd8]">
                {targetState?.name ?? battle.targetStateId} 战役
              </h3>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#232d38] text-[#b8c0c8]">
                {terrain.label}
              </span>
              {battle.flankingBonusPct > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1d3829] text-[#7ae09d] border border-[#3e7d57]">
                  包夹 +{battle.flankingBonusPct}%
                </span>
              )}
              {battle.fortPenaltyPct > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#382a1a] text-[#f0be6a] border border-[#8a6530]">
                  要塞 -{battle.fortPenaltyPct}%
                </span>
              )}
              {battle.airBonusAttPct !== 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded border ${
                    battle.airBonusAttPct > 0
                      ? 'bg-[#173047] text-[#8fd1ff] border-[#3d79ad]'
                      : 'bg-[#3d1c22] text-[#fca5a5] border-[#8f3840]'
                  }`}
                >
                  制空 {battle.airBonusAttPct > 0 ? '+' : ''}
                  {battle.airBonusAttPct}%
                </span>
              )}
              {battle.casDamagePerHour > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1d3448] text-[#a5ddff] border border-[#447aa6]">
                  CAS轰炸 +{battle.casDamagePerHour.toFixed(1)}
                </span>
              )}
              {battle.amphibiousPenaltyPct > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#262d42] text-[#b7c8f7] border border-[#4f6499]">
                  两栖 -{battle.amphibiousPenaltyPct}%
                </span>
              )}
              {(battle.generalBonusAttPct > 0 || battle.generalBonusDefPct > 0) && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2f2818] text-[#f2cf74] border border-[#8a7034]">
                  ★ 名将 攻+{battle.generalBonusAttPct}% / 防+{battle.generalBonusDefPct}%
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={clearSelection}
              className="p-1 rounded hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="关闭战役面板"
            >
              <X className="w-4 h-4 text-[#9aa3ad]" />
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FlagBadge tag={battle.attackerTag} color={attCountry?.color} width={28} height={18} />
              <div className="min-w-0">
                <div className="font-semibold truncate">{attCountry?.name ?? battle.attackerTag}</div>
                <div className="text-[11px] text-[#9aa3ad] tabular-nums">
                  进攻 {battle.attackerDivisionIds.length} 师 ({battle.originStateIds.length}方向)
                </div>
              </div>
            </div>

            <div className="px-2.5 py-1 rounded bg-[#10161c] border border-[#32404f] font-bold tabular-nums text-sm text-[#f3d179]">
              {battle.progress}%
            </div>

            <div className="flex items-center justify-end gap-2 min-w-0 text-right">
              <div className="min-w-0">
                <div className="font-semibold truncate">{defCountry?.name ?? battle.defenderTag}</div>
                <div className="text-[11px] text-[#9aa3ad] tabular-nums">
                  防守 {battle.defenderDivisionIds.length} 师
                </div>
              </div>
              <FlagBadge tag={battle.defenderTag} color={defCountry?.color} width={28} height={18} />
            </div>
          </div>

          <div className="mt-2.5 h-2 rounded-full bg-[#3d1e1e] overflow-hidden border border-black/50">
            <div
              className="h-full bg-gradient-to-r from-[#3b915c] to-[#63c785] transition-all duration-150"
              style={{ width: `${battle.progress}%` }}
            />
          </div>

          <div className="mt-1.5 flex justify-between text-[11px] text-[#8f98a3] tabular-nums">
            <span>已激战 {battle.hoursElapsed} 小时 · 陆军/将领经验增长</span>
            <span>要塞 {targetState?.fortLevel ?? 0} 级</span>
          </div>
        </div>
      </aside>
    );
  }

  // Priority 2: Selected Player Divisions Command Bar (with Spearhead Arrow drawing!)
  if (selectedDivisionIds.length > 0) {
    const selectedDivs = selectedDivisionIds
      .map((id) => world.divisions[id])
      .filter((d): d is NonNullable<typeof d> => Boolean(d));

    if (selectedDivs.length > 0) {
      const originState = world.states[selectedDivs[0].stateId];
      const allInSameState = originState
        ? Object.values(world.divisions).filter(
            (d) => d.owner === world.playerTag && d.stateId === originState.id,
          )
        : selectedDivs;

      const avgOrgPct = Math.round(
        (selectedDivs.reduce((s, d) => s + d.org / DIVISION_TEMPLATES[d.archetype].maxOrg, 0) /
          selectedDivs.length) *
          100,
      );
      const avgStrPct = Math.round(
        selectedDivs.reduce((s, d) => s + d.strength, 0) / selectedDivs.length,
      );
      const activeOrder = selectedDivs.find((d) => d.order)?.order ?? null;
      const destState = activeOrder
        ? world.states[activeOrder.path[activeOrder.path.length - 1]]
        : null;

      return (
        <aside className="fixed bottom-2 inset-x-2 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-20 pointer-events-auto">
          <div className="hoi-panel rounded-lg p-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2b3745]">
              <div className="flex items-center gap-2 min-w-0">
                <FlagBadge tag={playerCountry.tag} color={playerCountry.color} width={26} height={17} />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-[#f4ecd8] truncate">
                    已选 {selectedDivs.length} 个师 · {originState?.name ?? ''}
                  </h3>
                  <p className="text-[11px] text-[#98a1ab] truncate">
                    {destState
                      ? activeOrder?.isSpearhead
                        ? `突击矛头 → ${destState.name}（剩余 ${activeOrder.path.length} 州）`
                        : `正在前往 ${destState.name}（进度 ${Math.round(activeOrder?.progress ?? 0)}%）`
                      : '可轻触目标行军，或点「画突击箭头」单指划路线'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearSelection}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                aria-label="取消选中部队"
              >
                <X className="w-4 h-4 text-[#9aa3ad]" />
              </button>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2.5 text-[11px] tabular-nums">
              <div>
                <div className="flex justify-between text-[#a9b3bd]">
                  <span>平均组织度</span>
                  <span className="text-[#72d995] font-semibold">{avgOrgPct}%</span>
                </div>
                <div className="h-1.5 rounded bg-[#10161c] mt-1 overflow-hidden">
                  <div className="h-full bg-[#4ade80]" style={{ width: `${avgOrgPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[#a9b3bd]">
                  <span>平均兵力/装备</span>
                  <span className="text-[#e8b854] font-semibold">{avgStrPct}%</span>
                </div>
                <div className="h-1.5 rounded bg-[#10161c] mt-1 overflow-hidden">
                  <div className="h-full bg-[#e5a93c]" style={{ width: `${avgStrPct}%` }} />
                </div>
              </div>
            </div>

            {/* Interactive split-stack chips */}
            <div className="mt-2 flex flex-wrap gap-1.5 max-h-16 overflow-y-auto hoi-scroll">
              {allInSameState.map((div) => {
                const isPicked = selectedDivisionIds.includes(div.id);
                return (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => toggleDivisionInSelection(div.id)}
                    className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer transition ${
                      isPicked
                        ? 'bg-[#28362c] border-[#5ca876] text-[#e8f8ed]'
                        : 'bg-[#121820] border-[#293440] text-[#848f9b]'
                    }`}
                  >
                    {div.name} ({DIVISION_TEMPLATES[div.archetype].shortCode})
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                id="btn-arm-move"
                type="button"
                onClick={() => setCommandMoveArmed(!commandMoveArmed)}
                className={`flex-1 py-2 px-2.5 rounded text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  commandMoveArmed ? 'hoi-btn-brass' : 'hoi-btn'
                }`}
              >
                <Navigation className="w-3.5 h-3.5 shrink-0" />
                <span>{commandMoveArmed ? '轻触目标…' : '行军/进攻'}</span>
              </button>

              <button
                id="btn-arm-spearhead"
                type="button"
                onClick={() => setSpearheadDrawMode(!spearheadDrawMode)}
                className={`flex-1 py-2 px-2.5 rounded text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  spearheadDrawMode ? 'hoi-btn-brass' : 'hoi-btn'
                }`}
              >
                <PencilLine className="w-3.5 h-3.5 shrink-0 text-[#f3cb68]" />
                <span>{spearheadDrawMode ? '划定中…' : '画突击箭头'}</span>
              </button>

              <button
                id="btn-halt-units"
                type="button"
                onClick={haltSelectedDivisions}
                className="hoi-btn py-2 px-2.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <OctagonX className="w-3.5 h-3.5 text-[#e07b7b]" />
                <span>停止</span>
              </button>
            </div>
          </div>
        </aside>
      );
    }
  }

  // Priority 3: State Inspector (with Encirclement Warning, Air Wings & Quick Construction!)
  if (selectedStateId && world.states[selectedStateId]) {
    const state = world.states[selectedStateId];
    const controller = world.countries[state.controller];
    const owner = world.countries[state.owner];
    const terrain = TERRAIN_MODIFIERS[state.terrain] ?? TERRAIN_MODIFIERS.plains;
    const isPlayerControlled = state.controller === world.playerTag;
    const isAtWar = playerCountry.atWarWith.includes(state.controller);

    const stateDivs = Object.values(world.divisions).filter((d) => d.stateId === state.id);
    const playerDivsHere = stateDivs.filter((d) => d.owner === world.playerTag);
    const queuedCount = playerCountry.constructionQueue.filter((t) => t.stateId === state.id).length;
    const localWings = Object.values(world.airWings).filter(
      (w) => w.stateId === state.id && w.owner === world.playerTag,
    );
    const localAirTotal = localWings.reduce((s, w) => s + Math.round(w.fighters + w.cas), 0);

    const handleQuickDeployAir = () => {
      const f = Math.min(40, Math.floor(playerCountry.stockpile.fighter));
      const c = Math.min(20, Math.floor(playerCountry.stockpile.cas));
      if (f <= 0 && c <= 0) {
        setActiveModal('air_navy');
        return;
      }
      deployAirWing(state.id, f, c);
    };

    return (
      <aside className="fixed bottom-2 inset-x-2 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-20 pointer-events-auto">
        <div className="hoi-panel rounded-lg p-3">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#2b3745]">
            <div className="flex items-center gap-2 min-w-0">
              <FlagBadge tag={state.controller} color={controller?.color} width={30} height={19} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-serif-military font-bold text-sm text-[#f4ecd8] truncate">
                    {state.name}
                  </h3>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#232d38] text-[#c8cfd6]">
                    {terrain.label}
                  </span>
                  {state.isEncircled && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#5c1c1c] text-[#fecaca] border border-[#b84444] inline-flex items-center gap-0.5 font-semibold">
                      <AlertTriangle className="w-2.5 h-2.5" />
                      断补被围
                    </span>
                  )}
                  {localAirTotal > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#163047] text-[#9ad5ff] border border-[#3e7cb0]">
                      ✈ {localAirTotal}
                    </span>
                  )}
                  {queuedCount > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2a3322] text-[#a7e09b] border border-[#4e7a48]">
                      施工中 {queuedCount}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#98a1ab] truncate">
                  控制：{controller?.name ?? state.controller}
                  {state.controller !== state.owner && `（原属 ${owner?.name ?? state.owner}）`}
                  {' · '}胜利点 {state.victoryPoints}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearSelection}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
              aria-label="关闭州详情"
            >
              <X className="w-4 h-4 text-[#9aa3ad]" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[11px] tabular-nums">
            <div className="bg-[#11171e] border border-[#26313d] rounded py-1">
              <div className="text-[9px] text-[#87919c]">民厂</div>
              <div className="font-bold text-[#ece5d5]">{state.civFactories}</div>
            </div>
            <div className="bg-[#11171e] border border-[#26313d] rounded py-1">
              <div className="text-[9px] text-[#87919c]">军厂</div>
              <div className="font-bold text-[#e6c473]">{state.milFactories}</div>
            </div>
            <div className="bg-[#11171e] border border-[#26313d] rounded py-1">
              <div className="text-[9px] text-[#87919c]">基建</div>
              <div className="font-bold text-[#9ac2e6]">{state.infrastructure}/10</div>
            </div>
            <div className="bg-[#11171e] border border-[#26313d] rounded py-1">
              <div className="text-[9px] text-[#87919c]">要塞</div>
              <div className="font-bold text-[#e8be6b]">{state.fortLevel}/5</div>
            </div>
            <div className="bg-[#11171e] border border-[#26313d] rounded py-1">
              <div className="text-[9px] text-[#87919c] flex items-center justify-center gap-0.5">
                <Truck className="w-2.5 h-2.5" />
                补给
              </div>
              <div
                className={`font-bold ${
                  state.isEncircled
                    ? 'text-[#f87171]'
                    : state.supplyLevel >= 80
                      ? 'text-[#6bd48e]'
                      : state.supplyLevel >= 50
                        ? 'text-[#e5b84b]'
                        : 'text-[#e86666]'
                }`}
              >
                {state.supplyLevel}%
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {playerDivsHere.length > 0 && (
              <button
                id="btn-select-state-divisions"
                type="button"
                onClick={() => selectDivisions(playerDivsHere.map((d) => d.id), true)}
                className="hoi-btn-brass py-1.5 px-2.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>指挥驻军 ({playerDivsHere.length})</span>
              </button>
            )}

            {isPlayerControlled ? (
              <>
                <button
                  id="btn-build-civ"
                  type="button"
                  onClick={() => queueConstruction(state.id, 'civ')}
                  className="hoi-btn py-1.5 px-2 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Building2 className="w-3 h-3 text-[#9ac2e6]" />
                  <span>建民厂</span>
                </button>
                <button
                  id="btn-build-mil"
                  type="button"
                  onClick={() => queueConstruction(state.id, 'mil')}
                  className="hoi-btn py-1.5 px-2 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Factory className="w-3 h-3 text-[#e6c473]" />
                  <span>建军厂</span>
                </button>
                <button
                  id="btn-build-fort"
                  type="button"
                  disabled={state.fortLevel >= 5}
                  onClick={() => queueConstruction(state.id, 'fort')}
                  className="hoi-btn py-1.5 px-2 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Castle className="w-3 h-3 text-[#e8be6b]" />
                  <span>修要塞</span>
                </button>
                <button
                  id="btn-state-deploy-air"
                  type="button"
                  onClick={handleQuickDeployAir}
                  className="hoi-btn py-1.5 px-2 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Plane className="w-3 h-3 text-[#7cc3fa]" />
                  <span>派空军</span>
                </button>
              </>
            ) : (
              <>
                <span className="text-[11px] text-[#a5adb7] mr-auto">
                  当地驻军：{stateDivs.length} 个师
                </span>
                {!isAtWar && !controller?.capitulated ? (
                  <button
                    id="btn-state-declare-war"
                    type="button"
                    onClick={() => declareWar(state.controller)}
                    className="hoi-btn-crimson py-1.5 px-3 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>向 {controller?.name ?? state.controller} 宣战</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-[#f07575] px-2 py-1 rounded bg-[#3b1c1c] border border-[#8a3232]">
                    交战中 · 选中邻近我军可进攻
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
    );
  }

  return null;
}
