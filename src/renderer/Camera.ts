export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface CameraGlideTarget {
  x: number;
  y: number;
  zoom: number;
}

/**
 * 2D Map Camera supporting smooth glide focus, pan, anchored pinch/wheel zoom,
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
  private glideTarget: CameraGlideTarget | null = null;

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
    this.minZoom = Math.max(0.38, Math.min(fitX, fitY) * 0.88);
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom));
    this.clamp();
  }

  public fitWorld(): void {
    this.glideTarget = null;
    const fitX = this.viewportW / this.worldW;
    const fitY = this.viewportH / this.worldH;
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, Math.max(fitX, fitY) * 0.96));
    this.x = this.worldW * 0.46;
    this.y = this.worldH * 0.48;
    this.clamp();
  }

  public focusOn(worldX: number, worldY: number, desiredZoom?: number): void {
    this.glideTarget = null;
    this.x = worldX;
    this.y = worldY;
    if (desiredZoom !== undefined) {
      this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, desiredZoom));
    }
    this.clamp();
  }

  /**
   * Smoothly glide camera to a world point (canceled immediately on manual pan/zoom).
   */
  public animateFocusOn(worldX: number, worldY: number, desiredZoom?: number): void {
    const targetZoom =
      desiredZoom !== undefined
        ? Math.max(this.minZoom, Math.min(this.maxZoom, desiredZoom))
        : this.zoom;
    this.glideTarget = { x: worldX, y: worldY, zoom: targetZoom };
  }

  public update(deltaMs: number): void {
    if (!this.glideTarget || deltaMs <= 0) return;
    const t = 1 - Math.exp(-Math.min(deltaMs, 60) * 0.014);
    this.x += (this.glideTarget.x - this.x) * t;
    this.y += (this.glideTarget.y - this.y) * t;
    this.zoom += (this.glideTarget.zoom - this.zoom) * t;
    this.clamp();

    if (
      Math.hypot(this.glideTarget.x - this.x, this.glideTarget.y - this.y) < 0.8 &&
      Math.abs(this.glideTarget.zoom - this.zoom) < 0.008
    ) {
      this.x = this.glideTarget.x;
      this.y = this.glideTarget.y;
      this.zoom = this.glideTarget.zoom;
      this.glideTarget = null;
      this.clamp();
    }
  }

  public panByScreenDelta(dxScreen: number, dyScreen: number): void {
    this.glideTarget = null;
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
    this.clamp();
  }

  public zoomAtScreenPoint(factor: number, anchorSx: number, anchorSy: number): void {
    this.glideTarget = null;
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
