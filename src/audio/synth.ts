/**
 * Small Web Audio synthesizer: a soft, slightly bright tone (a few harmonics
 * with a gentle attack and exponential decay), close to an electric piano.
 *
 * Mobile browsers only allow audio after a user gesture: call `unlock()` from
 * a tap handler before the first playback.
 */

export interface ToneEvent {
  frequency: number;
  /** Start time in seconds, relative to the start of the sequence. */
  at: number;
  /** Duration in seconds (before the release tail). */
  duration: number;
}

const HARMONICS = [1, 0.45, 0.22, 0.1, 0.05, 0.03];
const ATTACK = 0.015;
const RELEASE = 0.25;
const PEAK_GAIN = 0.35;

export class Synth {
  private ctx: AudioContext | null = null;
  private wave: PeriodicWave | null = null;
  private master: GainNode | null = null;
  private active: { osc: OscillatorNode; gain: GainNode }[] = [];
  private endTimer: number | undefined;

  /** Create or resume the AudioContext. Must run inside a user gesture the first time. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      const real = new Float32Array(HARMONICS.length + 1);
      const imag = new Float32Array([0, ...HARMONICS]);
      this.wave = this.ctx.createPeriodicWave(real, imag);
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      // Soften the top end a little.
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 4000;
      this.master.connect(filter).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Stop whatever is playing. */
  stop(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const { osc, gain } of this.active) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.02);
      try { osc.stop(now + 0.1); } catch { /* already stopped */ }
    }
    this.active = [];
    window.clearTimeout(this.endTimer);
  }

  /**
   * Play a sequence of tones (stopping any previous one).
   * Resolves when the sequence has finished.
   */
  play(events: ToneEvent[]): Promise<void> {
    this.unlock();
    this.stop();
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + 0.05;
    let end = 0;
    for (const e of events) {
      const start = t0 + e.at;
      const stopAt = start + e.duration + RELEASE;
      end = Math.max(end, e.at + e.duration + RELEASE);
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(this.wave!);
      osc.frequency.value = e.frequency;
      const gain = ctx.createGain();
      // Quieter high notes so the loudness stays even across the range.
      const peak = PEAK_GAIN * Math.min(1, Math.sqrt(440 / e.frequency) * 1.1);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + ATTACK);
      gain.gain.exponentialRampToValueAtTime(peak * 0.35, start + e.duration);
      gain.gain.setTargetAtTime(0, start + e.duration, RELEASE / 4);
      osc.connect(gain).connect(this.master!);
      osc.start(start);
      osc.stop(stopAt);
      const entry = { osc, gain };
      this.active.push(entry);
      osc.onended = () => {
        gain.disconnect();
        this.active = this.active.filter((a) => a !== entry);
      };
    }
    return new Promise((resolve) => {
      this.endTimer = window.setTimeout(resolve, (end + 0.05) * 1000);
    });
  }
}
