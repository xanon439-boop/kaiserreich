import { useEffect, useRef, useState } from 'react';
import { assetLoader } from '../store/gameStore';

interface FlagBadgeProps {
  tag: string;
  color?: string;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Renders an extracted HOI4 flag image if available, or seamlessly renders
 * the exact same crisp procedural Canvas 2D fallback flag without broken-image icons.
 */
export function FlagBadge({
  tag,
  color = '#64748b',
  width = 32,
  height = 20,
  className = '',
}: FlagBadgeProps) {
  const url = assetLoader.getAssetUrl('flag', tag);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showImage = Boolean(url && failedUrl !== url);

  useEffect(() => {
    if (showImage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    assetLoader.drawFlag(ctx, tag, 0, 0, width, height, color);
  }, [tag, color, width, height, showImage]);

  if (showImage && url) {
    return (
      <img
        src={url}
        alt={`${tag} flag`}
        width={width}
        height={height}
        onError={() => setFailedUrl(url)}
        className={`inline-block shrink-0 rounded-[2px] border border-black/50 object-cover ${className}`}
        style={{ width, height }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={`${tag} flag`}
      className={`inline-block shrink-0 rounded-[2px] ${className}`}
      style={{ width, height }}
    />
  );
}

interface LeaderPortraitProps {
  tag: string;
  leaderName: string;
  color?: string;
  size?: 'sm' | 'md';
}

export function LeaderPortrait({
  tag,
  leaderName,
  color = '#5a6368',
  size = 'md',
}: LeaderPortraitProps) {
  const url = assetLoader.getAssetUrl('leader', tag);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(url && failedUrl !== url);

  const dims = size === 'sm' ? 'w-11 h-14' : 'w-14 h-[74px]';

  if (showImage && url) {
    return (
      <img
        src={url}
        alt={leaderName}
        onError={() => setFailedUrl(url)}
        className={`${dims} shrink-0 rounded border border-[#5b6978] object-cover bg-[#131920]`}
      />
    );
  }

  return (
    <div
      className={`${dims} shrink-0 rounded border border-[#4c5a69] flex flex-col items-center justify-end overflow-hidden relative`}
      style={{
        background: `linear-gradient(180deg, #25303d 0%, #141a21 75%, ${color}55 100%)`,
      }}
      title={leaderName}
    >
      <svg viewBox="0 0 64 80" className="w-full h-full opacity-90" aria-hidden="true">
        <circle cx="32" cy="28" r="13" fill="#cfc7b6" opacity="0.82" />
        <path
          d="M12 76 C12 54 20 46 32 46 C44 46 52 54 52 76 Z"
          fill="#2d3640"
          stroke="#d5b15c"
          strokeWidth="1.5"
        />
        <rect x="24" y="54" width="16" height="3" fill="#d5b15c" opacity="0.85" />
      </svg>
      <span className="absolute top-1 left-1 text-[9px] font-bold tracking-wider px-1 rounded bg-black/55 text-[#d5b15c]">
        {tag}
      </span>
    </div>
  );
}
