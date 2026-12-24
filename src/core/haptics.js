// Web Vibration API haptic manager with visual pulse fallback callbacks

const PATTERNS = {
  approach: [35],                        // Ikan menghampiri: 1 denyutan pendek
  bite: [90, 55, 110],                   // Ikan menggigit: 2 denyutan
  hook: [60, 30, 80],                    // Berjaya menyentak
  fightSmall: [35, 65, 35, 65, 35],      // Ikan kecil melawan: 3 denyutan ringan
  fightMedium: [75, 55, 85],             // Ikan sederhana: denyutan sederhana
  fightLarge: [130, 50, 150, 50, 130],   // Ikan besar: denyutan kuat berulang
  fightLegend: [180, 45, 180, 45, 220],  // Ikan legenda: sangat kuat
  danger: [45, 35, 45, 35, 65],          // Tali hampir putus: amaran pantas
  snap: [220, 60, 120],                  // Tali putus
  victory: [70, 45, 90, 45, 140, 50, 200], // Corak kemenangan
  cast: [30],
  ui: [18],
};

class HapticsManager {
  constructor() {
    this.enabled = true;
    this.supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    this.onVisualPulse = null;
    this.lastPulseAt = 0;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  trigger(name, options = {}) {
    const pattern = PATTERNS[name];
    if (!pattern) return false;

    const now = performance.now();
    const minInterval = options.minInterval ?? 80;
    if (now - this.lastPulseAt < minInterval) return false;
    this.lastPulseAt = now;

    // Always emit visual pulse for devices without vibration (e.g., iPhone Safari / desktop)
    if (typeof this.onVisualPulse === 'function') {
      this.onVisualPulse(name, pattern);
    }

    if (!this.enabled || !this.supported) {
      return false;
    }

    try {
      const scaled = options.intensity
        ? pattern.map((ms, idx) => (idx % 2 === 0 ? Math.max(15, Math.round(ms * options.intensity)) : ms))
        : pattern;
      return navigator.vibrate(scaled);
    } catch {
      return false;
    }
  }

  triggerFishFight(hapticClass, tensionRatio = 0.5) {
    const intensity = 0.75 + Math.min(0.65, tensionRatio * 0.6);
    if (hapticClass === 'legend') {
      return this.trigger('fightLegend', { intensity, minInterval: 620 });
    }
    if (hapticClass === 'large') {
      return this.trigger('fightLarge', { intensity, minInterval: 540 });
    }
    if (hapticClass === 'medium') {
      return this.trigger('fightMedium', { intensity, minInterval: 480 });
    }
    return this.trigger('fightSmall', { intensity, minInterval: 440 });
  }

  stop() {
    if (this.supported) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  }
}

export const haptics = new HapticsManager();
