import { useRef, useState } from 'react';
import { FolderOpen, Play, RotateCcw, Shield, Wrench } from 'lucide-react';
import { FACTIONS_META } from '../engine';
import {
  ASSET_MANIFEST,
  AUTOSAVE_STORAGE_KEY,
  EUROPE_1936_SCENARIO,
  useGameStore,
} from '../store/gameStore';
import { FlagBadge, LeaderPortrait } from './FlagBadge';

const IDEOLOGY_LABELS: Record<string, { text: string; badge: string }> = {
  fascism: { text: '法西斯主义', badge: 'bg-[#4f2626] text-[#f2b3b3] border-[#823b3b]' },
  communism: { text: '共产主义', badge: 'bg-[#5c2020] text-[#f7c58a] border-[#963838]' },
  democratic: { text: '民主主义', badge: 'bg-[#1f3b5c] text-[#b4d6f8] border-[#386699]' },
  neutrality: { text: '中立威权', badge: 'bg-[#363d45] text-[#d5d0c4] border-[#596470]' },
};

export function CountrySelectScreen() {
  const startNewCampaign = useGameStore((s) => s.startNewCampaign);
  const quickLoadFromBrowser = useGameStore((s) => s.quickLoadFromBrowser);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [selectedTag, setSelectedTag] = useState<string>('GER');
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasQuickSave =
    typeof window !== 'undefined' && Boolean(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY));

  const allCountries = Object.values(EUROPE_1936_SCENARIO.countries);
  const playableMajors = allCountries.filter((c) => c.playable);
  const displayList = showAllCountries ? allCountries : playableMajors;

  const getInitialStats = (tag: string) => {
    let civ = 0;
    let mil = 0;
    let divs = 0;
    let states = 0;
    for (const st of EUROPE_1936_SCENARIO.states) {
      if (st.owner === tag) {
        civ += st.civFactories;
        mil += st.milFactories;
        divs += Math.max(1, st.initialDivisions.length);
        states += 1;
      }
    }
    return { civ, mil, divs, states };
  };

  const selectedCountry = EUROPE_1936_SCENARIO.countries[selectedTag] ?? playableMajors[0];
  const selectedStats = getInitialStats(selectedCountry.tag);

  const handleImportFile = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importSaveJson(String(reader.result ?? ''));
      if (!res.ok) {
        setImportError(res.error ?? '存档格式错误');
      } else {
        setImportError(null);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#0d1217] text-[#ece5d5] overflow-hidden">
      {/* Header Banner */}
      <header className="shrink-0 px-4 pt-5 pb-3 border-b border-[#273340] bg-gradient-to-b from-[#17202a] to-[#10161d]">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#c9a556] font-semibold">
              1936 EUROPEAN THEATER · MOBILE GRAND STRATEGY
            </p>
            <h1 className="font-serif-military text-xl sm:text-2xl font-bold tracking-wide text-[#f2ead9] mt-0.5">
              钢铁雄心 · 1936 欧洲风云
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-open-assets-guide"
              type="button"
              onClick={() => setActiveModal('assets')}
              className="hoi-btn px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-[#d5b15c]" />
              <span>
                {ASSET_MANIFEST.source === 'hoi4_local'
                  ? `HOI4 实材 (${ASSET_MANIFEST.stats.extracted})`
                  : '矢量回退模式'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Selection Area */}
      <main className="flex-1 overflow-y-auto hoi-scroll px-4 py-4">
        <div className="max-w-4xl mx-auto space-y-4">
          {/* Selected Country Command Dossier */}
          <section className="hoi-panel rounded-lg p-4">
            <div className="flex items-start gap-3.5">
              <LeaderPortrait
                tag={selectedCountry.tag}
                leaderName={selectedCountry.leaderName}
                color={selectedCountry.color}
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <FlagBadge tag={selectedCountry.tag} color={selectedCountry.color} width={34} height={22} />
                  <h2 className="font-serif-military text-lg font-bold text-[#f5eedf] truncate">
                    {selectedCountry.name}
                  </h2>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded border ${
                      (IDEOLOGY_LABELS[selectedCountry.ideology] ?? IDEOLOGY_LABELS.neutrality).badge
                    }`}
                  >
                    {(IDEOLOGY_LABELS[selectedCountry.ideology] ?? IDEOLOGY_LABELS.neutrality).text}
                  </span>
                  {selectedCountry.faction && (
                    <span
                      className="text-[11px] px-2 py-0.5 rounded font-semibold text-white"
                      style={{ backgroundColor: FACTIONS_META[selectedCountry.faction].color }}
                    >
                      {FACTIONS_META[selectedCountry.faction].name}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#a8a194] mt-1">
                  国家元首：<span className="text-[#e3dccb]">{selectedCountry.leaderName}</span>
                </p>

                <div className="grid grid-cols-4 gap-2 mt-3 text-center">
                  <div className="bg-[#11171e] border border-[#27323f] rounded py-1.5 px-1">
                    <div className="text-[10px] text-[#8d96a0]">控制州</div>
                    <div className="text-sm font-bold tabular-nums text-[#ece5d5]">{selectedStats.states}</div>
                  </div>
                  <div className="bg-[#11171e] border border-[#27323f] rounded py-1.5 px-1">
                    <div className="text-[10px] text-[#8d96a0]">民厂/军厂</div>
                    <div className="text-sm font-bold tabular-nums text-[#e6c473]">
                      {selectedStats.civ}/{selectedStats.mil}
                    </div>
                  </div>
                  <div className="bg-[#11171e] border border-[#27323f] rounded py-1.5 px-1">
                    <div className="text-[10px] text-[#8d96a0]">初始陆军</div>
                    <div className="text-sm font-bold tabular-nums text-[#85cf9a]">
                      {selectedStats.divs} 师
                    </div>
                  </div>
                  <div className="bg-[#11171e] border border-[#27323f] rounded py-1.5 px-1">
                    <div className="text-[10px] text-[#8d96a0]">可用人力</div>
                    <div className="text-sm font-bold tabular-nums text-[#ece5d5]">
                      {Math.round(selectedCountry.startingManpower / 10000)}万
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                id="btn-start-campaign"
                type="button"
                onClick={() => startNewCampaign(selectedCountry.tag)}
                className="hoi-btn-brass flex-1 min-w-[160px] py-2.5 px-4 rounded font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>统帅 {selectedCountry.name} 开局</span>
              </button>

              {hasQuickSave && (
                <button
                  id="btn-quick-load-menu"
                  type="button"
                  onClick={() => quickLoadFromBrowser()}
                  className="hoi-btn py-2.5 px-3.5 rounded text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#d5b15c]" />
                  <span>继续存档</span>
                </button>
              )}

              <button
                id="btn-import-save-menu"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="hoi-btn py-2.5 px-3.5 rounded text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#a8a194]" />
                <span>导入 JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleImportFile(e.target.files?.[0])}
              />
            </div>

            {importError && (
              <p className="mt-2 text-xs text-[#f08080]">{importError}</p>
            )}
          </section>

          {/* Country Roster Grid */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#a8a194] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#c9a556]" />
                <span>选择 1936 年剧本参战国家</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAllCountries((v) => !v)}
                className="text-xs text-[#d5b15c] hover:underline cursor-pointer"
              >
                {showAllCountries ? '仅看主要列强' : `展开全部 ${allCountries.length} 国`}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {displayList.map((country) => {
                const st = getInitialStats(country.tag);
                const active = country.tag === selectedCountry.tag;
                return (
                  <button
                    key={country.tag}
                    id={`country-card-${country.tag}`}
                    type="button"
                    onClick={() => setSelectedTag(country.tag)}
                    className={`text-left p-2.5 rounded-md border transition cursor-pointer ${
                      active
                        ? 'bg-[#222d3a] border-[#d5b15c] shadow-[inset_0_0_0_1px_rgba(213,177,92,0.35)]'
                        : 'bg-[#141b22] border-[#283340] hover:border-[#47586b]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <FlagBadge tag={country.tag} color={country.color} width={28} height={18} />
                      <span className="font-semibold text-sm text-[#ece5d5] truncate">
                        {country.name}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#98a1ab] tabular-nums">
                      <span>工厂 {st.civ + st.mil}</span>
                      <span>{st.divs} 师</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Touch Quick Guide */}
          <section className="rounded-md border border-[#24303c] bg-[#11171d] px-3.5 py-3 text-xs text-[#9ca4ae] leading-relaxed">
            <span className="text-[#d5b15c] font-semibold">移动端操作提示：</span>
            单指拖动平移地图，双指捏合缩放视口；轻触己方兵牌选中师团后，直接点击高亮的邻近州即可下达行军或进攻命令（桌面端支持滚轮缩放与右键快速移动）。每小时实时结算行军与战斗，每日 00:00 自动结算工业产出、国策进度与 AI 战略。
          </section>
        </div>
      </main>
    </div>
  );
}
