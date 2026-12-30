/**
 * Procedural Web Audio synthesizer for Sodor Express 2009.
 * Generates steam chuffs, rail clacks, twin-chime brass whistle, bells,
 * star chimes, and playful farm animal sounds with zero external assets.
 */
export class SodorAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private lastBirdTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ready(): boolean {
    return !!this.ctx && !!this.masterGain && this.ctx.state === 'running' && !this.muted;
  }

  /** Rhythmic steam engine "chuff" tied to wheel rotation */
  public playChuff(intensity: number, speedRatio: number): void {
    if (!this.ready() || !this.noiseBuffer || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240 + speedRatio * 340, t);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    const peak = Math.min(0.22, 0.06 + intensity * 0.14);
    const dur = Math.max(0.065, 0.18 - speedRatio * 0.085);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t, Math.random() * 0.4, dur + 0.02);
  }

  /** Subtle wooden sleeper rail clackety-clack */
  public playRailClack(speedRatio: number): void {
    if (!this.ready() || !this.noiseBuffer || !this.ctx || !this.masterGain) return;
    if (speedRatio < 0.08) return;
    const t = this.ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const start = t + k * (0.09 - speedRatio * 0.035);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(k === 0 ? 780 : 620, start);
      filter.Q.value = 4.2;

      const gain = this.ctx.createGain();
      const vol = 0.035 * Math.min(1, speedRatio + 0.25);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.035);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(start, Math.random() * 0.5, 0.045);
    }
  }

  /** Joyful twin-chime brass locomotive whistle: "PEEP-PEEP!" */
  public playWhistle(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const toots = [
      { start: 0, dur: 0.23 },
      { start: 0.29, dur: 0.36 },
    ];

    for (const toot of toots) {
      const t0 = now + toot.start;
      const t1 = t0 + toot.dur;

      // Iconic cheerful major-third / fourth warm steam whistle chime
      const freqs = [587.33, 739.99, 880.0]; // D5 - F#5 - A5 sunny bright triad
      for (let i = 0; i < freqs.length; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i] * 0.96, t0);
        osc.frequency.linearRampToValueAtTime(freqs[i], t0 + 0.035);
        osc.frequency.setValueAtTime(freqs[i], t1 - 0.05);
        osc.frequency.linearRampToValueAtTime(freqs[i] * 0.97, t1);

        const g = this.ctx.createGain();
        const peak = i === 0 ? 0.14 : i === 1 ? 0.11 : 0.075;
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + 0.025);
        g.gain.setValueAtTime(peak * 0.9, t1 - 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, t1);

        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t1 + 0.02);
      }

      // Breathy steam hiss layer over whistle
      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'highpass';
        bp.frequency.value = 1900;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, t0);
        ng.gain.linearRampToValueAtTime(0.045, t0 + 0.03);
        ng.gain.exponentialRampToValueAtTime(0.001, t1);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.masterGain);
        n.start(t0, Math.random() * 0.3, toot.dur + 0.02);
      }
    }
  }

  /** Soft steam brake hiss */
  public playBrakeHiss(): void {
    if (!this.ready() || !this.noiseBuffer || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, t);
    hp.frequency.linearRampToValueAtTime(1400, t + 0.25);
    hp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(t, Math.random() * 0.4, 0.28);
  }

  /** Mechanical lever clunk when switching between Inner and Outer track */
  public playTrackSwitch(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /** Bright cheerful bell chime for collecting a golden Sodor star */
  public playStarPickup(combo: number): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const step = Math.min(7, combo);
    const baseFreq = 523.25 * Math.pow(1.06, step);
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5];
    notes.forEach((f, idx) => {
      const start = t + idx * 0.048;
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.12, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  /** Vintage station bell + joyful arrival fanfare */
  public playStationComplete(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      const start = t + i * 0.075;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.72);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.75);
    });
  }

  /** Victory brass fanfare when completing all 5 stations */
  public playVictoryFanfare(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const melody = [
      { f: 523.25, s: 0.0, d: 0.16 },
      { f: 659.25, s: 0.14, d: 0.16 },
      { f: 783.99, s: 0.28, d: 0.16 },
      { f: 1046.5, s: 0.44, d: 0.55 },
      { f: 783.99, s: 0.44, d: 0.55 },
      { f: 659.25, s: 0.44, d: 0.55 },
    ];
    for (const n of melody) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, t + n.s);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + n.s);
      g.gain.linearRampToValueAtTime(0.14, t + n.s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.s + n.d);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + n.s);
      osc.stop(t + n.s + n.d + 0.04);
    }
  }

  /** Gentle playful "moo / baa" when whistling animals clear of the tracks */
  public playAnimalClear(isCow: boolean): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isCow ? 520 : 1200;

    if (isCow) {
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.linearRampToValueAtTime(165, t + 0.15);
      osc.frequency.linearRampToValueAtTime(120, t + 0.45);
    } else {
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.setValueAtTime(325, t + 0.08);
      osc.frequency.setValueAtTime(342, t + 0.16);
      osc.frequency.linearRampToValueAtTime(295, t + 0.3);
    }

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isCow ? 0.48 : 0.34));
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.52);
  }

  /** Soft bump thud on hitting a hazard */
  public playBump(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  /** Subtle boost burst whoosh */
  public playBoost(): void {
    if (!this.ready() || !this.noiseBuffer || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, t);
    bp.frequency.exponentialRampToValueAtTime(1600, t + 0.32);
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t, 0, 0.45);
  }

  /** Occasional gentle countryside birdsong chirp */
  public maybePlayBirdChirp(elapsedSec: number): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    if (elapsedSec - this.lastBirdTime < 5.5 + Math.random() * 5.0) return;
    this.lastBirdTime = elapsedSec;
    const t = this.ctx.currentTime;
    const fBase = 2100 + Math.random() * 900;
    for (let i = 0; i < 2; i++) {
      const s = t + i * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fBase, s);
      osc.frequency.exponentialRampToValueAtTime(fBase * 1.32, s + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, s);
      g.gain.linearRampToValueAtTime(0.018, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(s);
      osc.stop(s + 0.12);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}
