import * as THREE from 'three';

function hexToCss(num) {
  return '#' + num.toString(16).padStart(6, '0');
}

// Generate rich cartoon-styled procedural skin texture for each fish
function createFishTexture(species) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const bodyCol = hexToCss(species.colors.body);
  const bellyCol = hexToCss(species.colors.belly);
  const stripeCol = hexToCss(species.colors.stripe);

  // Vertical gradient (back -> belly)
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  if (species.bodyType === 'rainbow') {
    grad.addColorStop(0, '#ff4d94');
    grad.addColorStop(0.25, '#ffb703');
    grad.addColorStop(0.5, '#4ade80');
    grad.addColorStop(0.75, '#38bdf8');
    grad.addColorStop(1, '#a78bfa');
  } else {
    grad.addColorStop(0, bodyCol);
    grad.addColorStop(0.55, bodyCol);
    grad.addColorStop(0.82, bellyCol);
    grad.addColorStop(1, bellyCol);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle cartoon scale arcs
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.6;
  for (let y = 18; y < 104; y += 14) {
    const offset = (y % 28 === 0) ? 0 : 10;
    for (let x = -10 + offset; x < 266; x += 20) {
      ctx.beginPath();
      ctx.arc(x, y, 10, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
    }
  }

  // Pattern variations per species body type
  ctx.fillStyle = stripeCol;
  if (species.bodyType === 'clown' || species.bodyType === 'angel' || species.bodyType === 'lion') {
    ctx.globalAlpha = species.bodyType === 'clown' ? 0.95 : 0.78;
    const bands = species.bodyType === 'clown' ? [55, 125, 195] : [45, 92, 138, 184, 222];
    const width = species.bodyType === 'clown' ? 22 : 13;
    bands.forEach((bx) => {
      ctx.beginPath();
      ctx.roundRect(bx, 0, width, 128, 8);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  } else if (species.bodyType === 'butterfly') {
    ctx.globalAlpha = 0.85;
    ctx.fillRect(42, 0, 18, 128);
    // False eye spot near tail
    ctx.beginPath();
    ctx.arc(204, 40, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(204, 40, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#111111';
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (species.bodyType === 'predator' || species.bodyType === 'dragon') {
    ctx.globalAlpha = 0.48;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(38 + i * 28, 28 + (i % 2) * 14, 10, 26, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (species.bodyType === 'legend_koi') {
    ctx.globalAlpha = 0.75;
    const spots = [[68, 36, 26, 18], [132, 52, 30, 22], [186, 30, 18, 14], [100, 22, 16, 12]];
    spots.forEach(([x, y, rx, ry]) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  } else if (species.bodyType === 'slim') {
    ctx.globalAlpha = 0.65;
    ctx.fillRect(0, 56, 256, 11);
    ctx.globalAlpha = 1;
  } else if (species.bodyType !== 'rainbow' && species.bodyType !== 'crystal') {
    ctx.globalAlpha = 0.28;
    for (let bx = 55; bx < 220; bx += 36) {
      ctx.fillRect(bx, 6, 14, 72);
    }
    ctx.globalAlpha = 1;
  }

  // Cute gill arc
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(62, 64, 24, -Math.PI * 0.38, Math.PI * 0.38);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFishModel(species) {
  const root = new THREE.Group();
  root.userData.speciesId = species.id;

  const isFantasy = Boolean(species.isFantasy);
  const bodyProfile = {
    oval: { sx: 1.35, sy: 0.72, sz: 0.42 },
    tall: { sx: 1.15, sy: 0.92, sz: 0.34 },
    compact: { sx: 1.05, sy: 0.74, sz: 0.44 },
    catfish: { sx: 1.65, sy: 0.56, sz: 0.48 },
    gourami: { sx: 1.2, sy: 0.85, sz: 0.32 },
    slim: { sx: 1.55, sy: 0.5, sz: 0.32 },
    predator: { sx: 1.85, sy: 0.54, sz: 0.42 },
    clown: { sx: 1.05, sy: 0.72, sz: 0.38 },
    butterfly: { sx: 0.98, sy: 1.02, sz: 0.28 },
    angel: { sx: 0.95, sy: 1.22, sz: 0.24 },
    lion: { sx: 1.15, sy: 0.82, sz: 0.4 },
    legend_koi: { sx: 1.55, sy: 0.68, sz: 0.46 },
    crystal: { sx: 1.35, sy: 0.78, sz: 0.38 },
    dragon: { sx: 2.05, sy: 0.58, sz: 0.44 },
    rainbow: { sx: 1.25, sy: 0.84, sz: 0.36 },
  }[species.bodyType] || { sx: 1.3, sy: 0.7, sz: 0.4 };

  const skinTex = createFishTexture(species);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    roughness: species.bodyType === 'crystal' ? 0.14 : isFantasy ? 0.24 : 0.36,
    metalness: species.bodyType === 'crystal' ? 0.45 : isFantasy ? 0.35 : 0.14,
    emissive: species.emissive ? new THREE.Color(species.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: species.emissive ? 0.45 : 0,
    transparent: species.bodyType === 'crystal',
    opacity: species.bodyType === 'crystal' ? 0.88 : 1.0,
  });

  const finMat = new THREE.MeshStandardMaterial({
    color: species.colors.fin,
    roughness: 0.35,
    metalness: isFantasy ? 0.25 : 0.08,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isFantasy ? 0.92 : 0.88,
    emissive: species.emissive ? new THREE.Color(species.colors.fin) : new THREE.Color(0x000000),
    emissiveIntensity: isFantasy ? 0.25 : 0,
  });

  // Main body facing +X (nose at +X, tail at -X)
  const bodyGeo = new THREE.SphereGeometry(0.55, 22, 16);
  bodyGeo.scale(bodyProfile.sx, bodyProfile.sy, bodyProfile.sz);
  // Subtle sleek taper toward tail
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    if (x < 0) {
      const t = Math.min(1, Math.abs(x) / (0.55 * bodyProfile.sx));
      pos.setY(i, pos.getY(i) * (1 - t * 0.48));
      pos.setZ(i, pos.getZ(i) * (1 - t * 0.52));
    }
  }
  bodyGeo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  root.add(bodyMesh);

  // Cute lips / snout
  const snoutGeo = new THREE.SphereGeometry(0.14, 12, 10);
  snoutGeo.scale(0.9, 0.72, 0.85);
  const snout = new THREE.Mesh(
    snoutGeo,
    new THREE.MeshStandardMaterial({ color: species.colors.belly, roughness: 0.4 })
  );
  snout.position.set(0.55 * bodyProfile.sx * 0.94, -0.04, 0);
  root.add(snout);

  // Eyes (both sides) with white ring + bright catchlight
  const eyeScale = species.scale > 1.3 ? 1.15 : 1.0;
  [-1, 1].forEach((side) => {
    const eyeGroup = new THREE.Group();
    const white = new THREE.Mesh(
      new THREE.SphereGeometry(0.082 * eyeScale, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
    );
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.052 * eyeScale, 10, 8),
      new THREE.MeshStandardMaterial({ color: species.colors.eye, roughness: 0.1 })
    );
    pupil.position.set(0.025, 0, side * 0.042);
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.018 * eyeScale, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    glint.position.set(0.045, 0.025, side * 0.072);
    eyeGroup.add(white, pupil, glint);
    eyeGroup.position.set(
      0.55 * bodyProfile.sx * 0.56,
      0.55 * bodyProfile.sy * 0.24,
      side * 0.55 * bodyProfile.sz * 0.68
    );
    root.add(eyeGroup);
  });

  // Tail pivot (animated!)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.55 * bodyProfile.sx * 0.9, 0, 0);
  const tailShape = new THREE.Shape();
  if (species.bodyType === 'angel' || species.bodyType === 'legend_koi' || species.bodyType === 'dragon') {
    tailShape.moveTo(0, 0.08);
    tailShape.quadraticCurveTo(-0.32, 0.44, -0.68, 0.52);
    tailShape.quadraticCurveTo(-0.42, 0, -0.68, -0.52);
    tailShape.quadraticCurveTo(-0.32, -0.44, 0, -0.08);
  } else {
    tailShape.moveTo(0, 0.08);
    tailShape.lineTo(-0.48, 0.36);
    tailShape.quadraticCurveTo(-0.28, 0, -0.48, -0.36);
    tailShape.lineTo(0, -0.08);
  }
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01 });
  tailGeo.translate(0, 0, -0.015);
  const tailMesh = new THREE.Mesh(tailGeo, finMat);
  tailPivot.add(tailMesh);
  root.add(tailPivot);

  // Dorsal fin
  const dorsalShape = new THREE.Shape();
  if (species.bodyType === 'angel') {
    dorsalShape.moveTo(0.24, 0);
    dorsalShape.quadraticCurveTo(-0.08, 0.68, -0.52, 0.78);
    dorsalShape.lineTo(-0.38, 0);
  } else if (species.bodyType === 'lion') {
    dorsalShape.moveTo(0.32, 0);
    for (let s = 0; s < 6; s++) {
      const sx = 0.25 - s * 0.12;
      dorsalShape.lineTo(sx - 0.04, 0.48 - (s % 2) * 0.08);
      dorsalShape.lineTo(sx - 0.1, 0.08);
    }
    dorsalShape.lineTo(-0.44, 0);
  } else if (species.bodyType === 'dragon') {
    dorsalShape.moveTo(0.55, 0);
    for (let s = 0; s < 7; s++) {
      const sx = 0.48 - s * 0.18;
      dorsalShape.lineTo(sx - 0.06, 0.34);
      dorsalShape.lineTo(sx - 0.16, 0.04);
    }
  } else {
    dorsalShape.moveTo(0.28, 0);
    dorsalShape.quadraticCurveTo(-0.05, 0.36, -0.36, 0.28);
    dorsalShape.lineTo(-0.32, 0);
  }
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.024, bevelEnabled: false });
  dorsalGeo.translate(0, 0, -0.012);
  const dorsal = new THREE.Mesh(dorsalGeo, finMat);
  dorsal.position.set(0, 0.55 * bodyProfile.sy * 0.72, 0);
  root.add(dorsal);

  // Ventral / anal fin
  const analGeo = new THREE.ShapeGeometry(new THREE.Shape()
    .moveTo(0.15, 0)
    .quadraticCurveTo(-0.08, -0.26, -0.28, -0.18)
    .lineTo(-0.22, 0)
    .closePath());
  const anal = new THREE.Mesh(analGeo, finMat);
  anal.position.set(-0.08, -0.55 * bodyProfile.sy * 0.76, 0);
  root.add(anal);

  // Pectoral fins (animated!)
  const pecFins = [];
  [-1, 1].forEach((side) => {
    const pPivot = new THREE.Group();
    const pShape = new THREE.Shape();
    pShape.moveTo(0, 0);
    pShape.quadraticCurveTo(-0.22, 0.14, -0.34, -0.06);
    pShape.quadraticCurveTo(-0.18, -0.16, 0, -0.06);
    const pMesh = new THREE.Mesh(new THREE.ShapeGeometry(pShape), finMat);
    pMesh.rotation.y = side * 0.35;
    pPivot.add(pMesh);
    pPivot.position.set(
      0.55 * bodyProfile.sx * 0.28,
      -0.08,
      side * 0.55 * bodyProfile.sz * 0.85
    );
    root.add(pPivot);
    pecFins.push({ pivot: pPivot, side });
  });

  // Whiskers for catfish, legend koi, dragon
  if (species.bodyType === 'catfish' || species.bodyType === 'legend_koi' || species.bodyType === 'dragon') {
    const wMat = new THREE.MeshStandardMaterial({
      color: species.bodyType === 'dragon' ? 0xffd166 : species.colors.stripe,
      roughness: 0.4,
    });
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.55 * bodyProfile.sx * 0.86, -0.06, side * 0.1),
        new THREE.Vector3(0.55 * bodyProfile.sx * 1.05, -0.12, side * 0.28),
        new THREE.Vector3(0.55 * bodyProfile.sx * 0.82, -0.22, side * 0.44),
      ]);
      const whisker = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.018, 6, false), wMat);
      root.add(whisker);
    });
  }

  // Dragon horns / Crystal crown for legendaries
  if (species.bodyType === 'dragon') {
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.5, roughness: 0.25 });
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.32, 8), hornMat);
      horn.position.set(0.55 * bodyProfile.sx * 0.45, 0.55 * bodyProfile.sy * 0.88, side * 0.14);
      horn.rotation.z = 0.85;
      horn.rotation.x = side * 0.22;
      root.add(horn);
    });
  } else if (species.bodyType === 'crystal') {
    const gemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 0.7, roughness: 0.1, metalness: 0.6 });
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), gemMat);
    crest.position.set(0.18, 0.55 * bodyProfile.sy * 1.05, 0);
    root.add(crest);
  }

  const s = species.scale || 1.0;
  root.scale.setScalar(s);

  root.userData.tailPivot = tailPivot;
  root.userData.pecFins = pecFins;
  root.userData.bodyMesh = bodyMesh;
  root.userData.baseScale = s;
  return root;
}

export function animateFishModel(fish, time, effort = 1.0) {
  const speed = 5.5 + effort * 7.5;
  const amp = 0.24 + Math.min(0.45, effort * 0.22);
  if (fish.userData.tailPivot) {
    fish.userData.tailPivot.rotation.y = Math.sin(time * speed) * amp;
  }
  if (fish.userData.pecFins) {
    fish.userData.pecFins.forEach(({ pivot, side }) => {
      pivot.rotation.y = side * (0.28 + Math.sin(time * speed * 0.7) * 0.22);
    });
  }
  if (fish.userData.bodyMesh) {
    fish.userData.bodyMesh.rotation.y = Math.sin(time * speed - 0.8) * (amp * 0.22);
  }
}

// === ARTICULATED CARTOON KID FISHER ===
export function createKidFisher() {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c49c, roughness: 0.6 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xff7b2f, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.65 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1e6091, roughness: 0.6 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.7 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xf7d070, roughness: 0.7 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x00a8e8, roughness: 0.5 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.8 });

  // Legs
  [-0.17, 0.17].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 10), shortsMat);
    leg.position.set(x, 0.56, 0);
    leg.castShadow = true;
    root.add(leg);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 6, 8), skinMat);
    calf.position.set(x, 0.28, 0);
    root.add(calf);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.32), bootMat);
    boot.position.set(x, 0.08, 0.05);
    boot.castShadow = true;
    root.add(boot);
  });

  // Torso group (pivots for casting/leaning back during fight!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, 0);
  root.add(torsoPivot);

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.42, 8, 14), shirtMat);
  belly.position.set(0, 0.34, 0);
  belly.castShadow = true;
  torsoPivot.add(belly);

  // Cute adventurer vest overlay
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.325, 0.52, 14, 1, false, Math.PI * 0.16, Math.PI * 1.68), vestMat);
  vest.position.set(0, 0.33, 0);
  vest.rotation.y = Math.PI * 0.5;
  vest.castShadow = true;
  torsoPivot.add(vest);

  // Small backpack
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.44, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.6 })
  );
  pack.position.set(0, 0.36, -0.32);
  pack.castShadow = true;
  torsoPivot.add(pack);
  const bedroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.46, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.7 })
  );
  bedroll.rotation.z = Math.PI * 0.5;
  bedroll.position.set(0, 0.62, -0.32);
  torsoPivot.add(bedroll);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, 0);
  torsoPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 16), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.322, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.04, -0.02);
  headGroup.add(hair);

  // Eyes + rosy cheeks + cheerful smile
  [-0.11, 0.11].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.1 }));
    eye.position.set(ex, 0.02, 0.28);
    headGroup.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(ex + 0.014, 0.036, 0.315);
    headGroup.add(glint);
    const cheek = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 12),
      new THREE.MeshBasicMaterial({ color: 0xff8a80, transparent: true, opacity: 0.6 })
    );
    cheek.position.set(ex * 1.48, -0.06, 0.268);
    cheek.rotation.y = ex * 1.2;
    headGroup.add(cheek);
  });

  // Smile arc
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.075, -0.085, 0.28),
    new THREE.Vector3(0, -0.14, 0.3),
    new THREE.Vector3(0.075, -0.085, 0.28)
  );
  const smile = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 10, 0.014, 6, false),
    new THREE.MeshBasicMaterial({ color: 0x7c2d12 })
  );
  headGroup.add(smile);

  // Sun / straw fisher hat
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.055, 22), hatMat);
  brim.position.set(0, 0.22, 0);
  brim.castShadow = true;
  headGroup.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 18), hatMat);
  crown.position.set(0, 0.35, 0);
  crown.castShadow = true;
  headGroup.add(crown);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.34, 0.07, 18), bandMat);
  hatBand.position.set(0, 0.275, 0);
  headGroup.add(hatBand);

  // Right arm (holds the rod!)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.32, 0.56, 0.08);
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 6, 8), shirtMat);
  rArm.position.set(0, -0.14, 0.14);
  rArm.rotation.x = Math.PI * 0.35;
  rArm.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
  rHand.position.set(0, -0.22, 0.32);
  rightArmPivot.add(rArm, rHand);
  torsoPivot.add(rightArmPivot);

  // Left arm (cranks the reel!)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.32, 0.56, 0.08);
  const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 6, 8), shirtMat);
  lArm.position.set(0.06, -0.16, 0.16);
  lArm.rotation.x = Math.PI * 0.38;
  lArm.rotation.z = -0.25;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
  lHand.position.set(0.12, -0.24, 0.34);
  leftArmPivot.add(lArm, lHand);
  torsoPivot.add(leftArmPivot);

  // Rod attachment point right in front of hands
  const rodMount = new THREE.Group();
  rodMount.position.set(0.18, 0.34, 0.42);
  torsoPivot.add(rodMount);

  root.userData = {
    torsoPivot,
    headGroup,
    rightArmPivot,
    leftArmPivot,
    rodMount,
  };
  return root;
}

// === DYNAMIC BENDING FISHING ROD ===
export function createFishingRod(rodData) {
  const root = new THREE.Group();

  // Handle cork grip
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.056, 0.68, 12),
    new THREE.MeshStandardMaterial({ color: rodData.accentColor, roughness: 0.65 })
  );
  handle.position.set(0, 0.2, 0);
  handle.rotation.x = Math.PI * 0.36;
  root.add(handle);

  // Reel drum + spinning crank
  const reelGroup = new THREE.Group();
  reelGroup.position.set(0, 0.26, 0.24);
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.09, 14),
    new THREE.MeshStandardMaterial({ color: rodData.reelColor, metalness: 0.65, roughness: 0.25 })
  );
  drum.rotation.z = Math.PI * 0.5;
  const crankPivot = new THREE.Group();
  crankPivot.position.set(-0.08, 0, 0);
  const crankArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.14, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.5 })
  );
  crankArm.position.set(0, 0.05, 0);
  const knob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.06, 8),
    new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.4 })
  );
  knob.rotation.z = Math.PI * 0.5;
  knob.position.set(-0.03, 0.11, 0);
  crankPivot.add(crankArm, knob);
  reelGroup.add(drum, crankPivot);
  root.add(reelGroup);

  // Flexible shaft mesh updated every frame!
  const shaftMat = new THREE.MeshStandardMaterial({
    color: rodData.color,
    roughness: rodData.glow ? 0.2 : 0.38,
    metalness: rodData.glow ? 0.65 : 0.3,
    emissive: rodData.glow ? new THREE.Color(0xff9f1c) : new THREE.Color(0x000000),
    emissiveIntensity: rodData.glow ? 0.35 : 0,
  });

  const initialCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.34, 0.36),
    new THREE.Vector3(0, 2.0, 2.0),
    new THREE.Vector3(0, 2.6, 3.8)
  );
  const shaftGeo = new THREE.TubeGeometry(initialCurve, 18, 0.032, 8, false);
  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.castShadow = true;
  root.add(shaftMesh);

  // Glowing tip bead
  const tipBead = new THREE.Mesh(
    new THREE.SphereGeometry(rodData.glow ? 0.055 : 0.036, 8, 8),
    new THREE.MeshBasicMaterial({ color: rodData.glow ? 0xfff3b0 : 0xff5252 })
  );
  root.add(tipBead);

  const tipLocal = new THREE.Vector3(0, 2.6, 3.8);

  root.userData = {
    handle,
    shaftMesh,
    shaftMat,
    tipBead,
    crankPivot,
    tipLocal,
    rodData,
    updateBend(bendDown = 0, bendSide = 0, castBack = 0) {
      // base anchored near hands
      const p0 = new THREE.Vector3(0, 0.32, 0.34);
      const midZ = 1.9 - castBack * 1.4;
      const midY = 2.05 + castBack * 0.9 - bendDown * 0.45;
      const endZ = 3.7 - castBack * 3.1 - bendDown * 0.35;
      const endY = 2.7 + castBack * 1.5 - bendDown * 1.65;
      const p1 = new THREE.Vector3(bendSide * 0.42, midY, midZ);
      const p2 = new THREE.Vector3(bendSide * 1.25, endY, endZ);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const newGeo = new THREE.TubeGeometry(curve, 16, 0.028, 7, false);
      shaftMesh.geometry.dispose();
      shaftMesh.geometry = newGeo;
      tipLocal.copy(p2);
      tipBead.position.copy(p2);
    },
    applyRodData(newRodData) {
      shaftMat.color.setHex(newRodData.color);
      shaftMat.emissive.setHex(newRodData.glow ? 0xff9f1c : 0x000000);
      shaftMat.emissiveIntensity = newRodData.glow ? 0.35 : 0;
      shaftMat.metalness = newRodData.glow ? 0.65 : 0.3;
      handle.material.color.setHex(newRodData.accentColor);
      drum.material.color.setHex(newRodData.reelColor);
      tipBead.material.color.setHex(newRodData.glow ? 0xfff3b0 : 0xff5252);
    },
  };
  root.userData.updateBend(0, 0, 0);
  return root;
}

// === BOBBER ===
export function createBobber() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xff3b30, roughness: 0.25, emissive: 0x660000, emissiveIntensity: 0.2 })
  );
  const bottom = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
  );
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.34, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 0.35 })
  );
  pin.position.set(0, 0.22, 0);
  g.add(top, bottom, pin);
  return g;
}

// === ENVIRONMENT PROPS ===
export function createPalmTree(scale = 1) {
  const g = new THREE.Group();
  const trunkCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 2.5, 0.15),
    new THREE.Vector3(0.85, 5.2, 0)
  );
  const trunk = new THREE.Mesh(
    new THREE.TubeGeometry(trunkCurve, 12, 0.28, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x8d6346, roughness: 0.85 })
  );
  trunk.castShadow = true;
  g.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ea043, roughness: 0.65, side: THREE.DoubleSide });
  const crownPos = new THREE.Vector3(0.85, 5.2, 0);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.0, 5), leafMat);
    frond.scale.set(1, 1, 0.18);
    frond.position.set(
      crownPos.x + Math.cos(angle) * 1.25,
      crownPos.y - 0.12,
      crownPos.z + Math.sin(angle) * 1.25
    );
    frond.rotation.z = -Math.PI * 0.42;
    frond.rotation.y = -angle;
    frond.castShadow = true;
    g.add(frond);
  }

  // Coconuts
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.7 });
  for (let c = 0; c < 3; c++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), nutMat);
    nut.position.set(crownPos.x + Math.cos(c * 2.1) * 0.28, crownPos.y - 0.25, crownPos.z + Math.sin(c * 2.1) * 0.28);
    g.add(nut);
  }

  g.scale.setScalar(scale);
  return g;
}

export function createRoundTree(scale = 1, leafColor = 0x3ea832) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.36, 2.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9 })
  );
  trunk.position.y = 1.25;
  trunk.castShadow = true;
  g.add(trunk);

  const lMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.75 });
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), lMat);
  c1.position.set(0, 3.3, 0);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), lMat);
  c2.position.set(0.9, 2.8, 0.4);
  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), lMat);
  c3.position.set(-0.85, 2.9, -0.3);
  g.add(c1, c2, c3);
  g.scale.setScalar(scale);
  return g;
}

export function createRock(scale = 1, color = 0x7c868e) {
  const geo = new THREE.DodecahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const n = 0.86 + Math.sin(pos.getX(i) * 3.1 + pos.getZ(i) * 2.7) * 0.14;
    pos.setXYZ(i, pos.getX(i) * n, pos.getY(i) * 0.72 * n, pos.getZ(i) * n);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.88, flatShading: true }));
  m.castShadow = true;
  m.receiveShadow = true;
  m.scale.setScalar(scale);
  return m;
}

export function createLilyPad(withLotus = false, scale = 1) {
  const g = new THREE.Group();
  const padGeo = new THREE.CircleGeometry(0.8, 16, 0.25, Math.PI * 1.84);
  const pad = new THREE.Mesh(
    padGeo,
    new THREE.MeshStandardMaterial({ color: 0x3da34d, roughness: 0.6, side: THREE.DoubleSide })
  );
  pad.rotation.x = -Math.PI * 0.5;
  pad.position.y = 0.04;
  g.add(pad);

  if (withLotus) {
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.4 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 5), petalMat);
      p.position.set(Math.cos(a) * 0.14, 0.14, Math.sin(a) * 0.14);
      p.rotation.z = -Math.cos(a) * 0.65;
      p.rotation.x = Math.sin(a) * 0.65;
      g.add(p);
    }
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    center.position.y = 0.16;
    g.add(center);
  }
  g.scale.setScalar(scale);
  return g;
}

export function createKampungHut() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.8 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xbc4749, roughness: 0.72 });

  // Stilts
  [[-1.8, -1.5], [1.8, -1.5], [-1.8, 1.5], [1.8, 1.5]].forEach(([x, z]) => {
    const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 8), darkWood);
    stilt.position.set(x, 1.1, z);
    stilt.castShadow = true;
    g.add(stilt);
  });

  // Floor deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 3.8), woodMat);
  deck.position.set(0, 2.15, 0);
  deck.castShadow = true;
  g.add(deck);

  // Walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.2, 2.9), new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.75 }));
  walls.position.set(0, 3.35, -0.1);
  walls.castShadow = true;
  g.add(walls);

  // Door & glowing windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), darkWood);
  door.position.set(-0.7, 3.0, 1.38);
  g.add(door);

  const winMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffc300, emissiveIntensity: 0.5 });
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), winMat);
  win.position.set(0.85, 3.4, 1.38);
  g.add(win);

  // Pitched roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.1, 4), roofMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(1.15, 1, 0.95);
  roof.position.set(0, 5.4, -0.05);
  roof.castShadow = true;
  g.add(roof);

  // Hanging lantern
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe066 })
  );
  lantern.position.set(-0.7, 4.15, 1.72);
  g.add(lantern);

  return g;
}

export function createWoodenJetty() {
  const g = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.82 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6f4518, roughness: 0.85 });

  // Deck planks
  for (let i = 0; i < 12; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.56), plankMat);
    plank.position.set(0, 1.25, -4.5 + i * 0.65);
    plank.castShadow = true;
    plank.receiveShadow = true;
    g.add(plank);
  }
  // Support posts
  [-1.55, 1.55].forEach((x) => {
    [-4.2, -1.0, 2.4].forEach((z) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.0, 8), postMat);
      post.position.set(x, 0.2, z);
      post.castShadow = true;
      g.add(post);
    });
  });

  // Cute tackle box on jetty
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.44, 0.48), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
  box.position.set(-1.1, 1.55, 1.3);
  box.castShadow = true;
  g.add(box);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.52), new THREE.MeshStandardMaterial({ color: 0xf1faee, roughness: 0.4 }));
  lid.position.set(-1.1, 1.79, 1.3);
  g.add(lid);

  return g;
}

export function createFishingBoat() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x0077b6, roughness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.5 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xc28a49, roughness: 0.72 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.25, 6.4), hullMat);
  hull.position.set(0, 0.4, -0.4);
  hull.castShadow = true;
  g.add(hull);

  // Bow cone
  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.35, 2.4, 4), hullMat);
  bow.rotation.x = Math.PI * 0.5;
  bow.rotation.y = Math.PI * 0.25;
  bow.scale.set(1.12, 1, 0.54);
  bow.position.set(0, 0.4, 3.85);
  g.add(bow);

  // Trim rail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 6.6), trimMat);
  rail.position.set(0, 1.08, -0.4);
  g.add(rail);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.16, 6.0), deckMat);
  deck.position.set(0, 1.02, -0.4);
  deck.receiveShadow = true;
  g.add(deck);

  // Cooler box
  const cooler = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.72), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
  cooler.position.set(-0.95, 1.4, -1.6);
  g.add(cooler);

  // Sun canopy
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 0.5 });
  [[-1.4, -2.5], [1.4, -2.5], [-1.4, -0.4], [1.4, -0.4]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6), poleMat);
    p.position.set(x, 2.2, z);
    g.add(p);
  });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 2.8), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.65 }));
  canopy.position.set(0, 3.35, -1.45);
  canopy.castShadow = true;
  g.add(canopy);

  return g;
}

export function createCloud(scale = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, emissive: 0xe8f4ff, emissiveIntensity: 0.25 });
  const parts = [[0, 0, 0, 1.6], [1.4, -0.2, 0.2, 1.15], [-1.35, -0.25, -0.1, 1.2], [0.55, 0.55, -0.1, 1.1]];
  parts.forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    s.scale.set(1.2, 0.72, 0.85);
    s.position.set(x, y, z);
    g.add(s);
  });
  g.scale.setScalar(scale);
  return g;
}

export function createMangroveCluster(scale = 1) {
  const g = new THREE.Group();
  const rootMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.75 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.4, 8), rootMat);
  trunk.position.y = 2.6;
  trunk.castShadow = true;
  g.add(trunk);

  // Arched prop roots
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(Math.cos(a) * 0.2, 1.9, Math.sin(a) * 0.2),
      new THREE.Vector3(Math.cos(a) * 1.1, 1.1, Math.sin(a) * 1.1),
      new THREE.Vector3(Math.cos(a) * 1.6, -0.6, Math.sin(a) * 1.6)
    );
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.11, 6, false), rootMat);
    g.add(root);
  }

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 1), leafMat);
  c1.position.set(0, 4.5, 0);
  c1.castShadow = true;
  g.add(c1);

  g.scale.setScalar(scale);
  return g;
}

export function createBambooClump(scale = 1) {
  const g = new THREE.Group();
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x52b788, roughness: 0.5 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.65, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const h = 4.2 + i * 0.65;
    const x = Math.cos(i * 1.7) * 0.45;
    const z = Math.sin(i * 1.7) * 0.45;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, h, 7), stalkMat);
    stalk.position.set(x, h * 0.5, z);
    stalk.rotation.z = (i - 1.5) * 0.05;
    g.add(stalk);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 5), leafMat);
    tuft.position.set(x, h - 0.3, z);
    g.add(tuft);
  }
  g.scale.setScalar(scale);
  return g;
}
