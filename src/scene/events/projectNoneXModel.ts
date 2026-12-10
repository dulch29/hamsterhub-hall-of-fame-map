import * as THREE from "three";

export interface ProjectNoneXRig {
  readonly root: THREE.Group;
  /** Wraps the entire RTS board + towers + units + buffalo + hit target so click hops lift together cleanly. */
  readonly stageGroup: THREE.Group;
  readonly blueTowerGroup: THREE.Group;
  readonly redTowerGroup: THREE.Group;
  readonly blueCrystalMesh: THREE.Mesh;
  readonly redCrystalMesh: THREE.Mesh;
  readonly blueHpFill: THREE.Mesh;
  readonly redHpFill: THREE.Mesh;
  readonly blueUnits: readonly [THREE.Group, THREE.Group];
  readonly redUnits: readonly [THREE.Group, THREE.Group];
  readonly buffaloGroup: THREE.Group;
  readonly buffaloHead: THREE.Group;
  /** [frontLeft, frontRight, backLeft, backRight] */
  readonly buffaloLegs: readonly [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh];
  readonly buffaloAuraMesh: THREE.Mesh;
  readonly buffaloAuraMat: THREE.MeshBasicMaterial;
  readonly buffaloEyeMat: THREE.MeshStandardMaterial;
  readonly buffaloHornTipMat: THREE.MeshStandardMaterial;
  readonly impactRingMesh: THREE.Mesh;
  readonly impactRingMat: THREE.MeshBasicMaterial;
  readonly redTowerMat: THREE.MeshStandardMaterial;
  readonly shadowMesh: THREE.Mesh | null;
  readonly hitTarget: THREE.Object3D;
  setRedHp(fraction: number): void;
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
 * Builds the 3D Mini RTS Clash Diorama for PROJECT NONE X (น้องโกเท็น):
 * - Tactical Clash Royale / Fort Condor battlefield board with center cyan river & runway bridge
 * - Blue Ally King Tower (left) vs Red Enemy King Tower (right) with 3D floating HP bars
 * - 4 chunky Roblox-style marching units clashing along outer lanes
 * - Stylized 3D Charging Water Buffalo (ควายธนู) with wide curved horns & glowing charge aura
 *   that hunkers, charges up, and rams full-speed into the Red Enemy Tower
 */
export function createProjectNoneXModel(): ProjectNoneXRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const root = new THREE.Group();
  root.name = "project-none-x";

  const stageGroup = new THREE.Group();
  stageGroup.name = "project-none-x-stage";
  root.add(stageGroup);

  // Materials
  const boardBaseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141b2d,
      roughness: 0.65,
      metalness: 0.22,
    }),
  );
  const boardRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.48,
    }),
  );
  const riverMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.18,
    }),
  );
  const bridgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.72,
      metalness: 0.1,
    }),
  );
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.58,
      metalness: 0.25,
    }),
  );
  const blueTowerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.3,
      roughness: 0.34,
      metalness: 0.25,
    }),
  );
  const redTowerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.3,
      roughness: 0.34,
      metalness: 0.25,
    }),
  );
  const blueCrystalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.0,
      roughness: 0.16,
    }),
  );
  const redCrystalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xf97316,
      emissiveIntensity: 0.95,
      roughness: 0.16,
    }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.72,
    }),
  );
  const hpBackMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
    }),
  );
  const blueHpMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
    }),
  );
  const redHpMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
    }),
  );

  // Buffalo materials
  const buffaloBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c2836,
      roughness: 0.52,
      metalness: 0.15,
    }),
  );
  const buffaloSnoutMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.65,
      metalness: 0.08,
    }),
  );
  const buffaloHornMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.34,
      metalness: 0.12,
    }),
  );
  const buffaloHornTipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.45,
    }),
  );
  const buffaloEyeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    }),
  );
  const buffaloAuraMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );

  // 1. Tactical Battlefield Board
  const boardGeo = track(new THREE.BoxGeometry(0.54, 0.036, 0.34));
  const board = new THREE.Mesh(boardGeo, boardBaseMat);
  board.position.set(0, 0.02, 0);
  stageGroup.add(board);

  // Crisp gold perimeter rails
  const railLongGeo = track(new THREE.BoxGeometry(0.556, 0.014, 0.014));
  for (const zSign of [-1, 1] as const) {
    const rail = new THREE.Mesh(railLongGeo, boardRimMat);
    rail.position.set(0, 0.038, zSign * 0.17);
    stageGroup.add(rail);
  }
  const railShortGeo = track(new THREE.BoxGeometry(0.014, 0.014, 0.354));
  for (const xSign of [-1, 1] as const) {
    const rail = new THREE.Mesh(railShortGeo, boardRimMat);
    rail.position.set(xSign * 0.27, 0.038, 0);
    stageGroup.add(rail);
  }

  // Center cyan river + main center buffalo charge bridge + twin outer lane bridges
  const riverGeo = track(new THREE.BoxGeometry(0.046, 0.008, 0.324));
  const river = new THREE.Mesh(riverGeo, riverMat);
  river.position.set(0, 0.039, 0);
  stageGroup.add(river);

  const centerBridgeGeo = track(new THREE.BoxGeometry(0.078, 0.012, 0.088));
  const centerBridge = new THREE.Mesh(centerBridgeGeo, bridgeMat);
  centerBridge.position.set(0, 0.044, 0);
  stageGroup.add(centerBridge);

  const outerBridgeGeo = track(new THREE.BoxGeometry(0.068, 0.012, 0.042));
  for (const laneZ of [-0.095, 0.095] as const) {
    const bridge = new THREE.Mesh(outerBridgeGeo, bridgeMat);
    bridge.position.set(0, 0.044, laneZ);
    stageGroup.add(bridge);
  }

  // 2. Helper to construct a King Tower with floating 3D HP bar
  const turretBaseGeo = track(new THREE.BoxGeometry(0.11, 0.11, 0.11));
  const turretCrownGeo = track(new THREE.BoxGeometry(0.125, 0.035, 0.125));
  const merlonGeo = track(new THREE.BoxGeometry(0.026, 0.026, 0.026));
  const crystalGeo = track(new THREE.OctahedronGeometry(0.036, 0));
  const hpBgGeo = track(new THREE.BoxGeometry(0.132, 0.018, 0.012));
  const hpFillGeo = track(new THREE.BoxGeometry(0.122, 0.012, 0.015));
  hpFillGeo.translate(0.061, 0, 0);

  const buildTower = (
    name: string,
    xPos: number,
    teamMat: THREE.MeshStandardMaterial,
    crystalMat: THREE.MeshStandardMaterial,
    hpMat: THREE.MeshBasicMaterial,
  ) => {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(xPos, 0.038, 0);
    stageGroup.add(group);

    const base = new THREE.Mesh(turretBaseGeo, stoneMat);
    base.position.set(0, 0.055, 0);
    group.add(base);

    const crown = new THREE.Mesh(turretCrownGeo, teamMat);
    crown.position.set(0, 0.126, 0);
    group.add(crown);

    for (const [mx, mz] of [
      [-0.046, -0.046],
      [0.046, -0.046],
      [-0.046, 0.046],
      [0.046, 0.046],
    ] as const) {
      const merlon = new THREE.Mesh(merlonGeo, teamMat);
      merlon.position.set(mx, 0.154, mz);
      group.add(merlon);
    }

    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(0, 0.208, 0);
    group.add(crystal);

    const hpBg = new THREE.Mesh(hpBgGeo, hpBackMat);
    hpBg.position.set(0, 0.275, 0);
    group.add(hpBg);

    const hpFill = new THREE.Mesh(hpFillGeo, hpMat);
    hpFill.position.set(-0.061, 0.275, 0);
    group.add(hpFill);

    return { group, crystal, hpFill };
  };

  const blueTower = buildTower("project-none-x-blue-tower", -0.185, blueTowerMat, blueCrystalMat, blueHpMat);
  const redTower = buildTower("project-none-x-red-tower", 0.185, redTowerMat, redCrystalMat, redHpMat);

  // 3. Marching Mini Blocky RTS Units (2 Blue vs 2 Red along outer lanes)
  const unitBodyGeo = track(new THREE.BoxGeometry(0.032, 0.04, 0.032));
  const unitHeadGeo = track(new THREE.BoxGeometry(0.024, 0.024, 0.024));
  const unitShieldGeo = track(new THREE.BoxGeometry(0.01, 0.03, 0.024));
  const unitHornGeo = track(new THREE.ConeGeometry(0.008, 0.018, 4));

  const buildUnit = (team: "blue" | "red", laneZ: number) => {
    const u = new THREE.Group();
    const mat = team === "blue" ? blueTowerMat : redTowerMat;
    const body = new THREE.Mesh(unitBodyGeo, mat);
    body.position.set(0, 0.02, 0);
    u.add(body);

    const head = new THREE.Mesh(unitHeadGeo, team === "blue" ? goldMat : stoneMat);
    head.position.set(0, 0.052, 0);
    u.add(head);

    if (team === "blue") {
      const shield = new THREE.Mesh(unitShieldGeo, goldMat);
      shield.position.set(0.02, 0.024, 0);
      u.add(shield);
    } else {
      for (const zOff of [-0.008, 0.008] as const) {
        const horn = new THREE.Mesh(unitHornGeo, redCrystalMat);
        horn.position.set(-0.002, 0.07, zOff);
        u.add(horn);
      }
    }

    u.position.set(team === "blue" ? -0.09 : 0.09, 0.04, laneZ);
    stageGroup.add(u);
    return u;
  };

  const blueUnits: readonly [THREE.Group, THREE.Group] = [
    buildUnit("blue", -0.095),
    buildUnit("blue", 0.095),
  ];
  const redUnits: readonly [THREE.Group, THREE.Group] = [
    buildUnit("red", -0.095),
    buildUnit("red", 0.095),
  ];

  // 4. Stylized 3D Charging Water Buffalo (ควายธนู) on Center Runway (facing +X!)
  const buffaloGroup = new THREE.Group();
  buffaloGroup.name = "project-none-x-buffalo";
  buffaloGroup.position.set(-0.02, 0.044, 0);
  stageGroup.add(buffaloGroup);

  // Muscular torso + shoulder hump
  const torsoGeo = track(new THREE.BoxGeometry(0.118, 0.068, 0.066));
  const torso = new THREE.Mesh(torsoGeo, buffaloBodyMat);
  torso.position.set(-0.005, 0.064, 0);
  buffaloGroup.add(torso);

  const humpGeo = track(new THREE.BoxGeometry(0.054, 0.026, 0.062));
  const hump = new THREE.Mesh(humpGeo, buffaloBodyMat);
  hump.position.set(0.022, 0.102, 0);
  buffaloGroup.add(hump);

  // Blue-Team war saddle cloth with gold yantra trim
  const saddleGeo = track(new THREE.BoxGeometry(0.052, 0.074, 0.072));
  const saddle = new THREE.Mesh(saddleGeo, blueTowerMat);
  saddle.position.set(-0.008, 0.066, 0);
  buffaloGroup.add(saddle);

  const saddleTrimGeo = track(new THREE.BoxGeometry(0.016, 0.077, 0.075));
  const saddleTrim = new THREE.Mesh(saddleTrimGeo, goldMat);
  saddleTrim.position.set(-0.008, 0.066, 0);
  buffaloGroup.add(saddleTrim);

  // Short rear tail
  const tailGeo = track(new THREE.BoxGeometry(0.032, 0.012, 0.012));
  const tail = new THREE.Mesh(tailGeo, buffaloSnoutMat);
  tail.position.set(-0.072, 0.072, 0);
  tail.rotation.z = 0.55;
  buffaloGroup.add(tail);

  // 4 Articulated sturdy legs (pivoted at top of leg so rotation.z swings from shoulder/hip)
  const legGeo = track(new THREE.BoxGeometry(0.022, 0.044, 0.022));
  legGeo.translate(0, -0.022, 0);
  const legCoords = [
    [0.036, 0.044, -0.022], // frontLeft
    [0.036, 0.044, 0.022], // frontRight
    [-0.042, 0.044, -0.022], // backLeft
    [-0.042, 0.044, 0.022], // backRight
  ] as const;
  const legs = legCoords.map(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, buffaloSnoutMat);
    leg.position.set(lx, ly, lz);
    buffaloGroup.add(leg);
    return leg;
  });
  const buffaloLegs: readonly [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh] = [
    legs[0]!,
    legs[1]!,
    legs[2]!,
    legs[3]!,
  ];

  // Buffalo Head + Snout + Glowing Eyes + Iconic Wide Curved Horns!
  const buffaloHead = new THREE.Group();
  buffaloHead.position.set(0.056, 0.082, 0);
  buffaloGroup.add(buffaloHead);

  const headBlockGeo = track(new THREE.BoxGeometry(0.054, 0.052, 0.056));
  const headBlock = new THREE.Mesh(headBlockGeo, buffaloBodyMat);
  headBlock.position.set(0.022, 0, 0);
  buffaloHead.add(headBlock);

  const snoutGeo = track(new THREE.BoxGeometry(0.028, 0.034, 0.044));
  const snout = new THREE.Mesh(snoutGeo, buffaloSnoutMat);
  snout.position.set(0.054, -0.01, 0);
  buffaloHead.add(snout);

  // Glowing charge eyes on left & right temples
  const eyeGeo = track(new THREE.BoxGeometry(0.014, 0.012, 0.01));
  for (const zSign of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, buffaloEyeMat);
    eye.position.set(0.036, 0.008, zSign * 0.027);
    buffaloHead.add(eye);
  }

  // Iconic Wide Curved Water-Buffalo Horns (swept wide out along ±Z, curving forward/upward!)
  const hornBaseGeo = track(new THREE.BoxGeometry(0.016, 0.016, 0.046));
  const hornTipGeo = track(new THREE.ConeGeometry(0.011, 0.056, 6));
  for (const zSign of [-1, 1] as const) {
    const hornBase = new THREE.Mesh(hornBaseGeo, buffaloHornMat);
    hornBase.position.set(0.016, 0.024, zSign * 0.042);
    hornBase.rotation.y = -zSign * 0.25;
    buffaloHead.add(hornBase);

    const hornTip = new THREE.Mesh(hornTipGeo, buffaloHornTipMat);
    hornTip.position.set(0.042, 0.042, zSign * 0.068);
    hornTip.rotation.z = -0.95; // Swept forward toward enemy tower!
    hornTip.rotation.x = -zSign * 0.28;
    buffaloHead.add(hornTip);
  }

  // Additive Charge Aura Ring wrapped around the buffalo
  const auraGeo = track(new THREE.TorusGeometry(0.072, 0.011, 8, 20));
  auraGeo.rotateY(Math.PI / 2);
  const buffaloAuraMesh = new THREE.Mesh(auraGeo, buffaloAuraMat);
  buffaloAuraMesh.position.set(0.02, 0.068, 0);
  buffaloAuraMesh.visible = false;
  buffaloAuraMesh.renderOrder = 5;
  buffaloGroup.add(buffaloAuraMesh);

  // 5. Additive Impact Shockwave Ring on Red Tower
  const impactRingGeo = track(new THREE.RingGeometry(0.06, 0.14, 20));
  impactRingGeo.rotateX(-Math.PI / 2);
  const impactRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const impactRingMesh = new THREE.Mesh(impactRingGeo, impactRingMat);
  impactRingMesh.position.set(0.185, 0.19, 0);
  impactRingMesh.visible = false;
  impactRingMesh.renderOrder = 5;
  stageGroup.add(impactRingMesh);

  // 6. Grounded Contact Shadow (stays on root while stageGroup hops)
  const shadowTex = createShadowTexture();
  let shadowMesh: THREE.Mesh | null = null;
  if (shadowTex) {
    track(shadowTex);
    const shadowGeo = track(new THREE.PlaneGeometry(0.68, 0.48));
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

  // 7. Generous invisible hit sphere inside stageGroup
  const hitGeo = track(new THREE.SphereGeometry(0.36, 10, 8));
  const hitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.name = "project-none-x-hit";
  hitTarget.position.set(0, 0.2, 0);
  stageGroup.add(hitTarget);

  return {
    root,
    stageGroup,
    blueTowerGroup: blueTower.group,
    redTowerGroup: redTower.group,
    blueCrystalMesh: blueTower.crystal,
    redCrystalMesh: redTower.crystal,
    blueHpFill: blueTower.hpFill,
    redHpFill: redTower.hpFill,
    blueUnits,
    redUnits,
    buffaloGroup,
    buffaloHead,
    buffaloLegs,
    buffaloAuraMesh,
    buffaloAuraMat,
    buffaloEyeMat,
    buffaloHornTipMat,
    impactRingMesh,
    impactRingMat,
    redTowerMat,
    shadowMesh,
    hitTarget,
    setRedHp(fraction: number) {
      const clamped = THREE.MathUtils.clamp(fraction, 0.02, 1);
      redTower.hpFill.scale.x = clamped;
    },
    setHighlight(amount: number) {
      const c = THREE.MathUtils.clamp(amount, 0, 1);
      boardRimMat.emissiveIntensity = 0.45 + 0.6 * c;
      blueCrystalMat.emissiveIntensity = 1.0 + 0.65 * c;
      redCrystalMat.emissiveIntensity = 0.95 + 0.65 * c;
      buffaloHornTipMat.emissiveIntensity = 0.75 + 0.75 * c;
      buffaloEyeMat.emissiveIntensity = 1.1 + 0.75 * c;
    },
    dispose() {
      disposables.forEach((r) => r.dispose());
    },
  };
}
