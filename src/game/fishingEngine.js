import * as THREE from 'three';
import { getWorldById } from '../data/worlds.js';
import { getFishForWorld } from '../data/fish.js';
import { getBaitById, getRodById } from '../data/gear.js';
import { audio } from '../core/audio.js';
import { haptics } from '../core/haptics.js';
import {
  animateFishModel,
  createBobber,
  createFishModel,
  createFishingRod,
  createKidFisher,
} from './models.js';
import { buildWorldEnvironment } from './worlds3d.js';
import { EffectsManager } from './effects.js';

export class FishingEngine {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.cb = callbacks; // onStateChange, onHudUpdate, onCatch, onMiss, onSnap, onTip

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.2, 260);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xfff9ef, 0x3b8ea5, 0.85);
    this.sunLight = new THREE.DirectionalLight(0xfff1c9, 1.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 95;
    const sc = 24;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.scene.add(this.hemiLight, this.sunLight);

    // Persistent actors
    this.fisher = createKidFisher();
    this.scene.add(this.fisher);

    this.currentWorldData = getWorldById('tasik_kampung');
    this.currentRodData = getRodById('joran_basic');
    this.currentBaitData = getBaitById('umpan_cacing');

    this.rod = createFishingRod(this.currentRodData);
    this.fisher.userData.rodMount.add(this.rod);

    this.bobber = createBobber();
    this.bobber.visible = false;
    this.scene.add(this.bobber);

    // Dynamic fishing line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xf8fbff, transparent: true, opacity: 0.9 });
    this.fishingLine = new THREE.Line(lineGeo, this.lineMat);
    this.fishingLine.visible = false;
    this.scene.add(this.fishingLine);

    this.effects = new EffectsManager(this.scene);

    // Environment & ambient fish
    this.envGroup = null;
    this.animatedEnv = null;
    this.ambientFish = [];
    this.fisherBasePos = new THREE.Vector3(0, 1.34, 1.4);

    // Camera lerp state
    this.camPos = new THREE.Vector3(6, 5.5, -6);
    this.camTarget = new THREE.Vector3(0, 2.2, 1.4);
    this.desiredCamPos = new THREE.Vector3();
    this.desiredCamTarget = new THREE.Vector3();
    this.shakeAmount = 0;

    // Gameplay state machine
    this.state = 'MENU'; // MENU | READY | CHARGING | CASTING | WAITING | BITE | FIGHTING | LANDING | RESULT
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    // Cast variables
    this.castPower = 0;
    this.castChargeDir = 1;
    this.castStart = new THREE.Vector3();
    this.castEnd = new THREE.Vector3();
    this.castProgress = 0;
    this.castDuration = 0.85;

    // Waiting / Bite variables
    this.waitTimer = 0;
    this.approachTriggered = false;
    this.approachProgress = 0;
    this.biteWindow = 0;
    this.activeSpecies = null;
    this.activeFishMesh = null;
    this.activeFishWeight = 1;
    this.activeFishLength = 25;
    this.bobberPos = new THREE.Vector3();
    this.lastRippleAt = 0;

    // Fight physics variables
    this.tension = 0; // 0..100
    this.fishDist = 18;
    this.maxFishDist = 22;
    this.fishX = 0;
    this.fishPhase = 'calm'; // calm | pull_left | pull_right | surge | jump
    this.fishPhaseTimer = 0;
    this.fishStamina = 8;
    this.fishJumpProgress = 0;
    this.fishJumpHeight = 0;
    this.dangerTimer = 0;
    this.reelTickAccum = 0;

    // Player inputs
    this.isReeling = false;
    this.isSlack = false;
    this.steerDir = 0; // -1 left, 0 neutral, +1 right
    this.rodBendDown = 0;
    this.rodBendSide = 0;
    this.rodCastBack = 0;

    // Landing celebration
    this.landingTimer = 0;
    this.landingStart = new THREE.Vector3();

    this._hudAccum = 0;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
    this.loadWorld(this.currentWorldData.id);
    this._loop();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setGraphicsQuality(quality) {
    if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else {
      const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
      this.renderer.setPixelRatio(isMobile ? 1.25 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
    }
    this.resize();
  }

  loadWorld(worldId) {
    const world = getWorldById(worldId);
    this.currentWorldData = world;

    if (this.envGroup) {
      this.scene.remove(this.envGroup);
    }
    this.clearAmbientFish();
    this.effects.clear();
    this._clearActiveFish();

    const built = buildWorldEnvironment(world);
    this.envGroup = built.group;
    this.animatedEnv = built.animated;
    this.fisherBasePos.copy(built.fisherPos);
    this.scene.add(this.envGroup);

    this.fisher.position.copy(this.fisherBasePos);
    this.fisher.rotation.set(0, 0, 0);

    // Update lighting & fog
    this.scene.fog = new THREE.Fog(world.fogColor, world.fogNear, world.fogFar);
    this.hemiLight.color.setHex(world.ambientColor);
    this.hemiLight.intensity = world.ambientIntensity;
    this.sunLight.color.setHex(world.sunColor);
    this.sunLight.intensity = world.sunIntensity;
    this.sunLight.position.set(...world.sunPos);

    audio.setWorldAmbient(world.ambientType);
    this._spawnAmbientFish();

    if (this.state !== 'MENU') {
      this.setState('READY');
    }
  }

  setGear(rodData, baitData) {
    if (rodData) {
      this.currentRodData = rodData;
      this.rod.userData.applyRodData(rodData);
    }
    if (baitData) {
      this.currentBaitData = baitData;
    }
  }

  _spawnAmbientFish() {
    const pool = getFishForWorld(this.currentWorldData.id);
    const count = 9;
    for (let i = 0; i < count; i++) {
      const sp = pool[i % pool.length];
      const mesh = createFishModel(sp);
      const scaleMul = 0.55 + (i % 3) * 0.14;
      mesh.scale.setScalar((sp.scale || 1) * scaleMul);
      const angle = (i / count) * Math.PI * 2;
      const dist = 7 + Math.random() * 14;
      mesh.position.set(Math.cos(angle) * dist, -0.55 - Math.random() * 0.65, 10 + Math.random() * 15);
      this.scene.add(mesh);
      this.ambientFish.push({
        mesh,
        centerX: (Math.random() - 0.5) * 14,
        centerZ: 12 + Math.random() * 13,
        radiusX: 3.5 + Math.random() * 4.5,
        radiusZ: 2.2 + Math.random() * 3.0,
        speed: 0.25 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  clearAmbientFish() {
    this.ambientFish.forEach((f) => this.scene.remove(f.mesh));
    this.ambientFish = [];
  }

  _clearActiveFish() {
    if (this.activeFishMesh) {
      this.scene.remove(this.activeFishMesh);
      this.activeFishMesh = null;
    }
    this.bobber.visible = false;
    this.fishingLine.visible = false;
  }

  setState(next) {
    this.state = next;
    if (next === 'READY' || next === 'MENU') {
      this.isReeling = false;
      this.isSlack = false;
      this.steerDir = 0;
      this.tension = 0;
      this.castPower = 0;
      this.dangerTimer = 0;
      this._clearActiveFish();
    }
    this.cb.onStateChange?.(next, {
      world: this.currentWorldData,
      species: this.activeSpecies,
      castPower: this.castPower,
      tension: this.tension,
      fishDist: this.fishDist,
    });
  }

  startPlay() {
    audio.unlock();
    audio.playClick();
    this.setState('READY');
  }

  returnToMenu() {
    audio.playClick();
    this.setState('MENU');
  }

  // === CASTING ===
  beginChargeCast() {
    if (this.state !== 'READY') return;
    audio.unlock();
    this.castPower = 0.12;
    this.castChargeDir = 1;
    this.setState('CHARGING');
  }

  setCastPowerManual(ratio) {
    if (this.state !== 'CHARGING' && this.state !== 'READY') return;
    if (this.state === 'READY') this.setState('CHARGING');
    this.castPower = Math.max(0.08, Math.min(1, ratio));
  }

  releaseCast() {
    if (this.state !== 'CHARGING') return;
    const power = Math.max(0.28, this.castPower);
    const maxDist = 21 * this.currentRodData.castPower;
    const dist = 8.5 + power * (maxDist - 8.5);
    const lateral = (Math.random() - 0.5) * 3.0;

    this.castStart.copy(this._getRodTipWorld());
    this.castEnd.set(lateral, 0.05, this.fisherBasePos.z + dist);
    this.bobberPos.copy(this.castStart);
    this.bobber.position.copy(this.castStart);
    this.bobber.visible = true;
    this.fishingLine.visible = true;
    this.castProgress = 0;
    this.castDuration = 0.62 + power * 0.34;
    this.maxFishDist = dist;
    this.fishDist = dist;

    audio.playCast();
    haptics.trigger('cast');
    this.setState('CASTING');
  }

  quickCast() {
    if (this.state !== 'READY') return;
    audio.unlock();
    this.castPower = 0.68 + Math.random() * 0.24;
    this.setState('CHARGING');
    this.releaseCast();
  }

  // === TARGET SPECIES SELECTION (uses world habitats + bait weights + rod luck!) ===
  _pickTargetSpecies() {
    const pool = getFishForWorld(this.currentWorldData.id);
    const bait = this.currentBaitData;
    const luck = this.currentRodData.luckBonus || 0;

    const weighted = pool.map((sp) => {
      let w = bait.rarityWeights[sp.rarity] ?? 1.0;
      if (sp.preferredBait.includes(bait.id)) w *= 1.65;
      if (sp.rarity === 'mencabar') w *= 1 + luck * 1.1;
      if (sp.rarity === 'eksotik') w *= 1 + luck * 1.4;
      if (sp.rarity === 'legenda') w *= 1 + luck * 1.9;
      return { sp, w: Math.max(0.05, w) };
    });

    const total = weighted.reduce((acc, item) => acc + item.w, 0);
    let r = Math.random() * total;
    for (const item of weighted) {
      r -= item.w;
      if (r <= 0) return item.sp;
    }
    return weighted[0].sp;
  }

  _startWaiting() {
    this.activeSpecies = this._pickTargetSpecies();
    const r = Math.random();
    const sp = this.activeSpecies;
    this.activeFishWeight = Number((sp.minWeight + (sp.maxWeight - sp.minWeight) * Math.pow(r, 1.35)).toFixed(2));
    this.activeFishLength = Math.round(sp.minLength + (sp.maxLength - sp.minLength) * Math.pow(r, 1.2));

    // Create silhouette fish slightly away from bobber that swims closer!
    this._clearActiveFish();
    this.bobber.visible = true;
    this.fishingLine.visible = true;
    this.activeFishMesh = createFishModel(sp);
    this.activeFishMesh.position.set(
      this.bobberPos.x + (Math.random() > 0.5 ? 6.5 : -6.5),
      -0.42,
      this.bobberPos.z + 3.2
    );
    this.scene.add(this.activeFishMesh);

    const speedBonus = this.currentBaitData.biteSpeedBonus || 1.0;
    this.waitTimer = (2.2 + Math.random() * 2.6) / speedBonus;
    this.approachTriggered = false;
    this.approachProgress = 0;

    this.setState('WAITING');
  }

  hookOrPullPress() {
    audio.unlock();
    if (this.state === 'BITE') {
      this._triggerHookSet();
      return;
    }
    if (this.state === 'WAITING') {
      // Early pull gently resets
      this.cb.onTip?.('Tunggu ikan menggigit dahulu! 👀');
      return;
    }
    if (this.state === 'FIGHTING') {
      this.isReeling = true;
      this.isSlack = false;
    }
  }

  hookOrPullRelease() {
    this.isReeling = false;
  }

  setSlack(active) {
    this.isSlack = Boolean(active);
    if (active) this.isReeling = false;
  }

  setSteer(dir) {
    this.steerDir = Math.max(-1, Math.min(1, dir));
  }

  cancelCast() {
    if (this.state === 'WAITING' || this.state === 'BITE' || this.state === 'CHARGING') {
      audio.playClick();
      this.setState('READY');
    }
  }

  _triggerHookSet() {
    audio.playHook();
    haptics.trigger('hook');
    this.effects.spawnSplash(this.bobberPos.x, 0, this.bobberPos.z, 1.45);
    this.shakeAmount = 0.25;

    this.tension = 24;
    this.fishDist = Math.max(8, Math.hypot(this.bobberPos.x, this.bobberPos.z - this.fisherBasePos.z));
    this.maxFishDist = this.fishDist + 3;
    this.fishX = this.bobberPos.x;
    this.fishStamina = this.activeSpecies.stamina;
    this.fishPhase = Math.random() > 0.5 ? 'pull_left' : 'pull_right';
    this.fishPhaseTimer = 1.6 + Math.random() * 1.1;
    this.fishJumpProgress = 0;
    this.fishJumpHeight = 0;
    this.dangerTimer = 0;
    this.isReeling = false;
    this.isSlack = false;

    this.setState('FIGHTING');
    this.cb.onTip?.('TARIK apabila hijau • Ikut arah ikan!');
  }

  _getRodTipWorld() {
    const tip = this.rod.userData.tipLocal.clone();
    this.rod.localToWorld(tip);
    return tip;
  }

  _updateFishingLine(targetPos) {
    const tip = this._getRodTipWorld();
    const mid = new THREE.Vector3().addVectors(tip, targetPos).multiplyScalar(0.5);
    const sag = this.state === 'FIGHTING' ? Math.max(0.02, (1 - this.tension / 100) * 0.45) : 0.85;
    mid.y -= sag;

    const curve = new THREE.QuadraticBezierCurve3(tip, mid, targetPos);
    const newGeo = new THREE.TubeGeometry(curve, 12, this.state === 'FIGHTING' ? 0.022 : 0.016, 5, false);
    this.fishingLine.geometry.dispose();
    this.fishingLine.geometry = newGeo;

    // Line color responds dynamically to tension!
    if (this.state === 'FIGHTING') {
      if (this.tension >= 90) this.lineMat.color.setHex(0xff2e2e);
      else if (this.tension >= 71) this.lineMat.color.setHex(0xff8c00);
      else if (this.tension >= 46) this.lineMat.color.setHex(0xffd60a);
      else this.lineMat.color.setHex(0xffffff);
    } else {
      this.lineMat.color.setHex(0xf8fbff);
    }
  }

  _updateFight(dt) {
    const sp = this.activeSpecies;
    const rod = this.currentRodData;

    // 1. Update fish AI phase
    this.fishPhaseTimer -= dt;
    if (this.fishPhase === 'jump') {
      this.fishJumpProgress += dt * 1.45;
      this.fishJumpHeight = Math.sin(Math.min(1, this.fishJumpProgress) * Math.PI) * (2.6 + sp.difficulty * 0.35);
      if (this.fishJumpProgress >= 1) {
        this.fishJumpHeight = 0;
        this.fishJumpProgress = 0;
        this.effects.spawnSplash(this.fishX, 0, this.fisherBasePos.z + this.fishDist, 1.8);
        audio.playJumpSplash();
        this.shakeAmount = 0.2;
        this.fishPhase = 'calm';
        this.fishPhaseTimer = 1.6 + Math.random() * 0.9;
      }
    } else if (this.fishPhaseTimer <= 0) {
      const tireRatio = Math.max(0.25, this.fishStamina / sp.stamina);
      const roll = Math.random();
      if (sp.difficulty >= 2 && roll < 0.16 * tireRatio) {
        this.fishPhase = 'jump';
        this.fishJumpProgress = 0;
        audio.playJumpSplash();
        this.effects.spawnSplash(this.fishX, 0, this.fisherBasePos.z + this.fishDist, 1.3);
        haptics.triggerFishFight(sp.hapticClass, 0.95);
      } else if (roll < 0.42) {
        this.fishPhase = 'pull_left';
        this.fishPhaseTimer = 1.4 + Math.random() * 1.1;
        haptics.triggerFishFight(sp.hapticClass, this.tension / 100);
      } else if (roll < 0.72) {
        this.fishPhase = 'pull_right';
        this.fishPhaseTimer = 1.4 + Math.random() * 1.1;
        haptics.triggerFishFight(sp.hapticClass, this.tension / 100);
      } else if (roll < 0.85 && sp.difficulty >= 2) {
        this.fishPhase = 'surge';
        this.fishPhaseTimer = 1.0 + Math.random() * 0.6;
        haptics.triggerFishFight(sp.hapticClass, 1.0);
      } else {
        this.fishPhase = 'calm';
        this.fishPhaseTimer = 1.6 + Math.random() * 1.0;
      }
    }

    // 2. Fish lateral swimming
    const phaseStrength =
      this.fishPhase === 'surge' ? 1.55 :
      this.fishPhase === 'jump' ? 1.3 :
      this.fishPhase === 'pull_left' || this.fishPhase === 'pull_right' ? 1.15 : 0.42;

    if (this.fishPhase === 'pull_left') this.fishX -= sp.speed * 2.6 * dt;
    else if (this.fishPhase === 'pull_right') this.fishX += sp.speed * 2.6 * dt;
    else if (this.fishPhase === 'calm') this.fishX += Math.sin(this.elapsed * 1.4) * 1.0 * dt;
    this.fishX = Math.max(-7.2, Math.min(7.2, this.fishX));

    // Steering bonus! If player steers toward the fish's pull direction
    const steerAligned =
      (this.fishPhase === 'pull_left' && this.steerDir < 0) ||
      (this.fishPhase === 'pull_right' && this.steerDir > 0);
    const steerWrong =
      (this.fishPhase === 'pull_left' && this.steerDir > 0) ||
      (this.fishPhase === 'pull_right' && this.steerDir < 0);

    // 3. Real Tension Physics!
    const effectiveFishPull =
      (sp.strength * (0.8 + (this.activeFishWeight / Math.max(0.5, sp.maxWeight)) * 0.4)) *
      phaseStrength *
      rod.strengthDamp /
      rod.tensionCapacity;

    let tensionDelta = 0;
    if (this.isReeling) {
      tensionDelta += 26 * effectiveFishPull;
      if (this.fishPhase === 'calm') tensionDelta -= 9;
      if (this.fishPhase === 'surge' || this.fishPhase === 'jump') tensionDelta += 14 * effectiveFishPull;
      if (steerAligned) tensionDelta *= 0.62;
      if (steerWrong) tensionDelta *= 1.25;

      // Reel pulls fish closer
      const pullRate = 4.6 * rod.reelSpeed * (this.fishPhase === 'calm' ? 1.28 : 0.72) * (steerAligned ? 1.22 : 1.0);
      this.fishDist -= pullRate * dt;
      this.fishStamina = Math.max(0, this.fishStamina - dt * 1.15);

      // Crank sound + animation
      this.rod.userData.crankPivot.rotation.z -= dt * 12;
      this.reelTickAccum += dt;
      if (this.reelTickAccum >= 0.095) {
        this.reelTickAccum = 0;
        audio.playReelTick();
      }
    } else if (this.isSlack) {
      tensionDelta -= 42;
      this.fishDist += 1.3 * effectiveFishPull * dt;
    } else {
      // Neutral hold
      tensionDelta += (this.fishPhase === 'surge' ? 10 : -22) * (steerAligned ? 0.8 : 1.0);
      if (this.fishPhase !== 'calm') {
        this.fishDist += 0.75 * effectiveFishPull * dt;
      }
    }

    this.tension = Math.max(4, Math.min(100, this.tension + tensionDelta * dt));
    this.fishDist = Math.min(this.maxFishDist + 6, Math.max(0, this.fishDist));

    // Danger zone feedback & snap logic
    if (this.tension >= 90) {
      this.shakeAmount = Math.max(this.shakeAmount, 0.14);
      haptics.trigger('danger', { minInterval: 260 });
      if (Math.random() < dt * 3.5) audio.playTensionWarn();
      if (this.tension >= 98) {
        this.dangerTimer += dt;
        if (this.dangerTimer >= 1.55) {
          audio.playLineSnap();
          haptics.trigger('snap');
          this.cb.onSnap?.(this.activeSpecies);
          this.setState('READY');
          return;
        }
      }
    } else {
      this.dangerTimer = Math.max(0, this.dangerTimer - dt * 1.4);
    }

    // Update fish 3D position & splash ripples
    const fz = this.fisherBasePos.z + this.fishDist;
    const fy = this.fishJumpHeight > 0 ? this.fishJumpHeight : -0.18 + Math.sin(this.elapsed * 9) * 0.08;
    this.activeFishMesh.position.set(this.fishX, fy, fz);
    // Orient fish smoothly along pull direction
    const targetRotY =
      this.fishPhase === 'pull_left' ? Math.PI * 0.88 :
      this.fishPhase === 'pull_right' ? Math.PI * 0.12 :
      Math.PI * 0.5;
    this.activeFishMesh.rotation.y = THREE.MathUtils.lerp(this.activeFishMesh.rotation.y, targetRotY, dt * 6);
    this.activeFishMesh.rotation.z = this.fishJumpHeight > 0 ? Math.sin(this.fishJumpProgress * Math.PI * 2) * 0.55 : 0;
    animateFishModel(this.activeFishMesh, this.elapsed, this.fishPhase === 'calm' ? 1.1 : 2.3);

    this.bobberPos.set(this.fishX, Math.max(0.02, fy + 0.12), fz);
    this.bobber.position.copy(this.bobberPos);

    if (this.elapsed - this.lastRippleAt > 0.28 && this.fishJumpHeight <= 0.1) {
      this.lastRippleAt = this.elapsed;
      this.effects.spawnRipple(this.fishX, fz, 2.2 + (this.fishPhase === 'surge' ? 1.5 : 0), 0xffffff, 0.9);
      if (this.fishPhase === 'surge') {
        this.effects.spawnSplash(this.fishX, 0, fz, 0.55);
      }
    }

    // Smooth rod bend toward fish
    const targetBend = 0.25 + (this.tension / 100) * 1.15;
    const targetSide = (this.fishX / 7.2) * 0.85 + this.steerDir * 0.35;
    this.rodBendDown = THREE.MathUtils.lerp(this.rodBendDown, targetBend, dt * 7);
    this.rodBendSide = THREE.MathUtils.lerp(this.rodBendSide, targetSide, dt * 7);
    this._updateFishingLine(this.bobberPos);

    // Check catch victory!
    if (this.fishDist <= 2.3) {
      this._triggerLanding();
    }
  }

  _triggerLanding() {
    audio.playCatchFanfare(this.activeSpecies.rarity);
    haptics.trigger('victory');
    this.landingTimer = 0;
    this.landingStart.copy(this.activeFishMesh.position);
    this.effects.spawnSplash(this.landingStart.x, 0, this.landingStart.z, 1.9);
    this.effects.spawnSparkles(this.fisherBasePos.x, this.fisherBasePos.y + 2.4, this.fisherBasePos.z + 2.2, 26);
    this.bobber.visible = false;
    this.fishingLine.visible = false;
    this.setState('LANDING');
  }

  _updateCamera(dt) {
    const fp = this.fisherBasePos;
    if (this.state === 'MENU') {
      const a = Math.sin(this.elapsed * 0.22) * 0.65;
      this.desiredCamPos.set(fp.x + Math.sin(a) * 9.5, fp.y + 3.6, fp.z + Math.cos(a) * 9.5);
      this.desiredCamTarget.set(fp.x, fp.y + 1.4, fp.z + 0.5);
    } else if (this.state === 'READY' || this.state === 'CHARGING') {
      this.desiredCamPos.set(fp.x - 1.65, fp.y + 3.2, fp.z - 5.2 - this.castPower * 0.55);
      this.desiredCamTarget.set(fp.x - 0.1, fp.y + 1.15, fp.z + 10.0);
    } else if (this.state === 'CASTING') {
      this.desiredCamPos.set(this.bobberPos.x * 0.35 - 2.2, fp.y + 4.2, Math.max(fp.z - 3, this.bobberPos.z - 9.5));
      this.desiredCamTarget.copy(this.bobberPos);
    } else if (this.state === 'WAITING' || this.state === 'BITE') {
      this.desiredCamPos.set(this.bobberPos.x * 0.4 - 2.1, fp.y + 3.35, fp.z + 1.6);
      this.desiredCamTarget.set(this.bobberPos.x, 0.25, this.bobberPos.z);
    } else if (this.state === 'FIGHTING') {
      const side = this.fishX * 0.18 - 2.45;
      this.desiredCamPos.set(fp.x + side, fp.y + 3.3 + (this.tension / 100) * 0.4, fp.z - 4.8);
      this.desiredCamTarget.set(this.fishX * 0.48 - 0.55, 0.6 + this.fishJumpHeight * 0.5, fp.z + this.fishDist * 0.65);
    } else if (this.state === 'LANDING' || this.state === 'RESULT') {
      this.desiredCamPos.set(fp.x + 1.5, fp.y + 2.5, fp.z + 5.8);
      this.desiredCamTarget.set(fp.x, fp.y + 1.65, fp.z + 0.6);
    }

    this.camPos.lerp(this.desiredCamPos, Math.min(1, dt * 4.5));
    this.camTarget.lerp(this.desiredCamTarget, Math.min(1, dt * 5.2));

    // Apply micro camera shake on hook / jump / red tension
    if (this.shakeAmount > 0.004) {
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * this.shakeAmount,
        this.camPos.y + (Math.random() - 0.5) * this.shakeAmount,
        this.camPos.z
      );
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 0.9);
    } else {
      this.camera.position.copy(this.camPos);
    }
    this.camera.lookAt(this.camTarget);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    // 1. Update world shaders & animations
    if (this.animatedEnv) {
      if (this.animatedEnv.waterUniforms) {
        this.animatedEnv.waterUniforms.uTime.value = this.elapsed;
      }
      this.animatedEnv.clouds.forEach((c) => {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 65) c.mesh.position.x = -65;
      });
      this.animatedEnv.birds.forEach((b) => {
        const a = this.elapsed * 0.35 + b.phase;
        b.group.position.x = Math.cos(a) * b.radius;
        b.group.position.z = b.baseZ + Math.sin(a) * 6;
        const flap = Math.sin(this.elapsed * 6.5 + b.phase) * 0.42;
        b.lw.rotation.z = flap;
        b.rw.rotation.z = -flap;
      });
      this.animatedEnv.lilyPads.forEach((lp) => {
        lp.mesh.position.y = 0.02 + Math.sin(this.elapsed * 1.6 + lp.phase) * 0.03;
      });
      this.animatedEnv.waterfallStrips.forEach((wf) => {
        wf.mesh.material.opacity = 0.68 + Math.sin(this.elapsed * 8 + wf.phase) * 0.14;
      });
      this.animatedEnv.mistParticles.forEach((mp) => {
        mp.mesh.position.y = mp.baseY + Math.sin(this.elapsed * 2.1 + mp.phase) * 0.45;
      });
      this.animatedEnv.fireflies.forEach((ff) => {
        ff.mesh.position.x = ff.basePos.x + Math.sin(this.elapsed * 0.9 + ff.phase) * 1.1;
        ff.mesh.position.y = ff.basePos.y + Math.sin(this.elapsed * 1.7 + ff.phase) * 0.55;
      });
      if (this.animatedEnv.boat) {
        const bob = Math.sin(this.elapsed * 1.8) * 0.14;
        const roll = Math.sin(this.elapsed * 1.1) * 0.035;
        this.animatedEnv.boat.position.y = 0.05 + bob;
        this.animatedEnv.boat.rotation.z = roll;
        this.fisher.position.y = this.fisherBasePos.y + bob;
      }
    }

    // 2. Ambient fish swimming gracefully
    this.ambientFish.forEach((f) => {
      const a = this.elapsed * f.speed + f.phase;
      const nx = f.centerX + Math.cos(a) * f.radiusX;
      const nz = f.centerZ + Math.sin(a) * f.radiusZ;
      const dx = nx - f.mesh.position.x;
      const dz = nz - f.mesh.position.z;
      f.mesh.position.x = nx;
      f.mesh.position.z = nz;
      if (Math.abs(dx) + Math.abs(dz) > 0.001) {
        f.mesh.rotation.y = Math.atan2(-dz, dx);
      }
      animateFishModel(f.mesh, this.elapsed + f.phase, 0.55);
    });

    // 3. Kid fisher posture & idle breathing
    const torso = this.fisher.userData.torsoPivot;
    if (this.state === 'CHARGING') {
      this.castPower += this.castChargeDir * dt * 1.15;
      if (this.castPower >= 1) { this.castPower = 1; this.castChargeDir = -1; }
      if (this.castPower <= 0.12) { this.castPower = 0.12; this.castChargeDir = 1; }
      this.rodCastBack = THREE.MathUtils.lerp(this.rodCastBack, this.castPower, dt * 10);
      this.rodBendDown = 0;
      torso.rotation.x = -0.22 * this.castPower;
    } else if (this.state === 'FIGHTING') {
      this.rodCastBack = THREE.MathUtils.lerp(this.rodCastBack, 0, dt * 8);
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, -0.18 - (this.tension / 100) * 0.16, dt * 5);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, -this.steerDir * 0.18 - this.fishX * 0.03, dt * 5);
    } else if (this.state === 'LANDING' || this.state === 'RESULT') {
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0, dt * 6);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, 0, dt * 6);
      this.rodBendDown = THREE.MathUtils.lerp(this.rodBendDown, 0, dt * 6);
      this.rodBendSide = THREE.MathUtils.lerp(this.rodBendSide, 0, dt * 6);
    } else {
      this.rodCastBack = THREE.MathUtils.lerp(this.rodCastBack, 0, dt * 6);
      this.rodBendDown = THREE.MathUtils.lerp(this.rodBendDown, 0.04, dt * 4);
      this.rodBendSide = THREE.MathUtils.lerp(this.rodBendSide, 0, dt * 4);
      torso.rotation.x = Math.sin(this.elapsed * 1.8) * 0.03;
      torso.rotation.y = Math.sin(this.elapsed * 0.9) * 0.04;
    }

    this.rod.userData.updateBend(this.rodBendDown, this.rodBendSide, this.rodCastBack);

    // 4. State updates
    if (this.state === 'CASTING') {
      this.castProgress += dt / this.castDuration;
      const t = Math.min(1, this.castProgress);
      this.bobberPos.lerpVectors(this.castStart, this.castEnd, t);
      this.bobberPos.y += Math.sin(t * Math.PI) * 5.2;
      this.bobber.position.copy(this.bobberPos);
      this._updateFishingLine(this.bobberPos);
      if (t >= 1) {
        audio.playPlop();
        this.effects.spawnSplash(this.bobberPos.x, 0, this.bobberPos.z, 1.15);
        this._startWaiting();
      }
    } else if (this.state === 'WAITING') {
      // Gentle current drift
      this.bobberPos.x += this.currentWorldData.currentStrength * dt * 0.35;
      this.bobberPos.y = Math.sin(this.elapsed * 3.2) * 0.06;
      this.bobber.position.copy(this.bobberPos);
      this._updateFishingLine(this.bobberPos);

      this.waitTimer -= dt;
      if (this.waitTimer < 1.8 && !this.approachTriggered) {
        this.approachTriggered = true;
        audio.playApproach();
        haptics.trigger('approach');
        this.effects.spawnRipple(this.bobberPos.x, this.bobberPos.z, 2.6, 0xfff3b0, 1.2);
        this.cb.onTip?.('Ada ikan menghampiri umpan! Bersedia...');
      }

      if (this.activeFishMesh) {
        if (this.approachTriggered) {
          this.approachProgress = Math.min(1, this.approachProgress + dt * 0.65);
          const target = new THREE.Vector3(this.bobberPos.x, -0.35, this.bobberPos.z);
          this.activeFishMesh.position.lerp(target, dt * 2.2);
          const dx = target.x - this.activeFishMesh.position.x;
          const dz = target.z - this.activeFishMesh.position.z;
          this.activeFishMesh.rotation.y = Math.atan2(-dz, dx);
          animateFishModel(this.activeFishMesh, this.elapsed, 1.2);
        } else {
          this.activeFishMesh.position.x += Math.sin(this.elapsed * 1.1) * dt * 0.9;
          animateFishModel(this.activeFishMesh, this.elapsed, 0.7);
        }
      }

      if (this.waitTimer <= 0) {
        audio.playBite();
        haptics.trigger('bite');
        this.effects.spawnSplash(this.bobberPos.x, 0, this.bobberPos.z, 1.35);
        this.shakeAmount = 0.16;
        this.biteWindow = 2.9; // Kid-friendly generous reaction window!
        this.setState('BITE');
        this.cb.onTip?.('IKAN MENGGIGIT! Tekan SENTAK sekarang!');
      }
    } else if (this.state === 'BITE') {
      this.biteWindow -= dt;
      this.bobber.position.set(
        this.bobberPos.x + Math.sin(this.elapsed * 32) * 0.08,
        -0.18 + Math.sin(this.elapsed * 22) * 0.08,
        this.bobberPos.z
      );
      this.rodBendDown = THREE.MathUtils.lerp(this.rodBendDown, 0.48 + Math.sin(this.elapsed * 24) * 0.14, dt * 12);
      this._updateFishingLine(this.bobber.position);
      if (this.elapsed - this.lastRippleAt > 0.24) {
        this.lastRippleAt = this.elapsed;
        this.effects.spawnRipple(this.bobberPos.x, this.bobberPos.z, 3.0, 0xffd166, 0.8);
      }
      if (this.biteWindow <= 0) {
        this.cb.onMiss?.();
        this.setState('READY');
      }
    } else if (this.state === 'FIGHTING') {
      this._updateFight(dt);
    } else if (this.state === 'LANDING') {
      this.landingTimer += dt * 1.15;
      const t = Math.min(1, this.landingTimer);
      const showcasePos = new THREE.Vector3(this.fisherBasePos.x, this.fisherBasePos.y + 1.85, this.fisherBasePos.z + 2.2);
      if (this.activeFishMesh) {
        this.activeFishMesh.position.lerpVectors(this.landingStart, showcasePos, t);
        this.activeFishMesh.position.y += Math.sin(t * Math.PI) * 2.2;
        this.activeFishMesh.rotation.y += dt * 5.0;
        animateFishModel(this.activeFishMesh, this.elapsed, 1.5);
      }
      if (t >= 1) {
        this.setState('RESULT');
        this.cb.onCatch?.({
          species: this.activeSpecies,
          weight: this.activeFishWeight,
          length: this.activeFishLength,
          world: this.currentWorldData,
        });
      }
    }

    // 5. Update FX & camera
    this.effects.update(dt);
    this._updateCamera(dt);

    // 6. Throttled HUD callback (~20fps for crisp meters without React/DOM thrashing)
    this._hudAccum += dt;
    if (this._hudAccum >= 0.05) {
      this._hudAccum = 0;
      this.cb.onHudUpdate?.({
        state: this.state,
        castPower: this.castPower,
        tension: this.tension,
        fishDist: this.fishDist,
        maxFishDist: this.maxFishDist,
        fishPhase: this.fishPhase,
        steerDir: this.steerDir,
        biteWindow: this.biteWindow,
        species: this.activeSpecies,
      });
    }

    this.renderer.render(this.scene, this.camera);
  }
}
