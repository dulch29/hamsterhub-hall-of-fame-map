import * as THREE from "three";

export interface TripOraCarRig {
  readonly root: THREE.Group;
  /** Wraps both bodyGroup and all 4 wheels so jump/hop lifts the entire car together. */
  readonly carGroup: THREE.Group;
  readonly bodyGroup: THREE.Group;
  readonly wheels: readonly THREE.Object3D[];
  readonly wheelRadius: number;
  readonly antennaPivot: THREE.Object3D;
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
  grad.addColorStop(0, "rgba(12, 20, 38, 0.52)");
  grad.addColorStop(0.55, "rgba(12, 20, 38, 0.24)");
  grad.addColorStop(1, "rgba(12, 20, 38, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds a cute glossy cherry-red egg/teardrop pod-car with oversized 6-spoke
 * alloy wheels, panoramic teardrop side windows, swept oval headlights, and a
 * subtle Hamster Hub orange-and-cream roof pennant accent.
 *
 * Local orientation: +Z forward (nose), +Y up, ±X left/right.
 */
export function createTripOraCarModel(): TripOraCarRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const root = new THREE.Group();
  root.name = "trip-ora-car";

  const carGroup = new THREE.Group();
  carGroup.name = "trip-ora-car-chassis";
  root.add(carGroup);

  const bodyGroup = new THREE.Group();
  bodyGroup.name = "trip-ora-car-body";
  carGroup.add(bodyGroup);

  // Materials
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd93829,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(0x000000),
    }),
  );
  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      roughness: 0.65,
      metalness: 0.15,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d2b40,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: 0xffe0a3,
      emissiveIntensity: 0.65,
      roughness: 0.15,
    }),
  );
  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff5a36,
      emissive: 0xd92616,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    }),
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b1f26,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const alloyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbe3ee,
      roughness: 0.22,
      metalness: 0.72,
    }),
  );
  const hamsterOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf26d21,
      roughness: 0.35,
      metalness: 0.08,
    }),
  );
  const hamsterCreamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfdf9f3,
      roughness: 0.4,
      metalness: 0.04,
    }),
  );

  // 1. Main egg/teardrop pod-car body shell
  // Drawn in 2D (shapeX = forward +Z, shapeY = up +Y), then extruded & rotated -90deg around Y.
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.19, 0.065);
  // Flat-ish lower sill from rear to front nose
  bodyShape.lineTo(0.195, 0.068);
  // Bulbous rounded front nose curving up into sloped windshield
  bodyShape.bezierCurveTo(0.245, 0.075, 0.255, 0.135, 0.21, 0.175);
  // Steeply raked windshield climbing to high egg-dome peak
  bodyShape.bezierCurveTo(0.15, 0.235, 0.065, 0.295, -0.025, 0.298);
  // Rounded teardrop back arching down steeply to compact rear
  bodyShape.bezierCurveTo(-0.135, 0.298, -0.215, 0.23, -0.225, 0.14);
  bodyShape.bezierCurveTo(-0.23, 0.095, -0.215, 0.068, -0.19, 0.065);

  const bodyDepth = 0.16;
  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: bodyDepth,
      bevelEnabled: true,
      bevelThickness: 0.046,
      bevelSize: 0.032,
      bevelSegments: 5,
      curveSegments: 18,
    }),
  );
  bodyGeo.translate(0, 0, -bodyDepth / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyGroup.add(bodyMesh);

  // Subtle cream Hamster racing stripe accent along the top center ridge
  const stripeGeo = track(new THREE.BoxGeometry(0.032, 0.012, 0.11));
  const stripeMesh = new THREE.Mesh(stripeGeo, hamsterCreamMat);
  stripeMesh.position.set(0, 0.324, -0.03);
  stripeMesh.rotation.x = 0.08;
  bodyGroup.add(stripeMesh);

  // 2. Curved panoramic front windshield
  const windshieldGeo = track(new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48));
  windshieldGeo.scale(0.82, 0.56, 1.05);
  const windshield = new THREE.Mesh(windshieldGeo, glassMat);
  windshield.position.set(0, 0.205, 0.075);
  windshield.rotation.x = 0.56;
  bodyGroup.add(windshield);

  // 3. Distinctive teardrop panoramic side windows (left & right)
  const sideWinShape = new THREE.Shape();
  sideWinShape.moveTo(0.085, 0.185);
  sideWinShape.bezierCurveTo(0.055, 0.265, -0.03, 0.282, -0.105, 0.245);
  sideWinShape.bezierCurveTo(-0.165, 0.215, -0.17, 0.145, -0.105, 0.135);
  sideWinShape.bezierCurveTo(-0.03, 0.125, 0.065, 0.14, 0.085, 0.185);

  const trimGeo = track(
    new THREE.ExtrudeGeometry(sideWinShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 14,
    }),
  );
  trimGeo.translate(0, 0, -0.006);
  trimGeo.rotateY(-Math.PI / 2);

  const glassPaneGeo = track(
    new THREE.ExtrudeGeometry(sideWinShape, {
      depth: 0.016,
      bevelEnabled: false,
      curveSegments: 14,
    }),
  );
  glassPaneGeo.translate(0, 0, -0.008);
  glassPaneGeo.scale(0.87, 0.85, 1);
  glassPaneGeo.rotateY(-Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const winGroup = new THREE.Group();
    const trim = new THREE.Mesh(trimGeo, darkTrimMat);
    const pane = new THREE.Mesh(glassPaneGeo, glassMat);
    pane.position.x = side * 0.003;
    pane.position.y = 0.03;
    pane.position.z = -0.003;
    winGroup.add(trim, pane);
    winGroup.position.set(side * 0.12, 0, 0);
    bodyGroup.add(winGroup);
  }

  // 4. Swept oval headlights & compact taillights
  const headlightGeo = track(new THREE.SphereGeometry(0.032, 12, 10));
  headlightGeo.scale(0.65, 0.55, 1.35);
  for (const side of [-1, 1] as const) {
    const lamp = new THREE.Mesh(headlightGeo, headlightMat);
    lamp.position.set(side * 0.085, 0.148, 0.215);
    lamp.rotation.set(-0.42, side * 0.32, 0);
    bodyGroup.add(lamp);
  }

  const taillightGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
  taillightGeo.scale(1.1, 0.65, 0.55);
  for (const side of [-1, 1] as const) {
    const tail = new THREE.Mesh(taillightGeo, taillightMat);
    tail.position.set(side * 0.075, 0.135, -0.232);
    bodyGroup.add(tail);
  }

  // 5. Sculpted wheel arch flares
  const fenderGeo = track(new THREE.TorusGeometry(0.102, 0.018, 8, 16, Math.PI));
  fenderGeo.rotateY(Math.PI / 2);
  const wheelCoords: readonly { x: number; y: number; z: number; radius: number }[] = [
    { x: -0.145, y: 0.092, z: 0.125, radius: 0.092 },
    { x: 0.145, y: 0.092, z: 0.125, radius: 0.092 },
    { x: -0.14, y: 0.082, z: -0.13, radius: 0.082 },
    { x: 0.14, y: 0.082, z: -0.13, radius: 0.082 },
  ];

  // Shared wheel sub-geometries (scaled per wheel radius)
  const tireGeo = track(new THREE.CylinderGeometry(1, 1, 0.62, 18));
  tireGeo.rotateZ(Math.PI / 2);
  const rimRingGeo = track(new THREE.TorusGeometry(0.68, 0.09, 8, 16));
  rimRingGeo.rotateY(Math.PI / 2);
  const spokeGeo = track(new THREE.BoxGeometry(0.14, 1.24, 0.16));
  const hubCapGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 12));
  hubCapGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Object3D[] = [];
  for (const spec of wheelCoords) {
    const fender = new THREE.Mesh(fenderGeo, paintMat);
    const fenderScale = spec.radius / 0.092;
    fender.scale.setScalar(fenderScale);
    fender.position.set(Math.sign(spec.x) * 0.126, spec.y, spec.z);
    bodyGroup.add(fender);

    const pivot = new THREE.Group();
    pivot.position.set(spec.x, spec.y, spec.z);
    pivot.scale.setScalar(spec.radius);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    pivot.add(tire);

    const faceX = Math.sign(spec.x) * 0.29;
    const rim = new THREE.Mesh(rimRingGeo, alloyMat);
    rim.position.x = faceX;
    pivot.add(rim);

    // 6-spoke sporty alloy star (3 crossed bars = 6 spokes)
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.position.x = faceX * 0.96;
      spoke.rotation.x = (s * Math.PI) / 3;
      pivot.add(spoke);
    }

    const hub = new THREE.Mesh(hubCapGeo, hamsterOrangeMat);
    pivot.add(hub);

    carGroup.add(pivot);
    wheels.push(pivot);
  }

  // 6. Cute Hamster Hub roof antenna + orange/cream pennant
  const antennaPivot = new THREE.Group();
  antennaPivot.position.set(0, 0.315, -0.095);
  const mastGeo = track(new THREE.CylinderGeometry(0.006, 0.009, 0.13, 6));
  const mast = new THREE.Mesh(mastGeo, darkTrimMat);
  mast.position.y = 0.065;
  antennaPivot.add(mast);

  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(-0.095, -0.022);
  flagShape.lineTo(0, -0.048);
  flagShape.closePath();
  const flagGeo = track(new THREE.ShapeGeometry(flagShape));
  flagGeo.rotateY(-Math.PI / 2);
  const flagMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf26d21,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.2,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  );
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0, 0.128, -0.004);
  antennaPivot.add(flag);

  const tipGeo = track(new THREE.SphereGeometry(0.015, 8, 8));
  const tip = new THREE.Mesh(tipGeo, hamsterCreamMat);
  tip.position.set(0, 0.132, 0);
  antennaPivot.add(tip);

  bodyGroup.add(antennaPivot);

  // 7. Soft contact shadow on the map surface (stays grounded on root while carGroup hops)
  const shadowTexture = createShadowTexture();
  let shadowMesh: THREE.Mesh | null = null;
  if (shadowTexture) {
    track(shadowTexture);
    const shadowGeo = track(new THREE.PlaneGeometry(0.46, 0.62));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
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

  // 8. Generous invisible hit sphere inside carGroup so raycasting tracks hops too
  const hitGeo = track(new THREE.SphereGeometry(0.32, 10, 8));
  const hitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.name = "trip-ora-car-hit";
  hitTarget.position.set(0, 0.16, 0);
  carGroup.add(hitTarget);

  return {
    root,
    carGroup,
    bodyGroup,
    wheels,
    wheelRadius: 0.088,
    antennaPivot,
    shadowMesh,
    hitTarget,
    setHighlight(amount: number) {
      const clamped = THREE.MathUtils.clamp(amount, 0, 1);
      paintMat.emissive.setRGB(0.35 * clamped, 0.09 * clamped, 0.06 * clamped);
    },
    dispose() {
      disposables.forEach((resource) => resource.dispose());
    },
  };
}
