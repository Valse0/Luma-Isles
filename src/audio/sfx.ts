/** Small procedural sound effects made with Web Audio (no audio files needed). */
type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number; slideTo?: number };

export class Sfx {
  private ctx: AudioContext | null = null;
  enabled = true;

  /** Browsers only allow audio after a tap, so the context is created on the first gesture. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  private play(notes: Note[], volume = 0.16): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const n of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = n.type ?? 'triangle';
      const t0 = now + n.t;
      o.frequency.setValueAtTime(n.f, t0);
      if (n.slideTo) o.frequency.exponentialRampToValueAtTime(n.slideTo, t0 + n.d);
      const peak = volume * (n.g ?? 1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + n.d + 0.03);
    }
  }

  place(): void {
    this.play([{ f: 480, slideTo: 760, t: 0, d: 0.11 }, { f: 960, t: 0.05, d: 0.08, g: 0.4, type: 'sine' }]);
  }
  rotate(): void {
    this.play([{ f: 330, slideTo: 420, t: 0, d: 0.06, type: 'square', g: 0.35 }]);
  }
  remove(): void {
    this.play([{ f: 520, slideTo: 260, t: 0, d: 0.13 }]);
  }
  select(): void {
    this.play([{ f: 620, t: 0, d: 0.05, type: 'sine', g: 0.6 }]);
  }
  deny(): void {
    this.play([{ f: 180, slideTo: 140, t: 0, d: 0.12, type: 'sawtooth', g: 0.35 }]);
  }
  nightStart(): void {
    this.play([
      { f: 220, slideTo: 440, t: 0, d: 0.5, type: 'sine', g: 0.8 },
      { f: 330, slideTo: 660, t: 0.05, d: 0.5, type: 'sine', g: 0.5 },
    ]);
  }
  tick(on: boolean): void {
    this.play([{ f: on ? 700 : 380, t: 0, d: 0.07, type: 'sine', g: 0.45 }]);
  }
  win(): void {
    const seq = [523, 659, 784, 1047];
    this.play(seq.map((f, i) => ({ f, t: i * 0.11, d: 0.26, type: 'triangle' as OscillatorType })), 0.18);
  }
  star(i: number): void {
    this.play([{ f: 880 * Math.pow(1.122, i), t: 0, d: 0.18, type: 'sine', g: 0.9 }]);
  }
  fail(): void {
    this.play([
      { f: 392, t: 0, d: 0.2, type: 'triangle' },
      { f: 294, t: 0.17, d: 0.32, type: 'triangle' },
    ]);
  }
}
