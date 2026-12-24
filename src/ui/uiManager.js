import { WORLDS, getWorldById } from '../data/worlds.js';
import { FISH_SPECIES, RARITY_META, getFishById } from '../data/fish.js';
import { BAITS, RODS, getBaitById, getRodById } from '../data/gear.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { getMetrics, getXpForLevel, persistSave, resetSave } from '../core/storage.js';
import { audio } from '../core/audio.js';
import { haptics } from '../core/haptics.js';
import { FishPreviewRenderer } from '../game/fishPreview.js';

export class UIManager {
  constructor(root, engine, save) {
    this.root = root;
    this.engine = engine;
    this.save = save;
    this.preview = new FishPreviewRenderer();

    this.activeModal = null; // null | 'map' | 'encyclopedia' | 'achievements' | 'shop' | 'settings' | 'catch' | 'fishDetail'
    this.encycloFilter = 'semua';
    this.shopTab = 'rods';
    this.lastCatchInfo = null;
    this.selectedFishId = null;
    this.tipText = 'Tarik skrin ke bawah atau tahan butang BALING UMPAN!';
    this.confirmReset = false;

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast-container';
    this.root.parentElement.appendChild(this.toastEl);

    this.dragState = { active: false, startY: 0, startX: 0 };
    this._bindGlobalControls();
    this._bindHapticVisual();
    this.render();
  }

  _bindHapticVisual() {
    const ring = document.getElementById('haptic-ring');
    haptics.onVisualPulse = (name) => {
      if (!ring) return;
      ring.className = '';
      void ring.offsetWidth; // trigger reflow for animation replay
      if (name === 'approach') ring.className = 'pulse-approach';
      else if (name === 'bite' || name === 'hook') ring.className = 'pulse-bite';
      else if (name === 'danger' || name === 'snap') ring.className = 'pulse-danger';
      else if (name === 'victory') ring.className = 'pulse-victory';
      else if (name.startsWith('fight')) ring.className = 'pulse-approach';
    };
  }

  _bindGlobalControls() {
    const canvasWrap = document.getElementById('canvas-container');

    // Touch swipe & mouse drag to cast directly on the 3D world!
    const onPointerDown = (e) => {
      if (this.activeModal) return;
      if (this.engine.state === 'READY') {
        this.dragState = { active: true, startY: e.clientY, startX: e.clientX };
        this.engine.beginChargeCast();
      } else if (this.engine.state === 'BITE') {
        this.engine.hookOrPullPress();
      } else if (this.engine.state === 'FIGHTING') {
        this.engine.hookOrPullPress();
      }
    };

    const onPointerMove = (e) => {
      if (!this.dragState.active) return;
      if (this.engine.state === 'CHARGING') {
        const pull = Math.max(0, (e.clientY - this.dragState.startY) / 140);
        if (pull > 0.08) {
          this.engine.setCastPowerManual(Math.min(1, pull));
        }
      }
    };

    const onPointerUp = () => {
      if (this.dragState.active) {
        this.dragState.active = false;
        if (this.engine.state === 'CHARGING') {
          this.engine.releaseCast();
        }
      }
      if (this.engine.state === 'FIGHTING') {
        this.engine.hookOrPullRelease();
      }
    };

    canvasWrap.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    // Computer Keyboard Controls (A/D steer, Space slack/hook, Enter/W reel)
    window.addEventListener('keydown', (e) => {
      if (this.activeModal) {
        if (e.key === 'Escape') this.closeModal();
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'a' || e.key === 'ArrowLeft') {
        this.engine.setSteer(-1);
        this._highlightSteerBtn(-1);
      } else if (key === 'd' || e.key === 'ArrowRight') {
        this.engine.setSteer(1);
        this._highlightSteerBtn(1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (this.engine.state === 'READY') this.engine.beginChargeCast();
        else if (this.engine.state === 'BITE') this.engine.hookOrPullPress();
        else if (this.engine.state === 'FIGHTING') this.engine.setSlack(true);
      } else if (key === 'w' || e.key === 'ArrowUp' || e.key === 'Enter') {
        if (this.engine.state === 'BITE' || this.engine.state === 'FIGHTING') {
          this.engine.hookOrPullPress();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      if (key === 'a' || e.key === 'ArrowLeft' || key === 'd' || e.key === 'ArrowRight') {
        this.engine.setSteer(0);
        this._highlightSteerBtn(0);
      } else if (e.code === 'Space') {
        if (this.engine.state === 'CHARGING') this.engine.releaseCast();
        else if (this.engine.state === 'FIGHTING') this.engine.setSlack(false);
      } else if (key === 'w' || e.key === 'ArrowUp' || e.key === 'Enter') {
        this.engine.hookOrPullRelease();
      }
    });
  }

  _highlightSteerBtn(dir) {
    const l = this.root.querySelector('#btn-steer-left');
    const r = this.root.querySelector('#btn-steer-right');
    if (l) l.classList.toggle('pressed', dir < 0);
    if (r) r.classList.toggle('pressed', dir > 0);
  }

  showToast(message) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = message;
    this.toastEl.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      t.style.transition = 'opacity 0.25s';
      setTimeout(() => t.remove(), 260);
    }, 2500);
  }

  setTip(text) {
    this.tipText = text;
    const el = this.root.querySelector('#tip-banner');
    if (el) el.textContent = text;
  }

  getClaimableAchievementsCount() {
    const m = getMetrics(this.save);
    return ACHIEVEMENTS.filter(
      (a) => m[a.metric] >= a.target && !this.save.claimedAchievements.includes(a.id)
    ).length;
  }

  // Handle engine state changes
  onStateChange(state) {
    if (state === 'READY') {
      this.tipText = 'Tarik skrin atau tahan butang BALING UMPAN!';
    } else if (state === 'CHARGING') {
      this.tipText = 'Lepaskan pada kekuatan yang sesuai!';
    } else if (state === 'CASTING') {
      this.tipText = 'Umpan sedang melayang ke dalam air...';
    } else if (state === 'WAITING') {
      this.tipText = 'Perhatikan pelampung merah-putih...';
    } else if (state === 'BITE') {
      this.tipText = 'IKAN MENGGIGIT! Tekan SENTAK sekarang!';
    }
    if (state !== 'RESULT' && this.activeModal === 'catch') {
      this.activeModal = null;
      this.preview.stop();
    }
    this.render();
  }

  // High-frequency smooth DOM updates without full re-render
  onHudUpdate(data) {
    if (this.engine.state === 'CHARGING') {
      const fill = this.root.querySelector('#cast-bar-fill');
      const pct = this.root.querySelector('#cast-pct');
      if (fill) fill.style.width = `${Math.round(data.castPower * 100)}%`;
      if (pct) pct.textContent = `${Math.round(data.castPower * 100)}%`;
    }

    if (this.engine.state === 'FIGHTING') {
      const t = Math.round(data.tension);
      const tFill = this.root.querySelector('#tension-fill');
      const tPct = this.root.querySelector('#tension-pct');
      const tLabel = this.root.querySelector('#tension-label');
      const mainBtn = this.root.querySelector('#btn-action-main');

      let color = '#22c55e';
      let label = 'SELAMAT';
      if (t >= 90) {
        color = '#ef4444';
        label = 'PUTUS!';
      } else if (t >= 71) {
        color = '#f97316';
        label = 'BAHAYA';
      } else if (t >= 46) {
        color = '#facc15';
        label = 'WASPADA';
      }

      if (tFill) {
        tFill.style.height = `${t}%`;
        tFill.style.background = color;
      }
      if (tPct) {
        tPct.textContent = `${t}%`;
        tPct.style.color = color;
      }
      if (tLabel) {
        tLabel.textContent = label;
        tLabel.style.color = color;
      }
      if (mainBtn) {
        mainBtn.classList.toggle('danger-mode', t >= 82);
      }

      // Distance bar
      const dFill = this.root.querySelector('#dist-fill');
      const dTxt = this.root.querySelector('#dist-txt');
      const progress = Math.max(0, Math.min(100, (1 - (data.fishDist - 2.2) / Math.max(6, data.maxFishDist - 2.2)) * 100));
      if (dFill) dFill.style.width = `${progress}%`;
      if (dTxt) dTxt.textContent = `${data.fishDist.toFixed(1)}m`;

      // Fish phase indicator + directional arrow highlights
      const pBadge = this.root.querySelector('#phase-badge');
      const steerL = this.root.querySelector('#btn-steer-left');
      const steerR = this.root.querySelector('#btn-steer-right');
      if (steerL) steerL.classList.toggle('highlight', data.fishPhase === 'pull_left');
      if (steerR) steerR.classList.toggle('highlight', data.fishPhase === 'pull_right');

      if (pBadge) {
        if (data.fishPhase === 'calm') {
          pBadge.className = 'phase-badge phase-calm';
          pBadge.textContent = '🟢 Ikan Tenang • TARIK!';
        } else if (data.fishPhase === 'pull_left') {
          pBadge.className = 'phase-badge phase-pull';
          pBadge.textContent = '⬅️ Ikan ke KIRI! Tekan A';
        } else if (data.fishPhase === 'pull_right') {
          pBadge.className = 'phase-badge phase-pull';
          pBadge.textContent = 'Ikan ke KANAN! Tekan D ➡️';
        } else if (data.fishPhase === 'jump') {
          pBadge.className = 'phase-badge phase-surge';
          pBadge.textContent = '🌊 Ikan Melompat! Lepas sekejap!';
        } else {
          pBadge.className = 'phase-badge phase-surge';
          pBadge.textContent = '🔥 Melawan Kuat! Jaga Tali!';
        }
      }
    }
  }

  // Handle successful catch!
  onCatch({ species, weight, length, world }) {
    const prev = this.save.collection[species.id];
    const isNewSpecies = !prev;
    const isNewRecord = !prev || weight > prev.bestWeight;

    const bonusCoins = Math.round((weight / Math.max(0.5, species.maxWeight)) * species.coins * 0.45);
    const totalCoins = species.coins + bonusCoins + (isNewSpecies ? 25 : 0);

    this.save.coins += totalCoins;
    this.save.xp += species.xp;
    this.save.totalCaught += 1;
    if (species.rarity === 'legenda') this.save.legendCaught += 1;
    if (species.rarity === 'eksotik') this.save.exoticCaught += 1;
    if (weight > this.save.maxWeight) this.save.maxWeight = weight;

    this.save.collection[species.id] = {
      count: (prev?.count || 0) + 1,
      bestWeight: isNewRecord ? weight : prev.bestWeight,
      bestLength: !prev || length > prev.bestLength ? length : prev.bestLength,
      firstCaughtAt: prev?.firstCaughtAt || new Date().toISOString(),
    };

    // Level up check
    let leveledUp = false;
    while (this.save.xp >= getXpForLevel(this.save.level)) {
      this.save.xp -= getXpForLevel(this.save.level);
      this.save.level += 1;
      this.save.coins += 35;
      leveledUp = true;
    }

    persistSave(this.save);
    if (leveledUp) {
      this.showToast(`🎉 Naik Tahap ${this.save.level}! Bonus +35 syiling!`);
      audio.playUnlock();
    }

    const newlyReady = this.getClaimableAchievementsCount();
    if (newlyReady > 0) {
      this.showToast(`🏆 ${newlyReady} Pencapaian baharu sedia dituntut!`);
    }

    this.lastCatchInfo = {
      species,
      weight,
      length,
      world,
      totalCoins,
      xp: species.xp,
      isNewSpecies,
      isNewRecord,
    };
    this.activeModal = 'catch';
    this.render();
  }

  onMiss() {
    this.showToast('Alamak, ikan sempat terlepas! Cuba baling semula 😊');
  }

  onSnap(species) {
    this.showToast(`Tali putus! ${species?.name || 'Ikan'} terlalu kuat. Cuba jaga ketegangan!`);
  }

  openModal(name) {
    audio.unlock();
    audio.playClick();
    haptics.trigger('ui');
    this.activeModal = name;
    this.confirmReset = false;
    this.render();
  }

  closeModal() {
    audio.playClick();
    this.preview.stop();
    const wasCatch = this.activeModal === 'catch';
    this.activeModal = null;
    if (wasCatch) {
      this.engine.setState('READY');
    } else {
      this.render();
    }
  }

  _renderTopBar() {
    const world = getWorldById(this.save.currentWorldId);
    const rod = getRodById(this.save.equippedRodId);
    const bait = getBaitById(this.save.equippedBaitId);
    const xpPct = Math.min(100, Math.round((this.save.xp / getXpForLevel(this.save.level)) * 100));
    const isMenu = this.engine.state === 'MENU';

    return `
      <div class="top-bar">
        <div class="top-left">
          ${!isMenu ? `
            <button id="btn-home" class="icon-btn" title="Menu Utama" aria-label="Menu Utama">🏠</button>
            <button id="btn-open-map-hud" class="hud-pill dark" aria-label="Peta Lokasi">
              <span>📍</span><span>${world.name}</span>
            </button>
            <button id="btn-open-shop-hud" class="hud-pill dark" aria-label="Peralatan">
              <span>${bait.icon}</span><span>${rod.name.replace('Joran ', '')}</span>
            </button>
          ` : `
            <div class="hud-pill level-pill">
              <span>⭐ Thp ${this.save.level}</span>
              <span class="xp-mini"><span style="width:${xpPct}%"></span></span>
            </div>
          `}
        </div>
        <div class="top-right">
          <div class="hud-pill coin-pill" aria-label="Syiling">
            <span>🪙</span><span id="coin-count">${this.save.coins}</span>
          </div>
          ${!isMenu ? `
            <div class="hud-pill level-pill">
              <span>⭐ ${this.save.level}</span>
            </div>
          ` : ''}
          <button id="btn-toggle-sound" class="icon-btn ${this.save.settings.sound ? '' : 'off'}" title="Bunyi" aria-label="Bunyi">
            ${this.save.settings.sound ? '🔊' : '🔇'}
          </button>
          <button id="btn-toggle-haptics" class="icon-btn ${this.save.settings.haptics ? '' : 'off'}" title="Getaran" aria-label="Getaran">
            ${this.save.settings.haptics ? '📳' : '📴'}
          </button>
        </div>
      </div>
    `;
  }

  _renderMenuOverlay() {
    const claimable = this.getClaimableAchievementsCount();
    const collected = Object.keys(this.save.collection).length;
    return `
      <div class="menu-overlay">
        <div class="hero-brand">
          <h1 class="brand-title">Fishing Adventure 3D</h1>
          <div class="brand-subtitle">🎣 Dunia Memancing</div>
        </div>

        <div class="menu-bottom">
          <button id="btn-start-game" class="btn-play-main">
            <span>▶</span><span>Mula Memancing</span>
          </button>

          <div class="menu-grid">
            <button id="btn-menu-map" class="menu-tile">
              <span class="tile-icon">🗺️</span>
              <span>Peta Lokasi</span>
            </button>
            <button id="btn-menu-encyclo" class="menu-tile">
              <span class="tile-icon">📖</span>
              <span>Ensiklopedia<br><small style="color:#0284c7">${collected}/30</small></span>
            </button>
            <button id="btn-menu-ach" class="menu-tile">
              ${claimable > 0 ? `<span class="badge-dot">${claimable}</span>` : ''}
              <span class="tile-icon">🏆</span>
              <span>Pencapaian</span>
            </button>
            <button id="btn-menu-shop" class="menu-tile">
              <span class="tile-icon">🛒</span>
              <span>Kedai Peralatan</span>
            </button>
            <button id="btn-menu-settings" class="menu-tile">
              <span class="tile-icon">⚙️</span>
              <span>Tetapan</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  _renderGameHud() {
    const st = this.engine.state;
    const isFight = st === 'FIGHTING';
    const isBite = st === 'BITE';
    const isReady = st === 'READY';
    const isCharging = st === 'CHARGING';
    const isWaiting = st === 'WAITING';

    return `
      <div class="game-hud">
        <div class="center-alert-wrap">
          ${isBite ? `<div class="bite-badge">⚡ GIGIT! SENTAK! ⚡</div>` : ''}
          ${isFight ? `
            <div id="phase-badge" class="phase-badge phase-calm">🟢 Ikan Tenang • TARIK!</div>
            <div class="dist-bar-wrap">
              <div class="dist-bar-head">
                <span>🐟 Jarak Ikan</span>
                <span id="dist-txt">${this.engine.fishDist.toFixed(1)}m</span>
              </div>
              <div class="dist-track">
                <div id="dist-fill" class="dist-fill" style="width:20%"></div>
              </div>
            </div>
          ` : ''}
          ${isCharging ? `
            <div class="cast-meter-card">
              <div class="cast-meter-label">⚡ Kuasa Balingan: <span id="cast-pct">${Math.round(this.engine.castPower * 100)}%</span></div>
              <div class="cast-bar-track">
                <div id="cast-bar-fill" class="cast-bar-fill" style="width:${Math.round(this.engine.castPower * 100)}%"></div>
              </div>
            </div>
          ` : ''}
          ${(!isFight && !isBite && !isCharging && this.save.settings.showTips) ? `
            <div id="tip-banner" class="tip-banner">${this.tipText}</div>
          ` : ''}
        </div>

        ${isFight ? `
          <div class="fight-panel">
            <div id="tension-pct" class="tension-pct">24%</div>
            <div class="tension-track">
              <div id="tension-fill" class="tension-fill" style="height:24%"></div>
            </div>
            <div id="tension-label" class="tension-label">SELAMAT</div>
          </div>
        ` : ''}

        <div class="hud-bottom">
          ${isFight ? `
            <div class="hud-controls">
              <div class="steer-cluster">
                <button id="btn-steer-left" class="control-btn steer-btn" aria-label="Gerak Kiri">⬅<span>A</span></button>
                <button id="btn-steer-right" class="control-btn steer-btn" aria-label="Gerak Kanan">➡<span>D</span></button>
                <button id="btn-slack" class="control-btn slack-btn" aria-label="Lepas Tali">LEPAS<span style="font-size:0.65rem">Space</span></button>
              </div>
              <button id="btn-action-main" class="control-btn action-btn-main" aria-label="Tarik Tali">
                TARIK<small>Tahan / Klik</small>
              </button>
            </div>
          ` : isBite ? `
            <div class="center-action-wrap">
              <button id="btn-action-main" class="control-btn action-btn-main bite-mode" aria-label="Sentak Ikan">
                SENTAK!<small>Tekan Pantas</small>
              </button>
            </div>
          ` : (isReady || isCharging) ? `
            <div class="center-action-wrap">
              <button id="btn-cast-hold" class="control-btn action-btn-main cast-mode" aria-label="Baling Umpan">
                ${isCharging ? 'LEPASKAN!' : '🎣 BALING UMPAN'}
                <small>${isCharging ? 'Lepas untuk membaling' : 'Tahan atau tarik skrin'}</small>
              </button>
            </div>
            <div class="key-hint">Komputer: Seret tetikus / tahan Space untuk baling • Telefon: Leret ke bawah</div>
          ` : isWaiting ? `
            <div class="center-action-wrap">
              <button id="btn-cancel-cast" class="btn-blue pointer-auto">↩ Tarik Balik Umpan</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  _renderModal() {
    if (!this.activeModal) return '';
    if (this.activeModal === 'map') return this._renderMapModal();
    if (this.activeModal === 'encyclopedia') return this._renderEncyclopediaModal();
    if (this.activeModal === 'fishDetail') return this._renderFishDetailModal();
    if (this.activeModal === 'achievements') return this._renderAchievementsModal();
    if (this.activeModal === 'shop') return this._renderShopModal();
    if (this.activeModal === 'settings') return this._renderSettingsModal();
    if (this.activeModal === 'catch') return this._renderCatchModal();
    return '';
  }

  _renderMapModal() {
    const uniqueCount = Object.keys(this.save.collection).length;
    const cards = WORLDS.map((w) => {
      const unlocked = this.save.unlockedWorlds.includes(w.id);
      const isCurrent = this.save.currentWorldId === w.id;
      const canAfford = this.save.coins >= w.unlockCost;
      const hasEnoughFish = uniqueCount >= w.unlockCatchCount || this.save.totalCaught >= w.unlockCatchCount;
      return `
        <div class="world-card ${isCurrent ? 'active' : ''} ${unlocked ? '' : 'locked'}">
          <div>
            <div class="world-swatch" style="background:linear-gradient(135deg, ${w.themeColor}, #0c4a6e)">
              <span>${w.badge}</span>
              <span>${'⭐'.repeat(w.difficulty)}</span>
            </div>
            <h3 style="margin-top:8px">${w.name}</h3>
            <small style="font-weight:800; color:#0284c7">${w.subtitle}</small>
            <p style="margin-top:4px">${w.description}</p>
          </div>
          <div>
            ${isCurrent ? `
              <button class="btn-primary" style="width:100%" data-enter-world="${w.id}">📍 Sedang Di Sini • Main</button>
            ` : unlocked ? `
              <button class="btn-blue" style="width:100%" data-enter-world="${w.id}">🚀 Pergi ke Sini</button>
            ` : `
              <div style="font-size:0.78rem; font-weight:800; color:#64748b; margin-bottom:6px">
                Syarat: ${w.unlockCatchCount} tangkapan • 🪙 ${w.unlockCost}
              </div>
              <button class="btn-gold" style="width:100%" data-unlock-world="${w.id}" ${canAfford && hasEnoughFish ? '' : 'disabled'}>
                🔓 Buka (${w.unlockCost} syiling)
              </button>
            `}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <h2>🗺️ Peta Lokasi</h2>
            <button class="modal-close" id="btn-close-modal">✕</button>
          </div>
          <div class="modal-body">
            <div class="world-list">${cards}</div>
          </div>
        </div>
      </div>
    `;
  }

  _renderEncyclopediaModal() {
    const filter = this.encycloFilter;
    const list = filter === 'semua' ? FISH_SPECIES : FISH_SPECIES.filter((f) => f.rarity === filter);
    const unlockedCount = Object.keys(this.save.collection).length;
    const pct = Math.round((unlockedCount / FISH_SPECIES.length) * 100);

    const tabs = [
      ['semua', 'Semua (30)'],
      ['mudah', 'Mudah'],
      ['sederhana', 'Sederhana'],
      ['mencabar', 'Mencabar'],
      ['eksotik', 'Eksotik'],
      ['legenda', 'Legenda'],
    ].map(([id, label]) => `<button class="tab-btn ${filter === id ? 'active' : ''}" data-encyclo-filter="${id}">${label}</button>`).join('');

    const tiles = list.map((f) => {
      const rec = this.save.collection[f.id];
      const meta = RARITY_META[f.rarity];
      const hex = '#' + f.colors.body.toString(16).padStart(6, '0');
      return `
        <button class="fish-tile ${rec ? '' : 'locked'}" data-inspect-fish="${f.id}">
          <div class="fish-orb" style="background:${rec ? `radial-gradient(circle at 35% 30%, #fff, ${hex})` : '#cbd5e1'}">
            ${rec ? (f.isFantasy ? '✨' : '🐟') : '❓'}
          </div>
          <strong>${rec ? f.name : '???'}</strong>
          <span class="rarity-chip" style="color:${meta.color}; background:${meta.bg}">${meta.label}</span>
          ${rec ? `<small style="font-weight:800; color:#4b6c84">${rec.bestWeight} kg</small>` : `<small style="color:#94a3b8">Belum ditemui</small>`}
        </button>
      `;
    }).join('');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <h2>📖 Ensiklopedia Ikan</h2>
            <button class="modal-close" id="btn-close-modal">✕</button>
          </div>
          <div class="modal-body">
            <div class="encyclo-progress">
              <span>Koleksi: ${unlockedCount} / ${FISH_SPECIES.length} Spesies</span>
              <div style="flex:1; max-width:220px" class="dist-track">
                <div class="dist-fill" style="width:${pct}%"></div>
              </div>
              <span>${pct}%</span>
            </div>
            <div class="tab-row">${tabs}</div>
            <div class="fish-grid">${tiles}</div>
          </div>
        </div>
      </div>
    `;
  }

  _renderFishDetailModal() {
    const f = getFishById(this.selectedFishId);
    const rec = this.save.collection[f.id];
    const meta = RARITY_META[f.rarity];
    const habitats = f.habitats.map((id) => getWorldById(id).name).join(', ');
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card compact">
          <div class="modal-header">
            <h2>${rec ? f.name : 'Spesies Misteri'}</h2>
            <button class="modal-close" id="btn-back-encyclo">←</button>
          </div>
          <div class="modal-body">
            <div class="preview-stage">
              <canvas id="preview-fish-canvas"></canvas>
              ${f.isFantasy && rec ? `<span class="new-ribbon">✨ Watak Fantasi</span>` : ''}
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px">
              <span class="rarity-chip" style="font-size:0.8rem; color:${meta.color}; background:${meta.bg}">${meta.label} ${'⭐'.repeat(meta.stars)}</span>
              <strong style="font-size:0.85rem; color:#0284c7">📍 ${habitats}</strong>
            </div>
            ${rec ? `
              <div class="stat-row">
                <div class="stat-box"><small>Rekod Berat</small><strong>${rec.bestWeight} kg</strong></div>
                <div class="stat-box"><small>Rekod Panjang</small><strong>${rec.bestLength} cm</strong></div>
                <div class="stat-box"><small>Ditangkap</small><strong>${rec.count}×</strong></div>
              </div>
              <div class="fact-box">
                <strong>💡 Fakta Pendidikan:</strong><br>${f.fact}
              </div>
            ` : `
              <div class="fact-box">
                <strong>🔎 Petunjuk:</strong><br>
                Ikan ini tinggal di <strong>${habitats}</strong>. Cuba gunakan umpan yang sesuai untuk menemuinya!
              </div>
            `}
            <button class="btn-blue" style="width:100%" id="btn-back-encyclo-2">Kembali ke Ensiklopedia</button>
          </div>
        </div>
      </div>
    `;
  }

  _renderAchievementsModal() {
    const metrics = getMetrics(this.save);
    const items = ACHIEVEMENTS.map((a) => {
      const val = metrics[a.metric] || 0;
      const done = val >= a.target;
      const claimed = this.save.claimedAchievements.includes(a.id);
      const pct = Math.min(100, Math.round((val / a.target) * 100));
      return `
        <div class="ach-card">
          <div class="ach-icon">${a.icon}</div>
          <div class="ach-info">
            <strong>${a.title}</strong>
            <p>${a.description}</p>
            <div class="dist-track" style="height:8px; background:#e2eef7">
              <div class="dist-fill" style="width:${pct}%"></div>
            </div>
            <small style="font-weight:800; color:#64748b">${Math.min(val, a.target)} / ${a.target}</small>
          </div>
          <div>
            ${claimed ? `
              <span style="font-weight:900; color:#16a34a; font-size:0.84rem">✅ Selesai</span>
            ` : done ? `
              <button class="btn-gold" data-claim-ach="${a.id}">Tuntut<br>🪙 ${a.reward}</button>
            ` : `
              <span style="font-weight:800; color:#9a4f00; font-size:0.84rem">🪙 ${a.reward}</span>
            `}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <h2>🏆 Pencapaian & Ganjaran</h2>
            <button class="modal-close" id="btn-close-modal">✕</button>
          </div>
          <div class="modal-body">
            <div class="ach-list">${items}</div>
          </div>
        </div>
      </div>
    `;
  }

  _renderShopModal() {
    const content = this.shopTab === 'rods'
      ? RODS.map((r) => {
          const owned = this.save.ownedRods.includes(r.id);
          const equipped = this.save.equippedRodId === r.id;
          return `
            <div class="gear-card ${equipped ? 'equipped' : ''}">
              <div style="display:flex; justify-content:space-between; align-items:center">
                <h3 style="margin:0; font-family:var(--font-display)">🎣 ${r.name}</h3>
                <span class="rarity-chip" style="background:#e0f2fe; color:#0284c7">${r.badge}</span>
              </div>
              <p style="margin:0; font-size:0.82rem; color:#4b6c84">${r.description}</p>
              <div class="mini-stat"><span class="mini-stat-label">Kuasa Baling</span><div class="mini-stat-bar"><span style="width:${Math.min(100, r.castPower * 65)}%"></span></div></div>
              <div class="mini-stat"><span class="mini-stat-label">Tahan Tegangan</span><div class="mini-stat-bar"><span style="width:${Math.min(100, r.tensionCapacity * 52)}%; background:linear-gradient(90deg,#22c55e,#16a34a)"></span></div></div>
              <div class="mini-stat"><span class="mini-stat-label">Laju Gulung</span><div class="mini-stat-bar"><span style="width:${Math.min(100, r.reelSpeed * 64)}%; background:linear-gradient(90deg,#f59e0b,#fbbf24)"></span></div></div>
              <div style="margin-top:6px">
                ${equipped ? `<button class="btn-primary" style="width:100%" disabled>✅ Sedang Dipakai</button>` :
                  owned ? `<button class="btn-blue" style="width:100%" data-equip-rod="${r.id}">Pakai Joran</button>` :
                  `<button class="btn-gold" style="width:100%" data-buy-rod="${r.id}" ${this.save.coins >= r.price ? '' : 'disabled'}>Beli • 🪙 ${r.price}</button>`}
              </div>
            </div>
          `;
        }).join('')
      : BAITS.map((b) => {
          const owned = this.save.ownedBaits.includes(b.id);
          const equipped = this.save.equippedBaitId === b.id;
          return `
            <div class="gear-card ${equipped ? 'equipped' : ''}">
              <div style="display:flex; justify-content:space-between; align-items:center">
                <h3 style="margin:0; font-family:var(--font-display)">${b.icon} ${b.name}</h3>
                <span class="rarity-chip" style="background:#fef3c7; color:#b45309">${b.targetLabel}</span>
              </div>
              <p style="margin:0; font-size:0.82rem; color:#4b6c84">${b.description}</p>
              <div class="mini-stat"><span class="mini-stat-label">Pantas Gigit</span><div class="mini-stat-bar"><span style="width:${Math.min(100, b.biteSpeedBonus * 68)}%"></span></div></div>
              <div class="mini-stat"><span class="mini-stat-label">Tarikan Rare</span><div class="mini-stat-bar"><span style="width:${Math.min(100, (b.rarityWeights.legenda || 0.2) * 42)}%; background:linear-gradient(90deg,#f97316,#facc15)"></span></div></div>
              <div style="margin-top:6px">
                ${equipped ? `<button class="btn-primary" style="width:100%" disabled>✅ Sedang Dipakai</button>` :
                  owned ? `<button class="btn-blue" style="width:100%" data-equip-bait="${b.id}">Guna Umpan</button>` :
                  `<button class="btn-gold" style="width:100%" data-buy-bait="${b.id}" ${this.save.coins >= b.price ? '' : 'disabled'}>Beli • 🪙 ${b.price}</button>`}
              </div>
            </div>
          `;
        }).join('');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <h2>🛒 Kedai Peralatan</h2>
            <button class="modal-close" id="btn-close-modal">✕</button>
          </div>
          <div class="modal-body">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px">
              <div class="tab-row" style="margin:0">
                <button class="tab-btn ${this.shopTab === 'rods' ? 'active' : ''}" data-shop-tab="rods">🎣 Joran</button>
                <button class="tab-btn ${this.shopTab === 'baits' ? 'active' : ''}" data-shop-tab="baits">🪱 Umpan</button>
              </div>
              <div class="hud-pill coin-pill">🪙 ${this.save.coins} syiling</div>
            </div>
            <div class="gear-list">${content}</div>
          </div>
        </div>
      </div>
    `;
  }

  _renderSettingsModal() {
    const s = this.save.settings;
    const vibSupported = haptics.supported;
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card compact">
          <div class="modal-header">
            <h2>⚙️ Tetapan Permainan</h2>
            <button class="modal-close" id="btn-close-modal">✕</button>
          </div>
          <div class="modal-body">
            <div class="setting-row">
              <div><strong>🔊 Bunyi Kesan</strong><small>Percikan air, gigitan dan kesan kemenangan</small></div>
              <button class="toggle-btn ${s.sound ? 'on' : 'off'}" id="set-sound">${s.sound ? 'HIDUP' : 'MATI'}</button>
            </div>
            <div class="setting-row">
              <div><strong>🎵 Muzik Latar</strong><small>Melodi tropika lembut semasa memancing</small></div>
              <button class="toggle-btn ${s.music ? 'on' : 'off'}" id="set-music">${s.music ? 'HIDUP' : 'MATI'}</button>
            </div>
            <div class="setting-row">
              <div>
                <strong>📳 Getaran Haptic</strong>
                <small>${vibSupported ? 'Peranti menyokong Web Vibration API' : 'Pelayar ini guna denyutan visual sebagai ganti'}</small>
              </div>
              <button class="toggle-btn ${s.haptics ? 'on' : 'off'}" id="set-haptics">${s.haptics ? 'HIDUP' : 'MATI'}</button>
            </div>
            <div class="setting-row">
              <div><strong>💡 Uji Getaran & Kesan</strong><small>Rasa corak denyutan ikan menggigit</small></div>
              <button class="btn-blue" id="btn-test-haptic">Uji Sekarang</button>
            </div>
            <div class="setting-row">
              <div><strong>✨ Kualiti Grafik 3D</strong><small>Pilih Auto untuk telefon Android lancar</small></div>
              <select id="set-graphics" style="padding:7px 10px; border-radius:10px; border:2px solid #bae6fd; font-weight:800">
                <option value="auto" ${s.graphicsQuality === 'auto' ? 'selected' : ''}>Auto</option>
                <option value="high" ${s.graphicsQuality === 'high' ? 'selected' : ''}>Tinggi</option>
                <option value="medium" ${s.graphicsQuality === 'medium' ? 'selected' : ''}>Jimat</option>
              </select>
            </div>
            <div class="setting-row">
              <div><strong>ℹ️ Panduan Tip</strong><small>Papar arahan ringkas semasa bermain</small></div>
              <button class="toggle-btn ${s.showTips ? 'on' : 'off'}" id="set-tips">${s.showTips ? 'HIDUP' : 'MATI'}</button>
            </div>
            <div style="margin-top:14px; text-align:center">
              ${!this.confirmReset ? `
                <button class="tab-btn" style="color:#dc2626; border-color:#fecaca" id="btn-reset-ask">🗑️ Tetap Semula Data Simpanan</button>
              ` : `
                <p style="font-size:0.84rem; color:#dc2626; font-weight:800; margin:0 0 8px">Adakah anda pasti mahu memadam semua rekod tangkapan?</p>
                <button class="btn-primary" style="background:#ef4444; box-shadow:0 4px 0 #b91c1c; margin-right:8px" id="btn-reset-confirm">Ya, Padam</button>
                <button class="tab-btn" id="btn-reset-cancel">Batal</button>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _renderCatchModal() {
    const info = this.lastCatchInfo;
    if (!info) return '';
    const sp = info.species;
    const meta = RARITY_META[sp.rarity];
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card compact">
          <div class="modal-header" style="background:linear-gradient(90deg, ${meta.color}, #0ea5e9)">
            <h2>🎉 Berjaya Ditangkap!</h2>
            <button class="modal-close" id="btn-close-modal">✕</button>
          </div>
          <div class="modal-body" style="text-align:center">
            <div class="preview-stage">
              <canvas id="preview-fish-canvas"></canvas>
              ${info.isNewSpecies ? `<span class="new-ribbon">✨ Spesies Baharu!</span>` : ''}
              ${info.isNewRecord && !info.isNewSpecies ? `<span class="record-ribbon">🏆 Rekod Baharu!</span>` : ''}
            </div>
            <h2 style="margin:0 0 4px; font-family:var(--font-display); font-size:1.55rem">${sp.name}</h2>
            <div style="margin-bottom:12px">
              <span class="rarity-chip" style="font-size:0.82rem; color:${meta.color}; background:${meta.bg}">${meta.label} ${'⭐'.repeat(meta.stars)}</span>
              ${sp.isFantasy ? `<span class="rarity-chip" style="background:#fef3c7; color:#b45309; margin-left:4px">Watak Fantasi</span>` : ''}
            </div>
            <div class="stat-row">
              <div class="stat-box"><small>Berat</small><strong>${info.weight} kg</strong></div>
              <div class="stat-box"><small>Panjang</small><strong>${info.length} cm</strong></div>
              <div class="stat-box"><small>Ganjaran</small><strong style="color:#b45309">+${info.totalCoins} 🪙</strong></div>
            </div>
            <div class="fact-box" style="text-align:left">
              <strong>💡 Tahukah Anda?</strong><br>${sp.fact}
            </div>
            <button id="btn-continue-fish" class="btn-play-main" style="width:100%; font-size:1.18rem; padding:13px 20px">
              🎣 Teruskan Memancing
            </button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    const isMenu = this.engine.state === 'MENU';
    this.root.innerHTML = `
      ${this._renderTopBar()}
      ${isMenu ? this._renderMenuOverlay() : this._renderGameHud()}
      ${this._renderModal()}
    `;

    this._wireEvents();

    // Mount live rotating 3D fish preview if modal has canvas
    const pCanvas = this.root.querySelector('#preview-fish-canvas');
    if (pCanvas && this.activeModal === 'catch' && this.lastCatchInfo) {
      this.preview.mount(pCanvas, this.lastCatchInfo.species, true);
    } else if (pCanvas && this.activeModal === 'fishDetail' && this.selectedFishId) {
      const sp = getFishById(this.selectedFishId);
      const unlocked = Boolean(this.save.collection[sp.id]);
      this.preview.mount(pCanvas, sp, unlocked);
    } else {
      this.preview.stop();
    }
  }

  _wireEvents() {
    const on = (sel, fn) => {
      const el = this.root.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    // Top bar
    on('#btn-home', () => this.engine.returnToMenu());
    on('#btn-open-map-hud', () => this.openModal('map'));
    on('#btn-open-shop-hud', () => this.openModal('shop'));
    on('#btn-toggle-sound', () => {
      audio.unlock();
      this.save.settings.sound = !this.save.settings.sound;
      audio.setSoundEnabled(this.save.settings.sound);
      persistSave(this.save);
      this.render();
    });
    on('#btn-toggle-haptics', () => {
      this.save.settings.haptics = !this.save.settings.haptics;
      haptics.setEnabled(this.save.settings.haptics);
      if (this.save.settings.haptics) haptics.trigger('ui');
      persistSave(this.save);
      this.render();
    });

    // Menu buttons
    on('#btn-start-game', () => this.engine.startPlay());
    on('#btn-menu-map', () => this.openModal('map'));
    on('#btn-menu-encyclo', () => this.openModal('encyclopedia'));
    on('#btn-menu-ach', () => this.openModal('achievements'));
    on('#btn-menu-shop', () => this.openModal('shop'));
    on('#btn-menu-settings', () => this.openModal('settings'));

    // Gameplay Controls
    const castBtn = this.root.querySelector('#btn-cast-hold');
    if (castBtn) {
      castBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.engine.beginChargeCast();
      });
      castBtn.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.engine.releaseCast();
      });
      castBtn.addEventListener('pointerleave', () => {
        if (this.engine.state === 'CHARGING') this.engine.releaseCast();
      });
    }

    on('#btn-cancel-cast', () => this.engine.cancelCast());

    const mainBtn = this.root.querySelector('#btn-action-main');
    if (mainBtn) {
      mainBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.engine.hookOrPullPress();
      });
      mainBtn.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.engine.hookOrPullRelease();
      });
      mainBtn.addEventListener('pointerleave', () => this.engine.hookOrPullRelease());
      mainBtn.addEventListener('pointercancel', () => this.engine.hookOrPullRelease());
    }

    const bindHold = (sel, downFn, upFn) => {
      const el = this.root.querySelector(sel);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.stopPropagation(); el.classList.add('pressed'); downFn(); });
      el.addEventListener('pointerup', (e) => { e.stopPropagation(); el.classList.remove('pressed'); upFn(); });
      el.addEventListener('pointerleave', () => { el.classList.remove('pressed'); upFn(); });
      el.addEventListener('pointercancel', () => { el.classList.remove('pressed'); upFn(); });
    };
    bindHold('#btn-steer-left', () => this.engine.setSteer(-1), () => this.engine.setSteer(0));
    bindHold('#btn-steer-right', () => this.engine.setSteer(1), () => this.engine.setSteer(0));
    bindHold('#btn-slack', () => this.engine.setSlack(true), () => this.engine.setSlack(false));

    // Modal closing
    on('#btn-close-modal', () => this.closeModal());
    on('#btn-continue-fish', () => this.closeModal());
    on('#btn-back-encyclo', () => { this.activeModal = 'encyclopedia'; this.render(); });
    on('#btn-back-encyclo-2', () => { this.activeModal = 'encyclopedia'; this.render(); });
    const backdrop = this.root.querySelector('#modal-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeModal();
      });
    }

    // World map actions
    this.root.querySelectorAll('[data-enter-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.enterWorld;
        this.save.currentWorldId = id;
        persistSave(this.save);
        this.engine.loadWorld(id);
        this.activeModal = null;
        this.engine.startPlay();
        this.showToast(`Selamat datang ke ${getWorldById(id).name}!`);
      });
    });

    this.root.querySelectorAll('[data-unlock-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = getWorldById(btn.dataset.unlockWorld);
        if (this.save.coins < w.unlockCost) return;
        this.save.coins -= w.unlockCost;
        if (!this.save.unlockedWorlds.includes(w.id)) this.save.unlockedWorlds.push(w.id);
        persistSave(this.save);
        audio.playUnlock();
        this.showToast(`🎉 ${w.name} berjaya dibuka!`);
        this.render();
      });
    });

    // Encyclopedia
    this.root.querySelectorAll('[data-encyclo-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.encycloFilter = btn.dataset.encycloFilter;
        audio.playClick();
        this.render();
      });
    });
    this.root.querySelectorAll('[data-inspect-fish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedFishId = btn.dataset.inspectFish;
        this.activeModal = 'fishDetail';
        audio.playClick();
        this.render();
      });
    });

    // Achievements
    this.root.querySelectorAll('[data-claim-ach]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ach = ACHIEVEMENTS.find((a) => a.id === btn.dataset.claimAch);
        if (!ach || this.save.claimedAchievements.includes(ach.id)) return;
        this.save.claimedAchievements.push(ach.id);
        this.save.coins += ach.reward;
        persistSave(this.save);
        audio.playCoin();
        haptics.trigger('victory');
        this.showToast(`🏆 Ganjaran +${ach.reward} syiling diterima!`);
        this.render();
      });
    });

    // Shop
    this.root.querySelectorAll('[data-shop-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shopTab = btn.dataset.shopTab;
        audio.playClick();
        this.render();
      });
    });
    this.root.querySelectorAll('[data-buy-rod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = getRodById(btn.dataset.buyRod);
        if (this.save.coins < r.price) return;
        this.save.coins -= r.price;
        if (!this.save.ownedRods.includes(r.id)) this.save.ownedRods.push(r.id);
        this.save.equippedRodId = r.id;
        persistSave(this.save);
        this.engine.setGear(r, getBaitById(this.save.equippedBaitId));
        audio.playCoin();
        this.showToast(`🎣 ${r.name} dibeli & terus dipakai!`);
        this.render();
      });
    });
    this.root.querySelectorAll('[data-equip-rod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = getRodById(btn.dataset.equipRod);
        this.save.equippedRodId = r.id;
        persistSave(this.save);
        this.engine.setGear(r, getBaitById(this.save.equippedBaitId));
        audio.playClick();
        this.showToast(`Memakai ${r.name}`);
        this.render();
      });
    });
    this.root.querySelectorAll('[data-buy-bait]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = getBaitById(btn.dataset.buyBait);
        if (this.save.coins < b.price) return;
        this.save.coins -= b.price;
        if (!this.save.ownedBaits.includes(b.id)) this.save.ownedBaits.push(b.id);
        this.save.equippedBaitId = b.id;
        persistSave(this.save);
        this.engine.setGear(getRodById(this.save.equippedRodId), b);
        audio.playCoin();
        this.showToast(`${b.icon} ${b.name} dibeli & terus dipakai!`);
        this.render();
      });
    });
    this.root.querySelectorAll('[data-equip-bait]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = getBaitById(btn.dataset.equipBait);
        this.save.equippedBaitId = b.id;
        persistSave(this.save);
        this.engine.setGear(getRodById(this.save.equippedRodId), b);
        audio.playClick();
        this.showToast(`Menggunakan ${b.name}`);
        this.render();
      });
    });

    // Settings
    on('#set-sound', () => {
      audio.unlock();
      this.save.settings.sound = !this.save.settings.sound;
      audio.setSoundEnabled(this.save.settings.sound);
      persistSave(this.save);
      this.render();
    });
    on('#set-music', () => {
      audio.unlock();
      this.save.settings.music = !this.save.settings.music;
      audio.setMusicEnabled(this.save.settings.music);
      persistSave(this.save);
      this.render();
    });
    on('#set-haptics', () => {
      this.save.settings.haptics = !this.save.settings.haptics;
      haptics.setEnabled(this.save.settings.haptics);
      persistSave(this.save);
      this.render();
    });
    on('#btn-test-haptic', () => {
      audio.unlock();
      audio.playBite();
      haptics.trigger('bite');
      this.showToast(haptics.supported ? '📳 Denyutan haptic dihantar!' : '✨ Denyutan visual dimainkan (getaran tidak disokong pelayar ini)');
    });
    const gfx = this.root.querySelector('#set-graphics');
    if (gfx) {
      gfx.addEventListener('change', () => {
        this.save.settings.graphicsQuality = gfx.value;
        this.engine.setGraphicsQuality(gfx.value);
        persistSave(this.save);
        this.showToast('Kualiti grafik dikemas kini!');
      });
    }
    on('#set-tips', () => {
      this.save.settings.showTips = !this.save.settings.showTips;
      persistSave(this.save);
      this.render();
    });
    on('#btn-reset-ask', () => { this.confirmReset = true; this.render(); });
    on('#btn-reset-cancel', () => { this.confirmReset = false; this.render(); });
    on('#btn-reset-confirm', () => {
      const fresh = resetSave();
      Object.assign(this.save, fresh);
      this.engine.setGear(getRodById(fresh.equippedRodId), getBaitById(fresh.equippedBaitId));
      this.engine.loadWorld(fresh.currentWorldId);
      this.confirmReset = false;
      this.showToast('Data simpanan telah ditetapkan semula.');
      this.render();
    });
  }
}
