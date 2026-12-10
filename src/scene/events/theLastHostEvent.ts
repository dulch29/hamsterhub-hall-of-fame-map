import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import { THE_LAST_HOST_EVENT_DESCRIPTOR } from "./eventRegistry";
import { createPixelSpriteTexture, createPulseRing } from "./eventVfx";
import { createRobloxNoobModel, type NoobExpression } from "./theLastHostModel";
import type { MapEventActionCue, MapEventActor, MapEventLifecycle, MapEventUpdateContext } from "./types";

/** Nakhon Si Thammarat (TH-80) coordinates for The Last Host. */
export const THE_LAST_HOST_COORDS = { lng: 99.9631, lat: 8.4304 } as const;

const ENTER_DURATION_SEC = 0.45;
const ACTIVE_DURATION_SEC = 16.0;
const EXIT_DURATION_SEC = 0.45;
const CLICK_CELEBRATE_DURATION_SEC = 1.15;
const CLICK_HOP_DURATION_SEC = 0.48;
const MAX_PARTICLES = 40;

interface PixelParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
}

function smoothstep01(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function easeOutBack(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

export interface TheLastHostEventActor extends MapEventActor {
  getExpression(): NoobExpression;
}

export function createTheLastHostEvent(options: {
  surfaceY: number;
  onAction?: (cue: MapEventActionCue) => void;
}): TheLastHostEventActor {
  const { surfaceY, onAction } = options;
  const root = new THREE.Group();
  root.name = "map-event-the-last-host";
  root.visible = false;

  const projected = projectLngLat(THE_LAST_HOST_COORDS);
  const origin = new THREE.Vector3(projected.x, surfaceY, -projected.y);

  const rig = createRobloxNoobModel();
  rig.root.position.copy(origin);
  // Angle slightly toward the orthographic viewer so face expression & glowing phone read clearly
  rig.root.rotation.y = -0.38;
  root.add(rig.root);

  // Expanding gaming aura pulse ring on the ground
  const pulseRing = createPulseRing(0x38bdf8, 0.56, 0.65);
  root.add(pulseRing.mesh);

  // Pooled pixel sparks & victory confetti
  const particles: PixelParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    age: 0,
    life: 0.6,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    r: 1,
    g: 1,
    b: 1,
  }));
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  for (let i = 0; i < MAX_PARTICLES; i++) positions[i * 3 + 1] = -999;

  const particleGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  particleGeo.setAttribute("position", posAttr);
  particleGeo.setAttribute("color", colAttr);

  const pixelTex = createPixelSpriteTexture();
  const particleMat = new THREE.PointsMaterial({
    size: 0.15,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: THREE.NormalBlending,
    ...(pixelTex ? { map: pixelTex } : {}),
  });
  const particlePoints = new THREE.Points(particleGeo, particleMat);
  particlePoints.frustumCulled = false;
  particlePoints.renderOrder = 4;
  root.add(particlePoints);

  const spawnParticle = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const slot = particles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.life = life;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.r = r;
    slot.g = g;
    slot.b = b;
  };

  const spawnConfetti = (count: number, palette: readonly [number, number, number][]) => {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.19;
      const speed = 0.36 + (i % 4) * 0.14;
      const [r, g, b] = palette[i % palette.length]!;
      spawnParticle(
        origin.x,
        origin.y + 0.32,
        origin.z,
        Math.cos(angle) * speed,
        0.62 + (i % 3) * 0.18,
        Math.sin(angle) * speed,
        0.72 + (i % 3) * 0.1,
        r,
        g,
        b,
      );
    }
  };

  const VICTORY_PALETTE: readonly [number, number, number][] = [
    [0.98, 0.8, 0.15], // gold
    [0.22, 0.74, 0.97], // electric cyan
    [0.95, 0.43, 0.13], // orange
    [0.29, 0.87, 0.5], // emerald
  ];
  const GAMING_SPARK_PALETTE: readonly [number, number, number][] = [
    [0.22, 0.74, 0.97], // cyan
    [0.5, 0.55, 0.98], // indigo
  ];
  const PANIC_SPARK_PALETTE: readonly [number, number, number][] = [
    [0.98, 0.45, 0.09], // urgent orange
    [0.98, 0.8, 0.08], // alert yellow
  ];

  // State
  let lifecycle: MapEventLifecycle = "idle";
  let phaseElapsed = 0;
  let hoverTarget = 0;
  let hoverAmount = 0;
  let clickCelebrateTimer = 0;
  let clickHopTimer = 0;
  let sparkTimer = 0;
  let gameCueTimer = 0;
  let victoryBurstFired = false;
  let wasReducedMotion = false;

  const updateParticles = (dtSec: number, clearAll: boolean): boolean => {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i]!;
      if (clearAll) p.active = false;
      if (!p.active) {
        positions[i * 3 + 1] = -999;
        continue;
      }
      p.age += dtSec;
      if (p.age >= p.life) {
        p.active = false;
        positions[i * 3 + 1] = -999;
        continue;
      }
      anyActive = true;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.z += p.vz * dtSec;
      p.vy -= 0.6 * dtSec;
      const fade = 1 - p.age / p.life;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      colors[i * 3] = p.r * fade;
      colors[i * 3 + 1] = p.g * fade;
      colors[i * 3 + 2] = p.b * fade;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    return anyActive;
  };

  const applyIdleSeatedPose = () => {
    rig.characterGroup.position.y = 0;
    rig.characterGroup.scale.set(1, 1, 1);
    rig.torsoPivot.position.y = 0.088;
    rig.torsoPivot.rotation.set(0.14, 0, 0);
    rig.headPivot.rotation.set(0.22, 0, 0);
    rig.leftArmPivot.rotation.set(-1.05, 0.25, -0.18);
    rig.rightArmPivot.rotation.set(-1.05, -0.25, 0.18);
    rig.phoneGroup.position.set(0, 0.132, 0.175);
    rig.phoneGroup.rotation.set(-0.58, 0, 0);
    rig.screenGlowMat.opacity = 0.45;
    if (rig.shadowMesh) rig.shadowMesh.scale.set(1, 1, 1);
  };

  applyIdleSeatedPose();

  return {
    id: THE_LAST_HOST_EVENT_DESCRIPTOR.id,
    descriptor: THE_LAST_HOST_EVENT_DESCRIPTOR,
    root,
    hitTargets: [rig.hitTarget],

    get state(): MapEventLifecycle {
      return lifecycle;
    },

    getExpression(): NoobExpression {
      return rig.getExpression();
    },

    start() {
      lifecycle = "entering";
      phaseElapsed = 0;
      clickCelebrateTimer = 0;
      clickHopTimer = 0;
      sparkTimer = 0;
      gameCueTimer = 0;
      victoryBurstFired = false;
      root.visible = true;
      rig.root.scale.setScalar(0.01);
      rig.setExpression("classic");
      applyIdleSeatedPose();
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0x38bdf8);
      spawnConfetti(10, GAMING_SPARK_PALETTE);
    },

    stop() {
      lifecycle = "idle";
      phaseElapsed = 0;
      hoverTarget = 0;
      hoverAmount = 0;
      clickCelebrateTimer = 0;
      clickHopTimer = 0;
      gameCueTimer = 0;
      root.visible = false;
      pulseRing.reset();
      updateParticles(0, true);
    },

    isInteractive() {
      return lifecycle === "entering" || lifecycle === "active";
    },

    update(ctx: MapEventUpdateContext): boolean {
      const dt = Math.min(Math.max(ctx.dtSec, 0), 0.064);

      if (lifecycle === "idle" || lifecycle === "finished") {
        const particlesActive = updateParticles(dt, false);
        const ringActive = pulseRing.update(dt);
        root.visible = particlesActive || ringActive;
        return particlesActive || ringActive;
      }

      if (ctx.reducedMotion) {
        const changed = !wasReducedMotion || hoverAmount !== hoverTarget || clickHopTimer > 0 || lifecycle !== "active";
        wasReducedMotion = true;
        lifecycle = "active";
        root.visible = true;
        clickHopTimer = 0;
        clickCelebrateTimer = 0;
        hoverAmount = hoverTarget;
        rig.setExpression("classic");
        rig.setHighlight(hoverAmount);
        rig.root.scale.setScalar(1 + 0.12 * hoverAmount);
        applyIdleSeatedPose();
        pulseRing.reset();
        updateParticles(0, true);
        return changed;
      }
      wasReducedMotion = false;

      // Smooth hover highlight & lift
      const hoverLerp = Math.min(1, dt * 12);
      const prevHover = hoverAmount;
      hoverAmount += (hoverTarget - hoverAmount) * hoverLerp;
      if (Math.abs(hoverTarget - hoverAmount) < 0.002) hoverAmount = hoverTarget;
      rig.setHighlight(hoverAmount);

      let lifecycleScale = 1;
      let expr: NoobExpression = "focused";
      let torsoPitch = 0.18;
      let torsoRoll = 0;
      let headPitch = 0.25;
      let headYaw = 0;
      let leftArmX = -1.08;
      let rightArmX = -1.08;
      let leftArmZ = -0.18;
      let rightArmZ = 0.18;
      let phoneRoll = 0;
      let bob = 0;
      let glowOpacity = 0.45;

      if (!ctx.paused) {
        phaseElapsed += dt;

        if (lifecycle === "entering") {
          const t = Math.min(1, phaseElapsed / ENTER_DURATION_SEC);
          lifecycleScale = Math.max(0.01, easeOutBack(t));
          expr = "classic";
          if (t >= 1) {
            lifecycle = "active";
            phaseElapsed = 0;
          }
        } else if (lifecycle === "active") {
          const tSec = phaseElapsed;
          if (tSec < 5.0) {
            // Act 1: Focused intense tapping on phone
            expr = "focused";
            const mash = Math.sin(ctx.timeSec * 22);
            torsoPitch = 0.22 + Math.sin(ctx.timeSec * 6) * 0.03;
            headPitch = 0.28 + Math.sin(ctx.timeSec * 12) * 0.03;
            leftArmX = -1.08 + mash * 0.1;
            rightArmX = -1.08 - mash * 0.1;
            bob = Math.abs(Math.sin(ctx.timeSec * 8)) * 0.006;
            glowOpacity = 0.5 + 0.18 * Math.sin(ctx.timeSec * 10);

            sparkTimer += dt;
            if (sparkTimer >= 0.34) {
              sparkTimer = 0;
              const [r, g, b] = GAMING_SPARK_PALETTE[Math.floor(ctx.timeSec * 5) % GAMING_SPARK_PALETTE.length]!;
              spawnParticle(
                origin.x + (Math.sin(ctx.timeSec * 7) * 0.08),
                origin.y + 0.24,
                origin.z + 0.12,
                Math.sin(ctx.timeSec * 13) * 0.12,
                0.42,
                Math.cos(ctx.timeSec * 11) * 0.12,
                0.55,
                r,
                g,
                b,
              );
            }
            gameCueTimer += dt;
            if (gameCueTimer >= 0.42) {
              gameCueTimer = 0;
              onAction?.("game-tap");
            }
          } else if (tSec < 9.5) {
            // Act 2: Panic / Boss Dodge! Wide eyes + sweat drop + leaning side to side
            expr = "panic";
            const lean = Math.sin(ctx.timeSec * 7.5);
            const mash = Math.sin(ctx.timeSec * 30);
            torsoPitch = 0.26;
            torsoRoll = lean * 0.22;
            headPitch = 0.2;
            headYaw = -lean * 0.18;
            leftArmX = -1.14 + mash * 0.14;
            rightArmX = -1.14 - mash * 0.14;
            phoneRoll = lean * 0.3;
            bob = Math.abs(Math.sin(ctx.timeSec * 16)) * 0.011;
            glowOpacity = 0.65 + 0.25 * Math.sin(ctx.timeSec * 18);

            gameCueTimer += dt;
            if (gameCueTimer >= 0.55) {
              gameCueTimer = 0;
              onAction?.("game-panic");
            }

            sparkTimer += dt;
            if (sparkTimer >= 0.24) {
              sparkTimer = 0;
              const [r, g, b] = PANIC_SPARK_PALETTE[Math.floor(ctx.timeSec * 7) % PANIC_SPARK_PALETTE.length]!;
              spawnParticle(
                origin.x + (lean > 0 ? 0.12 : -0.12),
                origin.y + 0.42,
                origin.z,
                lean * 0.22,
                0.48,
                0.08,
                0.48,
                r,
                g,
                b,
              );
            }
          } else if (tSec < 13.0) {
            // Act 3: Final clutch push — super fast focus!
            expr = "focused";
            const mash = Math.sin(ctx.timeSec * 34);
            torsoPitch = 0.3;
            headPitch = 0.32;
            leftArmX = -1.12 + mash * 0.13;
            rightArmX = -1.12 - mash * 0.13;
            bob = Math.abs(Math.sin(ctx.timeSec * 14)) * 0.009;
            glowOpacity = 0.72 + 0.2 * Math.sin(ctx.timeSec * 22);
            gameCueTimer += dt;
            if (gameCueTimer >= 0.32) {
              gameCueTimer = 0;
              onAction?.("game-tap");
            }
          } else {
            // Act 4: Stage Clear Victory! Star eyes + arms cheering + confetti!
            expr = "victory";
            if (!victoryBurstFired) {
              victoryBurstFired = true;
              spawnConfetti(14, VICTORY_PALETTE);
              pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0xfbbf24);
              onAction?.("game-victory");
            }
            const cheer = Math.sin(ctx.timeSec * 12);
            torsoPitch = -0.06;
            headPitch = -0.1;
            leftArmX = -2.65 + cheer * 0.18;
            rightArmX = -2.65 - cheer * 0.18;
            leftArmZ = -0.32;
            rightArmZ = 0.32;
            bob = Math.abs(Math.sin(ctx.timeSec * 10)) * 0.025;
            glowOpacity = 0.55;
          }

          if (phaseElapsed >= ACTIVE_DURATION_SEC && !ctx.holdExit) {
            lifecycle = "exiting";
            phaseElapsed = 0;
            spawnConfetti(8, GAMING_SPARK_PALETTE);
          }
        } else if (lifecycle === "exiting") {
          const t = Math.min(1, phaseElapsed / EXIT_DURATION_SEC);
          lifecycleScale = Math.max(0.001, 1 - smoothstep01(t));
          expr = "victory";
          if (t >= 1) {
            lifecycle = "finished";
            hoverTarget = 0;
            hoverAmount = 0;
            clickHopTimer = 0;
            clickCelebrateTimer = 0;
            applyIdleSeatedPose();
            rig.root.scale.setScalar(0.001);
            const particlesActive = updateParticles(dt, false);
            const ringActive = pulseRing.update(dt);
            root.visible = particlesActive || ringActive;
            return true;
          }
        }
      }

      // Override expression & cheer pose briefly when clicked!
      let celebrating = false;
      if (clickCelebrateTimer > 0) {
        celebrating = true;
        clickCelebrateTimer = Math.max(0, clickCelebrateTimer - dt);
        expr = "victory";
        const wave = Math.sin(ctx.timeSec * 16);
        torsoPitch = -0.08;
        headPitch = -0.12;
        leftArmX = -2.7 + wave * 0.2;
        rightArmX = -2.7 - wave * 0.2;
        leftArmZ = -0.35;
        rightArmZ = 0.35;
      }

      rig.setExpression(expr);

      // Explicit assignments (never +=) so paused clicks never drift upward!
      rig.torsoPivot.position.y = 0.088 + bob;
      rig.torsoPivot.rotation.set(torsoPitch, 0, torsoRoll);
      rig.headPivot.rotation.set(headPitch, headYaw, -torsoRoll * 0.35);
      rig.leftArmPivot.rotation.set(leftArmX, 0.25, leftArmZ);
      rig.rightArmPivot.rotation.set(rightArmX, -0.25, rightArmZ);
      rig.phoneGroup.rotation.set(-0.58, 0, phoneRoll);
      rig.screenGlowMat.opacity = glowOpacity;

      // Celebratory hop lifts the WHOLE characterGroup together
      let hopping = false;
      let hopHeight = 0;
      let squash = 1;
      let stretch = 1;
      if (clickHopTimer > 0) {
        hopping = true;
        clickHopTimer = Math.max(0, clickHopTimer - dt);
        const progress = 1 - clickHopTimer / CLICK_HOP_DURATION_SEC;
        const hop = Math.sin(progress * Math.PI);
        hopHeight = hop * 0.17;
        stretch = 1 + hop * 0.12;
        squash = 1 / Math.sqrt(stretch);
      }
      rig.characterGroup.position.y = hopHeight;
      rig.characterGroup.scale.set(squash, stretch, squash);
      if (rig.shadowMesh) {
        const s = 1 - (hopHeight / 0.17) * 0.24;
        rig.shadowMesh.scale.set(s, 1, s);
      }

      rig.root.scale.setScalar(lifecycleScale * (1 + 0.14 * hoverAmount));

      const particlesActive = updateParticles(dt, false);
      const ringActive = pulseRing.update(dt);
      const hoverChanged = Math.abs(prevHover - hoverAmount) > 0.0001;
      return !ctx.paused || hopping || celebrating || particlesActive || ringActive || hoverChanged;
    },

    getWorldAnchor(target: THREE.Vector3): THREE.Vector3 {
      return target.set(
        origin.x,
        origin.y + rig.characterGroup.position.y + 0.42,
        origin.z,
      );
    },

    setHovered(hovered: boolean) {
      hoverTarget = hovered ? 1 : 0;
    },

    triggerClick() {
      if (!this.isInteractive()) return;
      clickCelebrateTimer = CLICK_CELEBRATE_DURATION_SEC;
      clickHopTimer = CLICK_HOP_DURATION_SEC;
      rig.setExpression("victory");
      spawnConfetti(16, VICTORY_PALETTE);
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0xfbbf24);
    },

    dispose() {
      rig.dispose();
      pulseRing.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      pixelTex?.dispose();
    },
  };
}
