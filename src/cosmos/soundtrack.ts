export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function parseTimestamp(value: string): number | null {
  const trimmed = value.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (match) {
    const m = parseInt(match[1], 10);
    const s = parseInt(match[2], 10);
    if (s < 60) return m * 60 + s;
  }
  const num = Number(trimmed);
  if (!Number.isNaN(num) && num >= 0) return num;
  return null;
}

export const DEFAULT_CLIP_START = 204; // 3:24
export const DEFAULT_CLIP_END = 234;   // 3:54

/**
 * Procedural Web Audio orchestral string swell (no external copyrighted audio required).
 * Plays warm detuned string pads + high celestial harmonics in a 30s emotional arc.
 */
export class AmbientStringsEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private timer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private isPlaying = false;
  private volume = 0.65;
  private stepIndex = 0;

  // Dreamy warm progression (Fmaj9 -> Cmaj9 -> Am9 -> G6)
  private chords: number[][] = [
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    [110.0, 164.81, 220.0, 246.94, 329.63], // Am9
    [98.0, 146.83, 196.0, 246.94, 329.63], // G6
  ];

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1150;
      this.filter.Q.value = 0.7;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.filter.connect(this.master);
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private triggerChord(): void {
    if (!this.ctx || !this.filter || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const notes = this.chords[this.stepIndex % this.chords.length];
    this.stepIndex++;

    // Gentle swell filter sweep
    this.filter.frequency.cancelScheduledValues(now);
    this.filter.frequency.setValueAtTime(680, now);
    this.filter.frequency.linearRampToValueAtTime(1650, now + 3.8);
    this.filter.frequency.linearRampToValueAtTime(760, now + 7.4);

    for (const freq of notes) {
      for (const detune of [-7, 7]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(detune, now);

        const voiceGain = this.ctx.createGain();
        voiceGain.gain.setValueAtTime(0.0001, now);
        voiceGain.gain.linearRampToValueAtTime(0.032, now + 2.4);
        voiceGain.gain.linearRampToValueAtTime(0.025, now + 5.2);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + 7.9);

        osc.connect(voiceGain);
        voiceGain.connect(this.filter);
        osc.start(now);
        osc.stop(now + 8.0);
        this.activeNodes.push(osc);
      }
    }
  }

  start(volume: number): void {
    this.volume = volume;
    const ctx = this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;

    const now = ctx.currentTime;
    this.master?.gain.cancelScheduledValues(now);
    this.master?.gain.setValueAtTime(this.master.gain.value, now);
    this.master?.gain.linearRampToValueAtTime(this.volume, now + 1.2);

    this.triggerChord();
    this.timer = window.setInterval(() => {
      if (this.isPlaying) this.triggerChord();
    }, 7200);
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.ctx && this.master && this.isPlaying) {
      this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.08);
    }
  }

  stop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(0.0001, now + 0.6);
    }
    this.activeNodes = [];
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
