import type { AssetEntry, AssetManifest, DivisionArchetype } from '../engine/types';

/**
 * Loads transcoded local HOI4/Kaiserreich assets from `src/data/asset_manifest.json`
 * and falls back seamlessly to crisp procedural Kaiserreich 1936 vector flags & NATO icons.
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
        // German Empire (Kaiserreich): Black-White-Red + Imperial Iron Cross
        ctx.fillStyle = '#181a1d';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#efeae0';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#ad2424';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        const cx = x + w * 0.5;
        const cy = y + h * 0.5;
        const r = Math.min(w, h) * 0.28;
        ctx.fillStyle = '#141619';
        ctx.fillRect(cx - r * 0.34, cy - r, r * 0.68, r * 2);
        ctx.fillRect(cx - r, cy - r * 0.34, r * 2, r * 0.68);
        break;
      }
      case 'COF': {
        // Commune of France: Tricolor + Red Syndicalist Torch/Gear
        ctx.fillStyle = '#1d4482';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#bd2626';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        ctx.fillStyle = '#c42626';
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0c446';
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.09, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'UOB': {
        // Union of Britain: Red Ensign with Union canton & Syndicalist gold badge
        ctx.fillStyle = '#b52222';
        ctx.fillRect(x, y, w, h);
        const cw = w * 0.45;
        const ch = h * 0.52;
        ctx.fillStyle = '#18346e';
        ctx.fillRect(x, y, cw, ch);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x + cw * 0.38, y, cw * 0.24, ch);
        ctx.fillRect(x, y + ch * 0.36, cw, ch * 0.28);
        ctx.fillStyle = '#bf2626';
        ctx.fillRect(x + cw * 0.44, y, cw * 0.12, ch);
        ctx.fillRect(x, y + ch * 0.42, cw, ch * 0.16);
        ctx.fillStyle = '#ebb93f';
        ctx.beginPath();
        ctx.arc(x + w * 0.72, y + h * 0.55, Math.min(w, h) * 0.17, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'RUS': {
        // Savinkov Russian State: Deep forest green + white/black chevron emblem
        ctx.fillStyle = '#2d5738';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#171b18';
        ctx.fillRect(x, y + h * 0.72, w, h * 0.28);
        ctx.strokeStyle = '#efe9dc';
        ctx.lineWidth = Math.max(1.4, h * 0.11);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.35, y + h * 0.22);
        ctx.lineTo(x + w * 0.5, y + h * 0.62);
        ctx.lineTo(x + w * 0.65, y + h * 0.22);
        ctx.stroke();
        break;
      }
      case 'AUS': {
        // Austro-Hungarian Habsburg Imperial Black-Gold Bicolor
        ctx.fillStyle = '#1a1b1e';
        ctx.fillRect(x, y, w, h / 2);
        ctx.fillStyle = '#dfb13a';
        ctx.fillRect(x, y + h / 2, w, h / 2);
        break;
      }
      case 'SRI': {
        // Socialist Republic of Italy
        ctx.fillStyle = '#2a7542';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#b82525';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        ctx.fillStyle = '#c42222';
        ctx.fillRect(x + w * 0.42, y + h * 0.34, w * 0.16, h * 0.32);
        break;
      }
      case 'UKR': {
        ctx.fillStyle = '#2b6cb0';
        ctx.fillRect(x, y, w, h / 2);
        ctx.fillStyle = '#e5be3b';
        ctx.fillRect(x, y + h / 2, w, h / 2);
        break;
      }
      case 'WHR': {
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#bf2a2a';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        break;
      }
      case 'BAT': {
        // United Baltic Duchy: Black Nordic Cross on White
        ctx.fillStyle = '#ebe8df';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#1b1d20';
        ctx.fillRect(x + w * 0.3, y, w * 0.15, h);
        ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
        break;
      }
      case 'OTT': {
        ctx.fillStyle = '#a82222';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#f2ede4';
        ctx.beginPath();
        ctx.arc(x + w * 0.42, y + h * 0.5, Math.min(w, h) * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a82222';
        ctx.beginPath();
        ctx.arc(x + w * 0.48, y + h * 0.5, Math.min(w, h) * 0.19, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'ITA': {
        ctx.fillStyle = '#2d7a46';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#b82a2a';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        break;
      }
      case 'SIC': {
        ctx.fillStyle = '#ece9e0';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#2a5a96';
        ctx.fillRect(x + w * 0.38, y + h * 0.25, w * 0.24, h * 0.5);
        ctx.fillStyle = '#d9b13b';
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
        ctx.fillRect(x, y, w, h * 0.26);
        ctx.fillStyle = '#e3bc3b';
        ctx.fillRect(x, y + h * 0.26, w, h * 0.48);
        ctx.fillStyle = '#b82929';
        ctx.fillRect(x, y + h * 0.74, w, h * 0.26);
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
      case 'ROM': {
        ctx.fillStyle = '#1e448a';
        ctx.fillRect(x, y, w / 3, h);
        ctx.fillStyle = '#e3be42';
        ctx.fillRect(x + w / 3, y, w / 3, h);
        ctx.fillStyle = '#bd2b2b';
        ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
        break;
      }
      case 'SER': {
        ctx.fillStyle = '#bd2b2b';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#244b8a';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
        break;
      }
      case 'BUL': {
        ctx.fillStyle = '#f0ede4';
        ctx.fillRect(x, y, w, h / 3);
        ctx.fillStyle = '#2d7a46';
        ctx.fillRect(x, y + h / 3, w, h / 3);
        ctx.fillStyle = '#bd2b2b';
        ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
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

    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
    ctx.restore();
  }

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
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.moveTo(ix + iw, iy);
      ctx.lineTo(ix, iy + ih);
      ctx.stroke();
    } else if (archetype === 'armor') {
      const rx = iw * 0.48;
      const ry = ih * 0.38;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (archetype === 'motorized') {
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.moveTo(ix + iw, iy);
      ctx.lineTo(ix, iy + ih);
      ctx.moveTo(x + w * 0.5, iy);
      ctx.lineTo(x + w * 0.5, iy + ih);
      ctx.stroke();
    } else {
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
