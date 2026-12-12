/**
 * Procedural Web Audio synth — zero external audio assets.
 * Lazy-initializes the AudioContext on first user gesture (mobile requirement).
 */

export type SfxName =
  | 'tap'
  | 'jump'
  | 'flip'
  | 'hit'
  | 'score'
  | 'combo'
  | 'explode'
  | 'power'
  | 'click'
  | 'gameover'
  | 'revive'
  | 'levelup'
  | 'deny'
  | 'slice'
  | 'whoosh'
  | 'bounce'
  | 'pop'
  | 'pickup';

export interface MusicConfig {
  bpm: number;
  /** Root note frequency in Hz. */
  root: number;
  /** Semitone offsets from the root. */
  scale: number[];
  mood: 'bright' | 'dark' | 'chill';
}

export const MUSIC = {
  dash: { bpm: 128, root: 110, scale: [0, 3, 5, 7, 10, 12, 15, 19], mood: 'dark' } as MusicConfig,
  puzzle: { bpm: 104, root: 130.81, scale: [0, 2, 4, 7, 9, 12, 14, 16], mood: 'chill' } as MusicConfig,
  orbit: { bpm: 120, root: 146.83, scale: [0, 2, 4, 7, 11, 12, 16, 19], mood: 'bright' } as MusicConfig,
  breaker: { bpm: 118, root: 98, scale: [0, 3, 5, 7, 10, 12, 15, 19], mood: 'dark' } as MusicConfig,
  comet: { bpm: 112, root: 123.47, scale: [0, 2, 5, 7, 9, 12, 14, 17], mood: 'chill' } as MusicConfig,
  action: { bpm: 136, root: 92.5, scale: [0, 2, 3, 7, 10, 12, 14, 15], mood: 'dark' } as MusicConfig,
  sport: { bpm: 124, root: 116.54, scale: [0, 2, 4, 5, 7, 9, 12, 14], mood: 'bright' } as MusicConfig,
  cards: { bpm: 96, root: 146.83, scale: [0, 2, 4, 7, 11, 12, 16, 19], mood: 'chill' } as MusicConfig,
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private step = 0;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private musicStep = 0;
  private cfg: MusicConfig = MUSIC.dash;
  private noiseBuf: AudioBuffer | null = null;

  /** Must be called from a user gesture before any sound will play. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      // gentle limiter so stacked SFX never clip harshly
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master.connect(comp).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  get isMuted() {
    return this.muted;
  }

  get isUnlocked() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  // ---- primitive voices ---------------------------------------------------

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    opts: { vol?: number; slide?: number; delay?: number; attack?: number; at?: number } = {},
  ) {
    if (!this.ctx || !this.master) return;
    const t0 = (opts.at ?? this.ctx.currentTime) + (opts.delay ?? 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t0 + dur);
    const vol = opts.vol ?? 0.3;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(this.muted ? 0 : vol, t0 + (opts.attack ?? 0.005));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol = 0.3, filterFreq = 1200, delay = 0, type: BiquadFilterType = 'lowpass') {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    if (!this.noiseBuf) this.noiseBuf = this.makeNoise();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  private makeNoise() {
    const ctx = this.ctx!;
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ---- SFX ----------------------------------------------------------------

  play(name: SfxName) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'tap':
        this.tone(520, 0.06, 'triangle', { vol: 0.15, slide: 700 });
        break;
      case 'click':
        this.tone(880, 0.04, 'square', { vol: 0.08 });
        break;
      case 'jump':
        this.tone(300, 0.18, 'square', { vol: 0.16, slide: 900 });
        break;
      case 'flip':
        this.tone(600, 0.1, 'triangle', { vol: 0.18, slide: 200 });
        this.tone(900, 0.08, 'sine', { vol: 0.1, delay: 0.03, slide: 1400 });
        break;
      case 'hit':
        this.tone(160, 0.12, 'sawtooth', { vol: 0.22, slide: 60 });
        this.noise(0.08, 0.12, 800);
        break;
      case 'bounce':
        this.tone(240, 0.08, 'sine', { vol: 0.25, slide: 420 });
        break;
      case 'score':
        this.tone(660, 0.08, 'sine', { vol: 0.16 });
        this.tone(990, 0.1, 'sine', { vol: 0.12, delay: 0.06 });
        break;
      case 'combo':
        this.tone(520 + Math.min(this.step, 14) * 45, 0.07, 'square', { vol: 0.09 });
        this.tone(1040 + Math.min(this.step, 14) * 90, 0.05, 'sine', { vol: 0.05 });
        break;
      case 'pop':
        this.tone(380, 0.09, 'sine', { vol: 0.22, slide: 900 });
        break;
      case 'slice':
        this.noise(0.12, 0.2, 5200, 0, 'highpass');
        this.tone(1400, 0.08, 'sine', { vol: 0.06, slide: 2600 });
        break;
      case 'whoosh':
        this.noise(0.22, 0.14, 900, 0, 'bandpass');
        break;
      case 'pickup':
        this.tone(784, 0.07, 'triangle', { vol: 0.16 });
        this.tone(1175, 0.1, 'triangle', { vol: 0.14, delay: 0.06 });
        break;
      case 'explode':
        this.noise(0.45, 0.4, 600);
        this.tone(120, 0.4, 'sawtooth', { vol: 0.28, slide: 30 });
        break;
      case 'power':
        [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.12, 'triangle', { vol: 0.14, delay: i * 0.05 }));
        break;
      case 'levelup':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'square', { vol: 0.1, delay: i * 0.08 }));
        break;
      case 'gameover':
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.25, 'triangle', { vol: 0.18, delay: i * 0.14 }));
        break;
      case 'revive':
        [262, 392, 523, 784, 1047].forEach((f, i) => this.tone(f, 0.2, 'sine', { vol: 0.18, delay: i * 0.07 }));
        break;
      case 'deny':
        this.tone(200, 0.12, 'square', { vol: 0.14, slide: 150 });
        break;
    }
  }

  /** Combo pitch rises with each consecutive hit. */
  bumpCombo() {
    this.step++;
    this.play('combo');
  }
  resetCombo() {
    this.step = 0;
  }

  // ---- generative music ----------------------------------------------------

  startMusic(cfg: MusicConfig | number) {
    if (!this.ctx) return;
    if (typeof cfg === 'number') cfg = { ...MUSIC.dash, bpm: cfg };
    this.cfg = cfg;
    if (this.musicTimer !== null) return; // already playing
    if (!this.master) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 1;
    this.musicGain.connect(this.master);
    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.musicTimer = window.setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05);
      const old = this.musicGain;
      window.setTimeout(() => old.disconnect(), 300);
      this.musicGain = null;
    }
  }

  private schedule() {
    if (!this.ctx || !this.musicGain) return;
    const stepDur = 60 / this.cfg.bpm / 4; // 16th notes
    while (this.nextNoteTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.musicStep, this.nextNoteTime);
      this.nextNoteTime += stepDur;
      this.musicStep++;
    }
  }

  private playStep(step: number, t: number) {
    const out = this.musicGain!;
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const { root, scale, mood } = this.cfg;
    const ctx = this.ctx!;
    const note = (n: number) => root * Math.pow(2, n / 12);

    // kick — four on the floor (chill: half-time)
    const kicks = mood === 'chill' ? [0, 8] : [0, 4, 8, 12];
    if (kicks.includes(s)) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.18);
    }
    // hats on off-beats
    if (s % 4 === 2 && this.noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(f).connect(g).connect(out);
      src.start(t);
      src.stop(t + 0.05);
    }
    // snare on 4 & 12
    if ((s === 4 || s === 12) && this.noiseBuf && mood !== 'chill') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      src.connect(f).connect(g).connect(out);
      src.start(t);
      src.stop(t + 0.12);
    }
    // bass
    if (s === 0 || s === 6 || s === 8 || s === 11) {
      const bn = s === 0 || s === 8 ? 0 : scale[(bar + (s === 6 ? 2 : 4)) % 4];
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = mood === 'bright' ? 'triangle' : 'sawtooth';
      o.frequency.value = note(bn) / 2;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (s === 0 ? 0.24 : 0.16));
      o.connect(f).connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.26);
    }
    // arpeggio lead
    const arpPattern = [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 6, 1, 3, 5, 4];
    if (s % 2 === 0 || (mood !== 'chill' && s % 4 === 3)) {
      const idx = arpPattern[s];
      const n = scale[idx % scale.length] + (idx >= scale.length ? 12 : 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = mood === 'dark' ? 'square' : 'triangle';
      o.frequency.value = note(n) * 2;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.16);
    }
  }
}

export const audio = new AudioEngine();
