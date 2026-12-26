import { useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Crosshair,
  Download,
  Factory,
  Handshake,
  Home,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Shield,
  Sparkles,
  Square,
  Swords,
  Terminal,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  CONSCRIPTION_LAWS,
  CONSTRUCTION_CATALOG,
  DIVISION_TEMPLATES,
  ECONOMY_LAWS,
  EQUIPMENT_CATALOG,
  FACTIONS_META,
  SUPPORT_COMPANIES,
  computeFrontlineStates,
  getEffectiveDivisionStats,
  getFocusTreeForCountry,
} from '../engine';
import type {
  ConscriptionLawId,
  ConstructionKind,
  DivisionArchetype,
  EconomyLawId,
  NationalFocusDef,
  SupportCompanyId,
} from '../engine';
import {
  ASSET_MANIFEST,
  assetLoader,
  gameEngine,
  useGameStore,
} from '../store/gameStore';
import { AirNavyPanel } from './AirNavyPanel';
import { FlagBadge } from './FlagBadge';
import { TechTreePanel } from './TechTreePanel';
import { WarStatsPanel } from './WarStatsPanel';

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
  if (eff.armyXp) tags.push(`陆军经验 +${eff.armyXp}`);
  if (eff.addCiv) tags.push(`民用工厂 +${eff.addCiv}`);
  if (eff.addMil) tags.push(`军用工厂 +${eff.addMil}`);
  if (eff.addFortLevels) tags.push(`陆地要塞 +${eff.addFortLevels}`);
  if (eff.addNavalPower) tags.push(`海军战力 +${eff.addNavalPower}`);
  if (eff.addFighters) tags.push(`战斗机 +${eff.addFighters}`);
  if (eff.addCas) tags.push(`CAS攻击机 +${eff.addCas}`);
  if (eff.armyAttackBonus) tags.push(`陆军进攻 +${Math.round(eff.armyAttackBonus * 100)}%`);
  if (eff.armyDefenseBonus) tags.push(`陆军防御 +${Math.round(eff.armyDefenseBonus * 100)}%`);
  if (eff.spawnDivisions) {
    for (const sp of eff.spawnDivisions) {
      tags.push(`+${sp.count} ${DIVISION_TEMPLATES[sp.archetype].name}`);
    }
  }
  if (eff.annexStateOwner) tags.push(`吞并 ${eff.annexStateOwner}`);
  if (eff.inviteFactionTag) tags.push(`邀请 ${eff.inviteFactionTag} 入盟`);
  if (eff.warGoalAgainst) tags.push(`宣战理由：${eff.warGoalAgainst}`);
  return tags;
}

export function ManagementModals() {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  useGameStore((s) => s.focusRev);
  useGameStore((s) => s.productionRev);
  useGameStore((s) => s.diplomacyRev);
  useGameStore((s) => s.countryRev);
  useGameStore((s) => s.unitsRev);
  useGameStore((s) => s.logsRev);

  const startFocus = useGameStore((s) => s.startFocus);
  const adjustProduction = useGameStore((s) => s.adjustProduction);
  const queueConstruction = useGameStore((s) => s.queueConstruction);
  const cancelConstruction = useGameStore((s) => s.cancelConstruction);
  const trainDivision = useGameStore((s) => s.trainDivision);
  const addTemplateSupport = useGameStore((s) => s.addTemplateSupport);
  const setConscriptionLaw = useGameStore((s) => s.setConscriptionLaw);
  const setEconomyLaw = useGameStore((s) => s.setEconomyLaw);
  const inviteToFaction = useGameStore((s) => s.inviteToFaction);
  const declareWar = useGameStore((s) => s.declareWar);
  const assignBattlePlan = useGameStore((s) => s.assignBattlePlan);
  const setBattlePlanMode = useGameStore((s) => s.setBattlePlanMode);
  const assignGeneralToPlan = useGameStore((s) => s.assignGeneralToPlan);
  const deleteBattlePlan = useGameStore((s) => s.deleteBattlePlan);
  const selectDivisions = useGameStore((s) => s.selectDivisions);
  const focusOnState = useGameStore((s) => s.focusOnState);
  const quickSaveToBrowser = useGameStore((s) => s.quickSaveToBrowser);
  const quickLoadFromBrowser = useGameStore((s) => s.quickLoadFromBrowser);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const showToast = useGameStore((s) => s.showToast);

  const [prodTab, setProdTab] = useState<'military' | 'construction' | 'recruit'>('military');
  const [buildStateId, setBuildStateId] = useState<string>('');
  const [deployStateId, setDeployStateId] = useState<string>('');
  const [planTargetTag, setPlanTargetTag] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (activeModal === 'none') return null;

  const world = gameEngine.getWorld();
  const country = world.countries[world.playerTag];
  const summary = gameEngine.getCountrySummary(world.playerTag);
  const econLaw = ECONOMY_LAWS[country.economyLaw];
  const ownedStates = Object.values(world.states).filter((s) => s.controller === country.tag);
  const effectiveDeployId =
    deployStateId && world.states[deployStateId]?.controller === country.tag
      ? deployStateId
      : ownedStates[0]?.id ?? country.capitalStateId;
  const effectiveBuildId =
    buildStateId && world.states[buildStateId]?.controller === country.tag
      ? buildStateId
      : ownedStates[0]?.id ?? country.capitalStateId;

  const modalTitle: Record<typeof activeModal, string> = {
    focus: `${country.name} · 凯撒世界国策树`,
    tech: `${country.name} · 科技树与陆军学说`,
    production: '军工生产 · 建造与编制设计',
    air_navy: `${country.name} · 战区空军与制海权`,
    army: `陆军总司令部与名将 · 共 ${summary.divisionCount} 师`,
    laws: `${country.name} · 内政与国家法案`,
    diplomacy: '凯撒世界欧洲阵营外交',
    stats: '战损统计与列强国力曲线',
    save: '存档 / 读档（JSON v3）',
    logs: '战区态势战报',
    assets: '本地 HOI4 / KR 素材提取管线',
  };

  const handleDownloadJson = () => {
    const json = gameEngine.exportSaveJson();
    const filename = `kr_europe_${country.tag}_${world.clock.year}-${String(world.clock.month).padStart(2, '0')}-${String(world.clock.day).padStart(2, '0')}.json`;
    const bridge = (
      window as unknown as {
        AndroidBridge?: { saveTextFile?: (name: string, content: string) => boolean };
      }
    ).AndroidBridge;
    if (bridge?.saveTextFile) {
      bridge.saveTextFile(filename, json);
      showToast('正在打开系统保存窗口…');
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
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
        className="hoi-panel w-full sm:max-w-2xl max-h-[85vh] rounded-t-xl sm:rounded-lg flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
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
          {activeModal === 'tech' && <TechTreePanel />}
          {activeModal === 'air_navy' && <AirNavyPanel />}
          {activeModal === 'stats' && <WarStatsPanel />}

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

          {/* 2. PRODUCTION, CIVILIAN CONSTRUCTION & TEMPLATE DESIGNER */}
          {activeModal === 'production' && (
            <div className="space-y-4">
              {/* Sub-Tabs */}
              <div className="grid grid-cols-3 gap-1.5 bg-[#10161c] p-1 rounded border border-[#293543]">
                <button
                  id="tab-prod-military"
                  type="button"
                  onClick={() => setProdTab('military')}
                  className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    prodTab === 'military' ? 'bg-[#a6853c] text-[#11161c]' : 'text-[#a8b0b9]'
                  }`}
                >
                  军工产线 ({summary.milFactories})
                </button>
                <button
                  id="tab-prod-construction"
                  type="button"
                  onClick={() => setProdTab('construction')}
                  className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    prodTab === 'construction' ? 'bg-[#a6853c] text-[#11161c]' : 'text-[#a8b0b9]'
                  }`}
                >
                  民厂建造 ({country.constructionQueue.length})
                </button>
                <button
                  id="tab-prod-recruit"
                  type="button"
                  onClick={() => setProdTab('recruit')}
                  className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    prodTab === 'recruit' ? 'bg-[#a6853c] text-[#11161c]' : 'text-[#a8b0b9]'
                  }`}
                >
                  征兵与编制
                </button>
              </div>

              {/* Tab A: Military Production */}
              {prodTab === 'military' && (
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="font-semibold text-[#e6c473] flex items-center gap-1.5">
                      <Factory className="w-4 h-4" />
                      经济法案产出倍率 ×{econLaw.milOutputMult.toFixed(2)}
                    </span>
                    <span className="tabular-nums text-[#cfd5dc]">
                      空闲军厂：<strong className="text-[#f2cc64]">{summary.freeMil}</strong> /{' '}
                      {summary.milFactories}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {country.productionLines.map((line) => {
                      const meta = EQUIPMENT_CATALOG[line.equipment];
                      const dailyOut = (
                        line.assignedMil *
                        meta.dailyOutputPerMil *
                        line.efficiency *
                        econLaw.milOutputMult
                      ).toFixed(1);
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
              )}

              {/* Tab B: Civilian Construction Queue */}
              {prodTab === 'construction' && (
                <section className="space-y-3">
                  <div className="rounded bg-[#121920] border border-[#283442] px-3 py-2 flex flex-wrap justify-between gap-2 text-xs tabular-nums">
                    <span>
                      可用施工民厂：
                      <strong className="text-[#8ad4a4]">{summary.availableCiv}</strong> /{' '}
                      {summary.civFactories}（消费品 {Math.round(econLaw.consumerGoodsRatio * 100)}%）
                    </span>
                    <span className="text-[#e6c473]">
                      建造速度 ×{econLaw.constructionSpeedMult.toFixed(2)}
                    </span>
                  </div>

                  {/* Quick Add Project */}
                  <div className="rounded-md bg-[#141c24] border border-[#2a3644] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#ece5d5]">新建民厂工程</span>
                      <select
                        value={effectiveBuildId}
                        onChange={(e) => setBuildStateId(e.target.value)}
                        className="bg-[#10161c] border border-[#344252] rounded px-2 py-1 text-xs text-[#ece5d5]"
                      >
                        {ownedStates.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name} (民{st.civFactories}/军{st.milFactories}/堡{st.fortLevel})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(['civ', 'mil', 'infra', 'fort'] as ConstructionKind[]).map((kind) => (
                        <button
                          key={kind}
                          id={`btn-queue-${kind}`}
                          type="button"
                          onClick={() => queueConstruction(effectiveBuildId, kind)}
                          className="hoi-btn py-2 px-2 rounded text-xs font-medium cursor-pointer"
                        >
                          +{CONSTRUCTION_CATALOG[kind].name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Active Queue */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#98a1ab]">
                      当前施工队列（按顺序每日 00:00 推进）
                    </div>
                    {country.constructionQueue.length === 0 ? (
                      <p className="text-xs text-[#7f8894] py-2">
                        施工队列为空，可在上方或地图州面板添加民厂、军厂、基建与陆地要塞工程。
                      </p>
                    ) : (
                      country.constructionQueue.map((task) => {
                        const pct = Math.min(100, Math.round((task.progress / task.totalCost) * 100));
                        return (
                          <div
                            key={task.id}
                            className="rounded bg-[#10161c] border border-[#273240] px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#ece5d5]">
                                {world.states[task.stateId]?.name ?? task.stateId} ·{' '}
                                {CONSTRUCTION_CATALOG[task.kind].name}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="tabular-nums text-[#e6c473]">{pct}%</span>
                                <button
                                  type="button"
                                  onClick={() => cancelConstruction(task.id)}
                                  className="text-[#c76b6b] hover:text-[#f28a8a] cursor-pointer"
                                  aria-label="取消工程"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded bg-[#1d2630] overflow-hidden">
                              <div className="h-full bg-[#53b875]" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}

              {/* Tab C: Recruitment & Support Company Template Upgrades */}
              {prodTab === 'recruit' && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#121920] border border-[#283442] rounded px-3 py-2">
                    <span className="text-[#8fd9a4] font-semibold flex items-center gap-1.5 tabular-nums">
                      <Wrench className="w-3.5 h-3.5" />
                      当前陆军经验：{Math.floor(country.armyXp)} XP（用于给各编制加装支援连）
                    </span>
                    <label className="text-[#a5aeb8] flex items-center gap-1.5">
                      <span>部署州：</span>
                      <select
                        value={effectiveDeployId}
                        onChange={(e) => setDeployStateId(e.target.value)}
                        className="bg-[#10161c] border border-[#344252] rounded px-2 py-0.5 text-xs text-[#ece5d5]"
                      >
                        {ownedStates.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(['infantry', 'armor', 'motorized', 'mountain'] as DivisionArchetype[]).map(
                      (arch) => {
                        const tmpl = DIVISION_TEMPLATES[arch];
                        const eff = getEffectiveDivisionStats(country, arch);
                        const attached = country.templateUpgrades[arch] ?? [];
                        const eqText = Object.entries(tmpl.equipmentCost)
                          .map(
                            ([k, v]) =>
                              `${EQUIPMENT_CATALOG[k as keyof typeof EQUIPMENT_CATALOG].name}${v}`,
                          )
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
                                  {tmpl.trainingDays}天 · 组织 {eff.maxOrg}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#a5d1b4] mt-1 tabular-nums">
                                软攻 {eff.softAttack} / 硬攻 {eff.hardAttack} / 防御 {eff.defense} / 突破{' '}
                                {eff.breakthrough}
                              </div>
                              <div className="text-[10px] text-[#b4a98f] mt-0.5">
                                人力 {tmpl.manpowerCost.toLocaleString()} · {eqText}
                              </div>

                              {/* Support Company Upgrade Strip */}
                              <div className="mt-2 pt-2 border-t border-[#24303d] flex flex-wrap gap-1">
                                {(Object.keys(SUPPORT_COMPANIES) as SupportCompanyId[]).map(
                                  (supId) => {
                                    const sup = SUPPORT_COMPANIES[supId];
                                    const hasIt = attached.includes(supId);
                                    return (
                                      <button
                                        key={supId}
                                        id={`btn-sup-${arch}-${supId}`}
                                        type="button"
                                        disabled={hasIt || country.armyXp < sup.xpCost}
                                        onClick={() => addTemplateSupport(arch, supId)}
                                        title={sup.description}
                                        className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                                          hasIt
                                            ? 'bg-[#1c3626] border-[#4d9669] text-[#9ff0bc]'
                                            : 'bg-[#10161c] border-[#313f4f] text-[#c7cfd8] hover:border-[#c9a556]'
                                        }`}
                                      >
                                        {hasIt ? `✓${sup.name}` : `+${sup.name} (${sup.xpCost}XP)`}
                                      </button>
                                    );
                                  },
                                )}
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
                      },
                    )}
                  </div>

                  {country.trainingQueue.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#98a1ab]">正在整编中</div>
                      {country.trainingQueue.map((task) => {
                        const pct = Math.round(
                          ((task.totalDays - task.daysRemaining) / task.totalDays) * 100,
                        );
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
                              <span className="tabular-nums text-[#e6c473]">
                                剩 {Math.ceil(task.daysRemaining)} 天
                              </span>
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
              )}
            </div>
          )}

          {/* 3. ARMY ROSTER & FRONTLINE BATTLE PLANS */}
          {activeModal === 'army' && (() => {
            const playerDivs = Object.values(world.divisions).filter(
              (d) => d.owner === country.tag,
            );
            const borderEnemies = Object.values(world.countries).filter(
              (c) =>
                c.tag !== country.tag &&
                !c.capitulated &&
                computeFrontlineStates(world, country.tag, c.tag).length > 0,
            );
            const selectedEnemy =
              planTargetTag && borderEnemies.some((c) => c.tag === planTargetTag)
                ? planTargetTag
                : borderEnemies.find((c) => country.atWarWith.includes(c.tag))?.tag ??
                  borderEnemies[0]?.tag ??
                  '';

            return (
              <div className="space-y-4">
                {/* Frontline Battle Plan Creator */}
                <section className="rounded-md bg-[#141c24] border border-[#2d3a49] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#e6c473] flex items-center gap-1.5">
                      <Swords className="w-4 h-4" />
                      一键前线作战计划（自动填线 / 协同总攻）
                    </span>
                  </div>

                  {borderEnemies.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        id="select-battleplan-enemy"
                        value={selectedEnemy}
                        onChange={(e) => setPlanTargetTag(e.target.value)}
                        className="bg-[#10161c] border border-[#344252] rounded px-2.5 py-1.5 text-xs text-[#ece5d5] flex-1 min-w-[140px]"
                      >
                        {borderEnemies.map((c) => (
                          <option key={c.tag} value={c.tag}>
                            {c.name} {country.atWarWith.includes(c.tag) ? '(交战中)' : '(邻国)'}
                          </option>
                        ))}
                      </select>

                      <button
                        id="btn-plan-fill-all"
                        type="button"
                        onClick={() =>
                          assignBattlePlan(
                            selectedEnemy,
                            playerDivs.map((d) => d.id),
                            'defend',
                          )
                        }
                        className="hoi-btn px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                      >
                        全军自动填线
                      </button>

                      <button
                        id="btn-plan-execute-all"
                        type="button"
                        onClick={() =>
                          assignBattlePlan(
                            selectedEnemy,
                            playerDivs.map((d) => d.id),
                            'execute',
                          )
                        }
                        className="hoi-btn-brass px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>发起全线总攻</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#8e97a3]">当前暂无陆地接壤邻国可建立战线。</p>
                  )}

                  {country.battlePlans.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {country.battlePlans.map((plan) => (
                        <div
                          key={plan.id}
                          className="rounded bg-[#10161c] border border-[#2b3847] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <FlagBadge
                              tag={plan.enemyTag}
                              color={world.countries[plan.enemyTag]?.color}
                              width={22}
                              height={14}
                            />
                            <span>
                              对 <strong>{world.countries[plan.enemyTag]?.name}</strong> 战线 ·{' '}
                              {plan.assignedDivisionIds.length} 师 / {plan.frontlineStateIds.length} 州
                            </span>
                            <select
                              aria-label="任命战线将领"
                              value={plan.generalId ?? ''}
                              onChange={(e) => {
                                const gid = e.target.value;
                                if (gid) {
                                  assignGeneralToPlan(gid, plan.enemyTag);
                                } else if (plan.generalId) {
                                  assignGeneralToPlan(plan.generalId, null);
                                }
                              }}
                              className="bg-[#16202a] border border-[#4a412a] rounded px-1.5 py-0.5 text-[11px] text-[#f2cf74]"
                            >
                              <option value="">未任命将领</option>
                              {country.generals.map((g) => (
                                <option key={g.id} value={g.id}>
                                  ★ {g.name} (攻{g.attack}/防{g.defense}/后{g.logistics})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {plan.mode === 'execute' ? (
                              <button
                                type="button"
                                onClick={() => setBattlePlanMode(plan.enemyTag, 'defend')}
                                className="hoi-btn px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Square className="w-2.5 h-2.5 fill-current text-[#e6c473]" />
                                转固守
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setBattlePlanMode(plan.enemyTag, 'execute')}
                                className="hoi-btn-brass px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                执行进攻
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteBattlePlan(plan.enemyTag)}
                              className="p-1 text-[#c76b6b] hover:text-[#f28a8a] cursor-pointer"
                              aria-label="解散战线"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Historical KR Generals Roster */}
                {country.generals.length > 0 && (
                  <section className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#e6c473] flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" />
                      <span>陆军将领花名册（挂帅战线自动提供攻防加成并积累实战经验）</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {country.generals.map((gen) => (
                        <div
                          key={gen.id}
                          className="rounded bg-[#131b23] border border-[#2c3947] px-3 py-2 text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#f4ecd8] flex items-center gap-1.5">
                              <span>{gen.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#272318] text-[#e8c66d] border border-[#615129]">
                                {gen.title}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#9aa5b2] mt-0.5 tabular-nums">
                              攻 {gen.attack} · 防 {gen.defense} · 后勤 {gen.logistics} · 经验{' '}
                              {Math.floor(gen.xp)}
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#10161c] border border-[#2a3644] text-[#b9c4cf] shrink-0">
                            {gen.assignedPlanEnemyTag
                              ? `对${world.countries[gen.assignedPlanEnemyTag]?.name ?? gen.assignedPlanEnemyTag}`
                              : '待命'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Complete Division Roster */}
                <section className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#98a1ab] flex items-center justify-between">
                    <span>全部现役师团（点击立即定位并选中）</span>
                    <span>共 {playerDivs.length} 师</span>
                  </div>

                  <div className="space-y-1.5">
                    {playerDivs.map((div) => {
                      const st = world.states[div.stateId];
                      const orgPct = Math.round(
                        (div.org / DIVISION_TEMPLATES[div.archetype].maxOrg) * 100,
                      );
                      const statusLabel = div.inBattleId
                        ? '激战中'
                        : div.order
                          ? `行军 → ${world.states[div.order.path[0]]?.name ?? ''}`
                          : '待命驻防';
                      return (
                        <button
                          key={div.id}
                          type="button"
                          onClick={() => {
                            selectDivisions([div.id], true);
                            focusOnState(div.stateId, 1.55);
                            setActiveModal('none');
                          }}
                          className="w-full text-left rounded bg-[#121920] hover:bg-[#19232d] border border-[#263240] px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#ece5d5] flex items-center gap-1.5">
                              <span>{div.name}</span>
                              <span className="text-[10px] px-1 rounded bg-[#232f3d] text-[#c7cfd8]">
                                {DIVISION_TEMPLATES[div.archetype].shortCode}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8d96a1] mt-0.5 truncate">
                              驻地：{st?.name ?? div.stateId} · {statusLabel}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="text-[11px] text-[#72d995]">组 {orgPct}%</span>
                            <Crosshair className="w-3.5 h-3.5 text-[#d5b15c]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            );
          })()}

          {/* 4. NATIONAL LAWS & GOVERNMENT */}
          {activeModal === 'laws' && (
            <div className="space-y-4">
              {/* National Overview Banner */}
              <div className="rounded-md bg-[#141c24] border border-[#2c3948] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <FlagBadge tag={country.tag} color={country.color} width={34} height={22} />
                  <div>
                    <div className="font-bold text-sm text-[#f4ecd8] flex items-center gap-1.5">
                      <span>{country.name}</span>
                      {country.faction && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded font-semibold text-white"
                          style={{ backgroundColor: FACTIONS_META[country.faction].color }}
                        >
                          {FACTIONS_META[country.faction].name}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#98a1ab] mt-0.5 tabular-nums">
                      陆军进攻 +{Math.round(country.armyAttackBonus * 100)}% · 陆军防御 +
                      {Math.round(country.armyDefenseBonus * 100)}% · 陆军经验{' '}
                      {Math.floor(country.armyXp)} XP
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-[#e6c473] font-bold">
                    政治点数 {Math.floor(country.politicalPower)} PP
                  </div>
                  <div className="text-[11px] text-[#e08b6f]">
                    全球紧张度 {Math.round(world.worldTension)}%
                  </div>
                </div>
              </div>

              {/* Economy Laws */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#e6c473] flex items-center gap-1.5">
                  <Factory className="w-3.5 h-3.5" />
                  经济动员法案
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(ECONOMY_LAWS) as EconomyLawId[]).map((id) => {
                    const law = ECONOMY_LAWS[id];
                    const active = country.economyLaw === id;
                    const tensionOk =
                      country.atWarWith.length > 0 || world.worldTension >= law.minTension;
                    const canBuy = !active && tensionOk && country.politicalPower >= law.costPp;
                    return (
                      <div
                        key={id}
                        className={`rounded-md p-2.5 border flex flex-col justify-between gap-2 ${
                          active
                            ? 'bg-[#1a271f] border-[#4d9669]'
                            : 'bg-[#141c24] border-[#2a3644]'
                        }`}
                      >
                        <div>
                          <div className="flex justify-between items-center text-xs font-bold">
                            <span className="text-[#f2ead8]">{law.name}</span>
                            <span className="text-[#e6c473] tabular-nums">
                              {active ? '已生效' : `${law.costPp} PP`}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9aa3ae] mt-1">{law.description}</p>
                        </div>
                        {!active && (
                          <button
                            id={`btn-econ-${id}`}
                            type="button"
                            disabled={!canBuy}
                            onClick={() => setEconomyLaw(id)}
                            className="hoi-btn-brass py-1 rounded text-xs font-semibold cursor-pointer"
                          >
                            {tensionOk ? '颁布法案' : `需紧张度 ${law.minTension}% 或战时`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Conscription Laws */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#e6c473] flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5" />
                  兵役征召法案
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(CONSCRIPTION_LAWS) as ConscriptionLawId[]).map((id) => {
                    const law = CONSCRIPTION_LAWS[id];
                    const active = country.conscriptionLaw === id;
                    const canBuy = !active && country.politicalPower >= law.costPp;
                    return (
                      <div
                        key={id}
                        className={`rounded-md p-2.5 border flex flex-col justify-between gap-2 ${
                          active
                            ? 'bg-[#1a271f] border-[#4d9669]'
                            : 'bg-[#141c24] border-[#2a3644]'
                        }`}
                      >
                        <div>
                          <div className="flex justify-between items-center text-xs font-bold">
                            <span className="text-[#f2ead8]">{law.name}</span>
                            <span className="text-[#e6c473] tabular-nums">
                              {active ? '已生效' : `${law.costPp} PP`}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9aa3ae] mt-1">{law.description}</p>
                        </div>
                        {!active && (
                          <button
                            id={`btn-cons-${id}`}
                            type="button"
                            disabled={!canBuy}
                            onClick={() => setConscriptionLaw(id)}
                            className="hoi-btn-brass py-1 rounded text-xs font-semibold cursor-pointer"
                          >
                            颁布法案
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* 5. DIPLOMACY & FACTIONS */}
          {activeModal === 'diplomacy' && (
            <div className="space-y-3">
              {country.faction && (
                <div className="rounded-md bg-[#141e29] border border-[#354c66] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#d4e6f8] flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#d5b15c]" />
                    所属阵营：{FACTIONS_META[country.faction].name}（盟友遭宣战将自动触发同盟协防）
                  </span>
                </div>
              )}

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
                    const sameFaction = Boolean(country.faction && country.faction === other.faction);
                    const hasGoal = country.warGoalsAgainst.includes(other.tag);
                    const canInvite =
                      Boolean(country.faction) &&
                      !other.faction &&
                      !other.capitulated &&
                      !atWar &&
                      country.politicalPower >= 50 &&
                      (country.ideology === other.ideology ||
                        other.ideology === 'authoritarian_democrat' ||
                        other.ideology === 'paternal_autocrat' ||
                        (country.faction === 'internationale' && other.ideology === 'syndicalist'));

                    return (
                      <div
                        key={other.tag}
                        className="rounded-md bg-[#141c24] border border-[#2a3644] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FlagBadge tag={other.tag} color={other.color} width={30} height={19} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-sm text-[#ece5d5] truncate">
                                {other.name}
                              </span>
                              {other.faction && (
                                <span
                                  className="text-[10px] px-1.5 py-0.5 rounded text-white"
                                  style={{ backgroundColor: FACTIONS_META[other.faction].color }}
                                >
                                  {FACTIONS_META[other.faction].name}
                                </span>
                              )}
                              {other.puppetOf && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1d344a] text-[#9ad0ff] border border-[#3e72a3]">
                                  附庸于 {world.countries[other.puppetOf]?.name ?? other.puppetOf}
                                </span>
                              )}
                              {hasGoal && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#4a3519] text-[#f2cb63] border border-[#966e2c]">
                                  宣战理由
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

                        <div className="flex items-center gap-1.5 shrink-0">
                          {canInvite && (
                            <button
                              id={`btn-invite-${other.tag}`}
                              type="button"
                              onClick={() => inviteToFaction(other.tag)}
                              className="hoi-btn px-2 py-1.5 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <Handshake className="w-3.5 h-3.5 text-[#8ad4a4]" />
                              <span>邀入盟 50PP</span>
                            </button>
                          )}

                          {other.capitulated ? (
                            <span className="text-xs text-[#7c8590]">—</span>
                          ) : sameFaction ? (
                            <span className="text-xs font-semibold text-[#8ad4a4] px-2 py-1 rounded bg-[#183022] border border-[#3e7d57]">
                              同盟国
                            </span>
                          ) : atWar ? (
                            <span className="text-xs font-bold text-[#f07070] px-2 py-1 rounded bg-[#3b1c1c] border border-[#8a3232]">
                              交战中
                            </span>
                          ) : (
                            <button
                              id={`btn-war-${other.tag}`}
                              type="button"
                              onClick={() => declareWar(other.tag)}
                              className="hoi-btn-crimson px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                            >
                              宣战
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* 6. SAVE / LOAD JSON */}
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

              <div className="pt-2 border-t border-[#283442] grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  id="btn-open-assets-from-save"
                  type="button"
                  onClick={() => setActiveModal('assets')}
                  className="hoi-btn py-2.5 rounded text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Wrench className="w-4 h-4 text-[#8cb3d9]" />
                  <span>HOI4 / KR 素材提取说明</span>
                </button>
                <button
                  id="btn-return-menu"
                  type="button"
                  onClick={returnToMenu}
                  className="hoi-btn py-2.5 rounded text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Home className="w-4 h-4 text-[#c9a556]" />
                  <span>返回 1936 选国大厅</span>
                </button>
              </div>
            </div>
          )}

          {/* 7. WAR LOGS */}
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

          {/* 8. LOCAL HOI4 / KAISERREICH ASSETS PIPELINE GUIDE */}
          {activeModal === 'assets' && (
            <div className="space-y-3 text-xs text-[#c7cfd8] leading-relaxed">
              <div className="rounded-md bg-[#141c24] border border-[#2c3948] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-[#f2ead8]">
                    当前素材来源：
                    {ASSET_MANIFEST.source === 'hoi4_local'
                      ? '本地 HOI4/KR 提取实材'
                      : '内置 1936 凯撒世界矢量回退'}
                  </div>
                  <div className="text-[#98a1ab] mt-0.5 tabular-nums">
                    已提取资源：{ASSET_MANIFEST.stats.extracted} 项 · 矢量回退：
                    {ASSET_MANIFEST.stats.missing} 项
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
                在本机克隆此仓库后，运行下方只读提取脚本，将自动寻找你的 Steam / 本地《钢铁雄心4》目录（可选加{' '}
                <code className="text-[#e6c473]">--mod-dir &lt;KR_MOD目录&gt;</code>{' '}
                叠加提取凯撒世界原版国旗与头像），转码为轻量化 WebP 至{' '}
                <code className="text-[#e6c473]">public/assets/hoi4/</code>（已列入{' '}
                <code className="text-[#e6c473]">.gitignore</code>），绝不修改原版游戏目录：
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
