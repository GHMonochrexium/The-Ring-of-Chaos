import type { AudioSettings, SfxEventItem } from './types.ts';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private captureQueue: SfxEventItem[] | null = null;

  private settings: AudioSettings = {
    sfxVolume: 0.75,
    musicVolume: 0.35,
    muted: false,
    screenShake: true,
  };

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public updateSettings(next: Partial<AudioSettings>): AudioSettings {
    this.settings = { ...this.settings, ...next };
    this.applyGains();
    return this.getSettings();
  }

  public beginCapture(queue: SfxEventItem[]): void {
    this.captureQueue = queue;
  }

  public endCapture(): void {
    this.captureQueue = null;
  }

  public playSfxEvent(ev: SfxEventItem): void {
    switch (ev.name) {
      case 'ringBell':
        this.playRingBell();
        break;
      case 'whoosh':
        this.playWhoosh(ev.arg ?? 1);
        break;
      case 'normalPunch':
        this.playNormalPunch();
        break;
      case 'heavyPunch':
        this.playHeavyPunch();
        break;
      case 'barrageHit':
        this.playBarrageHit(ev.arg ?? 1);
        break;
      case 'kick':
        this.playKick();
        break;
      case 'knifeSlice':
        this.playKnifeSlice();
        break;
      case 'block':
        this.playBlock();
        break;
      case 'dodge':
        this.playDodge();
        break;
      case 'counterSuccess':
        this.playCounterSuccess();
        break;
      case 'enragement':
        this.playEnragement();
        break;
      case 'stun':
        this.playStun();
        break;
      case 'knockoutShockwave':
        this.playKnockoutShockwave();
        break;
      case 'knockoutCrash':
        this.playKnockoutCrash();
        break;
      case 'victory':
        this.playVictory(Boolean(ev.argBool));
        break;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private applyGains(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const sfxVal = this.settings.muted ? 0 : this.settings.sfxVolume;
    const musicVal = this.settings.muted ? 0 : this.settings.musicVolume * 0.25;
    this.sfxGain.gain.setTargetAtTime(sfxVal, now, 0.02);
    this.musicGain.gain.setTargetAtTime(musicVal, now, 0.04);
  }

  private createNoise(ctx: AudioContext, duration: number): AudioBuffer {
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public startMusic(): void {
    if (this.musicPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.musicPlaying = true;
    this.musicStep = 0;

    // Punchy, clean arcade synth-bass & pulse rhythm (128 BPM 8th notes)
    const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const leadNotes = [220, 0, 261.63, 293.66, 329.63, 0, 293.66, 261.63];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicPlaying || !this.ctx || !this.musicGain) return;
      if (this.ctx.state === 'suspended' || this.settings.muted || this.settings.musicVolume <= 0.01) {
        return;
      }

      const now = this.ctx.currentTime;
      const idx = this.musicStep % bassNotes.length;
      this.musicStep += 1;

      // Bass pulse
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassNotes[idx], now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.18);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.22);

      // Subtle arcade lead arp
      const lead = leadNotes[idx];
      if (lead > 0) {
        const lOsc = this.ctx.createOscillator();
        lOsc.type = 'triangle';
        lOsc.frequency.setValueAtTime(lead, now);
        const lGain = this.ctx.createGain();
        lGain.gain.setValueAtTime(0.001, now);
        lGain.gain.linearRampToValueAtTime(0.14, now + 0.01);
        lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        lOsc.connect(lGain);
        lGain.connect(this.musicGain);
        lOsc.start(now);
        lOsc.stop(now + 0.17);
      }
    }, 235);
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playWhoosh(pitch = 1): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'whoosh', arg: pitch });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoise(ctx, 0.12);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(190 * pitch, now + 0.11);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  public playNormalPunch(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'normalPunch' });
      return;
    }
    this.playImpact(180, 0.28, 0.12, 1100);
  }

  public playHeavyPunch(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'heavyPunch' });
      return;
    }
    this.playImpact(135, 0.48, 0.22, 1600);
  }

  public playBarrageHit(step: number): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'barrageHit', arg: step });
      return;
    }
    this.playImpact(170 + step * 25, 0.34, 0.14, 1350);
  }

  public playKick(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'kick' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.16);

    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1000;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playKnifeSlice(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'knifeSlice' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoise(ctx, 0.16);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(2400, now);
    f.frequency.exponentialRampToValueAtTime(700, now + 0.15);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);

    this.playImpact(210, 0.32, 0.14, 1800);
  }

  private playImpact(startFreq: number, volume: number, dur: number, noiseCut: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);

    const src = ctx.createBufferSource();
    src.buffer = this.createNoise(ctx, dur * 0.8);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = noiseCut;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(volume * 0.65, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
  }

  public playBlock(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'block' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playDodge(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'dodge' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playCounterSuccess(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'counterSuccess' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.sfxGain) return;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + i * 0.035;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playStun(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'stun' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(920, now + 0.09);
    osc.frequency.setValueAtTime(660, now + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playEnragement(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'enragement' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.45);

    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(350, now);
    f.frequency.exponentialRampToValueAtTime(2800, now + 0.45);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    osc.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  public playKnockoutShockwave(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'knockoutShockwave' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    this.playImpact(110, 0.58, 0.32, 2200);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.52);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.26, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now + 0.04);
    osc.stop(now + 0.56);
  }

  public playKnockoutCrash(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'knockoutCrash' });
      return;
    }
    this.playImpact(95, 0.55, 0.36, 1500);
  }

  public playRingBell(): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'ringBell' });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [680, 1020, 1360].forEach((freq, idx) => {
      if (!this.sfxGain) return;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.66);
    });
  }

  public playVictory(won: boolean): void {
    if (this.captureQueue) {
      this.captureQueue.push({ name: 'victory', argBool: won });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = won
      ? [523.25, 659.25, 783.99, 1046.5]
      : [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      if (!this.sfxGain) return;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }
}

export const audioEngine = new GameAudioEngine();
