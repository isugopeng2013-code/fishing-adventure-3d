const STORAGE_KEY = 'fishing_adventure_3d_save_v1';

const DEFAULT_SAVE = {
  coins: 60,
  xp: 0,
  level: 1,
  totalCaught: 0,
  currentWorldId: 'tasik_kampung',
  unlockedWorlds: ['tasik_kampung'],
  ownedRods: ['joran_basic'],
  equippedRodId: 'joran_basic',
  ownedBaits: ['umpan_cacing'],
  equippedBaitId: 'umpan_cacing',
  collection: {}, // { fishId: { count, bestWeight, bestLength, firstCaughtAt } }
  legendCaught: 0,
  exoticCaught: 0,
  maxWeight: 0,
  claimedAchievements: [],
  tutorialSeen: false,
  settings: {
    sound: true,
    music: true,
    haptics: true,
    graphicsQuality: 'auto', // 'high' | 'medium' | 'auto'
    showTips: true,
  },
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      settings: {
        ...DEFAULT_SAVE.settings,
        ...(parsed.settings || {}),
      },
      collection: parsed.collection || {},
      unlockedWorlds: Array.isArray(parsed.unlockedWorlds) ? parsed.unlockedWorlds : ['tasik_kampung'],
      ownedRods: Array.isArray(parsed.ownedRods) ? parsed.ownedRods : ['joran_basic'],
      ownedBaits: Array.isArray(parsed.ownedBaits) ? parsed.ownedBaits : ['umpan_cacing'],
      claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function resetSave() {
  const fresh = structuredClone(DEFAULT_SAVE);
  persistSave(fresh);
  return fresh;
}

export function getXpForLevel(level) {
  return 60 + (level - 1) * 45;
}

export function getMetrics(save) {
  return {
    totalCaught: save.totalCaught,
    uniqueSpecies: Object.keys(save.collection).length,
    legendCaught: save.legendCaught,
    exoticCaught: save.exoticCaught,
    worldsUnlocked: save.unlockedWorlds.length,
    maxWeight: save.maxWeight,
    rodsOwned: save.ownedRods.length,
  };
}
