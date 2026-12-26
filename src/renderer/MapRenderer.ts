import { getImmediateReachableStates } from '../engine/pathfinding';
import { DIVISION_TEMPLATES, TERRAIN_MODIFIERS } from '../engine/types';
import type {
  Division,
  GameWorldState,
  LandBattle,
  MapMode,
  StateRuntime,
} from '../engine/types';
import type { AssetLoader } from './AssetLoader';
import type { Camera, WorldBounds } from './Camera';

interface CachedStateGeometry {
  stateId: string;
  bounds: WorldBounds;
  paths: Path2D[];
}

export interface RenderSelection {
  mapMode: MapMode;
  selectedStateId: string | null;
  selectedDivisionIds: string[];
  selectedBattleId: string | null;
}

export type HitTestResult =
  | { kind: 'battle'; battleId: string }
  | { kind: 'unit_stack'; stateId: string; ownerTag: string; divisionIds: string[] }
  | { kind: 'state'; stateId: string }
  | { kind: 'none' };

interface UnitStackRenderItem {
  stateId: string;
  ownerTag: string;
  divisions: Division[];
  sx: number;
  sy: number;
  w: number;
  h: number;
}

interface BattleBubbleRenderItem {
  battle: LandBattle;
  sx: number;
  sy: number;
  radius: number;
}

function intersects(a: WorldBounds, b: WorldBounds): boolean {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

function pointInPolygon(px: number, py: number, ring: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * High-performance HTML5 Canvas 2D renderer for 1936 Europe grand strategy:
 *  - Precomputed Path2D & AABB cache per state
 *  - Strict Viewport Culling (skips off-screen states, labels, unit counters & bubbles)
 *  - Political / Terrain / Supply map modes + HOI4 occupation stripe hatching
 *  - Animated marching/attack arrows, HOI4 unit counters & live combat bubbles
 */
export class MapRenderer {
  private geometryCache = new Map<string, CachedStateGeometry>();
  private cachedScenarioKey = '';
  private hatchPatternCache = new Map<string, CanvasPattern | null>();
  private lastUnitItems: UnitStackRenderItem[] = [];
  private lastBattleItems: BattleBubbleRenderItem[] = [];
  private assets: AssetLoader;

  public lastFrameStats = {
    renderedStates: 0,
    totalStates: 0,
  };

  constructor(assets: AssetLoader) {
    this.assets = assets;
  }

  private ensureGeometryCache(world: GameWorldState): void {
    const key = `${world.scenario}:${Object.keys(world.states).length}`;
    if (this.cachedScenarioKey === key && this.geometryCache.size > 0) {
      return;
    }
    this.geometryCache.clear();
    this.cachedScenarioKey = key;

    for (const state of Object.values(world.states)) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const paths: Path2D[] = [];

      for (const ring of state.polygons) {
        if (ring.length < 3) continue;
        const p = new Path2D();
        for (let i = 0; i < ring.length; i++) {
          const [x, y] = ring[i];
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          if (i === 0) p.moveTo(x, y);
          else p.lineTo(x, y);
        }
        p.closePath();
        paths.push(p);
      }

      this.geometryCache.set(state.id, {
        stateId: state.id,
        bounds: { minX, minY, maxX, maxY },
        paths,
      });
    }
  }

  private getOccupationHatch(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | null {
    if (this.hatchPatternCache.has(color)) {
      return this.hatchPatternCache.get(color) ?? null;
    }
    if (typeof document === 'undefined') return null;
    const tile = document.createElement('canvas');
    tile.width = 10;
    tile.height = 10;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    tctx.strokeStyle = hexToRgba(color, 0.72);
    tctx.lineWidth = 3.2;
    tctx.beginPath();
    tctx.moveTo(-2, 10);
    tctx.lineTo(10, -2);
    tctx.moveTo(4, 12);
    tctx.lineTo(12, 4);
    tctx.stroke();
    const pattern = ctx.createPattern(tile, 'repeat');
    this.hatchPatternCache.set(color, pattern);
    return pattern;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    world: GameWorldState,
    selection: RenderSelection,
    nowMs: number,
  ): void {
    this.ensureGeometryCache(world);

    const vw = camera.viewportW;
    const vh = camera.viewportH;
    const visibleBounds = camera.getVisibleWorldBounds(48);

    // 1. Tactical Ocean Background
    const oceanGrad = ctx.createRadialGradient(
      vw * 0.5,
      vh * 0.45,
      Math.min(vw, vh) * 0.1,
      vw * 0.5,
      vh * 0.5,
      Math.max(vw, vh) * 0.85,
    );
    oceanGrad.addColorStop(0, '#182b3b');
    oceanGrad.addColorStop(1, '#0d1822');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, vw, vh);

    // Compute reachable targets when player divisions are selected
    const friendlyTargets = new Set<string>();
    const hostileTargets = new Set<string>();
    if (selection.selectedDivisionIds.length > 0) {
      const originStates = new Set<string>();
      for (const did of selection.selectedDivisionIds) {
        const div = world.divisions[did];
        if (div && div.owner === world.playerTag) {
          originStates.add(div.stateId);
        }
      }
      for (const sid of originStates) {
        const reach = getImmediateReachableStates(world, world.playerTag, sid);
        for (const f of reach.friendly) friendlyTargets.add(f);
        for (const h of reach.hostile) hostileTargets.add(h);
      }
    }

    // Enter World Transform
    ctx.save();
    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // Subtle nautical graticule inside world bounds
    this.drawOceanGraticule(ctx, world, visibleBounds, camera.zoom);

    // 2. Naval Strait Crossing Connectors
    this.drawStraitLinks(ctx, world, visibleBounds, camera.zoom);

    // 3. State Polygons (Viewport Culled!)
    const visibleStates: StateRuntime[] = [];
    const allStates = Object.values(world.states);

    for (const state of allStates) {
      const geom = this.geometryCache.get(state.id);
      if (!geom || !intersects(geom.bounds, visibleBounds)) {
        continue;
      }
      visibleStates.push(state);

      const ownerColor = world.countries[state.owner]?.color ?? '#6c757d';
      const controllerColor = world.countries[state.controller]?.color ?? ownerColor;

      let fillColor: string;
      if (selection.mapMode === 'terrain') {
        fillColor = TERRAIN_MODIFIERS[state.terrain]?.color ?? '#7c8c5e';
      } else if (selection.mapMode === 'supply') {
        fillColor =
          state.supplyLevel >= 80
            ? '#3c7a52'
            : state.supplyLevel >= 50
              ? '#b08635'
              : '#9c3636';
      } else {
        fillColor = ownerColor;
      }

      for (const path of geom.paths) {
        ctx.fillStyle = fillColor;
        ctx.fill(path);

        // Diagonal HOI4 occupation hatch when controller != owner
        if (selection.mapMode === 'political' && state.controller !== state.owner) {
          const hatch = this.getOccupationHatch(ctx, controllerColor);
          if (hatch) {
            ctx.fillStyle = hatch;
            ctx.fill(path);
          }
        }

        // Reachable movement / attack highlights
        if (hostileTargets.has(state.id)) {
          const pulse = 0.18 + 0.1 * Math.sin(nowMs * 0.006);
          ctx.fillStyle = `rgba(214, 58, 58, ${pulse})`;
          ctx.fill(path);
        } else if (friendlyTargets.has(state.id)) {
          ctx.fillStyle = 'rgba(110, 210, 145, 0.14)';
          ctx.fill(path);
        }

        if (selection.selectedStateId === state.id) {
          ctx.fillStyle = 'rgba(232, 198, 114, 0.22)';
          ctx.fill(path);
        }
      }
    }

    this.lastFrameStats.renderedStates = visibleStates.length;
    this.lastFrameStats.totalStates = allStates.length;

    // 4. State & National Borders
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const state of visibleStates) {
      const geom = this.geometryCache.get(state.id);
      if (!geom) continue;
      const isSelected = selection.selectedStateId === state.id;
      const isHostileTarget = hostileTargets.has(state.id);

      for (const path of geom.paths) {
        // Dark crisp cartographic outline
        ctx.strokeStyle = isSelected
          ? '#e8c468'
          : isHostileTarget
            ? '#e05252'
            : 'rgba(12, 17, 22, 0.72)';
        ctx.lineWidth = (isSelected ? 2.6 : isHostileTarget ? 1.9 : 1.1) / camera.zoom;
        ctx.stroke(path);
      }
    }

    // 5. Country Name Cartographic Labels (computed per visible country)
    this.drawCountryLabels(ctx, world, visibleBounds, camera.zoom);

    // 6. State Names & Capital / VP Markers (LOD when zoomed in)
    this.drawStateMarkersAndLabels(ctx, world, visibleStates, selection.selectedStateId, camera.zoom);

    // 7. Movement & Attack Tactical Arrows
    this.drawMovementArrows(ctx, world, selection.selectedDivisionIds, camera.zoom, nowMs);

    // Leave World Transform -> draw crisp screen-space Unit Counters & Combat Bubbles
    ctx.restore();

    this.drawUnitCounters(ctx, camera, world, visibleBounds, selection.selectedDivisionIds);
    this.drawCombatBubbles(ctx, camera, world, visibleBounds, selection.selectedBattleId, nowMs);
  }

  private drawOceanGraticule(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    bounds: WorldBounds,
    zoom: number,
  ): void {
    const step = 100;
    const startX = Math.max(0, Math.floor(bounds.minX / step) * step);
    const endX = Math.min(world.worldWidth, Math.ceil(bounds.maxX / step) * step);
    const startY = Math.max(0, Math.floor(bounds.minY / step) * step);
    const endY = Math.min(world.worldHeight, Math.ceil(bounds.maxY / step) * step);

    ctx.save();
    ctx.strokeStyle = 'rgba(130, 165, 195, 0.08)';
    ctx.lineWidth = 1 / zoom;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += step) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawStraitLinks(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    bounds: WorldBounds,
    zoom: number,
  ): void {
    if (!world.straitLinks || world.straitLinks.length === 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(195, 178, 130, 0.38)';
    ctx.lineWidth = 1.6 / zoom;
    ctx.setLineDash([5 / zoom, 5 / zoom]);

    for (const [aId, bId] of world.straitLinks) {
      const a = world.states[aId];
      const b = world.states[bId];
      if (!a || !b) continue;
      const minX = Math.min(a.center[0], b.center[0]);
      const maxX = Math.max(a.center[0], b.center[0]);
      const minY = Math.min(a.center[1], b.center[1]);
      const maxY = Math.max(a.center[1], b.center[1]);
      if (!intersects({ minX, minY, maxX, maxY }, bounds)) continue;

      ctx.beginPath();
      ctx.moveTo(a.center[0], a.center[1]);
      ctx.lineTo(b.center[0], b.center[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCountryLabels(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    bounds: WorldBounds,
    zoom: number,
  ): void {
    const accum = new Map<
      string,
      { sumX: number; sumY: number; count: number; minX: number; maxX: number; minY: number; maxY: number }
    >();

    for (const st of Object.values(world.states)) {
      const entry = accum.get(st.controller) ?? {
        sumX: 0,
        sumY: 0,
        count: 0,
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
      };
      entry.sumX += st.center[0];
      entry.sumY += st.center[1];
      entry.count += 1;
      const geom = this.geometryCache.get(st.id);
      if (geom) {
        entry.minX = Math.min(entry.minX, geom.bounds.minX);
        entry.maxX = Math.max(entry.maxX, geom.bounds.maxX);
        entry.minY = Math.min(entry.minY, geom.bounds.minY);
        entry.maxY = Math.max(entry.maxY, geom.bounds.maxY);
      }
      accum.set(st.controller, entry);
    }

    const baseAlpha = zoom > 2.1 ? 0.22 : 0.62;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const [tag, box] of accum.entries()) {
      if (!intersects(box, bounds)) continue;
      const country = world.countries[tag];
      if (!country) continue;
      const cx = box.sumX / box.count;
      const cy = box.sumY / box.count;
      const spanX = Math.max(24, box.maxX - box.minX);
      const spanY = Math.max(20, box.maxY - box.minY);
      const charCount = Math.max(2, country.name.length);
      // Fit country name gracefully within its territorial width
      const maxFit = (spanX * 0.78) / charCount;
      const fontSize = Math.max(7.5, Math.min(20, maxFit, spanY * 0.28));

      // Offset single-state country names cleanly above the unit counter so they never collide
      const labelY = box.count === 1 ? cy - 22 / zoom : cy - 16 / zoom;
      const alpha = box.count === 1 ? Math.min(0.84, baseAlpha + 0.16) : baseAlpha;

      ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", Georgia, serif`;
      ctx.lineWidth = Math.max(1.6, fontSize * 0.16);
      ctx.strokeStyle = `rgba(10, 14, 18, ${alpha * 0.92})`;
      ctx.fillStyle = `rgba(242, 236, 222, ${alpha})`;
      ctx.strokeText(country.name, cx, labelY);
      ctx.fillText(country.name, cx, labelY);
    }
    ctx.restore();
  }

  private drawStateMarkersAndLabels(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    visibleStates: StateRuntime[],
    selectedStateId: string | null,
    zoom: number,
  ): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];

    // Draw selected state first so its label always wins collision avoidance
    const ordered = [...visibleStates].sort((a, b) => {
      if (a.id === selectedStateId) return -1;
      if (b.id === selectedStateId) return 1;
      return b.victoryPoints - a.victoryPoints;
    });

    for (const st of ordered) {
      const ownerCountry = world.countries[st.controller];
      const isCapital = ownerCountry?.capitalStateId === st.id;
      const isSelected = st.id === selectedStateId;

      if (isCapital) {
        const r = 3.8 / Math.sqrt(zoom);
        ctx.fillStyle = '#f2cc64';
        ctx.strokeStyle = '#11161c';
        ctx.lineWidth = 1.2 / zoom;
        ctx.beginPath();
        ctx.arc(st.center[0] - 26 / zoom, st.center[1], r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (st.victoryPoints >= 20 && zoom >= 1.35) {
        const r = 2.2 / Math.sqrt(zoom);
        ctx.fillStyle = '#d7d0be';
        ctx.beginPath();
        ctx.arc(st.center[0] - 25 / zoom, st.center[1], r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Show state names only when zoomed in close (>= 1.65x) or explicitly selected
      if (zoom >= 1.65 || isSelected) {
        const fontSize = Math.max(7.2, 10.5 / Math.sqrt(zoom));
        ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const textW = ctx.measureText(st.name).width;
        const labelX = st.center[0];
        const labelY = st.center[1] + 15 / zoom;
        const box = {
          x0: labelX - textW * 0.52,
          y0: labelY - 1 / zoom,
          x1: labelX + textW * 0.52,
          y1: labelY + fontSize + 2 / zoom,
        };

        const overlaps =
          !isSelected &&
          placedBoxes.some(
            (b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1),
          );
        if (overlaps) continue;
        placedBoxes.push(box);

        ctx.lineWidth = 2.4 / zoom;
        ctx.strokeStyle = 'rgba(11, 15, 20, 0.9)';
        ctx.fillStyle = isSelected ? '#f6d87d' : '#e0dacb';
        ctx.strokeText(st.name, labelX, labelY);
        ctx.fillText(st.name, labelX, labelY);
      }
    }
    ctx.restore();
  }

  private drawMovementArrows(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    selectedDivisionIds: string[],
    zoom: number,
    nowMs: number,
  ): void {
    const selectedSet = new Set(selectedDivisionIds);
    const drawnPairs = new Set<string>();

    ctx.save();
    for (const div of Object.values(world.divisions)) {
      if (!div.order || div.order.path.length === 0) continue;
      // Show all player orders + active war orders touching player or selected units
      const isPlayer = div.owner === world.playerTag;
      if (!isPlayer && !selectedSet.has(div.id) && !div.inBattleId) {
        const nextSt = world.states[div.order.path[0]];
        if (!nextSt || nextSt.controller !== world.playerTag) continue;
      }

      const fromState = world.states[div.stateId];
      const toState = world.states[div.order.path[0]];
      if (!fromState || !toState) continue;

      const pairKey = `${div.owner}:${fromState.id}->${toState.id}`;
      if (drawnPairs.has(pairKey)) continue;
      drawnPairs.add(pairKey);

      const isAttack = toState.controller !== div.owner;
      const isSelected = selectedSet.has(div.id);

      const x0 = fromState.center[0];
      const y0 = fromState.center[1];
      const x1 = toState.center[0];
      const y1 = toState.center[1];
      const angle = Math.atan2(y1 - y0, x1 - x0);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 4) continue;

      const trim = Math.min(dist * 0.22, 14 / zoom);
      const sx = x0 + Math.cos(angle) * trim;
      const sy = y0 + Math.sin(angle) * trim;
      const ex = x1 - Math.cos(angle) * trim;
      const ey = y1 - Math.sin(angle) * trim;

      ctx.strokeStyle = isAttack
        ? isSelected
          ? '#ff6b6b'
          : '#d94848'
        : isSelected
          ? '#7ce39c'
          : '#52b878';
      ctx.lineWidth = (isSelected ? 3.4 : 2.3) / zoom;
      ctx.setLineDash([8 / zoom, 5 / zoom]);
      ctx.lineDashOffset = -(nowMs * 0.025) / zoom;

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Arrowhead
      ctx.setLineDash([]);
      const headLen = 9 / zoom;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle - 0.5), ey - headLen * Math.sin(angle - 0.5));
      ctx.lineTo(ex - headLen * Math.cos(angle + 0.5), ey - headLen * Math.sin(angle + 0.5));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawUnitCounters(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    world: GameWorldState,
    visibleBounds: WorldBounds,
    selectedDivisionIds: string[],
  ): void {
    const selectedSet = new Set(selectedDivisionIds);
    const stacks = new Map<string, Division[]>();

    for (const div of Object.values(world.divisions)) {
      const key = `${div.stateId}::${div.owner}`;
      const list = stacks.get(key);
      if (list) list.push(div);
      else stacks.set(key, [div]);
    }

    this.lastUnitItems = [];
    const chipW = 46;
    const chipH = 22;

    ctx.save();
    for (const divs of stacks.values()) {
      const sample = divs[0];
      const st = world.states[sample.stateId];
      if (!st) continue;
      if (
        st.center[0] < visibleBounds.minX ||
        st.center[0] > visibleBounds.maxX ||
        st.center[1] < visibleBounds.minY ||
        st.center[1] > visibleBounds.maxY
      ) {
        continue;
      }

      const screen = camera.worldToScreen(st.center[0], st.center[1]);
      const sx = Math.round(screen.x - chipW * 0.5);
      const sy = Math.round(screen.y - chipH * 0.5);

      const isPlayer = sample.owner === world.playerTag;
      const isSelected = divs.some((d) => selectedSet.has(d.id));
      const isEnemyAtWar = world.countries[world.playerTag]?.atWarWith.includes(sample.owner);
      const countryColor = world.countries[sample.owner]?.color ?? '#64748b';

      // Average org & strength across stack
      let orgRatio = 0;
      let strRatio = 0;
      for (const d of divs) {
        orgRatio += d.org / DIVISION_TEMPLATES[d.archetype].maxOrg;
        strRatio += d.strength / 100;
      }
      orgRatio = Math.max(0, Math.min(1, orgRatio / divs.length));
      strRatio = Math.max(0, Math.min(1, strRatio / divs.length));

      // Counter shadow & tactical plate
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fillRect(sx + 1.5, sy + 2, chipW, chipH);

      ctx.fillStyle = isSelected
        ? '#2c382e'
        : isPlayer
          ? '#1f2b24'
          : isEnemyAtWar
            ? '#331c1d'
            : '#1c222a';
      ctx.fillRect(sx, sy, chipW, chipH);

      // Left flag badge
      this.assets.drawFlag(ctx, sample.owner, sx + 2, sy + 3, 14, 10, countryColor);

      // Center unit archetype icon
      this.assets.drawUnitIcon(ctx, sample.archetype, sx + 17, sy + 2, 14, 12);

      // Division stack count
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSelected ? '#f8dc7c' : '#ece5d5';
      ctx.fillText(String(divs.length), sx + chipW - 3.5, sy + 8.5);

      // Bottom dual micro-bars: Org (green) & Strength (amber)
      const barX = sx + 2;
      const barW = chipW - 4;
      ctx.fillStyle = '#0d1115';
      ctx.fillRect(barX, sy + chipH - 6.5, barW, 2.2);
      ctx.fillRect(barX, sy + chipH - 3.5, barW, 2.2);

      ctx.fillStyle = orgRatio > 0.35 ? '#4ade80' : '#f87171';
      ctx.fillRect(barX, sy + chipH - 6.5, barW * orgRatio, 2.2);

      ctx.fillStyle = '#e5a93c';
      ctx.fillRect(barX, sy + chipH - 3.5, barW * strRatio, 2.2);

      // Crisp border
      ctx.strokeStyle = isSelected
        ? '#f2cb63'
        : isPlayer
          ? '#5ca876'
          : isEnemyAtWar
            ? '#d94d4d'
            : '#55606e';
      ctx.lineWidth = isSelected ? 2 : 1.1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, chipW - 1, chipH - 1);

      this.lastUnitItems.push({
        stateId: sample.stateId,
        ownerTag: sample.owner,
        divisions: divs,
        sx,
        sy,
        w: chipW,
        h: chipH,
      });
    }
    ctx.restore();
  }

  private drawCombatBubbles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    world: GameWorldState,
    visibleBounds: WorldBounds,
    selectedBattleId: string | null,
    nowMs: number,
  ): void {
    this.lastBattleItems = [];
    const radius = 15;

    ctx.save();
    for (const battle of Object.values(world.battles)) {
      const origin = world.states[battle.originStateId];
      const target = world.states[battle.targetStateId];
      if (!origin || !target) continue;

      const wx = (origin.center[0] + target.center[0]) * 0.5;
      const wy = (origin.center[1] + target.center[1]) * 0.5;
      if (
        wx < visibleBounds.minX ||
        wx > visibleBounds.maxX ||
        wy < visibleBounds.minY ||
        wy > visibleBounds.maxY
      ) {
        continue;
      }

      const screen = camera.worldToScreen(wx, wy);
      const isSelected = battle.id === selectedBattleId;

      // Show progress from player's perspective if player is defender
      const playerIsDefender = battle.defenderTag === world.playerTag;
      const displayPct = playerIsDefender ? 100 - battle.progress : battle.progress;
      const bubbleColor =
        displayPct >= 56 ? '#2e8b57' : displayPct >= 44 ? '#c7922e' : '#b83232';

      // Subtle pulse halo
      const pulse = 1 + 0.08 * Math.sin(nowMs * 0.008);
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius * pulse + 2, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? 'rgba(242, 203, 99, 0.45)' : 'rgba(0, 0, 0, 0.42)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = bubbleColor;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#f7d979' : '#ebe4d5';
      ctx.lineWidth = isSelected ? 2.4 : 1.5;
      ctx.stroke();

      ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fffaf0';
      ctx.fillText(String(displayPct), screen.x, screen.y + 0.5);

      this.lastBattleItems.push({
        battle,
        sx: screen.x,
        sy: screen.y,
        radius: radius + 6,
      });
    }
    ctx.restore();
  }

  /**
   * Mobile-friendly hit testing with generous touch padding:
   *  1. Active Combat Bubbles
   *  2. Unit Counter Stacks
   *  3. State Polygons (AABB pre-filter + point-in-polygon)
   */
  public hitTest(
    screenX: number,
    screenY: number,
    camera: Camera,
    world: GameWorldState,
  ): HitTestResult {
    // 1. Combat bubbles
    for (let i = this.lastBattleItems.length - 1; i >= 0; i--) {
      const b = this.lastBattleItems[i];
      if (Math.hypot(screenX - b.sx, screenY - b.sy) <= b.radius) {
        return { kind: 'battle', battleId: b.battle.id };
      }
    }

    // 2. Unit counters (expanded touch slop of 6px for thumbs)
    const slop = 6;
    for (let i = this.lastUnitItems.length - 1; i >= 0; i--) {
      const u = this.lastUnitItems[i];
      if (
        screenX >= u.sx - slop &&
        screenX <= u.sx + u.w + slop &&
        screenY >= u.sy - slop &&
        screenY <= u.sy + u.h + slop
      ) {
        return {
          kind: 'unit_stack',
          stateId: u.stateId,
          ownerTag: u.ownerTag,
          divisionIds: u.divisions.map((d) => d.id),
        };
      }
    }

    // 3. State polygons via world coordinates
    this.ensureGeometryCache(world);
    const wp = camera.screenToWorld(screenX, screenY);
    for (const state of Object.values(world.states)) {
      const geom = this.geometryCache.get(state.id);
      if (!geom) continue;
      if (
        wp.x < geom.bounds.minX ||
        wp.x > geom.bounds.maxX ||
        wp.y < geom.bounds.minY ||
        wp.y > geom.bounds.maxY
      ) {
        continue;
      }
      for (const ring of state.polygons) {
        if (pointInPolygon(wp.x, wp.y, ring)) {
          return { kind: 'state', stateId: state.id };
        }
      }
    }

    return { kind: 'none' };
  }
}
