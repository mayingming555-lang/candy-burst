const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private musicTimer: number | null = null;
  private step = 0;
  muted = false;
  musicOn = true;

  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      const sfx = ctx.createGain();
      const music = ctx.createGain();
      master.gain.value = 0.9;
      sfx.gain.value = 0.85;
      music.gain.value = 0.16;
      sfx.connect(master);
      music.connect(master);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.sfx = sfx;
      this.music = music;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.applyMute();
    this.syncMusic();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMute();
    this.syncMusic();
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    this.syncMusic();
  }

  private applyMute(): void {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  private syncMusic(): void {
    if (!this.ctx) return;
    if (this.musicOn && !this.muted) this.startMusic();
    else this.stopMusic();
  }

  private startMusic(): void {
    if (this.musicTimer !== null || !this.ctx) return;
    this.musicTimer = window.setInterval(() => this.tickMusic(), 180);
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private tickMusic(): void {
    if (!this.ctx || !this.music || this.muted || !this.musicOn) return;
    const melody = [0, 2, 4, 2, 5, 4, 2, 0, 4, 5, 7, 5, 4, 2, 1, 0];
    const bass = [0, 0, 4, 4, 5, 5, 3, 3];
    const t = this.ctx.currentTime + 0.02;
    const note = melody[this.step % melody.length] ?? 0;
    this.tone(PENTA[note]! * 2, t, 0.16, "sine", 0.07, this.music);
    if (this.step % 2 === 0) {
      const b = bass[Math.floor(this.step / 2) % bass.length] ?? 0;
      this.tone(PENTA[b]! * 0.5, t, 0.28, "triangle", 0.05, this.music);
    }
    this.step += 1;
  }

  shoot(): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    this.noise(t, 0.09, 0.18, 900, this.sfx);
    this.sweep(180, 70, t, 0.14, "sine", 0.22, this.sfx);
    this.tone(420, t, 0.06, "triangle", 0.08, this.sfx);
  }

  clack(pitch = 1): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    this.tone(1480 * pitch, t, 0.05, "sine", 0.12, this.sfx);
    this.tone(2220 * pitch, t, 0.035, "triangle", 0.05, this.sfx);
    this.noise(t, 0.03, 0.06, 2400, this.sfx);
  }

  stick(): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    this.tone(640, t, 0.07, "sine", 0.1, this.sfx);
    this.tone(960, t + 0.03, 0.08, "triangle", 0.07, this.sfx);
  }

  burst(step: number): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    const freq = PENTA[Math.min(PENTA.length - 1, 2 + step)] ?? 523;
    this.tone(freq * 2, t, 0.11, "sine", 0.14, this.sfx);
    this.tone(freq * 3, t, 0.07, "triangle", 0.05, this.sfx);
    this.noise(t, 0.04, 0.08, 1800, this.sfx);
  }

  peg(combo: number): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    const idx = Math.min(PENTA.length - 1, combo % PENTA.length);
    const freq = (PENTA[idx] ?? 440) * (1 + Math.min(combo, 24) * 0.012);
    this.tone(freq * 2, t, 0.16, "sine", 0.11, this.sfx);
    this.tone(freq * 4.01, t, 0.09, "triangle", 0.035, this.sfx);
  }

  land(mult: number): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    if (mult >= 10) {
      this.chord([523.25, 659.25, 783.99, 1046.5], t, 0.42, 0.12);
      this.tone(1318, t + 0.08, 0.28, "sine", 0.08, this.sfx);
    } else {
      this.tone(360 + mult * 40, t, 0.12, "triangle", 0.08, this.sfx);
      this.tone(720 + mult * 50, t + 0.04, 0.1, "sine", 0.05, this.sfx);
    }
  }

  win(): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.tone(f, t + i * 0.09, 0.28, "sine", 0.11, this.sfx!));
    this.chord([392, 523.25, 659.25], t + 0.42, 0.55, 0.1);
  }

  lose(): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    this.sweep(320, 140, t, 0.35, "triangle", 0.12, this.sfx);
  }

  swap(): void {
    const ctx = this.ready();
    if (!ctx || !this.sfx) return;
    this.tone(740, ctx.currentTime, 0.06, "sine", 0.07, this.sfx);
  }

  private ready(): AudioContext | null {
    if (!this.ctx || this.muted) return null;
    return this.ctx;
  }

  private tone(
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    dest: GainNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private sweep(
    from: number,
    to: number,
    time: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    dest: GainNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), time + dur);
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private noise(time: number, dur: number, gain: number, cutoff: number, dest: GainNode): void {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    src.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = cutoff;
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private chord(freqs: number[], time: number, dur: number, gain: number): void {
    if (!this.sfx) return;
    for (const f of freqs) this.tone(f, time, dur, "sine", gain, this.sfx);
  }
}
