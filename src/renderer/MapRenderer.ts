import { getPlayerAirPresence } from '../engine/airNaval';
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

interface CachedBorderGeometry {
  a: string;
  b: string;
  bounds: WorldBounds;
  path: Path2D;
}

export interface RenderSelection {
  mapMode: MapMode;
  selectedStateId: string | null;
  selectedDivisionIds: string[];
  selectedBattleId: string | null;
  spearheadDraftStateIds?: string[];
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
 *  - Precomputed Path2D & AABB caches for both state polygons and shared borders
 *  - Strict Viewport Culling (skips off-screen states, borders, labels, counters & bubbles)
 *  - Three-tier HOI4 borders: subtle state borders, bold national borders, pulsing war/plan frontlines
 *  - Coastal bathymetry rim, fort shields, converging flanking arrows, unit counters & combat bubbles
 */
export class MapRenderer {
  private geometryCache = new Map<string, CachedStateGeometry>();
  private borderCache: CachedBorderGeometry[] = [];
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
    const key = `${world.scenario}:${Object.keys(world.states).length}:${world.borders.length}`;
    if (this.cachedScenarioKey === key && this.geometryCache.size > 0) {
      return;
    }
    this.geometryCache.clear();
    this.borderCache = [];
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

    for (const border of world.borders) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const path = new Path2D();
      for (const seg of border.segments) {
        if (seg.length < 2) continue;
        for (let i = 0; i < seg.length; i++) {
          const [x, y] = seg[i];
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          if (i === 0) path.moveTo(x, y);
          else path.lineTo(x, y);
        }
      }
      if (minX <= maxX) {
        this.borderCache.push({
          a: border.a,
          b: border.b,
          bounds: { minX, minY, maxX, maxY },
          path,
        });
      }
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
    oceanGrad.addColorStop(0, '#192d3e');
    oceanGrad.addColorStop(1, '#0c1620');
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

    this.drawOceanGraticule(ctx, world, visibleBounds, camera.zoom);
    this.drawStraitLinks(ctx, world, visibleBounds, camera.zoom);

    // Collect visible states via AABB Viewport Culling
    const visibleStates: StateRuntime[] = [];
    const allStates = Object.values(world.states);
    for (const state of allStates) {
      const geom = this.geometryCache.get(state.id);
      if (geom && intersects(geom.bounds, visibleBounds)) {
        visibleStates.push(state);
      }
    }
    this.lastFrameStats.renderedStates = visibleStates.length;
    this.lastFrameStats.totalStates = allStates.length;

    // 2. Coastal Bathymetry Rim (lifts landmass crisply off ocean)
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(7, 14, 21, 0.72)';
    ctx.lineWidth = 4.6 / camera.zoom;
    for (const state of visibleStates) {
      if (!state.isCoastal) continue;
      const geom = this.geometryCache.get(state.id);
      if (!geom) continue;
      for (const path of geom.paths) {
        ctx.stroke(path);
      }
    }
    ctx.restore();

    // 3. State Polygon Fills
    for (const state of visibleStates) {
      const geom = this.geometryCache.get(state.id);
      if (!geom) continue;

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

        if (selection.mapMode === 'political' && state.controller !== state.owner) {
          const hatch = this.getOccupationHatch(ctx, controllerColor);
          if (hatch) {
            ctx.fillStyle = hatch;
            ctx.fill(path);
          }
        }

        if (hostileTargets.has(state.id)) {
          const pulse = 0.18 + 0.1 * Math.sin(nowMs * 0.006);
          ctx.fillStyle = `rgba(214, 58, 58, ${pulse})`;
          ctx.fill(path);
        } else if (friendlyTargets.has(state.id)) {
          ctx.fillStyle = 'rgba(110, 210, 145, 0.15)';
          ctx.fill(path);
        }

        if (selection.selectedStateId === state.id) {
          ctx.fillStyle = 'rgba(232, 198, 114, 0.22)';
          ctx.fill(path);
        }
      }
    }

    // 4. Three-Tier Cartographic Borders (Internal -> National -> War Frontline / Battle Plan)
    this.drawCartographicBorders(
      ctx,
      world,
      visibleStates,
      visibleBounds,
      selection.selectedStateId,
      hostileTargets,
      camera.zoom,
      nowMs,
    );

    // 4b. Supply Line Artery Network (visible in Supply map mode!)
    if (selection.mapMode === 'supply') {
      this.drawSupplyLineNetwork(ctx, world, visibleStates, camera.zoom, nowMs);
    }

    // 5. Country Name Watermarks
    this.drawCountryLabels(ctx, world, visibleBounds, camera.zoom);

    // 6. Capital Dots, Fort Shields, Encirclement Warnings, Air Wings & State Names
    this.drawStateMarkersAndLabels(
      ctx,
      world,
      visibleStates,
      selection.selectedStateId,
      camera.zoom,
      nowMs,
    );

    // 7. Movement, Multi-Direction Flanking & Live Spearhead Arrows
    this.drawMovementArrows(
      ctx,
      world,
      selection.selectedDivisionIds,
      selection.spearheadDraftStateIds ?? [],
      camera.zoom,
      nowMs,
    );

    // Leave World Transform -> draw screen-space Unit Counters & Combat Bubbles
    ctx.restore();

    this.drawUnitCounters(ctx, camera, world, visibleBounds, selection.selectedDivisionIds);
    this.drawCombatBubbles(ctx, camera, world, visibleBounds, selection.selectedBattleId, nowMs);
  }

  private drawSupplyLineNetwork(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    visibleStates: StateRuntime[],
    zoom: number,
    nowMs: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([7 / zoom, 5 / zoom]);
    ctx.lineDashOffset = -(nowMs * 0.015) / zoom;

    for (const st of visibleStates) {
      if (!st.supplyParentId) continue;
      const parent = world.states[st.supplyParentId];
      if (!parent) continue;
      ctx.strokeStyle =
        st.controller === world.playerTag
          ? 'rgba(110, 232, 168, 0.85)'
          : 'rgba(218, 200, 140, 0.55)';
      ctx.lineWidth = (st.controller === world.playerTag ? 2.6 : 1.6) / zoom;
      ctx.beginPath();
      ctx.moveTo(parent.center[0], parent.center[1]);
      ctx.lineTo(st.center[0], st.center[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCartographicBorders(
    ctx: CanvasRenderingContext2D,
    world: GameWorldState,
    visibleStates: StateRuntime[],
    visibleBounds: WorldBounds,
    selectedStateId: string | null,
    hostileTargets: Set<string>,
    zoom: number,
    nowMs: number,
  ): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Subtle coastline + base outline
    for (const state of visibleStates) {
      const geom = this.geometryCache.get(state.id);
      if (!geom) continue;
      ctx.strokeStyle = 'rgba(12, 17, 23, 0.36)';
      ctx.lineWidth = 0.85 / zoom;
      for (const path of geom.paths) {
        ctx.stroke(path);
      }
    }

    // Shared border hierarchy when precomputed border polylines are available
    if (this.borderCache.length > 0) {
      const player = world.countries[world.playerTag];
      const planEnemyModes = new Map<string, 'defend' | 'execute'>();
      if (player) {
        for (const p of player.battlePlans) {
          planEnemyModes.set(p.enemyTag, p.mode);
        }
      }

      const nationalBorders: Path2D[] = [];
      const warFrontlines: Path2D[] = [];
      const planDefendLines: Path2D[] = [];
      const planExecuteLines: Path2D[] = [];

      for (const b of this.borderCache) {
        if (!intersects(b.bounds, visibleBounds)) continue;
        const sa = world.states[b.a];
        const sb = world.states[b.b];
        if (!sa || !sb) continue;
        if (sa.controller === sb.controller) continue;

        nationalBorders.push(b.path);

        const ca = world.countries[sa.controller];
        const isAtWar = Boolean(ca && ca.atWarWith.includes(sb.controller));
        if (isAtWar) {
          warFrontlines.push(b.path);
        }

        // Player Battle Plan highlight ribbon
        const touchesPlayer = sa.controller === world.playerTag || sb.controller === world.playerTag;
        if (touchesPlayer) {
          const otherTag = sa.controller === world.playerTag ? sb.controller : sa.controller;
          const pMode = planEnemyModes.get(otherTag);
          if (pMode === 'execute') planExecuteLines.push(b.path);
          else if (pMode === 'defend') planDefendLines.push(b.path);
        }
      }

      // Bold charcoal national borders
      ctx.strokeStyle = 'rgba(10, 14, 19, 0.92)';
      ctx.lineWidth = 2.15 / zoom;
      for (const p of nationalBorders) ctx.stroke(p);

      // Pulsing crimson war frontlines
      if (warFrontlines.length > 0) {
        const pulseAlpha = 0.72 + 0.22 * Math.sin(nowMs * 0.005);
        ctx.strokeStyle = `rgba(226, 62, 62, ${pulseAlpha})`;
        ctx.lineWidth = 3.1 / zoom;
        for (const p of warFrontlines) ctx.stroke(p);
      }

      // Player Battle Plan ribbons (cyan-emerald for defend, bright brass-gold dashed for execute)
      if (planDefendLines.length > 0) {
        ctx.strokeStyle = 'rgba(84, 206, 158, 0.88)';
        ctx.lineWidth = 3.2 / zoom;
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        for (const p of planDefendLines) ctx.stroke(p);
        ctx.setLineDash([]);
      }
      if (planExecuteLines.length > 0) {
        ctx.strokeStyle = 'rgba(246, 205, 88, 0.95)';
        ctx.lineWidth = 3.6 / zoom;
        ctx.setLineDash([7 / zoom, 4 / zoom]);
        ctx.lineDashOffset = -(nowMs * 0.02) / zoom;
        for (const p of planExecuteLines) ctx.stroke(p);
        ctx.setLineDash([]);
      }
    }

    // Selected state & attackable target outline on top
    for (const state of visibleStates) {
      const isSelected = selectedStateId === state.id;
      const isHostile = hostileTargets.has(state.id);
      if (!isSelected && !isHostile) continue;
      const geom = this.geometryCache.get(state.id);
      if (!geom) continue;
      ctx.strokeStyle = isSelected ? '#f2ce6b' : '#eb5454';
      ctx.lineWidth = (isSelected ? 2.6 : 2.0) / zoom;
      for (const path of geom.paths) ctx.stroke(path);
    }

    ctx.restore();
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
    ctx.strokeStyle = 'rgba(130, 165, 195, 0.075)';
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
    ctx.strokeStyle = 'rgba(195, 178, 130, 0.36)';
    ctx.lineWidth = 1.5 / zoom;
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

    const baseAlpha = zoom > 2.0 ? 0.2 : 0.56;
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
      const maxFit = (spanX * 0.74) / charCount;
      const fontSize = Math.max(7.5, Math.min(19, maxFit, spanY * 0.26));

      const labelY = box.count === 1 ? cy - 22 / zoom : cy - 18 / zoom;
      const alpha = box.count === 1 ? Math.min(0.82, baseAlpha + 0.2) : baseAlpha;

      ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", Georgia, serif`;
      ctx.lineWidth = Math.max(1.5, fontSize * 0.16);
      ctx.strokeStyle = `rgba(10, 14, 18, ${alpha * 0.9})`;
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
    nowMs: number,
  ): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];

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

      // Land Fort Bunker indicator badge (Maginot / Siegfried / Alpine etc.)
      if (st.fortLevel > 0 && (zoom >= 1.05 || isSelected)) {
        const fx = st.center[0] + 33 / zoom;
        const fy = st.center[1] - 4 / zoom;
        const r = 5.8 / Math.sqrt(zoom);
        ctx.fillStyle = '#25313e';
        ctx.strokeStyle = '#c9a556';
        ctx.lineWidth = 1.1 / zoom;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        ctx.font = `700 ${Math.max(5.5, 7.2 / Math.sqrt(zoom))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f5d982';
        ctx.fillText(`F${st.fortLevel}`, fx, fy + 0.3 / zoom);
        ctx.restore();
      }

      // Air Wing Presence badge
      const airPresence = getPlayerAirPresence(world, st.id);
      if (airPresence.friendlyAir > 0 || airPresence.enemyAir > 0) {
        const ax = st.center[0] - 26 / zoom;
        const ay = st.center[1] - 18 / zoom;
        const isFriendly = airPresence.friendlyAir >= airPresence.enemyAir;
        const count = isFriendly ? airPresence.friendlyAir : airPresence.enemyAir;
        const label = `✈${count}`;
        const fSize = Math.max(5.5, 7.4 / Math.sqrt(zoom));

        ctx.save();
        ctx.font = `700 ${fSize}px ui-monospace, monospace`;
        const w = ctx.measureText(label).width + 6 / Math.sqrt(zoom);
        const h = fSize + 3.6 / Math.sqrt(zoom);
        ctx.fillStyle = isFriendly ? 'rgba(20, 44, 66, 0.92)' : 'rgba(66, 20, 24, 0.92)';
        ctx.strokeStyle = isFriendly ? '#67b8f7' : '#f87171';
        ctx.lineWidth = 1 / zoom;
        ctx.fillRect(ax - w * 0.5, ay - h * 0.5, w, h);
        ctx.strokeRect(ax - w * 0.5, ay - h * 0.5, w, h);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isFriendly ? '#cfe9ff' : '#fecaca';
        ctx.fillText(label, ax, ay + 0.3 / zoom);
        ctx.restore();
      }

      // Encirclement / Cut-off Supply Warning Badge
      if (st.isEncircled && (st.controller === world.playerTag || zoom >= 1.1 || isSelected)) {
        const pulse = 0.72 + 0.28 * Math.sin(nowMs * 0.008);
        const ex = st.center[0];
        const ey = st.center[1] - 20 / zoom;
        const fSize = Math.max(5.6, 7.6 / Math.sqrt(zoom));

        ctx.save();
        ctx.font = `800 ${fSize}px system-ui, sans-serif`;
        const label = '!断补';
        const w = ctx.measureText(label).width + 6 / Math.sqrt(zoom);
        const h = fSize + 3.4 / Math.sqrt(zoom);
        ctx.fillStyle = `rgba(148, 25, 25, ${pulse})`;
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 1.1 / zoom;
        ctx.fillRect(ex - w * 0.5, ey - h * 0.5, w, h);
        ctx.strokeRect(ex - w * 0.5, ey - h * 0.5, w, h);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff5f5';
        ctx.fillText(label, ex, ey + 0.2 / zoom);
        ctx.restore();
      }

      if (zoom >= 1.65 || isSelected) {
        const fontSize = Math.max(7.2, 10.5 / Math.sqrt(zoom));
        ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const textW = ctx.measureText(st.name).width;
        const labelX = st.center[0];
        const labelY = st.center[1] + 19 / zoom;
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
    spearheadDraftStateIds: string[],
    zoom: number,
    nowMs: number,
  ): void {
    const selectedSet = new Set(selectedDivisionIds);
    const drawnPairs = new Set<string>();

    const drawArrow = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      color: string,
      thick: boolean,
      solid = false,
    ) => {
      const angle = Math.atan2(y1 - y0, x1 - x0);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 4) return;
      const trim = Math.min(dist * 0.2, 12 / zoom);
      const sx = x0 + Math.cos(angle) * trim;
      const sy = y0 + Math.sin(angle) * trim;
      const ex = x1 - Math.cos(angle) * trim;
      const ey = y1 - Math.sin(angle) * trim;

      ctx.strokeStyle = color;
      ctx.lineWidth = (thick ? 3.8 : 2.3) / zoom;
      if (solid) {
        ctx.setLineDash([]);
      } else {
        ctx.setLineDash([8 / zoom, 5 / zoom]);
        ctx.lineDashOffset = -(nowMs * 0.025) / zoom;
      }

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.setLineDash([]);
      const headLen = (thick ? 11 : 9) / zoom;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle - 0.5), ey - headLen * Math.sin(angle - 0.5));
      ctx.lineTo(ex - headLen * Math.cos(angle + 0.5), ey - headLen * Math.sin(angle + 0.5));
      ctx.closePath();
      ctx.fill();
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Multi-direction active battle flanking arrows
    for (const battle of Object.values(world.battles)) {
      const target = world.states[battle.targetStateId];
      if (!target) continue;
      for (const originId of battle.originStateIds) {
        const origin = world.states[originId];
        if (!origin) continue;
        const pairKey = `${battle.attackerTag}:${originId}->${target.id}`;
        if (drawnPairs.has(pairKey)) continue;
        drawnPairs.add(pairKey);
        drawArrow(
          origin.center[0],
          origin.center[1],
          target.center[0],
          target.center[1],
          '#ff5c5c',
          battle.attackerTag === world.playerTag,
        );
      }
    }

    // 2. Active division march / attack / multi-hop Spearhead orders
    for (const div of Object.values(world.divisions)) {
      if (!div.order || div.order.path.length === 0) continue;
      const isPlayer = div.owner === world.playerTag;
      const isSelected = selectedSet.has(div.id);

      if (div.order.isSpearhead && isPlayer) {
        const chain = [div.stateId, ...div.order.path];
        for (let i = 0; i < chain.length - 1; i++) {
          const fromSt = world.states[chain[i]];
          const toSt = world.states[chain[i + 1]];
          if (!fromSt || !toSt) continue;
          const segKey = `spear:${fromSt.id}->${toSt.id}`;
          if (drawnPairs.has(segKey)) continue;
          drawnPairs.add(segKey);
          drawArrow(
            fromSt.center[0],
            fromSt.center[1],
            toSt.center[0],
            toSt.center[1],
            isSelected ? '#fbbf24' : '#e08b36',
            true,
            true,
          );
        }
        continue;
      }

      if (!isPlayer && !isSelected && !div.inBattleId) {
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
      const color = isAttack
        ? isSelected
          ? '#ff6b6b'
          : '#d94848'
        : isSelected
          ? '#7ce39c'
          : '#52b878';

      drawArrow(
        fromState.center[0],
        fromState.center[1],
        toState.center[0],
        toState.center[1],
        color,
        isSelected,
      );
    }

    // 3. Live finger-drawn Spearhead Assault Arrow draft preview
    if (spearheadDraftStateIds.length > 0) {
      const pts: Array<[number, number]> = [];
      for (const sid of spearheadDraftStateIds) {
        const st = world.states[sid];
        if (st) pts.push(st.center);
      }

      if (pts.length >= 2) {
        // Outer dark halo for legibility on any map color
        ctx.strokeStyle = 'rgba(15, 20, 26, 0.85)';
        ctx.lineWidth = 7.6 / zoom;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Glowing golden-amber spearhead ribbon
        const pulse = 0.85 + 0.15 * Math.sin(nowMs * 0.01);
        ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
        ctx.lineWidth = 4.6 / zoom;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Bold spearhead tip at the last waypoint
        const prev = pts[pts.length - 2];
        const tip = pts[pts.length - 1];
        const angle = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
        const headLen = 14 / zoom;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#181c20';
        ctx.lineWidth = 1.4 / zoom;
        ctx.beginPath();
        ctx.moveTo(tip[0], tip[1]);
        ctx.lineTo(tip[0] - headLen * Math.cos(angle - 0.48), tip[1] - headLen * Math.sin(angle - 0.48));
        ctx.lineTo(tip[0] - headLen * Math.cos(angle + 0.48), tip[1] - headLen * Math.sin(angle + 0.48));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Waypoint markers along the drawn stroke
      for (let i = 0; i < pts.length; i++) {
        ctx.fillStyle = i === 0 ? '#60a5fa' : '#facc15';
        ctx.strokeStyle = '#0f1419';
        ctx.lineWidth = 1.4 / zoom;
        ctx.beginPath();
        ctx.arc(pts[i][0], pts[i][1], 4.5 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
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

      let orgRatio = 0;
      let strRatio = 0;
      for (const d of divs) {
        orgRatio += d.org / DIVISION_TEMPLATES[d.archetype].maxOrg;
        strRatio += d.strength / 100;
      }
      orgRatio = Math.max(0, Math.min(1, orgRatio / divs.length));
      strRatio = Math.max(0, Math.min(1, strRatio / divs.length));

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

      this.assets.drawFlag(ctx, sample.owner, sx + 2, sy + 3, 14, 10, countryColor);
      this.assets.drawUnitIcon(ctx, sample.archetype, sx + 17, sy + 2, 14, 12);

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSelected ? '#f8dc7c' : '#ece5d5';
      ctx.fillText(String(divs.length), sx + chipW - 3.5, sy + 8.5);

      const barX = sx + 2;
      const barW = chipW - 4;
      ctx.fillStyle = '#0d1115';
      ctx.fillRect(barX, sy + chipH - 6.5, barW, 2.2);
      ctx.fillRect(barX, sy + chipH - 3.5, barW, 2.2);

      ctx.fillStyle = orgRatio > 0.35 ? '#4ade80' : '#f87171';
      ctx.fillRect(barX, sy + chipH - 6.5, barW * orgRatio, 2.2);

      ctx.fillStyle = '#e5a93c';
      ctx.fillRect(barX, sy + chipH - 3.5, barW * strRatio, 2.2);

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

      const playerIsDefender = battle.defenderTag === world.playerTag;
      const displayPct = playerIsDefender ? 100 - battle.progress : battle.progress;
      const bubbleColor =
        displayPct >= 56 ? '#2e8b57' : displayPct >= 44 ? '#c7922e' : '#b83232';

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

  public hitTest(
    screenX: number,
    screenY: number,
    camera: Camera,
    world: GameWorldState,
  ): HitTestResult {
    for (let i = this.lastBattleItems.length - 1; i >= 0; i--) {
      const b = this.lastBattleItems[i];
      if (Math.hypot(screenX - b.sx, screenY - b.sy) <= b.radius) {
        return { kind: 'battle', battleId: b.battle.id };
      }
    }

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

    const stateId = this.hitTestStateOnly(screenX, screenY, camera, world);
    if (stateId) {
      return { kind: 'state', stateId };
    }

    return { kind: 'none' };
  }

  /**
   * Direct polygon state hit-test bypassing unit chips and combat bubbles.
   * Used during 1-finger Spearhead Assault Arrow drawing.
   */
  public hitTestStateOnly(
    screenX: number,
    screenY: number,
    camera: Camera,
    world: GameWorldState,
  ): string | null {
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
          return state.id;
        }
      }
    }
    return null;
  }
}
