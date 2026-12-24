import './style.css';
import { loadSave } from './core/storage.js';
import { audio } from './core/audio.js';
import { haptics } from './core/haptics.js';
import { getBaitById, getRodById } from './data/gear.js';
import { FishingEngine } from './game/fishingEngine.js';
import { UIManager } from './ui/uiManager.js';

function bootstrap() {
  const save = loadSave();

  audio.setSoundEnabled(save.settings.sound);
  audio.setMusicEnabled(save.settings.music);
  haptics.setEnabled(save.settings.haptics);

  const canvasContainer = document.getElementById('canvas-container');
  const uiLayer = document.getElementById('ui-layer');

  let ui = null;

  const engine = new FishingEngine(canvasContainer, {
    onStateChange: (state, payload) => ui?.onStateChange(state, payload),
    onHudUpdate: (data) => ui?.onHudUpdate(data),
    onCatch: (catchData) => ui?.onCatch(catchData),
    onMiss: () => ui?.onMiss(),
    onSnap: (sp) => ui?.onSnap(sp),
    onTip: (text) => ui?.setTip(text),
  });

  engine.setGraphicsQuality(save.settings.graphicsQuality);
  engine.setGear(getRodById(save.equippedRodId), getBaitById(save.equippedBaitId));
  engine.loadWorld(save.currentWorldId);

  ui = new UIManager(uiLayer, engine, save);

  // Register Service Worker for PWA installability & offline support
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

bootstrap();
