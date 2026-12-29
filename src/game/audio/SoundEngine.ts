export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'off' | 'battle' | 'boss' = 'off';

  constructor(muted = false) {
    this.muted = muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopMusicLoop();
    } else if (this.musicMode !== 'off') {
      this.startMusicLoop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMusicMode(mode: 'off' | 'battle' | 'boss') {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (mode === 'off' || this.muted) {
      this.stopMusicLoop();
    } else {
      this.startMusicLoop();
    }
  }

  private stopMusicLoop() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop() {
    this.stopMusicLoop();
    const bpm = this.musicMode === 'boss' ? 148 : 132;
    const intervalMs = Math.round((60 / bpm / 2) * 1000);
    // Original heroic anime minor/dorian bass + lead arp progression
    const battleBass = [110, 110, 130.8, 110, 146.8, 146.8, 130.8, 98];
    const bossBass = [82.4, 82.4, 98, 82.4, 110, 103.8, 98, 73.4];
    const battleLead = [440, 0, 523.2, 587.3, 659.2, 0, 587.3, 523.2];
    const bossLead = [329.6, 0, 392, 493.9, 440, 0, 392, 311.1];

    this.musicTimer = window.setInterval(() => {
      if (this.muted || this.musicMode === 'off') return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const idx = this.musicStep % 8;
      const isBoss = this.musicMode === 'boss';
      const bassNote = (isBoss ? bossBass : battleBass)[idx];
      const leadNote = (isBoss ? bossLead : battleLead)[idx];

      // Punchy driving bass
      this.tone(bassNote, bassNote * 0.98, 0.14, 'sawtooth', isBoss ? 0.028 : 0.022);
      // Soft rhythmic kick / pulse on downbeats
      if (idx % 2 === 0) {
        this.tone(isBoss ? 105 : 95, 36, 0.09, 'sine', 0.036);
      }
      // Subtle heroic anime synth arp
      if (leadNote > 0 && (idx % 2 === 0 || this.musicStep % 16 > 7)) {
        this.tone(leadNote, leadNote * 1.005, 0.12, 'triangle', 0.016);
      }
      this.musicStep++;
    }, intervalMs);
  }

  dispose() {
    this.stopMusicLoop();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sawtooth',
    volume = 0.08,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, filterFreq: number, volume = 0.06, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + delay);
    filter.Q.setValueAtTime(1.2, ctx.currentTime + delay);

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  playAttack(comboStep = 0, isRanged = false) {
    if (isRanged) {
      this.tone(920 + comboStep * 120, 260, 0.14, 'triangle', 0.09);
      this.tone(1400, 500, 0.08, 'sine', 0.05);
      return;
    }
    this.noise(0.11, 1600 + comboStep * 350, 0.08);
    this.tone(360 + comboStep * 80, 110, 0.13, 'sawtooth', 0.06);
  }

  playHeavy() {
    this.noise(0.24, 650, 0.12);
    this.tone(190, 48, 0.3, 'sawtooth', 0.11);
    this.tone(95, 36, 0.35, 'square', 0.07);
  }

  playHit(crit = false) {
    if (crit) {
      this.tone(680, 140, 0.16, 'sawtooth', 0.1);
      this.noise(0.12, 2200, 0.09);
    } else {
      this.tone(240, 75, 0.09, 'triangle', 0.08);
    }
  }

  playPlayerHurt() {
    this.tone(170, 58, 0.22, 'sawtooth', 0.11);
    this.noise(0.15, 420, 0.09);
  }

  playJump() {
    this.tone(210, 480, 0.12, 'sine', 0.06);
  }

  playSwitch() {
    this.tone(420, 760, 0.1, 'triangle', 0.07);
    this.tone(640, 980, 0.1, 'sine', 0.05, 0.04);
  }

  playTransform(tier: number) {
    const base = 240 + tier * 75;
    this.tone(base, base * 2, 0.45, 'sawtooth', 0.075, 0);
    this.tone(base * 1.25, base * 2.5, 0.45, 'triangle', 0.07, 0.08);
    this.tone(base * 1.5, base * 3, 0.55, 'sawtooth', 0.08, 0.16);
    this.tone(base * 2, base * 4, 0.65, 'sine', 0.09, 0.26);
    this.noise(0.35, 1800, 0.06, 0.1);
  }

  playSpecial() {
    this.tone(280, 880, 0.24, 'sawtooth', 0.09);
    this.tone(560, 160, 0.32, 'triangle', 0.08, 0.06);
    this.noise(0.28, 1300, 0.08, 0.04);
  }

  playUltimate() {
    this.tone(120, 620, 0.5, 'sawtooth', 0.1);
    this.tone(240, 1240, 0.5, 'triangle', 0.08, 0.05);
    this.tone(90, 35, 0.7, 'sawtooth', 0.14, 0.38);
    this.noise(0.55, 900, 0.14, 0.38);
  }

  playZordSummon() {
    // Deep mechanical roar + drop impact
    this.tone(72, 160, 0.6, 'sawtooth', 0.12, 0);
    this.tone(110, 52, 0.9, 'sawtooth', 0.13, 0.15);
    this.noise(0.5, 450, 0.12, 0.45);
    this.tone(220, 330, 0.35, 'square', 0.06, 0.55);
  }

  playMegazordCombine() {
    const notes = [261.6, 329.6, 392.0, 523.2, 659.2];
    notes.forEach((n, i) => {
      this.tone(n, n * 1.02, 0.35, 'sawtooth', 0.07, i * 0.11);
      this.tone(n / 2, n / 2, 0.5, 'triangle', 0.08, i * 0.11);
    });
    this.noise(0.65, 1100, 0.1, 0.5);
    this.tone(523.2, 1046.4, 0.8, 'sawtooth', 0.09, 0.65);
  }

  playBeacon() {
    this.tone(523.2, 784, 0.2, 'sine', 0.08, 0);
    this.tone(784, 1046.4, 0.32, 'triangle', 0.09, 0.12);
  }

  playBossWarning() {
    this.tone(180, 120, 0.35, 'sawtooth', 0.1, 0);
    this.tone(180, 120, 0.35, 'sawtooth', 0.1, 0.42);
    this.tone(95, 40, 0.7, 'sawtooth', 0.14, 0.84);
  }

  playVictory() {
    const fanfare = [392, 523.2, 659.2, 784, 1046.4];
    fanfare.forEach((n, i) => {
      this.tone(n, n, i === fanfare.length - 1 ? 0.75 : 0.18, 'triangle', 0.09, i * 0.13);
    });
  }

  playDefeat() {
    const tones = [261.6, 220, 174.6, 130.8];
    tones.forEach((n, i) => {
      this.tone(n, n * 0.94, 0.32, 'sawtooth', 0.08, i * 0.18);
    });
  }
}
