export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * 2D Map Camera supporting smooth pan, pinch-to-zoom anchored at screen point,
 * viewport clamping, and fast visible-frustum bounds for Viewport Culling.
 */
export class Camera {
  public x: number;
  public y: number;
  public zoom: number;
  public viewportW = 1;
  public viewportH = 1;

  private readonly worldW: number;
  private readonly worldH: number;
  private minZoom = 0.5;
  private readonly maxZoom = 4.6;

  constructor(worldW: number, worldH: number) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.x = worldW * 0.45;
    this.y = worldH * 0.48;
    this.zoom = 1.0;
  }

  public setViewport(width: number, height: number): void {
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);
    const fitX = this.viewportW / this.worldW;
    const fitY = this.viewportH / this.worldH;
    // Allow slightly zoomed-out overview while ensuring Europe stays legible on narrow phones
    this.minZoom = Math.max(0.38, Math.min(fitX, fitY) * 0.88);
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom));
    this.clamp();
  }

  public fitWorld(): void {
    const fitX = this.viewportW / this.worldW;
    const fitY = this.viewportH / this.worldH;
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, Math.max(fitX, fitY) * 0.96));
    this.x = this.worldW * 0.46;
    this.y = this.worldH * 0.48;
    this.clamp();
  }

  public focusOn(worldX: number, worldY: number, desiredZoom?: number): void {
    this.x = worldX;
    this.y = worldY;
    if (desiredZoom !== undefined) {
      this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, desiredZoom));
    }
    this.clamp();
  }

  public panByScreenDelta(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
    this.clamp();
  }

  /**
   * Zoom multiplicatively while keeping the world point under `(anchorSx, anchorSy)`
   * pinned to the exact same screen pixel (essential for natural pinch & wheel zoom).
   */
  public zoomAtScreenPoint(factor: number, anchorSx: number, anchorSy: number): void {
    const before = this.screenToWorld(anchorSx, anchorSy);
    const nextZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));
    if (nextZoom === this.zoom) return;
    this.zoom = nextZoom;
    const after = this.screenToWorld(anchorSx, anchorSy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  public screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewportW * 0.5) / this.zoom + this.x,
      y: (sy - this.viewportH * 0.5) / this.zoom + this.y,
    };
  }

  public worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.viewportW * 0.5,
      y: (wy - this.y) * this.zoom + this.viewportH * 0.5,
    };
  }

  public getVisibleWorldBounds(marginWorld = 32): WorldBounds {
    const halfW = (this.viewportW * 0.5) / this.zoom + marginWorld;
    const halfH = (this.viewportH * 0.5) / this.zoom + marginWorld;
    return {
      minX: this.x - halfW,
      minY: this.y - halfH,
      maxX: this.x + halfW,
      maxY: this.y + halfH,
    };
  }

  private clamp(): void {
    const padX = this.worldW * 0.14;
    const padY = this.worldH * 0.14;
    this.x = Math.max(-padX, Math.min(this.worldW + padX, this.x));
    this.y = Math.max(-padY, Math.min(this.worldH + padY, this.y));
  }
}
