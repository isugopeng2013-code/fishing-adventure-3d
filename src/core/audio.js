// Procedural Web Audio API sound effects + gentle tropical ambient & music

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = true;
    this.unlocked = false;
    this.bgmTimer = null;
    this.ambientGain = null;
    this.ambientNode = null;
    this.currentWorldType = 'lake';
    this.bgmStep = 0;
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.unlocked = true;
      if (this.musicEnabled) {
        this.startMusic();
      }
      if (this.soundEnabled) {
        this.startAmbient(this.currentWorldType);
      }
    } catch {
      // Audio unavailable
    }
  }

  setSoundEnabled(flag) {
    this.soundEnabled = Boolean(flag);
    if (!this.soundEnabled) {
      this.stopAmbient();
    } else if (this.unlocked) {
      this.startAmbient(this.currentWorldType);
    }
  }

  setMusicEnabled(flag) {
    this.musicEnabled = Boolean(flag);
    if (!this.musicEnabled) {
      this.stopMusic();
    } else if (this.unlocked) {
      this.startMusic();
    }
  }

  setWorldAmbient(type) {
    this.currentWorldType = type;
    if (this.soundEnabled && this.unlocked) {
      this.startAmbient(type);
    }
  }

  _tone(freq, duration, type = 'sine', volume = 0.14, delay = 0, slideTo = null) {
    if (!this.soundEnabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + duration);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  _noiseBurst(duration, volume = 0.12, filterFreq = 900, filterType = 'bandpass', delay = 0) {
    if (!this.soundEnabled || !this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start(t);
    source.stop(t + duration + 0.02);
  }

  startAmbient(type) {
    this.stopAmbient();
    if (!this.ctx || !this.soundEnabled) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = type === 'waterfall' ? 950 : type === 'river' ? 680 : type === 'ocean' ? 520 : 380;

    const gain = this.ctx.createGain();
    gain.gain.value = type === 'waterfall' ? 0.065 : type === 'river' ? 0.045 : type === 'ocean' ? 0.048 : 0.022;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.ambientNode = src;
    this.ambientGain = gain;
  }

  stopAmbient() {
    if (this.ambientNode) {
      try {
        this.ambientNode.stop();
        this.ambientNode.disconnect();
      } catch {
        // ignore
      }
      this.ambientNode = null;
      this.ambientGain = null;
    }
  }

  startMusic() {
    this.stopMusic();
    if (!this.ctx || !this.musicEnabled) return;
    // Cheerful gentle tropical marimba pentatonic arpeggio
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const pattern = [0, 2, 3, 5, 4, 2, 3, 1, 0, 2, 4, 5, 7, 5, 3, 2];
    const bassPattern = [0, -1, 3, -1, 2, -1, 1, -1];

    this.bgmTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const idx = pattern[this.bgmStep % pattern.length];
      const freq = scale[idx];

      // Soft marimba pluck
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.024, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);

      // Gentle bass on alternate beats
      if (this.bgmStep % 2 === 0) {
        const bIdx = bassPattern[(this.bgmStep / 2) % bassPattern.length];
        if (bIdx >= 0) {
          const bOsc = this.ctx.createOscillator();
          const bG = this.ctx.createGain();
          bOsc.type = 'sine';
          bOsc.frequency.setValueAtTime(scale[bIdx] * 0.5, t);
          bG.gain.setValueAtTime(0.0001, t);
          bG.gain.linearRampToValueAtTime(0.018, t + 0.02);
          bG.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
          bOsc.connect(bG);
          bG.connect(this.ctx.destination);
          bOsc.start(t);
          bOsc.stop(t + 0.68);
        }
      }

      this.bgmStep++;
    }, 460);
  }

  stopMusic() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playClick() {
    this._tone(580, 0.065, 'triangle', 0.09, 0, 720);
  }

  playCoin() {
    this._tone(988, 0.09, 'sine', 0.11, 0);
    this._tone(1319, 0.18, 'sine', 0.11, 0.075);
  }

  playCast() {
    this._noiseBurst(0.22, 0.13, 1400, 'bandpass', 0);
    this._tone(320, 0.24, 'sine', 0.08, 0, 120);
  }

  playPlop() {
    this._tone(210, 0.14, 'sine', 0.15, 0, 440);
    this._noiseBurst(0.28, 0.16, 750, 'lowpass', 0.02);
  }

  playApproach() {
    this._tone(340, 0.08, 'sine', 0.07, 0, 290);
  }

  playBite() {
    this._tone(880, 0.1, 'triangle', 0.16, 0);
    this._tone(1174, 0.14, 'triangle', 0.18, 0.09);
    this._noiseBurst(0.22, 0.14, 1100, 'lowpass', 0.02);
  }

  playHook() {
    this._tone(420, 0.12, 'sawtooth', 0.09, 0, 760);
    this._noiseBurst(0.26, 0.18, 950, 'bandpass', 0);
  }

  playReelTick() {
    this._tone(900 + Math.random() * 140, 0.026, 'square', 0.024, 0);
  }

  playJumpSplash() {
    this._noiseBurst(0.38, 0.22, 1000, 'bandpass', 0);
    this._tone(260, 0.18, 'sine', 0.1, 0, 520);
  }

  playTensionWarn() {
    this._tone(640, 0.07, 'square', 0.055, 0, 540);
  }

  playLineSnap() {
    this._tone(520, 0.18, 'sawtooth', 0.12, 0, 95);
    this._noiseBurst(0.24, 0.18, 2200, 'highpass', 0);
  }

  playCatchFanfare(rarity = 'mudah') {
    const isBig = rarity === 'mencabar' || rarity === 'eksotik' || rarity === 'legenda';
    const notes = isBig
      ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone(n, i === notes.length - 1 ? 0.42 : 0.16, 'triangle', 0.14, i * 0.1);
    });
    if (rarity === 'legenda') {
      this._tone(1318.5, 0.5, 'sine', 0.12, 0.62);
      this._tone(1567.98, 0.65, 'sine', 0.1, 0.72);
    }
  }

  playUnlock() {
    [440, 554.37, 659.25, 880].forEach((n, i) => {
      this._tone(n, 0.22, 'triangle', 0.13, i * 0.08);
    });
  }
}

export const audio = new AudioEngine();
