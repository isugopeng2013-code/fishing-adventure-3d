import * as THREE from 'three';
import { createFishModel, animateFishModel } from './models.js';

// Shared offscreen/live 3D rotating fish viewer for Catch Modal & Encyclopedia
export class FishPreviewRenderer {
  constructor() {
    this.canvas = null;
    this.renderer = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1.4, 0.1, 30);
    this.camera.position.set(0.35, 0.45, 3.2);
    this.camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x4ca1af, 1.2);
    const key = new THREE.DirectionalLight(0xfff7dc, 1.5);
    key.position.set(4, 5, 4);
    const rim = new THREE.DirectionalLight(0x70d6ff, 0.9);
    rim.position.set(-4, -2, -3);
    this.scene.add(hemi, key, rim);

    this.currentFish = null;
    this.rafId = null;
    this.clock = new THREE.Clock();
  }

  mount(canvas, species, isUnlocked = true) {
    if (!canvas) return;
    if (this.canvas !== canvas || !this.renderer) {
      if (this.renderer) {
        this.renderer.dispose();
      }
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }

    const rect = canvas.getBoundingClientRect();
    const w = Math.max(160, Math.round(rect.width || canvas.width || 280));
    const h = Math.max(110, Math.round(rect.height || canvas.height || 200));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.currentFish) {
      this.scene.remove(this.currentFish);
      this.currentFish = null;
    }

    const fish = createFishModel(species);
    // Normalize preview size nicely inside viewer
    const box = new THREE.Box3().setFromObject(fish);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.1);
    fish.scale.multiplyScalar(1.85 / maxDim);

    if (!isUnlocked) {
      fish.traverse((child) => {
        if (child.isMesh) {
          child.material = new THREE.MeshStandardMaterial({
            color: 0x1b3042,
            roughness: 0.9,
            metalness: 0.1,
          });
        }
      });
    }

    this.currentFish = fish;
    this.scene.add(fish);
    this.startLoop();
  }

  startLoop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    const tick = () => {
      if (!this.renderer || !this.currentFish) return;
      const t = this.clock.getElapsedTime();
      this.currentFish.rotation.y = Math.sin(t * 0.8) * 0.55 - 0.3;
      this.currentFish.position.y = Math.sin(t * 1.9) * 0.06;
      animateFishModel(this.currentFish, t, 0.7);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    tick();
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
