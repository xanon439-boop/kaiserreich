/**
 * Zero-asset Web Audio API tactical sound synthesizer for mobile & desktop.
 * Lazily unlocks AudioContext on first user gesture; gracefully no-ops in
 * headless or audio-restricted environments without throwing errors.
 */

const MUTE_STORAGE_KEY = 'kr_mobile_audio_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Safe fallback
    }
  }

  public playClick(): void {
    this.tone(420, 0.045, 'triangle', 0.04, 0, 260);
  }

  public playOrder(): void {
    this.tone(330, 0.07, 'triangle', 0.055, 0, 440);
    this.tone(495, 0.09, 'triangle', 0.045, 0.055);
  }

  public playWarHorn(): void {
    this.tone(130.8, 0.55, 'sawtooth', 0.05, 0, 123.5);
    this.tone(196.0, 0.52, 'triangle', 0.055, 0.05, 185.0);
    this.tone(98.0, 0.65, 'sine', 0.06, 0.08);
  }

  public playComplete(): void {
    this.tone(440, 0.12, 'triangle', 0.05, 0);
    this.tone(554.37, 0.14, 'triangle', 0.05, 0.08);
    this.tone(659.25, 0.22, 'triangle', 0.055, 0.16);
  }

  public playCapture(): void {
    this.tone(240, 0.09, 'triangle', 0.06, 0, 320);
    this.tone(360, 0.15, 'triangle', 0.06, 0.08, 480);
  }

  public playEvent(): void {
    this.tone(720, 0.06, 'sine', 0.04, 0);
    this.tone(720, 0.06, 'sine', 0.04, 0.1);
    this.tone(880, 0.12, 'sine', 0.045, 0.2);
  }
}

export const soundEngine = new SoundEngine();
