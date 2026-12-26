import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Factory,
  Home,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Swords,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import {
  DIVISION_TEMPLATES,
  EQUIPMENT_CATALOG,
  getFocusTreeForCountry,
} from '../engine';
import type { DivisionArchetype, NationalFocusDef } from '../engine';
import {
  ASSET_MANIFEST,
  assetLoader,
  gameEngine,
  useGameStore,
} from '../store/gameStore';
import { FlagBadge } from './FlagBadge';

function FocusIcon({ iconKey }: { iconKey: string }) {
  const url = assetLoader.getAssetUrl('icon', iconKey);
  const [failed, setFailed] = useState(false);

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={iconKey}
        onError={() => setFailed(true)}
        className="w-9 h-9 rounded border border-[#5a6978] object-contain bg-[#10161c] p-0.5 shrink-0"
      />
    );
  }

  return (
    <div className="w-9 h-9 rounded border border-[#5a4e32] bg-gradient-to-b from-[#2b261b] to-[#171b22] flex items-center justify-center shrink-0">
      <Sparkles className="w-4 h-4 text-[#d5b15c]" />
    </div>
  );
}

function describeFocusEffects(def: NationalFocusDef): string[] {
  const eff = def.effect;
  const tags: string[] = [];
  if (eff.politicalPower) tags.push(`政治点数 +${eff.politicalPower}`);
  if (eff.manpower) tags.push(`人力 +${Math.round(eff.manpower / 10000)}万`);
  if (eff.addCiv) tags.push(`民用工厂 +${eff.addCiv}`);
  if (eff.addMil) tags.push(`军用工厂 +${eff.addMil}`);
  if (eff.armyAttackBonus) tags.push(`陆军进攻 +${Math.round(eff.armyAttackBonus * 100)}%`);
  if (eff.armyDefenseBonus) tags.push(`陆军防御 +${Math.round(eff.armyDefenseBonus * 100)}%`);
  if (eff.spawnDivisions) {
    for (const sp of eff.spawnDivisions) {
      tags.push(`+${sp.count} ${DIVISION_TEMPLATES[sp.archetype].name}`);
    }
  }
  if (eff.annexStateOwner) tags.push(`吞并 ${eff.annexStateOwner}`);
  if (eff.warGoalAgainst) tags.push(`宣战理由：${eff.warGoalAgainst}`);
  return tags;
}

export function ManagementModals() {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  // Subscribe only when modal is open (lightweight revision checks)
  useGameStore((s) => s.focusRev);
  useGameStore((s) => s.productionRev);
  useGameStore((s) => s.diplomacyRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.logsRev);

  const startFocus = useGameStore((s) => s.startFocus);
  const adjustProduction = useGameStore((s) => s.adjustProduction);
  const trainDivision = useGameStore((s) => s.trainDivision);
  const declareWar = useGameStore((s) => s.declareWar);
  const quickSaveToBrowser = useGameStore((s) => s.quickSaveToBrowser);
  const quickLoadFromBrowser = useGameStore((s) => s.quickLoadFromBrowser);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const showToast = useGameStore((s) => s.showToast);

  const [deployStateId, setDeployStateId] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (activeModal === 'none') return null;

  const world = gameEngine.getWorld();
  const country = world.countries[world.playerTag];
  const summary = gameEngine.getCountrySummary(world.playerTag);
  const ownedStates = Object.values(world.states).filter((s) => s.controller === country.tag);
  const effectiveDeployId =
    deployStateId && world.states[deployStateId]?.controller === country.tag
      ? deployStateId
      : ownedStates[0]?.id ?? country.capitalStateId;

  const modalTitle: Record<typeof activeModal, string> = {
    focus: `${country.name} · 国家国策树`,
    production: '军工生产与新师整编',
    diplomacy: '欧洲外交与宣战',
    save: '存档 / 读档（JSON）',
    logs: '战区态势战报',
    assets: '本地 HOI4 素材与地图管线',
  };

  const handleDownloadJson = () => {
    const json = gameEngine.exportSaveJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoi4_europe_${country.tag}_${world.clock.year}-${String(world.clock.month).padStart(2, '0')}-${String(world.clock.day).padStart(2, '0')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 存档文件');
  };

  const handleUploadJson = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importSaveJson(String(reader.result ?? ''));
      if (!res.ok) setImportError(res.error ?? '导入失败');
      else {
        setImportError(null);
        setActiveModal('none');
      }
    };
    reader.readAsText(file);
  };

  const handleCopyCommand = async () => {
    const cmd = 'python scripts/extract_hoi4.py';
    try {
      await navigator.clipboard.writeText(cmd);
      showToast('已复制提取命令到剪贴板');
    } catch {
      showToast('请手动复制命令：python scripts/extract_hoi4.py');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => setActiveModal('none')}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle[activeModal]}
        className="hoi-panel w-full sm:max-w-2xl max-h-[84vh] rounded-t-xl sm:rounded-lg flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3 border-b border-[#2c3846] flex items-center justify-between bg-[#151d26]">
          <h2 className="font-serif-military font-bold text-base text-[#f4ecd8]">
            {modalTitle[activeModal]}
          </h2>
          <button
            id="btn-close-modal"
            type="button"
            onClick={() => setActiveModal('none')}
            className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
            aria-label="关闭窗口"
          >
            <X className="w-4 h-4 text-[#a9b2bc]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto hoi-scroll p-4 space-y-4">
          {/* 1. NATIONAL FOCUS TREE */}
          {activeModal === 'focus' && (() => {
            const tree = getFocusTreeForCountry(country.tag);
            const rows = Array.from(new Set(tree.map((f) => f.row))).sort((a, b) => a - b);
            return (
              <div className="space-y-4">
                {country.activeFocus && (
                  <div className="rounded-md bg-[#1a261f] border border-[#447d58] p-3">
                    <div className="flex justify-between text-xs font-semibold text-[#c5f2d4]">
                      <span>
                        正在执行：{tree.find((f) => f.id === country.activeFocus?.focusId)?.name}
                      </span>
                      <span className="tabular-nums">
                        {country.activeFocus.daysCompleted} / {country.activeFocus.totalDays} 天
                      </span>
                    </div>
                    <div className="mt-2 h-2 rounded bg-[#0f1612] overflow-hidden">
                      <div
                        className="h-full bg-[#53b875]"
                        style={{
                          width: `${Math.min(
                            100,
                            (country.activeFocus.daysCompleted / country.activeFocus.totalDays) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {rows.map((rowIdx) => (
                  <div key={rowIdx} className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8e97a3]">
                      第 {rowIdx + 1} 阶段国策
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {tree
                        .filter((f) => f.row === rowIdx)
                        .map((def) => {
                          const completed = country.completedFocuses.includes(def.id);
                          const isRunning = country.activeFocus?.focusId === def.id;
                          const prereqOk = def.prerequisites.every((p) =>
                            country.completedFocuses.includes(p),
                          );
                          const canStart = !completed && !isRunning && !country.activeFocus && prereqOk;
                          const effects = describeFocusEffects(def);

                          return (
                            <div
                              key={def.id}
                              className={`rounded-md p-3 border flex flex-col justify-between gap-2.5 ${
                                completed
                                  ? 'bg-[#17241c] border-[#427a56]'
                                  : isRunning
                                    ? 'bg-[#262317] border-[#d5b15c]'
                                    : prereqOk
                                      ? 'bg-[#161e27] border-[#364556]'
                                      : 'bg-[#11161c] border-[#232c36] opacity-70'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <FocusIcon iconKey={def.iconKey} />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <h3 className="font-bold text-sm text-[#f2ead8] truncate">
                                      {def.name}
                                    </h3>
                                    <span className="text-[11px] text-[#c9a556] tabular-nums shrink-0">
                                      {def.days}天
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#9ca5b0] mt-1 leading-relaxed">
                                    {def.description}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-1">
                                {effects.map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-[#10161c] border border-[#2d3947] text-[#d9d2c2]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                {completed ? (
                                  <span className="text-xs text-[#6ed491] flex items-center gap-1 font-medium">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    已完成
                                  </span>
                                ) : isRunning ? (
                                  <span className="text-xs text-[#e8c468] font-medium">
                                    进行中…
                                  </span>
                                ) : !prereqOk ? (
                                  <span className="text-[11px] text-[#838d98] flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    需先完成前置国策
                                  </span>
                                ) : (
                                  <button
                                    id={`btn-start-focus-${def.id}`}
                                    type="button"
                                    disabled={!canStart}
                                    onClick={() => startFocus(def.id)}
                                    className="hoi-btn-brass w-full py-1.5 rounded text-xs font-semibold cursor-pointer"
                                  >
                                    启动此国策
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* 2. PRODUCTION & DIVISION TRAINING */}
          {activeModal === 'production' && (
            <div className="space-y-5">
              {/* Military Factories Allocation */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e6c473] flex items-center gap-1.5">
                    <Factory className="w-4 h-4" />
                    军工生产线（每日 00:00 结算产出）
                  </span>
                  <span className="tabular-nums text-[#cfd5dc]">
                    空闲军厂：<strong className="text-[#f2cc64]">{summary.freeMil}</strong> /{' '}
                    {summary.milFactories}
                  </span>
                </div>

                <div className="space-y-2">
                  {country.productionLines.map((line) => {
                    const meta = EQUIPMENT_CATALOG[line.equipment];
                    const dailyOut = (line.assignedMil * meta.dailyOutputPerMil * line.efficiency).toFixed(1);
                    const stock = Math.floor(country.stockpile[line.equipment] ?? 0);
                    return (
                      <div
                        key={line.equipment}
                        className="rounded-md bg-[#141c24] border border-[#2a3644] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#ece5d5]">{meta.name}</div>
                          <div className="text-[11px] text-[#98a1ab] tabular-nums">
                            库存 <strong className="text-[#e6c473]">{stock}</strong> · 日产{' '}
                            <strong className="text-[#72d995]">+{dailyOut}</strong> · 效率{' '}
                            {Math.round(line.efficiency * 100)}%
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={line.assignedMil <= 0}
                            onClick={() => adjustProduction(line.equipment, -1)}
                            className="hoi-btn w-8 h-8 rounded flex items-center justify-center cursor-pointer"
                            aria-label={`减少 ${meta.name} 军厂`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center font-bold tabular-nums text-sm">
                            {line.assignedMil}
                          </span>
                          <button
                            type="button"
                            disabled={summary.freeMil <= 0}
                            onClick={() => adjustProduction(line.equipment, 1)}
                            className="hoi-btn w-8 h-8 rounded flex items-center justify-center cursor-pointer"
                            aria-label={`增加 ${meta.name} 军厂`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Recruit New Divisions */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#e6c473] flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    组建新师（消耗库存与人力）
                  </span>
                  <label className="text-xs text-[#a5aeb8] flex items-center gap-1.5">
                    <span>部署地：</span>
                    <select
                      value={effectiveDeployId}
                      onChange={(e) => setDeployStateId(e.target.value)}
                      className="bg-[#10161c] border border-[#344252] rounded px-2 py-1 text-xs text-[#ece5d5]"
                    >
                      {ownedStates.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(['infantry', 'armor', 'motorized', 'mountain'] as DivisionArchetype[]).map((arch) => {
                    const tmpl = DIVISION_TEMPLATES[arch];
                    const eqText = Object.entries(tmpl.equipmentCost)
                      .map(([k, v]) => `${EQUIPMENT_CATALOG[k as keyof typeof EQUIPMENT_CATALOG].name}${v}`)
                      .join(' · ');
                    return (
                      <div
                        key={arch}
                        className="rounded-md bg-[#141c24] border border-[#2a3644] p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-[#f2ead8]">{tmpl.name}</span>
                            <span className="text-[11px] text-[#98a1ab] tabular-nums">
                              {tmpl.trainingDays}天 · 组织度 {tmpl.maxOrg}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8d96a1] mt-1 tabular-nums">
                            软攻 {tmpl.softAttack} / 硬攻 {tmpl.hardAttack} / 突破 {tmpl.breakthrough}
                          </div>
                          <div className="text-[10px] text-[#b4a98f] mt-0.5">
                            人力 {tmpl.manpowerCost.toLocaleString()} · {eqText}
                          </div>
                        </div>
                        <button
                          id={`btn-train-${arch}`}
                          type="button"
                          onClick={() => trainDivision(arch, effectiveDeployId)}
                          className="hoi-btn-brass py-1.5 rounded text-xs font-semibold cursor-pointer"
                        >
                          加入整编队列
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Active Training Queue */}
                {country.trainingQueue.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold text-[#98a1ab]">正在整编中</div>
                    {country.trainingQueue.map((task) => {
                      const pct = Math.round(((task.totalDays - task.daysRemaining) / task.totalDays) * 100);
                      return (
                        <div
                          key={task.id}
                          className="rounded bg-[#10161c] border border-[#273240] px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex justify-between">
                            <span>
                              {DIVISION_TEMPLATES[task.archetype].name} →{' '}
                              {world.states[task.deployStateId]?.name ?? task.deployStateId}
                            </span>
                            <span className="tabular-nums text-[#e6c473]">剩 {task.daysRemaining} 天</span>
                          </div>
                          <div className="mt-1 h-1.5 rounded bg-[#1d2630] overflow-hidden">
                            <div className="h-full bg-[#c9a556]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 3. DIPLOMACY */}
          {activeModal === 'diplomacy' && (
            <div className="space-y-3">
              {country.atWarWith.length > 0 && (
                <div className="rounded-md bg-[#331919] border border-[#963636] p-3 text-xs text-[#ffd2d2]">
                  <strong className="flex items-center gap-1.5 text-sm mb-1">
                    <Swords className="w-4 h-4 text-[#f06565]" />
                    当前正与以下国家交战
                  </strong>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {country.atWarWith.map((enemyTag) => (
                      <span
                        key={enemyTag}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-black/35 border border-[#a84242]"
                      >
                        <FlagBadge
                          tag={enemyTag}
                          color={world.countries[enemyTag]?.color}
                          width={20}
                          height={13}
                        />
                        <span>{world.countries[enemyTag]?.name ?? enemyTag}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {Object.values(world.countries)
                  .filter((c) => c.tag !== country.tag)
                  .sort((a, b) => Number(a.capitulated) - Number(b.capitulated))
                  .map((other) => {
                    const otherSum = gameEngine.getCountrySummary(other.tag);
                    const atWar = country.atWarWith.includes(other.tag);
                    const hasGoal = country.warGoalsAgainst.includes(other.tag);
                    return (
                      <div
                        key={other.tag}
                        className="rounded-md bg-[#141c24] border border-[#2a3644] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FlagBadge tag={other.tag} color={other.color} width={30} height={19} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-sm text-[#ece5d5] truncate">
                                {other.name}
                              </span>
                              {hasGoal && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#4a3519] text-[#f2cb63] border border-[#966e2c]">
                                  拥有宣战理由
                                </span>
                              )}
                              {other.capitulated && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2a2f36] text-[#98a1ab]">
                                  已投降
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#8d96a1] tabular-nums">
                              控制 {otherSum.controlledStates} 州 · 工厂{' '}
                              {otherSum.civFactories + otherSum.milFactories} · 陆军{' '}
                              {otherSum.divisionCount} 师
                            </div>
                          </div>
                        </div>

                        {other.capitulated ? (
                          <span className="text-xs text-[#7c8590]">—</span>
                        ) : atWar ? (
                          <span className="text-xs font-bold text-[#f07070] px-2 py-1 rounded bg-[#3b1c1c] border border-[#8a3232] shrink-0">
                            交战中
                          </span>
                        ) : (
                          <button
                            id={`btn-war-${other.tag}`}
                            type="button"
                            onClick={() => declareWar(other.tag)}
                            className="hoi-btn-crimson px-3 py-1.5 rounded text-xs font-semibold shrink-0 cursor-pointer"
                          >
                            宣战
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* 4. SAVE / LOAD JSON */}
          {activeModal === 'save' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  id="btn-quicksave"
                  type="button"
                  onClick={() => quickSaveToBrowser()}
                  className="hoi-btn-brass py-3 px-4 rounded font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>快速保存到浏览器</span>
                </button>
                <button
                  id="btn-quickload"
                  type="button"
                  onClick={() => quickLoadFromBrowser()}
                  className="hoi-btn py-3 px-4 rounded font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#d5b15c]" />
                  <span>读取浏览器快速存档</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  id="btn-export-json"
                  type="button"
                  onClick={handleDownloadJson}
                  className="hoi-btn py-2.5 px-4 rounded text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#85cf9a]" />
                  <span>导出 .json 存档文件</span>
                </button>
                <button
                  id="btn-import-json"
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="hoi-btn py-2.5 px-4 rounded text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#9ac2e6]" />
                  <span>导入 .json 存档文件</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => handleUploadJson(e.target.files?.[0])}
                />
              </div>

              {importError && <p className="text-xs text-[#f07b7b]">{importError}</p>}

              <div className="pt-2 border-t border-[#283442]">
                <button
                  id="btn-return-menu"
                  type="button"
                  onClick={returnToMenu}
                  className="hoi-btn w-full py-2.5 rounded text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Home className="w-4 h-4 text-[#c9a556]" />
                  <span>返回 1936 选国大厅</span>
                </button>
              </div>
            </div>
          )}

          {/* 5. WAR LOGS */}
          {activeModal === 'logs' && (
            <div className="space-y-1.5">
              {world.logs.length === 0 ? (
                <p className="text-xs text-[#8e97a3]">暂无战报记录。</p>
              ) : (
                world.logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded bg-[#121920] border border-[#25303d] px-3 py-2 text-xs flex items-start gap-2.5"
                  >
                    <span className="text-[11px] text-[#c9a556] tabular-nums shrink-0">
                      {entry.dateLabel}
                    </span>
                    <span className="text-[#e2dbcb] leading-relaxed">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 6. LOCAL HOI4 ASSETS PIPELINE GUIDE */}
          {activeModal === 'assets' && (
            <div className="space-y-3 text-xs text-[#c7cfd8] leading-relaxed">
              <div className="rounded-md bg-[#141c24] border border-[#2c3948] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-[#f2ead8]">
                    当前素材来源：
                    {ASSET_MANIFEST.source === 'hoi4_local'
                      ? '本地 HOI4 提取实材'
                      : '内置 1936 欧洲矢量回退'}
                  </div>
                  <div className="text-[#98a1ab] mt-0.5 tabular-nums">
                    已提取资源：{ASSET_MANIFEST.stats.extracted} 项 · 矢量回退：{ASSET_MANIFEST.stats.missing} 项
                  </div>
                </div>
                <span
                  className={`px-2 py-1 rounded font-semibold shrink-0 ${
                    ASSET_MANIFEST.source === 'hoi4_local'
                      ? 'bg-[#1e3b29] text-[#85e0a3] border border-[#448a5e]'
                      : 'bg-[#2a313b] text-[#e6c473] border border-[#6e5c31]'
                  }`}
                >
                  {ASSET_MANIFEST.source === 'hoi4_local' ? '实材已就绪' : '安全回退中'}
                </span>
              </div>

              <p>
                在本机克隆此仓库后，运行下方只读提取脚本，将自动寻找你的 Steam / 本地《钢铁雄心4》目录，把国旗、兵牌、顶栏/国策图标与
                1936 领袖头像转码为轻量化 WebP 至 <code className="text-[#e6c473]">public/assets/hoi4/</code>（已列入{' '}
                <code className="text-[#e6c473]">.gitignore</code>），并把原版省份合并为州级简化多边形：
              </p>

              <div className="rounded bg-[#0c1116] border border-[#2b3745] p-2.5 flex items-center justify-between gap-2 font-mono text-[11px] text-[#e8d59e]">
                <div className="flex items-center gap-2 overflow-x-auto">
                  <Terminal className="w-4 h-4 text-[#c9a556] shrink-0" />
                  <code>pip install pillow &amp;&amp; python scripts/extract_hoi4.py</code>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCommand}
                  className="hoi-btn px-2 py-1 rounded text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>复制</span>
                </button>
              </div>

              <p className="text-[#8e97a3]">
                如需显式指定目录，可附加{' '}
                <code className="text-[#cfd5dc]">--hoi4-dir &quot;D:/SteamLibrary/steamapps/common/Hearts of Iron IV&quot;</code>。
                原版目录全程只读，缺失 DLC 路径会自动跳过并由 Canvas 矢量绘制兜底。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
