import { useState } from 'react';
import { CheckCircle2, FlaskConical, Lock, ShieldAlert } from 'lucide-react';
import { TECH_TREE, getCountryTechModifiers, getTechById } from '../engine';
import type { TechCategory } from '../engine';
import { gameEngine, useGameStore } from '../store/gameStore';

const CATEGORY_TABS: Array<{ id: TechCategory; label: string }> = [
  { id: 'infantry', label: '步兵武器' },
  { id: 'armor', label: '装甲突击' },
  { id: 'industry', label: '工业产线' },
  { id: 'doctrine', label: '陆军学说' },
];

export function TechTreePanel() {
  useGameStore((s) => s.techRev);
  useGameStore((s) => s.countryRev);
  const startResearch = useGameStore((s) => s.startResearch);

  const [activeCat, setActiveCat] = useState<TechCategory>('infantry');

  const world = gameEngine.getWorld();
  const country = world.countries[world.playerTag];
  const mods = getCountryTechModifiers(country);
  const freeSlots = Math.max(0, country.researchSlots - country.activeResearch.length);

  const techsInCat = TECH_TREE.filter((t) => t.category === activeCat).sort((a, b) => a.tier - b.tier);

  return (
    <div className="space-y-4">
      {/* Active Research Slots Overview */}
      <section className="rounded-md bg-[#131b24] border border-[#2c3b4c] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#8ed0fa] flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4" />
            国家科研槽位 ({country.activeResearch.length} / {country.researchSlots} 使用中)
          </span>
          <span className="text-[11px] text-[#a5b0bc] tabular-nums">
            已研发 {country.completedTechs.length} / {TECH_TREE.length} 项
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {Array.from({ length: country.researchSlots }).map((_, idx) => {
            const slot = country.activeResearch[idx];
            if (!slot) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="rounded bg-[#0f151c] border border-dashed border-[#344354] px-2.5 py-2 text-[11px] text-[#7a8796] flex items-center justify-center"
                >
                  科研槽 #{idx + 1} 空闲中
                </div>
              );
            }
            const def = getTechById(slot.techId);
            const pct = Math.min(100, Math.round((slot.daysCompleted / slot.totalDays) * 100));
            return (
              <div
                key={slot.techId}
                className="rounded bg-[#152433] border border-[#3c6e99] px-2.5 py-2 text-[11px]"
              >
                <div className="flex justify-between gap-1 font-semibold text-[#d5eeff]">
                  <span className="truncate">{def?.name ?? slot.techId}</span>
                  <span className="tabular-nums shrink-0">
                    {slot.daysCompleted}/{slot.totalDays}日
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded bg-[#0c141d] overflow-hidden">
                  <div className="h-full bg-[#5ab8f5]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Cumulative Tech Modifiers Strip */}
        <div className="pt-1 flex flex-wrap gap-1.5 text-[10px] tabular-nums text-[#c4cfd9]">
          <span className="px-1.5 py-0.5 rounded bg-[#0e141a] border border-[#273340]">
            步兵软攻 ×{mods.infantrySoftAttackMult.toFixed(2)}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#0e141a] border border-[#273340]">
            装甲突破 ×{mods.armorBreakthroughMult.toFixed(2)}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#0e141a] border border-[#273340]">
            军工产出 ×{mods.factoryOutputMult.toFixed(2)}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#0e141a] border border-[#273340]">
            最大组织度 +{mods.maxOrgBonus}
          </span>
        </div>
      </section>

      {/* Category Switcher */}
      <div className="grid grid-cols-4 gap-1 bg-[#10161c] p-1 rounded border border-[#293543]">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            id={`tab-tech-${tab.id}`}
            type="button"
            onClick={() => setActiveCat(tab.id)}
            className={`py-1.5 rounded text-xs font-semibold cursor-pointer transition ${
              activeCat === tab.id ? 'bg-[#316896] text-[#f0f8ff]' : 'text-[#a8b0b9] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tech Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {techsInCat.map((tech) => {
          const completed = country.completedTechs.includes(tech.id);
          const running = country.activeResearch.some((r) => r.techId === tech.id);
          const prereqOk = tech.prerequisites.every((p) => country.completedTechs.includes(p));
          const blockedByExclusive = (tech.exclusiveWith ?? []).some(
            (ex) =>
              country.completedTechs.includes(ex) ||
              country.activeResearch.some((r) => r.techId === ex),
          );
          const canStart = !completed && !running && !blockedByExclusive && prereqOk && freeSlots > 0;

          return (
            <div
              key={tech.id}
              className={`rounded-md p-3 border flex flex-col justify-between gap-2.5 ${
                completed
                  ? 'bg-[#17261e] border-[#427d58]'
                  : running
                    ? 'bg-[#172838] border-[#53a4e0]'
                    : blockedByExclusive
                      ? 'bg-[#141418] border-[#3a282c] opacity-65'
                      : prereqOk
                        ? 'bg-[#151e27] border-[#334454]'
                        : 'bg-[#11161c] border-[#232c36] opacity-70'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <h3 className="font-bold text-sm text-[#f2ead8]">{tech.name}</h3>
                  <span className="text-[11px] text-[#7ec4f7] tabular-nums shrink-0">
                    {tech.days} 天
                  </span>
                </div>
                <p className="text-xs text-[#a4adb7] mt-1 leading-relaxed">{tech.description}</p>
                {tech.exclusiveWith && tech.exclusiveWith.length > 0 && (
                  <p className="text-[10px] text-[#e5b567] mt-1 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3 shrink-0" />
                    <span>陆军核心学说互斥（三选一永久锁定）</span>
                  </p>
                )}
              </div>

              <div className="pt-1">
                {completed ? (
                  <span className="text-xs text-[#6ed491] flex items-center gap-1 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已完成研发
                  </span>
                ) : running ? (
                  <span className="text-xs text-[#7ec4f7] font-semibold">正在研发中…</span>
                ) : blockedByExclusive ? (
                  <span className="text-[11px] text-[#c77d7d]">已选择其他陆军学说，此项锁定</span>
                ) : !prereqOk ? (
                  <span className="text-[11px] text-[#838d98] flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    需先完成前置科技
                  </span>
                ) : (
                  <button
                    id={`btn-research-${tech.id}`}
                    type="button"
                    disabled={!canStart}
                    onClick={() => startResearch(tech.id)}
                    className="hoi-btn-brass w-full py-1.5 rounded text-xs font-semibold cursor-pointer"
                  >
                    {freeSlots > 0 ? '分配科研槽开始研发' : '科研槽已满'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
