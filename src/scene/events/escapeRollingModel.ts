import * as THREE from "three";

export interface SteamPuffRig {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly phaseOffset: number;
  readonly angle: number;
  readonly radius: number;
}

export interface BrothBubbleRig {
  readonly mesh: THREE.Mesh;
  readonly phaseOffset: number;
  readonly x: number;
  readonly z: number;
}

export interface EscapeRollingRig {
  readonly root: THREE.Group;
  /** Wraps stove + hotpot + broth + veggies + meatball + steam + hit target so click hops lift together cleanly. */
  readonly stageGroup: THREE.Group;
  readonly veggieOrbitGroup: THREE.Group;
  readonly meatballGroup: THREE.Group;
  readonly meatballBodyGroup: THREE.Group;
  readonly burnerGlowMat: THREE.MeshStandardMaterial;
  readonly brothMat: THREE.MeshStandardMaterial;
  readonly brothBubbles: readonly BrothBubbleRig[];
  readonly steamPuffs: readonly SteamPuffRig[];
  readonly shadowMesh: THREE.Mesh | null;
  readonly hitTarget: THREE.Object3D;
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
  grad.addColorStop(0, "rgba(10, 14, 28, 0.56)");
  grad.addColorStop(0.58, "rgba(10, 14, 28, 0.24)");
  grad.addColorStop(1, "rgba(10, 14, 28, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the 3D Steaming Suki Hotpot & Panicked Meatball diorama for Escape Rolling (น้องเป๊ป):
 * - Glowing hot induction stove coil ("ร้อน" theme)
 * - Brushed stainless-steel suki hotpot with twin side handles & red-gold rim
 * - Bubbling golden-orange suki broth with floating carrot slices & bok-choy obstacles
 * - Cute panicked chibi meatball with wide eyes, "O" mouth & sweat drop jumping over veggies
 * - Soft rising white steam puffs
 */
export function createEscapeRollingModel(): EscapeRollingRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const root = new THREE.Group();
  root.name = "escape-rolling";

  const stageGroup = new THREE.Group();
  stageGroup.name = "escape-rolling-stage";
  root.add(stageGroup);

  // Materials
  const stoveMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      roughness: 0.62,
      metalness: 0.28,
    }),
  );
  const burnerGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.0,
      roughness: 0.22,
    }),
  );
  const potSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.72,
    }),
  );
  const potRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.35,
    }),
  );
  const brothMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.05,
    }),
  );
  const bubbleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const carrotMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.42,
    }),
  );
  const carrotCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      roughness: 0.45,
    }),
  );
  const leafMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      roughness: 0.48,
    }),
  );
  const stemMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.4,
    }),
  );
  const meatballMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd99b66,
      emissive: new THREE.Color(0x451a03),
      emissiveIntensity: 0.22,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    }),
  );
  const whiteMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  );
  const pupilMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x18181b,
    }),
  );
  const cheekMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfb7185,
    }),
  );
  const mouthMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7f1d1d,
    }),
  );
  const sweatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.15,
    }),
  );

  // 1. Hot Induction Stove Base + Glowing Heating Coil
  const stoveGeo = track(new THREE.CylinderGeometry(0.22, 0.24, 0.036, 20));
  const stove = new THREE.Mesh(stoveGeo, stoveMat);
  stove.position.set(0, 0.02, 0);
  stageGroup.add(stove);

  const burnerGeo = track(new THREE.TorusGeometry(0.205, 0.011, 8, 24));
  burnerGeo.rotateX(Math.PI / 2);
  const burner = new THREE.Mesh(burnerGeo, burnerGlowMat);
  burner.position.set(0, 0.038, 0);
  stageGroup.add(burner);

  // 2. Metallic Suki Hotpot + Red-Gold Rim + Twin Side Handles
  const potGeo = track(new THREE.CylinderGeometry(0.21, 0.175, 0.145, 22));
  const pot = new THREE.Mesh(potGeo, potSteelMat);
  pot.position.set(0, 0.11, 0);
  stageGroup.add(pot);

  const potRimGeo = track(new THREE.TorusGeometry(0.212, 0.013, 8, 24));
  potRimGeo.rotateX(Math.PI / 2);
  const potRim = new THREE.Mesh(potRimGeo, potRimMat);
  potRim.position.set(0, 0.18, 0);
  stageGroup.add(potRim);

  const handleGeo = track(new THREE.TorusGeometry(0.036, 0.009, 6, 14, Math.PI));
  for (const side of [-1, 1] as const) {
    const handle = new THREE.Mesh(handleGeo, potSteelMat);
    handle.position.set(side * 0.212, 0.145, 0);
    handle.rotation.z = -side * (Math.PI / 2);
    stageGroup.add(handle);
  }

  // 3. Bubbling Golden-Orange Suki Broth + 5 Animated Bubbles
  const brothGeo = track(new THREE.CircleGeometry(0.198, 22));
  brothGeo.rotateX(-Math.PI / 2);
  const broth = new THREE.Mesh(brothGeo, brothMat);
  broth.position.set(0, 0.181, 0);
  stageGroup.add(broth);

  const bubbleGeo = track(new THREE.SphereGeometry(0.022, 8, 8));
  const bubbleCoords: readonly [number, number, number][] = [
    [-0.08, -0.04, 0.0],
    [0.09, 0.03, 0.22],
    [-0.02, 0.1, 0.45],
    [0.04, -0.09, 0.68],
    [-0.06, 0.05, 0.86],
  ];
  const brothBubbles: BrothBubbleRig[] = bubbleCoords.map(([bx, bz, phaseOffset]) => {
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    mesh.position.set(bx, 0.185, bz);
    stageGroup.add(mesh);
    return { mesh, phaseOffset, x: bx, z: bz };
  });

  // 4. Orbiting Floating Veggies (2 Carrot Slices + 2 Bok Choy Obstacles)
  const veggieOrbitGroup = new THREE.Group();
  veggieOrbitGroup.position.set(0, 0.185, 0);
  stageGroup.add(veggieOrbitGroup);

  const carrotSliceGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.018, 12));
  const carrotCoreGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10));
  const leafGeo = track(new THREE.BoxGeometry(0.058, 0.014, 0.042));
  const stemGeo = track(new THREE.BoxGeometry(0.028, 0.016, 0.024));

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const vx = Math.cos(angle) * 0.115;
    const vz = Math.sin(angle) * 0.115;
    const veg = new THREE.Group();
    veg.position.set(vx, 0.008, vz);
    veg.rotation.y = -angle;

    if (i % 2 === 0) {
      // Crisp orange carrot slice
      veg.add(new THREE.Mesh(carrotSliceGeo, carrotMat));
      veg.add(new THREE.Mesh(carrotCoreGeo, carrotCoreMat));
    } else {
      // Leafy bok-choy piece
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(0.012, 0.004, 0);
      leaf.rotation.z = 0.22;
      veg.add(leaf);
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(-0.02, 0, 0);
      veg.add(stem);
    }
    veggieOrbitGroup.add(veg);
  }

  // 5. Hero Panicked Chibi Meatball (jumping over veggies!)
  const meatballGroup = new THREE.Group();
  meatballGroup.name = "escape-rolling-meatball";
  meatballGroup.position.set(0.115, 0.24, 0);
  stageGroup.add(meatballGroup);

  const meatballBodyGroup = new THREE.Group();
  meatballGroup.add(meatballBodyGroup);

  const ballGeo = track(new THREE.SphereGeometry(0.068, 16, 14));
  meatballBodyGroup.add(new THREE.Mesh(ballGeo, meatballMat));

  // Wide panicked eyes + pupils + rosy cheeks + "O" mouth + cyan sweat drop on front (+Z)
  const eyeWhiteGeo = track(new THREE.SphereGeometry(0.019, 10, 8));
  const pupilGeo = track(new THREE.SphereGeometry(0.009, 8, 8));
  const cheekGeo = track(new THREE.SphereGeometry(0.012, 8, 8));
  cheekGeo.scale(1.2, 0.7, 0.5);

  for (const side of [-1, 1] as const) {
    const eyeWhite = new THREE.Mesh(eyeWhiteGeo, whiteMat);
    eyeWhite.position.set(side * 0.024, 0.016, 0.056);
    meatballBodyGroup.add(eyeWhite);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * 0.024, 0.016, 0.072);
    meatballBodyGroup.add(pupil);

    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.position.set(side * 0.038, -0.004, 0.054);
    meatballBodyGroup.add(cheek);
  }

  const mouthGeo = track(new THREE.SphereGeometry(0.013, 8, 8));
  mouthGeo.scale(0.85, 1.2, 0.55);
  const mouth = new THREE.Mesh(mouthGeo, mouthMat);
  mouth.position.set(0, -0.014, 0.063);
  meatballBodyGroup.add(mouth);

  const sweatGeo = track(new THREE.ConeGeometry(0.01, 0.024, 6));
  const sweat = new THREE.Mesh(sweatGeo, sweatMat);
  sweat.position.set(0.044, 0.036, 0.042);
  sweat.rotation.z = -0.35;
  meatballBodyGroup.add(sweat);

  // 6. Rising Translucent White Steam Puffs (6 pre-allocated clouds)
  const steamGeo = track(new THREE.SphereGeometry(0.036, 10, 8));
  const steamPuffs: SteamPuffRig[] = Array.from({ length: 6 }, (_, i) => {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(steamGeo, mat);
    mesh.renderOrder = 4;
    stageGroup.add(mesh);
    return {
      mesh,
      mat,
      phaseOffset: i / 6,
      angle: (i / 6) * Math.PI * 2,
      radius: 0.06 + (i % 2) * 0.045,
    };
  });

  // 7. Grounded Contact Shadow (stays on root while stageGroup hops)
  const shadowTex = createShadowTexture();
  let shadowMesh: THREE.Mesh | null = null;
  if (shadowTex) {
    track(shadowTex);
    const shadowGeo = track(new THREE.PlaneGeometry(0.6, 0.6));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.64,
      }),
    );
    shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.012;
    shadowMesh.renderOrder = 1;
    root.add(shadowMesh);
  }

  // 8. Generous invisible hit sphere inside stageGroup
  const hitGeo = track(new THREE.SphereGeometry(0.36, 10, 8));
  const hitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.name = "escape-rolling-hit";
  hitTarget.position.set(0, 0.22, 0);
  stageGroup.add(hitTarget);

  return {
    root,
    stageGroup,
    veggieOrbitGroup,
    meatballGroup,
    meatballBodyGroup,
    burnerGlowMat,
    brothMat,
    brothBubbles,
    steamPuffs,
    shadowMesh,
    hitTarget,
    setHighlight(amount: number) {
      const c = THREE.MathUtils.clamp(amount, 0, 1);
      burnerGlowMat.emissiveIntensity = 1.0 + 0.7 * c;
      brothMat.emissiveIntensity = 0.55 + 0.55 * c;
      meatballMat.emissiveIntensity = 0.22 + 0.45 * c;
    },
    dispose() {
      disposables.forEach((r) => r.dispose());
    },
  };
}
