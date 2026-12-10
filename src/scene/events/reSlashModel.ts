import * as THREE from "three";

export interface ReSlashMonsterRig {
  readonly name: string;
  readonly root: THREE.Group;
  readonly top: THREE.Group;
  readonly bottom: THREE.Group;
  readonly seamGlowMat: THREE.MeshStandardMaterial;
  readonly accentHex: number;
}

export interface ReSlashRig {
  readonly root: THREE.Group;
  /** Wraps the entire arena + monsters + katana + hit target so click hops lift together cleanly. */
  readonly stageGroup: THREE.Group;
  readonly monsterGroup: THREE.Group;
  readonly monsters: readonly ReSlashMonsterRig[];
  readonly monsterCount: number;
  readonly katanaOrbit: THREE.Group;
  readonly katanaBladeGroup: THREE.Group;
  readonly slashArcMesh: THREE.Mesh;
  readonly slashArcMat: THREE.MeshBasicMaterial;
  readonly shadowMesh: THREE.Mesh | null;
  readonly hitTarget: THREE.Object3D;
  setActiveMonster(index: number): ReSlashMonsterRig;
  setHighlight(amount: number): void;
  dispose(): void;
}

function createShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(10, 14, 28, 0.58)");
  grad.addColorStop(0.55, "rgba(10, 14, 28, 0.24)");
  grad.addColorStop(1, "rgba(10, 14, 28, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the 3D Re//Slash diorama inspired by public/projects/re-slash/poster.jpg:
 * - Roster of 4 stylized split-able 3D monsters (Alien Slime, Cyber Oni Golem,
 *   Battle Eye Drone, Crystal Phantom) that each slice cleanly along a glowing neon seam
 * - Sleek crimson-and-black katana with golden tsuba guard
 * - Additive 3D crescent slash arc VFX
 */
export function createReSlashModel(): ReSlashRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const root = new THREE.Group();
  root.name = "re-slash-katana";

  const stageGroup = new THREE.Group();
  stageGroup.name = "re-slash-stage";
  root.add(stageGroup);

  // Shared materials
  const padMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161428,
      roughness: 0.68,
      metalness: 0.2,
    }),
  );
  const padRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0xc026d3,
      emissiveIntensity: 0.6,
      roughness: 0.28,
    }),
  );
  const eyeDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.25,
    }),
  );
  const bladeDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.3,
      metalness: 0.65,
    }),
  );
  const bladeEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xdc2626,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.35,
    }),
  );
  const goldGuardMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.26,
      metalness: 0.78,
    }),
  );
  const hiltMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.75,
      metalness: 0.1,
    }),
  );

  // 1. Compact dark cyber-arena pad
  const padGeo = track(new THREE.CylinderGeometry(0.21, 0.23, 0.032, 20));
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, 0.02, 0);
  stageGroup.add(pad);

  const padRimGeo = track(new THREE.TorusGeometry(0.215, 0.008, 6, 24));
  padRimGeo.rotateX(Math.PI / 2);
  const padRim = new THREE.Mesh(padRimGeo, padRimMat);
  padRim.position.set(0, 0.036, 0);
  stageGroup.add(padRim);

  // 2. Monster roster container
  const monsterGroup = new THREE.Group();
  monsterGroup.name = "re-slash-monsters";
  monsterGroup.position.set(0, 0.24, 0);
  stageGroup.add(monsterGroup);

  const addCutCaps = (
    top: THREE.Group,
    bottom: THREE.Group,
    seamMat: THREE.MeshStandardMaterial,
    radius: number,
  ) => {
    const topCapGeo = track(new THREE.CircleGeometry(radius, 16));
    topCapGeo.rotateX(Math.PI / 2);
    const topCap = new THREE.Mesh(topCapGeo, seamMat);
    topCap.position.y = 0.002;
    top.add(topCap);

    const bottomCapGeo = track(new THREE.CircleGeometry(radius, 16));
    bottomCapGeo.rotateX(-Math.PI / 2);
    const bottomCap = new THREE.Mesh(bottomCapGeo, seamMat);
    bottomCap.position.y = -0.002;
    bottom.add(bottomCap);
  };

  // --- Monster 0: Alien Slime (matches poster.jpg) ---
  const slimeRoot = new THREE.Group();
  slimeRoot.name = "re-slash-monster-0";
  const slimeTop = new THREE.Group();
  const slimeBottom = new THREE.Group();
  slimeRoot.add(slimeTop, slimeBottom);

  const slimeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x34f5a8,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      emissive: new THREE.Color(0x052e20),
      emissiveIntensity: 0.35,
    }),
  );
  const slimeSeamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf0abfc,
      emissive: 0xd946ef,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );

  const topDomeGeo = track(new THREE.SphereGeometry(0.118, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52));
  slimeTop.add(new THREE.Mesh(topDomeGeo, slimeMat));
  const bottomDomeGeo = track(
    new THREE.SphereGeometry(0.118, 16, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
  );
  slimeBottom.add(new THREE.Mesh(bottomDomeGeo, slimeMat));
  addCutCaps(slimeTop, slimeBottom, slimeSeamMat, 0.112);

  const lobeGeo = track(new THREE.SphereGeometry(0.042, 10, 8));
  for (const [lx, ly, lz] of [
    [-0.1, -0.02, 0.02],
    [0.1, -0.02, 0.02],
    [-0.08, -0.05, -0.05],
    [0.08, -0.05, -0.05],
  ] as const) {
    const lobe = new THREE.Mesh(lobeGeo, slimeMat);
    lobe.position.set(lx, ly, lz);
    slimeBottom.add(lobe);
  }

  const stalkGeo = track(new THREE.CylinderGeometry(0.011, 0.014, 0.06, 8));
  const tipGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
  for (const side of [-1, 1] as const) {
    const stalk = new THREE.Mesh(stalkGeo, slimeMat);
    stalk.position.set(side * 0.052, 0.128, 0);
    stalk.rotation.z = -side * 0.28;
    slimeTop.add(stalk);

    const tip = new THREE.Mesh(tipGeo, slimeMat);
    tip.position.set(side * 0.064, 0.158, 0);
    slimeTop.add(tip);
  }

  const slimeEyeGeo = track(new THREE.SphereGeometry(0.019, 10, 8));
  slimeEyeGeo.scale(0.85, 1.15, 0.7);
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(slimeEyeGeo, eyeDarkMat);
    eye.position.set(side * 0.042, 0.045, 0.106);
    slimeTop.add(eye);
  }

  // --- Monster 1: Cyber Oni Golem ---
  const golemRoot = new THREE.Group();
  golemRoot.name = "re-slash-monster-1";
  const golemTop = new THREE.Group();
  const golemBottom = new THREE.Group();
  golemRoot.add(golemTop, golemBottom);

  const golemArmorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x2e1065,
      emissiveIntensity: 0.4,
      roughness: 0.32,
      metalness: 0.42,
    }),
  );
  const golemTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.45,
      metalness: 0.55,
    }),
  );
  const golemVisorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
      roughness: 0.16,
    }),
  );
  const golemSeamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );

  const golemTopGeo = track(new THREE.BoxGeometry(0.19, 0.11, 0.17));
  const golemTopMesh = new THREE.Mesh(golemTopGeo, golemArmorMat);
  golemTopMesh.position.set(0, 0.056, 0);
  golemTop.add(golemTopMesh);

  const golemBottomGeo = track(new THREE.BoxGeometry(0.175, 0.095, 0.16));
  const golemBottomMesh = new THREE.Mesh(golemBottomGeo, golemArmorMat);
  golemBottomMesh.position.set(0, -0.05, 0);
  golemBottom.add(golemBottomMesh);

  addCutCaps(golemTop, golemBottom, golemSeamMat, 0.1);

  // Twin golden cyber horns on top
  const hornGeo = track(new THREE.ConeGeometry(0.026, 0.082, 6));
  for (const side of [-1, 1] as const) {
    const horn = new THREE.Mesh(hornGeo, goldGuardMat);
    horn.position.set(side * 0.068, 0.138, 0.01);
    horn.rotation.z = -side * 0.34;
    golemTop.add(horn);
  }

  // Glowing cyan visor slit
  const visorGeo = track(new THREE.BoxGeometry(0.125, 0.028, 0.022));
  const visor = new THREE.Mesh(visorGeo, golemVisorMat);
  visor.position.set(0, 0.062, 0.086);
  golemTop.add(visor);

  // Floating dark armor plates on bottom
  const plateGeo = track(new THREE.BoxGeometry(0.042, 0.068, 0.12));
  for (const side of [-1, 1] as const) {
    const plate = new THREE.Mesh(plateGeo, golemTrimMat);
    plate.position.set(side * 0.105, -0.048, 0);
    golemBottom.add(plate);
  }

  // --- Monster 2: Battle Eye Drone ---
  const droneRoot = new THREE.Group();
  droneRoot.name = "re-slash-monster-2";
  const droneTop = new THREE.Group();
  const droneBottom = new THREE.Group();
  droneRoot.add(droneTop, droneBottom);

  const droneShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.48,
    }),
  );
  const droneFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.65,
    }),
  );
  const droneLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.2,
      roughness: 0.15,
    }),
  );
  const droneSeamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xfb923c,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );

  const droneTopDomeGeo = track(new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52));
  droneTop.add(new THREE.Mesh(droneTopDomeGeo, droneShellMat));
  const droneBottomDomeGeo = track(
    new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
  );
  droneBottom.add(new THREE.Mesh(droneBottomDomeGeo, droneFrameMat));
  addCutCaps(droneTop, droneBottom, droneSeamMat, 0.106);

  // Cyclops glowing scanner eye + dark pupil
  const lensRingGeo = track(new THREE.CylinderGeometry(0.044, 0.048, 0.022, 14));
  lensRingGeo.rotateX(Math.PI / 2);
  const lensRing = new THREE.Mesh(lensRingGeo, droneFrameMat);
  lensRing.position.set(0, 0.046, 0.1);
  droneTop.add(lensRing);

  const lensCoreGeo = track(new THREE.SphereGeometry(0.034, 12, 10));
  lensCoreGeo.scale(1, 1, 0.6);
  const lensCore = new THREE.Mesh(lensCoreGeo, droneLensMat);
  lensCore.position.set(0, 0.046, 0.108);
  droneTop.add(lensCore);

  const pupilGeo = track(new THREE.SphereGeometry(0.015, 8, 8));
  const pupil = new THREE.Mesh(pupilGeo, eyeDarkMat);
  pupil.position.set(0, 0.046, 0.124);
  droneTop.add(pupil);

  // Twin angled cyber wings on top
  const wingGeo = track(new THREE.BoxGeometry(0.075, 0.016, 0.088));
  for (const side of [-1, 1] as const) {
    const wing = new THREE.Mesh(wingGeo, droneFrameMat);
    wing.position.set(side * 0.125, 0.056, -0.01);
    wing.rotation.z = side * 0.45;
    droneTop.add(wing);
  }

  // Thruster nozzle ring on bottom
  const thrusterGeo = track(new THREE.TorusGeometry(0.056, 0.014, 6, 16));
  thrusterGeo.rotateX(Math.PI / 2);
  const thruster = new THREE.Mesh(thrusterGeo, droneLensMat);
  thruster.position.set(0, -0.105, 0);
  droneBottom.add(thruster);

  // --- Monster 3: Crystal Phantom ---
  const phantomRoot = new THREE.Group();
  phantomRoot.name = "re-slash-monster-3";
  const phantomTop = new THREE.Group();
  const phantomBottom = new THREE.Group();
  phantomRoot.add(phantomTop, phantomBottom);

  const phantomCrystalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xec4899,
      emissive: 0x831843,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    }),
  );
  const phantomEyeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.25,
      roughness: 0.15,
    }),
  );
  const phantomSeamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf9a8d4,
      emissive: 0xf472b6,
      emissiveIntensity: 0.95,
      roughness: 0.18,
    }),
  );

  const upperCrystalGeo = track(new THREE.ConeGeometry(0.118, 0.148, 6));
  const upperCrystal = new THREE.Mesh(upperCrystalGeo, phantomCrystalMat);
  upperCrystal.position.set(0, 0.075, 0);
  phantomTop.add(upperCrystal);

  const lowerCrystalGeo = track(new THREE.ConeGeometry(0.112, 0.132, 6));
  lowerCrystalGeo.rotateX(Math.PI);
  const lowerCrystal = new THREE.Mesh(lowerCrystalGeo, phantomCrystalMat);
  lowerCrystal.position.set(0, -0.068, 0);
  phantomBottom.add(lowerCrystal);

  addCutCaps(phantomTop, phantomBottom, phantomSeamMat, 0.105);

  // Floating golden crown shard above top
  const crownGeo = track(new THREE.OctahedronGeometry(0.028, 0));
  const crown = new THREE.Mesh(crownGeo, goldGuardMat);
  crown.position.set(0, 0.172, 0);
  phantomTop.add(crown);

  // Twin sharp glowing anime eyes on top
  const phantomEyeGeo = track(new THREE.BoxGeometry(0.028, 0.015, 0.016));
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(phantomEyeGeo, phantomEyeMat);
    eye.position.set(side * 0.036, 0.048, 0.088);
    eye.rotation.z = -side * 0.28;
    phantomTop.add(eye);
  }

  // Assemble monster roster
  const monsters: ReSlashMonsterRig[] = [
    {
      name: slimeRoot.name,
      root: slimeRoot,
      top: slimeTop,
      bottom: slimeBottom,
      seamGlowMat: slimeSeamMat,
      accentHex: 0x34f5a8,
    },
    {
      name: golemRoot.name,
      root: golemRoot,
      top: golemTop,
      bottom: golemBottom,
      seamGlowMat: golemSeamMat,
      accentHex: 0x38bdf8,
    },
    {
      name: droneRoot.name,
      root: droneRoot,
      top: droneTop,
      bottom: droneBottom,
      seamGlowMat: droneSeamMat,
      accentHex: 0xfb923c,
    },
    {
      name: phantomRoot.name,
      root: phantomRoot,
      top: phantomTop,
      bottom: phantomBottom,
      seamGlowMat: phantomSeamMat,
      accentHex: 0xf472b6,
    },
  ];

  for (const monster of monsters) {
    monsterGroup.add(monster.root);
  }

  const setActiveMonster = (index: number): ReSlashMonsterRig => {
    const normalized = ((index % monsters.length) + monsters.length) % monsters.length;
    for (let i = 0; i < monsters.length; i++) {
      monsters[i]!.root.visible = i === normalized;
    }
    return monsters[normalized]!;
  };
  setActiveMonster(0);

  // 3. Crimson & Black Katana with Golden Tsuba Guard (orbits/slashes around the active monster)
  const katanaOrbit = new THREE.Group();
  katanaOrbit.position.set(0, 0.24, 0);
  stageGroup.add(katanaOrbit);

  const katanaBladeGroup = new THREE.Group();
  katanaBladeGroup.position.set(0.22, 0.02, 0.06);
  katanaOrbit.add(katanaBladeGroup);

  const spineGeo = track(new THREE.BoxGeometry(0.012, 0.34, 0.024));
  const spine = new THREE.Mesh(spineGeo, bladeDarkMat);
  spine.position.set(0, 0.19, -0.004);
  katanaBladeGroup.add(spine);

  const edgeGeo = track(new THREE.BoxGeometry(0.008, 0.345, 0.014));
  const edge = new THREE.Mesh(edgeGeo, bladeEdgeMat);
  edge.position.set(0, 0.192, 0.012);
  katanaBladeGroup.add(edge);

  const bladeTipGeo = track(new THREE.ConeGeometry(0.018, 0.055, 4));
  bladeTipGeo.scale(0.45, 1, 1);
  const bladeTip = new THREE.Mesh(bladeTipGeo, bladeEdgeMat);
  bladeTip.position.set(0, 0.388, 0.003);
  katanaBladeGroup.add(bladeTip);

  const tsubaGeo = track(new THREE.BoxGeometry(0.042, 0.014, 0.072));
  const tsuba = new THREE.Mesh(tsubaGeo, goldGuardMat);
  tsuba.position.set(0, 0.018, 0.002);
  katanaBladeGroup.add(tsuba);

  const hiltGeo = track(new THREE.CylinderGeometry(0.013, 0.015, 0.1, 8));
  const hilt = new THREE.Mesh(hiltGeo, hiltMat);
  hilt.position.set(0, -0.038, 0.002);
  katanaBladeGroup.add(hilt);

  const pommelGeo = track(new THREE.SphereGeometry(0.016, 8, 8));
  const pommel = new THREE.Mesh(pommelGeo, goldGuardMat);
  pommel.position.set(0, -0.09, 0.002);
  katanaBladeGroup.add(pommel);

  // 4. Additive 3D Crescent Slash Arc VFX
  const slashArcGeo = track(new THREE.RingGeometry(0.16, 0.31, 24, 1, -Math.PI * 0.45, Math.PI * 0.9));
  const slashArcMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const slashArcMesh = new THREE.Mesh(slashArcGeo, slashArcMat);
  slashArcMesh.position.set(0, 0.24, 0);
  slashArcMesh.visible = false;
  slashArcMesh.renderOrder = 5;
  stageGroup.add(slashArcMesh);

  // 5. Grounded contact shadow (stays on root while stageGroup hops)
  const shadowTex = createShadowTexture();
  let shadowMesh: THREE.Mesh | null = null;
  if (shadowTex) {
    track(shadowTex);
    const shadowGeo = track(new THREE.PlaneGeometry(0.56, 0.56));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    );
    shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.012;
    shadowMesh.renderOrder = 1;
    root.add(shadowMesh);
  }

  // 6. Generous invisible hit sphere inside stageGroup
  const hitGeo = track(new THREE.SphereGeometry(0.35, 10, 8));
  const hitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.name = "re-slash-katana-hit";
  hitTarget.position.set(0, 0.24, 0);
  stageGroup.add(hitTarget);

  return {
    root,
    stageGroup,
    monsterGroup,
    monsters,
    monsterCount: monsters.length,
    katanaOrbit,
    katanaBladeGroup,
    slashArcMesh,
    slashArcMat,
    shadowMesh,
    hitTarget,
    setActiveMonster,
    setHighlight(amount: number) {
      const c = THREE.MathUtils.clamp(amount, 0, 1);
      padRimMat.emissiveIntensity = 0.6 + 0.65 * c;
      bladeEdgeMat.emissiveIntensity = 0.85 + 0.7 * c;
      slimeMat.emissiveIntensity = 0.35 + 0.45 * c;
      golemArmorMat.emissiveIntensity = 0.4 + 0.45 * c;
      droneShellMat.emissiveIntensity = 0.35 + 0.45 * c;
      phantomCrystalMat.emissiveIntensity = 0.45 + 0.45 * c;
    },
    dispose() {
      disposables.forEach((r) => r.dispose());
    },
  };
}
