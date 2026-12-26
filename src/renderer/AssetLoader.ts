import type { AssetEntry, AssetManifest, DivisionArchetype } from '../engine/types';

/**
 * Loads transcoded local HOI4 assets declared in `src/data/asset_manifest.json`
 * and seamlessly falls back to crisp procedural Canvas 2D vector art when any
 * image is unavailable or fails to load. Never throws or causes blank UI.
 */
export class AssetLoader {
  private manifest: AssetManifest;
  private imageCache = new Map<string, HTMLImageElement>();
  private failedKeys = new Set<string>();
  private onAssetLoaded?: () => void;

  constructor(manifest: AssetManifest, onAssetLoaded?: () => void) {
    this.manifest = manifest;
    this.onAssetLoaded = onAssetLoaded;
    this.preloadAvailable();
  }

  public getManifest(): AssetManifest {
    return this.manifest;
  }

  private preloadAvailable(): void {
    if (typeof Image === 'undefined') return;
    const loadEntry = (cacheKey: string, entry?: AssetEntry) => {
      if (!entry || !entry.available || !entry.url) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.imageCache.set(cacheKey, img);
        this.onAssetLoaded?.();
      };
      img.onerror = () => {
        this.failedKeys.add(cacheKey);
      };
      img.src = entry.url;
    };

    for (const [tag, entry] of Object.entries(this.manifest.flags)) {
      loadEntry(`flag:${tag}`, entry);
    }
    for (const [key, entry] of Object.entries(this.manifest.icons)) {
      loadEntry(`icon:${key}`, entry);
    }
    for (const [tag, entry] of Object.entries(this.manifest.leaders)) {
      loadEntry(`leader:${tag}`, entry);
    }
  }

  public getImage(category: 'flag' | 'icon' | 'leader', key: string): HTMLImageElement | null {
    const cacheKey = `${category}:${key}`;
    if (this.failedKeys.has(cacheKey)) return null;
    const img = this.imageCache.get(cacheKey);
    if (img && img.complete && img.naturalWidth > 0) {
      return img;
    }
    return null;
  }

  public getAssetUrl(category: 'flag' | 'icon' | 'leader', key: string): string | null {
    const cacheKey = `${category}:${key}`;
    if (this.failedKeys.has(cacheKey)) return null;
    const bucket =
      category === 'flag'
        ? this.manifest.flags
        : category === 'icon'
          ? this.manifest.icons
          : this.manifest.leaders;
    const entry = bucket[key];
    return entry && entry.available && entry.url ? entry.url : null;
  }

  /**
   * Draw a national flag using the extracted HOI4 image if available,
   * or a crisp procedural Canvas 2D historical-style emblem fallback.
   */
  public drawFlag(
    ctx: CanvasRenderingContext2D,
    tag: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fallbackColor = '#6b7280',
  ): void {
    const img = this.getImage('flag', tag);
    if (img) {
      ctx.drawImage(img, x, y, w, h);
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    switch (tag) {
      case 'GER': {
        // Classic Black-White-Red horizontal stripes + Iron Cross motif
        ctx.fillStyle = '#1b1d20';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#ebe6da';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#a82323';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        // Subtle centered dark cross
        const cx = x + w * 0.5;
        const cy = y + h * 0.5;
        const r = Math.min(w, h) * 0.24;
        ctx.fillStyle = '#16181a';
        ctx.fillRect(cx - r * 0.35, cy - r, r * 0.7, r * 2);
        ctx.fillRect(cx - r, cy - r * 0.35, r * 2, r * 0.7);
        break;
      }
      case 'SOV': {
        ctx.fillStyle = '#a91d1d';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#e4be4a';
        ctx.beginPath();
        ctx.arc(x + w * 0.28, y + h * 0.36, Math.min(w, h) * 0.16, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'FRA': {
        ctx.fillStyle = '#1f4a8a';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#b92b2b';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        break;
      }
      case 'ENG': {
        ctx.fillStyle = '#19356e';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#f2efe9';
        ctx.lineWidth = Math.max(2, h * 0.16);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y + h);
        ctx.moveTo(x + w, y);
        ctx.lineTo(x, y + h);
        ctx.stroke();
        ctx.fillStyle = '#f2efe9';
        ctx.fillRect(x + w * 0.38, y, w * 0.24, h);
        ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
        ctx.fillStyle = '#bf2626';
        ctx.fillRect(x + w * 0.43, y, w * 0.14, h);
        ctx.fillRect(x, y + h * 0.42, w, h * 0.16);
        break;
      }
      case 'ITA': {
        ctx.fillStyle = '#2d7a46';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#b82a2a';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        ctx.fillStyle = '#28568f';
        ctx.fillRect(x + w * 0.44, y + h * 0.34, w * 0.12, h * 0.32);
        break;
      }
      case 'POL': {
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y, w, h / 2);
        ctx.fillStyle = '#c42b38';
        ctx.fillRect(x, y + h / 2, w, h / 2);
        break;
      }
      case 'SPR': {
        ctx.fillStyle = '#b82929';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#e0b83d';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#5e326d';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        break;
      }
      case 'BEL': {
        ctx.fillStyle = '#1b1b1d';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#e3be42';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#bd2a2a';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        break;
      }
      case 'HOL': {
        ctx.fillStyle = '#b52828';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#244b8a';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        break;
      }
      case 'SWI': {
        ctx.fillStyle = '#bf2626';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#f5f2eb';
        ctx.fillRect(x + w * 0.41, y + h * 0.2, w * 0.18, h * 0.6);
        ctx.fillRect(x + w * 0.24, y + h * 0.38, w * 0.52, h * 0.24);
        break;
      }
      case 'SWE': {
        ctx.fillStyle = '#1d5b96';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#e5bf3b';
        ctx.fillRect(x + w * 0.28, y, w * 0.15, h);
        ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
        break;
      }
      case 'FIN': {
        ctx.fillStyle = '#f0f2f5';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#1b4d8c';
        ctx.fillRect(x + w * 0.28, y, w * 0.16, h);
        ctx.fillRect(x, y + h * 0.38, w, h * 0.24);
        break;
      }
      case 'CZE': {
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y, w, h / 2);
        ctx.fillStyle = '#bf2c2c';
        ctx.fillRect(x, y + h / 2, w, h / 2);
        ctx.fillStyle = '#1e4a87';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w * 0.46, y + h * 0.5);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'AUS': {
        ctx.fillStyle = '#bd2a2a';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#bd2a2a';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        break;
      }
      case 'HUN': {
        ctx.fillStyle = '#b82c2c';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#367546';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        break;
      }
      case 'ROM': {
        ctx.fillStyle = '#1e448a';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#e3be42';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#bd2b2b';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        break;
      }
      default: {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
        break;
      }
    }

    // Subtle fabric border
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
    ctx.restore();
  }

  /**
   * Draw a NATO / HOI4 division unit icon using extracted HOI4 counter sprite
   * when available, or crisp NATO tactical symbology fallback.
   */
  public drawUnitIcon(
    ctx: CanvasRenderingContext2D,
    archetype: DivisionArchetype,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const iconKey = `unit_${archetype}`;
    const img = this.getImage('icon', iconKey);
    if (img) {
      ctx.drawImage(img, x, y, w, h);
      return;
    }

    ctx.save();
    ctx.strokeStyle = '#efe9dc';
    ctx.fillStyle = '#efe9dc';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const padX = w * 0.16;
    const padY = h * 0.18;
    const ix = x + padX;
    const iy = y + padY;
    const iw = w - padX * 2;
    const ih = h - padY * 2;

    if (archetype === 'infantry') {
      // NATO Infantry Cross (X)
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.moveTo(ix + iw, iy);
      ctx.lineTo(ix, iy + ih);
      ctx.stroke();
    } else if (archetype === 'armor') {
      // NATO Armor Track Oval
      const rx = iw * 0.48;
      const ry = ih * 0.38;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (archetype === 'motorized') {
      // NATO Motorized: Cross + vertical axis
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.moveTo(ix + iw, iy);
      ctx.lineTo(ix, iy + ih);
      ctx.moveTo(x + w * 0.5, iy);
      ctx.lineTo(x + w * 0.5, iy + ih);
      ctx.stroke();
    } else {
      // NATO Mountain: Solid peak triangle
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.lineTo(ix, iy + ih);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}
