import * as THREE from 'three';
import {
  createBambooClump,
  createCloud,
  createFishingBoat,
  createKampungHut,
  createLilyPad,
  createMangroveCluster,
  createPalmTree,
  createRock,
  createRoundTree,
  createWoodenJetty,
} from './models.js';

// Custom cartoon-stylized water shader with animated waves, sun sparkle, and Fresnel reflection
function createStylizedWater(world) {
  const geo = new THREE.PlaneGeometry(190, 190, 64, 64);
  geo.rotateX(-Math.PI * 0.5);

  const uniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color(world.waterShallow) },
    uDeep: { value: new THREE.Color(world.waterDeep) },
    uSky: { value: new THREE.Color(world.skyHorizon) },
    uSunDir: { value: new THREE.Vector3(...world.sunPos).normalize() },
    uWaveHeight: { value: world.waterWaveHeight },
    uSpeed: { value: world.waterSpeed },
    uCurrent: { value: world.currentStrength },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform float uSpeed;
      uniform float uCurrent;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 pos = position;
        float t = uTime * uSpeed;
        float flow = pos.x * 0.14 + t * (1.2 + uCurrent * 2.2);
        float w1 = sin(flow + sin(pos.z * 0.18 + t * 0.7)) * uWaveHeight;
        float w2 = cos(pos.z * 0.25 - t * 0.95 + pos.x * 0.08) * (uWaveHeight * 0.65);
        float w3 = sin((pos.x - pos.z) * 0.35 + t * 1.4) * (uWaveHeight * 0.3);
        pos.y += w1 + w2 + w3;
        vWave = (w1 + w2 + w3) / max(0.01, uWaveHeight * 2.0);
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSky;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        float dist = length(vWorldPos.xz - vec2(0.0, 4.0));
        float depthFactor = smoothstep(4.0, 34.0, dist);
        vec3 base = mix(uShallow, uDeep, depthFactor);

        // Animated caustic shimmer lines
        float c1 = sin(vWorldPos.x * 0.55 + uTime * 1.1) * cos(vWorldPos.z * 0.52 - uTime * 0.85);
        float c2 = sin((vWorldPos.x + vWorldPos.z) * 0.4 + uTime * 0.7);
        float foam = smoothstep(0.55, 0.92, c1 + c2 * 0.45 + vWave * 0.65);
        vec3 col = mix(base, vec3(0.92, 0.99, 1.0), foam * 0.24);

        // Fresnel sky reflection
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 normal = normalize(vec3(-vWave * 0.22, 1.0, vWave * 0.16));
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
        col = mix(col, uSky, fresnel * 0.46);

        // Crisp sun sparkle
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 80.0);
        col += vec3(1.0, 0.96, 0.82) * spec * 0.95;

        float alpha = mix(0.84, 0.96, depthFactor);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0;
  return { mesh, uniforms };
}

// Gradient cartoon sky dome
function createSkyDome(topHex, horizonHex) {
  const geo = new THREE.SphereGeometry(180, 24, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y * 1.35 + 0.06, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

// Build complete 3D environment for the selected world
export function buildWorldEnvironment(world) {
  const group = new THREE.Group();
  const animated = {
    waterUniforms: null,
    clouds: [],
    boat: null,
    waterfallStrips: [],
    mistParticles: [],
    fireflies: [],
    lilyPads: [],
    birds: [],
  };

  // Sky dome
  group.add(createSkyDome(world.skyTop, world.skyHorizon));

  // Stylized water plane
  const water = createStylizedWater(world);
  group.add(water.mesh);
  animated.waterUniforms = water.uniforms;

  // Underwater sandy/teal seabed so transparency looks rich
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(190, 190),
    new THREE.MeshStandardMaterial({ color: world.waterDeep, roughness: 1.0 })
  );
  bed.rotation.x = -Math.PI * 0.5;
  bed.position.y = -3.8;
  group.add(bed);

  // Drifting fluffy clouds
  for (let i = 0; i < 8; i++) {
    const cloud = createCloud(1.5 + (i % 3) * 0.55);
    const angle = (i / 8) * Math.PI * 2;
    const dist = 46 + (i % 2) * 18;
    cloud.position.set(Math.cos(angle) * dist, 18 + (i % 3) * 4.5, Math.sin(angle) * dist - 14);
    group.add(cloud);
    animated.clouds.push({ mesh: cloud, speed: 0.4 + (i % 3) * 0.25 });
  }

  // Soaring birds/seagulls
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  for (let b = 0; b < 4; b++) {
    const bird = new THREE.Group();
    const lw = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.04, 0.22), birdMat);
    lw.position.x = -0.32;
    const rw = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.04, 0.22), birdMat);
    rw.position.x = 0.32;
    bird.add(lw, rw);
    bird.position.set(-18 + b * 11, 13 + b * 1.5, -24 - b * 4);
    group.add(bird);
    animated.birds.push({ group: bird, lw, rw, phase: b * 1.4, baseZ: -24 - b * 4, radius: 14 + b * 3 });
  }

  // Common platform/fisher spot helper: fisher stands near (0, platformY, 0) facing +Z (out over water)!
  let fisherPos = new THREE.Vector3(0, 1.34, 1.4);

  if (world.id === 'tasik_kampung') {
    // Cozy wooden jetty leading from grassy kampung bank into calm lake
    const jetty = createWoodenJetty();
    jetty.position.set(0, 0, -0.5);
    group.add(jetty);

    // Grassy bank behind fisher
    const bank = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 34, 3.2, 22),
      new THREE.MeshStandardMaterial({ color: 0x67b84f, roughness: 0.9 })
    );
    bank.position.set(0, -0.35, -30);
    bank.receiveShadow = true;
    group.add(bank);

    // Distant rolling hills across the lake (+Z vista facing fisher!) & behind bank
    [
      [-36, -0.6, 56, 22, 13], [0, -0.8, 66, 30, 17], [38, -0.5, 58, 24, 15],
      [-52, -1.0, 28, 19, 10], [50, -1.0, 26, 21, 11],
      [-34, -0.8, -58, 22, 12], [28, -0.5, -62, 26, 15], [4, -1.2, -74, 32, 18],
    ].forEach(([x, y, z, r, h]) => {
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 14),
        new THREE.MeshStandardMaterial({ color: z > 40 ? 0x4ba352 : 0x5ab04a, roughness: 0.92 })
      );
      hill.position.set(x, y + h * 0.35, z);
      group.add(hill);
    });

    // Small sunny palm island straight across Tasik Kampung (+Z)
    const farIsland = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 11.5, 2.2, 16),
      new THREE.MeshStandardMaterial({ color: 0xf4d58d, roughness: 0.9 })
    );
    farIsland.position.set(-13, -0.25, 34);
    group.add(farIsland);
    const farCap = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 8.2, 0.9, 16),
      new THREE.MeshStandardMaterial({ color: 0x67b84f, roughness: 0.9 })
    );
    farCap.position.set(-13, 0.9, 34);
    group.add(farCap);
    const islPalm1 = createPalmTree(1.25);
    islPalm1.position.set(-15, 1.1, 33);
    group.add(islPalm1);
    const islTree = createRoundTree(1.15, 0x3ea832);
    islTree.position.set(-10.5, 1.2, 35.5);
    group.add(islTree);

    // Opposite shore rock & palm accent on the right (+X is left, -X is right)
    const rightIsland = new THREE.Mesh(
      new THREE.CylinderGeometry(7.0, 9.5, 2.0, 14),
      new THREE.MeshStandardMaterial({ color: 0x62b54d, roughness: 0.9 })
    );
    rightIsland.position.set(17, -0.2, 32);
    group.add(rightIsland);
    const rPalm = createPalmTree(1.3);
    rPalm.position.set(16.5, 0.7, 32);
    group.add(rPalm);
    const rRock = createRock(1.4, 0x7c868e);
    rRock.position.set(12.2, 0.15, 28.5);
    group.add(rRock);

    // Kampung stilt hut!
    const hut = createKampungHut();
    hut.position.set(-7.5, 0.2, -13.5);
    hut.rotation.y = 0.35;
    group.add(hut);

    // Palm & leafy trees
    [[-13, 0.6, -10, 1.1], [10.5, 0.6, -11, 1.25], [16, 0.7, -14, 1.0], [-18, 0.7, -16, 1.3]].forEach(([x, y, z, s]) => {
      const palm = createPalmTree(s);
      palm.position.set(x, y, z);
      palm.rotation.y = Math.random() * Math.PI * 2;
      group.add(palm);
    });
    [[6.5, 0.8, -14.5, 1.05], [-3.8, 0.8, -16.5, 0.95]].forEach(([x, y, z, s]) => {
      const t = createRoundTree(s, 0x3ea832);
      t.position.set(x, y, z);
      group.add(t);
    });

    // Lily pads & pink lotus flowers
    [[-4.2, 8.2, true], [-5.4, 9.5, false], [4.6, 10.5, true], [6.2, 8.0, false], [-7.5, 15.0, true], [8.5, 16.5, true], [1.5, 22, false]].forEach(([x, z, lotus]) => {
      const pad = createLilyPad(lotus, 0.9 + Math.random() * 0.5);
      pad.position.set(x, 0.02, z);
      group.add(pad);
      animated.lilyPads.push({ mesh: pad, phase: Math.random() * Math.PI * 2 });
    });

    fisherPos.set(0, 1.34, 1.4);
  } else if (world.id === 'sungai_tropika') {
    // Wooden pier jutting into rushing jungle river
    const jetty = createWoodenJetty();
    jetty.position.set(0, 0, -0.5);
    group.add(jetty);

    // Opposite lush river bank & behind bank
    const nearBank = new THREE.Mesh(
      new THREE.BoxGeometry(110, 3.0, 26),
      new THREE.MeshStandardMaterial({ color: 0x4ca13d, roughness: 0.9 })
    );
    nearBank.position.set(0, -0.2, -18);
    group.add(nearBank);

    const farBank = new THREE.Mesh(
      new THREE.BoxGeometry(120, 3.4, 28),
      new THREE.MeshStandardMaterial({ color: 0x3e8e38, roughness: 0.92 })
    );
    farBank.position.set(0, 0.1, 46);
    group.add(farBank);

    // River mossy boulders
    [[-8.5, 0.2, 12, 1.8], [9.2, 0.3, 18, 2.2], [-14, 0.4, 26, 2.5], [16, 0.2, 9, 1.5], [-4.5, 0.1, 31, 1.9], [7, 0.15, 32, 1.6]].forEach(([x, y, z, s]) => {
      const r = createRock(s, 0x6f7f73);
      r.position.set(x, y, z);
      group.add(r);
    });

    // Bamboo clumps & tropical trees along both banks
    for (let i = -4; i <= 4; i++) {
      if (Math.abs(i) > 0) {
        const b1 = createBambooClump(1.0 + (i % 2) * 0.25);
        b1.position.set(i * 6.5, 1.0, -7.5 - Math.abs(i) * 0.7);
        group.add(b1);
      }
      const b2 = createRoundTree(1.1 + (Math.abs(i) % 3) * 0.28, i % 2 === 0 ? 0x2d943c : 0x4db346);
      b2.position.set(i * 7.8, 1.2, 35.5 + (i % 2) * 3);
      group.add(b2);
    }

    // Floating lily pads on edges
    [[-6.5, 6.2, false], [5.8, 7.5, true]].forEach(([x, z, lotus]) => {
      const pad = createLilyPad(lotus, 1.0);
      pad.position.set(x, 0.02, z);
      group.add(pad);
      animated.lilyPads.push({ mesh: pad, phase: x });
    });

    fisherPos.set(0, 1.34, 1.4);
  } else if (world.id === 'tasik_air_terjun') {
    const jetty = createWoodenJetty();
    jetty.position.set(0, 0, -0.5);
    group.add(jetty);

    // Near rocky ledge
    const bank = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 28, 3.0, 16),
      new THREE.MeshStandardMaterial({ color: 0x4d9d52, roughness: 0.9 })
    );
    bank.position.set(0, -0.25, -24);
    group.add(bank);

    // Towering dramatic waterfall cliff straight ahead!
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x62707a, roughness: 0.92, flatShading: true });
    [[-16, 12, 42, 14, 26], [0, 14, 44, 16, 30], [18, 11, 41, 13, 24], [-28, 7, 30, 11, 16], [28, 7, 29, 12, 16]].forEach(([x, y, z, r, h]) => {
      const rockCol = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h, 9), cliffMat);
      rockCol.position.set(x, y * 0.75, z);
      rockCol.castShadow = true;
      group.add(rockCol);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.74, r * 0.78, 1.4, 9),
        new THREE.MeshStandardMaterial({ color: 0x3ea84b, roughness: 0.9 })
      );
      cap.position.set(x, y * 0.75 + h * 0.5, z);
      group.add(cap);
    });

    // Animated cascading waterfall ribbons!
    for (let s = 0; s < 3; s++) {
      const wfMat = new THREE.MeshBasicMaterial({
        color: s === 1 ? 0xe0f7ff : 0x7dd3fc,
        transparent: true,
        opacity: s === 1 ? 0.88 : 0.72,
        side: THREE.DoubleSide,
      });
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(5.6 + s * 1.4, 27), wfMat);
      wf.position.set(0, 12.2, 32.2 - s * 0.25);
      wf.rotation.y = Math.PI;
      group.add(wf);
      animated.waterfallStrips.push({ mesh: wf, phase: s * 0.9 });
    }

    // Mist spray cloud at base of waterfall
    const mistMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42 });
    for (let m = 0; m < 10; m++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (m % 3) * 0.7, 10, 8), mistMat);
      puff.position.set((m - 4.5) * 1.6, 0.9 + (m % 2) * 1.2, 30.2 + (m % 3) * 0.8);
      group.add(puff);
      animated.mistParticles.push({ mesh: puff, baseY: puff.position.y, phase: m * 0.7 });
    }

    // Rocks & lush trees
    [[-9, 0.3, 14, 1.9], [10, 0.2, 16, 2.0], [-14, 0.2, 22, 2.4]].forEach(([x, y, z, sc]) => {
      const r = createRock(sc, 0x5f6e78);
      r.position.set(x, y, z);
      group.add(r);
    });
    [[-10, 0.6, -12, 1.25], [11, 0.6, -13, 1.3], [0, 21, 41, 1.4]].forEach(([x, y, z, sc]) => {
      const t = createRoundTree(sc, 0x2ea043);
      t.position.set(x, y, z);
      group.add(t);
    });

    fisherPos.set(0, 1.34, 1.4);
  } else if (world.id === 'hutan_bakau') {
    // Narrow rustic boardwalk through emerald mangrove tunnel
    const jetty = createWoodenJetty();
    jetty.position.set(0, 0, -0.5);
    group.add(jetty);

    // Arched mangrove clusters framing left & right channels!
    const mangroveSpots = [
      [-8.5, 0, 5, 1.2], [8.8, 0, 6, 1.15],
      [-11.2, 0, 14, 1.45], [11.0, 0, 15, 1.38],
      [-9.5, 0, 24, 1.35], [10.4, 0, 25, 1.42],
      [-13.0, 0, 34, 1.6], [12.5, 0, 35, 1.55],
      [-6.5, 0, -8, 1.2], [7.2, 0, -8.5, 1.25],
      [0, 0, 44, 1.8], [-7, 0, 46, 1.7], [8, 0, 45, 1.65],
    ];
    mangroveSpots.forEach(([x, y, z, sc]) => {
      const mg = createMangroveCluster(sc);
      mg.position.set(x, y, z);
      mg.rotation.y = Math.random() * Math.PI * 2;
      group.add(mg);
    });

    // Magical glowing fireflies!
    const ffGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const ffMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
    for (let i = 0; i < 16; i++) {
      const ff = new THREE.Mesh(ffGeo, ffMat);
      ff.position.set((Math.random() - 0.5) * 18, 1.5 + Math.random() * 4.2, 4 + Math.random() * 24);
      group.add(ff);
      animated.fireflies.push({ mesh: ff, basePos: ff.position.clone(), phase: Math.random() * Math.PI * 2 });
    }

    fisherPos.set(0, 1.34, 1.4);
  } else if (world.id === 'lautan_biru') {
    // Open sparkling ocean! Player fishes from a bobbing wooden boat!
    const boat = createFishingBoat();
    boat.position.set(0, 0.05, 0);
    group.add(boat);
    animated.boat = boat;

    // Distant tropical island with lighthouse!
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 18, 3.6, 18),
      new THREE.MeshStandardMaterial({ color: 0xf4d35e, roughness: 0.9 })
    );
    island.position.set(22, -0.4, 54);
    group.add(island);
    const palm1 = createPalmTree(1.4);
    palm1.position.set(18, 1.0, 52);
    group.add(palm1);
    const palm2 = createPalmTree(1.2);
    palm2.position.set(27, 1.0, 55);
    group.add(palm2);

    // Cute red & white striped lighthouse
    const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 5.2, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    lhBase.position.set(22.5, 3.8, 54);
    const lhStripe = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 1.8, 12), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.5 }));
    lhStripe.position.set(22.5, 3.6, 54);
    const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.0, 12), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 }));
    lhRoof.position.set(22.5, 7.6, 54);
    const lhLight = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe66d }));
    lhLight.position.set(22.5, 6.45, 54);
    group.add(lhBase, lhStripe, lhRoof, lhLight);

    // Second distant coral atoll
    const atoll = new THREE.Mesh(
      new THREE.CylinderGeometry(10, 14, 2.8, 14),
      new THREE.MeshStandardMaterial({ color: 0xf4d35e, roughness: 0.9 })
    );
    atoll.position.set(-28, -0.5, 58);
    group.add(atoll);
    const palm3 = createPalmTree(1.3);
    palm3.position.set(-28, 0.8, 58);
    group.add(palm3);

    // Colorful coral outcrops poking near surface
    const coralColors = [0xff6b6b, 0xff9f1c, 0x70d6ff, 0xff70a6];
    [[-12, 18], [14, 22], [-18, 30], [10, 34]].forEach(([x, z], idx) => {
      const c = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.2, 0),
        new THREE.MeshStandardMaterial({ color: coralColors[idx % coralColors.length], roughness: 0.6 })
      );
      c.position.set(x, -0.35, z);
      group.add(c);
    });

    fisherPos.set(0, 1.15, 2.0);
  }

  return { group, animated, fisherPos };
}
