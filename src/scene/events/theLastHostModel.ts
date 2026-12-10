import * as THREE from "three";

export type NoobExpression = "classic" | "focused" | "panic" | "victory";

export interface RobloxNoobRig {
  readonly root: THREE.Group;
  /** Wraps the whole seated character + cushion + phone + hit proxy so hops never detach parts. */
  readonly characterGroup: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftArmPivot: THREE.Group;
  readonly rightArmPivot: THREE.Group;
  readonly phoneGroup: THREE.Group;
  readonly screenGlowMat: THREE.MeshBasicMaterial;
  readonly shadowMesh: THREE.Mesh | null;
  readonly hitTarget: THREE.Object3D;
  getExpression(): NoobExpression;
  setExpression(expr: NoobExpression): void;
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
  grad.addColorStop(0, "rgba(10, 18, 36, 0.56)");
  grad.addColorStop(0.55, "rgba(10, 18, 36, 0.24)");
  grad.addColorStop(1, "rgba(10, 18, 36, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(56, 189, 248, 0.85)");
  grad.addColorStop(0.5, "rgba(99, 102, 241, 0.3)");
  grad.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function drawNoobFace(ctx: CanvasRenderingContext2D, expr: NoobExpression) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  // Base Classic Noob Yellow background (matches head plastic color)
  ctx.fillStyle = "#F7D138";
  ctx.fillRect(0, 0, w, h);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const drawStar = (cx: number, cy: number, rOuter: number, rInner: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const angle = (i * Math.PI) / 4 - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };

  if (expr === "classic") {
    // Classic Roblox Noob smile (matches reference photo)
    ctx.fillStyle = "#18181B";
    ctx.beginPath();
    ctx.ellipse(w * 0.35, h * 0.38, 7, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.65, h * 0.38, 7, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#18181B";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.54, 24, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
    return;
  }

  if (expr === "focused") {
    // Subtle cyan screen glow reflection on lower cheeks
    const sheen = ctx.createLinearGradient(0, h * 0.45, 0, h);
    sheen.addColorStop(0, "rgba(56, 189, 248, 0)");
    sheen.addColorStop(1, "rgba(56, 189, 248, 0.22)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, h * 0.45, w, h * 0.55);

    // Narrowed determined eyes
    ctx.fillStyle = "#18181B";
    ctx.beginPath();
    ctx.ellipse(w * 0.35, h * 0.43, 8, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.65, h * 0.43, 8, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp white screen glint in eyes
    ctx.fillStyle = "#E0F2FE";
    ctx.beginPath();
    ctx.arc(w * 0.33, h * 0.41, 2.6, 0, Math.PI * 2);
    ctx.arc(w * 0.63, h * 0.41, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Angled determined gamer brows
    ctx.strokeStyle = "#18181B";
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.27);
    ctx.lineTo(w * 0.44, h * 0.34);
    ctx.moveTo(w * 0.78, h * 0.27);
    ctx.lineTo(w * 0.56, h * 0.34);
    ctx.stroke();

    // Gritted/focused smirk
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.72);
    ctx.quadraticCurveTo(w * 0.52, h * 0.66, w * 0.68, h * 0.7);
    ctx.stroke();
    return;
  }

  if (expr === "panic") {
    // Wide shocked eyes with tiny pupils
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#18181B";
    ctx.lineWidth = 5;
    for (const ex of [w * 0.34, w * 0.66]) {
      ctx.beginPath();
      ctx.arc(ex, h * 0.4, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#18181B";
    ctx.beginPath();
    ctx.arc(w * 0.34, h * 0.41, 4.5, 0, Math.PI * 2);
    ctx.arc(w * 0.66, h * 0.41, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Raised worried brows
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.21, h * 0.26);
    ctx.lineTo(w * 0.41, h * 0.2);
    ctx.moveTo(w * 0.79, h * 0.26);
    ctx.lineTo(w * 0.59, h * 0.2);
    ctx.stroke();

    // Open shocked "O" mouth
    ctx.fillStyle = "#18181B";
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.72, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bright cyan sweat drop on temple
    ctx.fillStyle = "#38BDF8";
    ctx.strokeStyle = "#0369A1";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.86, h * 0.22);
    ctx.quadraticCurveTo(w * 0.94, h * 0.36, w * 0.86, h * 0.41);
    ctx.quadraticCurveTo(w * 0.78, h * 0.36, w * 0.86, h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  // "victory" — giant sparkling star eyes + rosy cheeks + huge triumphant grin!
  ctx.fillStyle = "rgba(249, 115, 22, 0.32)";
  ctx.beginPath();
  ctx.ellipse(w * 0.2, h * 0.56, 10, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.8, h * 0.56, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#18181B";
  drawStar(w * 0.34, h * 0.38, 15, 6);
  drawStar(w * 0.66, h * 0.38, 15, 6);
  ctx.fillStyle = "#FEF08A";
  drawStar(w * 0.34, h * 0.38, 7.5, 3);
  drawStar(w * 0.66, h * 0.38, 7.5, 3);

  // Big open happy Roblox grin
  ctx.fillStyle = "#18181B";
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.58, 22, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#F43F5E";
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.73, 12, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Builds a Classic Roblox Noob (yellow head/arms, royal blue torso, bright green legs)
 * seated on a compact gamer pad holding a glowing horizontal smartphone displaying
 * The Last Host's poster with dynamic facial expressions.
 *
 * Local orientation: +Z forward (face & phone), +Y up, ±X left/right.
 */
export function createRobloxNoobModel(): RobloxNoobRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const root = new THREE.Group();
  root.name = "the-last-host-noob";

  const characterGroup = new THREE.Group();
  characterGroup.name = "noob-character";
  root.add(characterGroup);

  // Materials (matching Classic Roblox Noob satin-plastic look)
  const yellowMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7d138,
      roughness: 0.3,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      emissive: new THREE.Color(0x000000),
    }),
  );
  const blueMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b57b8,
      roughness: 0.32,
      metalness: 0.05,
      clearcoat: 0.3,
      clearcoatRoughness: 0.25,
      emissive: new THREE.Color(0x000000),
    }),
  );
  const greenMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1f8e3d,
      roughness: 0.35,
      metalness: 0.04,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    }),
  );
  const padMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x162238,
      roughness: 0.7,
      metalness: 0.15,
    }),
  );
  const padRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    }),
  );
  const phoneBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.6,
    }),
  );

  // 1. Compact gamer seat pad + glowing cyan trim
  const padGeo = track(new THREE.CylinderGeometry(0.185, 0.205, 0.036, 18));
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, 0.022, 0.01);
  characterGroup.add(pad);

  const padRimGeo = track(new THREE.TorusGeometry(0.192, 0.008, 6, 24));
  padRimGeo.rotateX(Math.PI / 2);
  const padRim = new THREE.Mesh(padRimGeo, padRimMat);
  padRim.position.set(0, 0.04, 0.01);
  characterGroup.add(padRim);

  // 2. Seated Classic Green Blocky Legs
  const legGeo = track(new THREE.BoxGeometry(0.088, 0.19, 0.088));
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(legGeo, greenMat);
    leg.position.set(side * 0.064, 0.082, 0.105);
    leg.rotation.set(-Math.PI / 2 + 0.08, side * 0.2, 0);
    characterGroup.add(leg);
  }

  // 3. Upper Body Pivot (waist) — leans into game, tilts when dodging, bounces on victory
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.088, -0.01);
  characterGroup.add(torsoPivot);

  const torsoGeo = track(new THREE.BoxGeometry(0.21, 0.205, 0.108));
  const torso = new THREE.Mesh(torsoGeo, blueMat);
  torso.position.set(0, 0.105, 0);
  torsoPivot.add(torso);

  // 4. Classic Rounded-Cylinder Roblox Head + Curved Dynamic Expression Face
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.215, 0);
  torsoPivot.add(headPivot);

  // Rounded Roblox head silhouette via LatheGeometry
  const headProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.084, 0.018),
    new THREE.Vector2(0.088, 0.04),
    new THREE.Vector2(0.088, 0.115),
    new THREE.Vector2(0.082, 0.138),
    new THREE.Vector2(0.052, 0.154),
    new THREE.Vector2(0.0, 0.156),
  ];
  const headGeo = track(new THREE.LatheGeometry(headProfile, 20));
  const headMesh = new THREE.Mesh(headGeo, yellowMat);
  headPivot.add(headMesh);

  // Dynamic facial expression CanvasTexture wrapped on the front arc of the head
  let currentExpr: NoobExpression = "classic";
  let faceCtx: CanvasRenderingContext2D | null = null;
  let faceTex: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    faceCtx = faceCanvas.getContext("2d");
    if (faceCtx) {
      drawNoobFace(faceCtx, currentExpr);
      faceTex = track(new THREE.CanvasTexture(faceCanvas));
      faceTex.colorSpace = THREE.SRGBColorSpace;
      faceTex.needsUpdate = true;
    }
  }
  const faceArcGeo = track(
    new THREE.CylinderGeometry(0.0905, 0.0905, 0.108, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
  );
  const faceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.02,
      ...(faceTex ? { map: faceTex } : {}),
    }),
  );
  const faceMesh = new THREE.Mesh(faceArcGeo, faceMat);
  faceMesh.position.set(0, 0.078, 0);
  headPivot.add(faceMesh);

  // 5. Left & Right Yellow Blocky Arms (pivoted at shoulders)
  const armGeo = track(new THREE.BoxGeometry(0.078, 0.19, 0.078));
  armGeo.translate(0, -0.078, 0);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.146, 0.185, 0.005);
  leftArmPivot.add(new THREE.Mesh(armGeo, yellowMat));
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.146, 0.185, 0.005);
  rightArmPivot.add(new THREE.Mesh(armGeo, yellowMat));
  torsoPivot.add(rightArmPivot);

  // 6. Glowing Horizontal Smartphone held in front of chest/hands
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(0, 0.132, 0.175);
  phoneGroup.rotation.x = -0.58;
  torsoPivot.add(phoneGroup);

  const phoneBodyGeo = track(new THREE.BoxGeometry(0.168, 0.092, 0.016));
  phoneGroup.add(new THREE.Mesh(phoneBodyGeo, phoneBodyMat));

  const screenGeo = track(new THREE.PlaneGeometry(0.15, 0.076));
  const screenMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
    }),
  );
  // Load actual The Last Host poster onto the 3D phone screen in browser (same-origin, CSP-safe)
  if (typeof window !== "undefined" && typeof Image !== "undefined") {
    const loader = new THREE.TextureLoader();
    loader.load(
      "/projects/the-last-host/poster.jpg",
      (loadedTex) => {
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        screenMat.color.setHex(0xffffff);
        screenMat.map = loadedTex;
        screenMat.needsUpdate = true;
        disposables.push(loadedTex);
      },
      undefined,
      () => {},
    );
  }
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0, -0.009);
  screenMesh.rotation.y = Math.PI; // Faces back toward the Noob & slightly up toward camera
  phoneGroup.add(screenMesh);

  // Outer back-of-phone camera bump + subtle cyan game-logo glow visible from behind
  const phoneBackGlowGeo = track(new THREE.PlaneGeometry(0.19, 0.12));
  const glowTex = createGlowTexture();
  if (glowTex) track(glowTex);
  const screenGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      ...(glowTex ? { map: glowTex } : {}),
    }),
  );
  const screenGlow = new THREE.Mesh(phoneBackGlowGeo, screenGlowMat);
  screenGlow.position.set(0, 0.01, -0.025);
  phoneGroup.add(screenGlow);

  // 7. Grounded contact shadow (on root so it never lifts during hops)
  const shadowTex = createShadowTexture();
  let shadowMesh: THREE.Mesh | null = null;
  if (shadowTex) {
    track(shadowTex);
    const shadowGeo = track(new THREE.PlaneGeometry(0.54, 0.54));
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

  // 8. Generous invisible hit sphere inside characterGroup
  const hitGeo = track(new THREE.SphereGeometry(0.34, 10, 8));
  const hitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.name = "the-last-host-noob-hit";
  hitTarget.position.set(0, 0.22, 0.04);
  characterGroup.add(hitTarget);

  return {
    root,
    characterGroup,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    phoneGroup,
    screenGlowMat,
    shadowMesh,
    hitTarget,
    getExpression() {
      return currentExpr;
    },
    setExpression(expr: NoobExpression) {
      if (expr === currentExpr) return;
      currentExpr = expr;
      if (faceCtx && faceTex) {
        drawNoobFace(faceCtx, expr);
        faceTex.needsUpdate = true;
      }
    },
    setHighlight(amount: number) {
      const c = THREE.MathUtils.clamp(amount, 0, 1);
      yellowMat.emissive.setRGB(0.26 * c, 0.2 * c, 0.04 * c);
      blueMat.emissive.setRGB(0.06 * c, 0.14 * c, 0.28 * c);
    },
    dispose() {
      disposables.forEach((r) => r.dispose());
    },
  };
}
