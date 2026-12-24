import * as THREE from 'three';

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.ripples = [];
    this.particles = [];
    this.sparkles = [];
  }

  spawnRipple(x, z, maxScale = 3.2, color = 0xe8fbff, duration = 1.4) {
    const geo = new THREE.RingGeometry(0.18, 0.28, 28);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(x, 0.06, z);
    this.scene.add(mesh);
    this.ripples.push({ mesh, age: 0, duration, maxScale });
  }

  spawnSplash(x, y, z, intensity = 1.0, color = 0xffffff) {
    const count = Math.floor(14 * intensity);
    const geo = new THREE.SphereGeometry(0.095, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.position.set(x, y + 0.08, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = (1.1 + Math.random() * 2.2) * intensity;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: (2.6 + Math.random() * 3.1) * intensity,
        vz: Math.sin(angle) * spd,
        age: 0,
        life: 0.55 + Math.random() * 0.42,
        gravity: 9.8,
        scale: (0.7 + Math.random() * 0.9) * Math.min(1.4, intensity),
      });
    }
    this.spawnRipple(x, z, 2.4 + intensity * 1.4, 0xffffff, 1.15);
  }

  spawnSparkles(x, y, z, count = 20) {
    const colors = [0xffd166, 0xfff3b0, 0x56cfe1, 0xff70a6, 0x80ed99];
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.0;
      this.scene.add(mesh);
      this.sparkles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 1.5 + Math.random() * 3.5,
        vz: Math.sin(angle) * spd,
        age: 0,
        life: 0.9 + Math.random() * 0.5,
      });
    }
  }

  update(dt) {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 0.6 + t * r.maxScale;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = (1 - t) * 0.72;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const remain = 1 - p.age / p.life;
        p.mesh.scale.setScalar(p.scale * remain);
        p.mesh.material.opacity = remain * 0.92;
      }
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.sparkles.splice(i, 1);
      } else {
        s.vy -= 3.2 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += dt * 4;
        s.mesh.rotation.y += dt * 5;
        const remain = 1 - s.age / s.life;
        s.mesh.scale.setScalar(remain * 1.15);
        s.mesh.material.opacity = remain;
      }
    }
  }

  clear() {
    [...this.ripples, ...this.particles, ...this.sparkles].forEach((item) => {
      this.scene.remove(item.mesh);
      if (item.mesh.material) item.mesh.material.dispose();
    });
    this.ripples = [];
    this.particles = [];
    this.sparkles = [];
  }
}
