import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import { TRIPORA_EVENT_DESCRIPTOR } from "./eventRegistry";
import { createPulseRing, createStarSparkTexture } from "./eventVfx";
import { createTripOraCarModel } from "./tripOraCarModel";
import type { MapEventActionCue, MapEventActor, MapEventLifecycle, MapEventUpdateContext } from "./types";

/**
 * Real overland corridor waypoints from Hat Yai / Songkhla (TH-90) to Bangkok (TH-10).
 * Keeps the 3D pod-car smoothly on Thailand's peninsula and central plain without crossing sea.
 */
export const TRIPORA_ROUTE_WAYPOINTS: readonly { readonly lng: number; readonly lat: number }[] = [
  { lng: 100.4747, lat: 7.0087 }, // Hat Yai, Songkhla
  { lng: 100.074, lat: 7.6167 }, // Phatthalung
  { lng: 99.68, lat: 8.165 }, // Thung Song, Nakhon Si Thammarat
  { lng: 99.326, lat: 9.1382 }, // Surat Thani
  { lng: 99.18, lat: 10.493 }, // Chumphon
  { lng: 99.7973, lat: 11.8126 }, // Prachuap Khiri Khan
  { lng: 99.9577, lat: 12.5684 }, // Hua Hin / Phetchaburi
  { lng: 100.274, lat: 13.5475 }, // Samut Sakhon
  { lng: 100.5018, lat: 13.7563 }, // Bangkok
];

const ENTER_DURATION_SEC = 0.45;
const DRIVE_DURATION_SEC = 18;
const ARRIVAL_PAUSE_SEC = 2.8;
const EXIT_DURATION_SEC = 0.45;
const CLICK_JUMP_DURATION_SEC = 0.45;
const REDUCED_MOTION_PROGRESS = 0.56;
const MAX_PARTICLES = 36;
const PUFF_INTERVAL_SEC = 0.14;

interface Particle {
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

export function createTripOraEvent(options: {
  surfaceY: number;
  onAction?: (cue: MapEventActionCue) => void;
}): MapEventActor {
  const { surfaceY, onAction } = options;
  const root = new THREE.Group();
  root.name = "map-event-trip-ora";
  root.visible = false;

  const rig = createTripOraCarModel();
  root.add(rig.root);

  // Expanding warm-gold check-in pulse ring on spawn, Bangkok arrival, and click
  const pulseRing = createPulseRing(0xf59e0b, 0.58, 0.65);
  root.add(pulseRing.mesh);

  // Project route waypoints to ThailandMap 3D coordinates: (p.x, surfaceY, -p.y)
  const routePoints = TRIPORA_ROUTE_WAYPOINTS.map((wp) => {
    const projected = projectLngLat(wp);
    return new THREE.Vector3(projected.x, surfaceY, -projected.y);
  });
  const curve = new THREE.CatmullRomCurve3(routePoints, false, "centripetal", 0.5);
  const routeLength = curve.getLength();

  // Pooled particle VFX (driving exhaust puffs + click/check-in sparkles)
  const particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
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
  const particlePositions = new Float32Array(MAX_PARTICLES * 3);
  const particleColors = new Float32Array(MAX_PARTICLES * 3);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particlePositions[i * 3 + 1] = -999;
  }
  const particleGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(particlePositions, 3);
  const colAttr = new THREE.BufferAttribute(particleColors, 3);
  particleGeo.setAttribute("position", posAttr);
  particleGeo.setAttribute("color", colAttr);

  const particleTex = createStarSparkTexture();
  const particleMat = new THREE.PointsMaterial({
    size: 0.18,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.NormalBlending,
    ...(particleTex ? { map: particleTex } : {}),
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

  const spawnBurst = (count: number) => {
    const cx = rig.root.position.x;
    const cy = rig.root.position.y + 0.2;
    const cz = rig.root.position.z;
    const palette: readonly [number, number, number][] = [
      [0.98, 0.75, 0.15], // warm gold
      [0.95, 0.43, 0.13], // hamster orange
      [1.0, 0.97, 0.88], // warm cream
    ];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.22;
      const speed = 0.42 + (i % 3) * 0.16;
      const [r, g, b] = palette[i % palette.length]!;
      spawnParticle(
        cx,
        cy,
        cz,
        Math.cos(angle) * speed,
        0.55 + (i % 4) * 0.14,
        Math.sin(angle) * speed,
        0.65 + (i % 3) * 0.1,
        r,
        g,
        b,
      );
    }
  };

  // Lifecycle & motion state
  let lifecycle: MapEventLifecycle = "idle";
  let subPhase: "drive" | "arrival" = "drive";
  let phaseElapsed = 0;
  let u = 0;
  let lastYaw = 0;
  let bankAngle = 0;
  let hoverTarget = 0;
  let hoverAmount = 0;
  let clickJumpTimer = 0;
  let puffTimer = 0;
  let engineCueTimer = 0;
  let wasReducedMotion = false;

  // Reusable scratch vectors (zero per-frame allocations)
  const scratchPos = new THREE.Vector3();
  const scratchTan = new THREE.Vector3();
  const prevPos = new THREE.Vector3();

  const applyPoseAt = (progress: number, initYaw = false) => {
    curve.getPointAt(progress, scratchPos);
    curve.getTangentAt(progress, scratchTan);
    rig.root.position.copy(scratchPos);
    const yaw = Math.atan2(scratchTan.x, scratchTan.z);
    rig.root.rotation.y = yaw;
    if (initYaw) lastYaw = yaw;
    return yaw;
  };

  applyPoseAt(0, true);
  prevPos.copy(rig.root.position);

  const updateParticles = (dtSec: number, clearAll: boolean): boolean => {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i]!;
      if (clearAll) {
        p.active = false;
      }
      if (!p.active) {
        particlePositions[i * 3 + 1] = -999;
        continue;
      }
      p.age += dtSec;
      if (p.age >= p.life) {
        p.active = false;
        particlePositions[i * 3 + 1] = -999;
        continue;
      }
      anyActive = true;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.z += p.vz * dtSec;
      p.vy -= 0.45 * dtSec;
      const fade = 1 - p.age / p.life;
      particlePositions[i * 3] = p.x;
      particlePositions[i * 3 + 1] = p.y;
      particlePositions[i * 3 + 2] = p.z;
      particleColors[i * 3] = p.r * fade;
      particleColors[i * 3 + 1] = p.g * fade;
      particleColors[i * 3 + 2] = p.b * fade;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    return anyActive;
  };

  const resetHopAndBody = () => {
    rig.carGroup.position.y = 0;
    rig.carGroup.scale.set(1, 1, 1);
    rig.bodyGroup.position.y = 0;
    rig.bodyGroup.rotation.z = 0;
    if (rig.shadowMesh) rig.shadowMesh.scale.set(1, 1, 1);
  };

  return {
    id: TRIPORA_EVENT_DESCRIPTOR.id,
    descriptor: TRIPORA_EVENT_DESCRIPTOR,
    root,
    hitTargets: [rig.hitTarget],

    get state(): MapEventLifecycle {
      return lifecycle;
    },

    start() {
      lifecycle = "entering";
      subPhase = "drive";
      phaseElapsed = 0;
      u = 0;
      bankAngle = 0;
      clickJumpTimer = 0;
      puffTimer = 0;
      engineCueTimer = 0;
      root.visible = true;
      rig.root.scale.setScalar(0.01);
      resetHopAndBody();
      applyPoseAt(0, true);
      prevPos.copy(rig.root.position);
      pulseRing.trigger(rig.root.position.x, rig.root.position.y + 0.02, rig.root.position.z, 0xf26d21);
      spawnBurst(8);
    },

    stop() {
      lifecycle = "idle";
      phaseElapsed = 0;
      hoverTarget = 0;
      hoverAmount = 0;
      clickJumpTimer = 0;
      puffTimer = 0;
      engineCueTimer = 0;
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
        const changed = !wasReducedMotion || hoverAmount !== hoverTarget || clickJumpTimer > 0 || lifecycle !== "active";
        wasReducedMotion = true;
        lifecycle = "active";
        root.visible = true;
        clickJumpTimer = 0;
        hoverAmount = hoverTarget;
        rig.setHighlight(hoverAmount);
        rig.root.scale.setScalar(1 + 0.12 * hoverAmount);
        resetHopAndBody();
        applyPoseAt(REDUCED_MOTION_PROGRESS, true);
        pulseRing.reset();
        updateParticles(0, true);
        return changed;
      }
      wasReducedMotion = false;

      // Smooth hover lift & paint highlight even when driving is paused
      const hoverLerp = Math.min(1, dt * 12);
      const prevHover = hoverAmount;
      hoverAmount += (hoverTarget - hoverAmount) * hoverLerp;
      if (Math.abs(hoverTarget - hoverAmount) < 0.002) hoverAmount = hoverTarget;
      rig.setHighlight(hoverAmount);

      let lifecycleScale = 1;
      let moving = false;
      let speedNorm = 0;

      if (!ctx.paused) {
        phaseElapsed += dt;

        if (lifecycle === "entering") {
          const t = Math.min(1, phaseElapsed / ENTER_DURATION_SEC);
          lifecycleScale = Math.max(0.01, easeOutBack(t));
          applyPoseAt(0, true);
          if (t >= 1) {
            lifecycle = "active";
            subPhase = "drive";
            phaseElapsed = 0;
          }
        } else if (lifecycle === "active") {
          if (subPhase === "drive") {
            moving = true;
            const t = Math.min(1, phaseElapsed / DRIVE_DURATION_SEC);
            u = smoothstep01(t);
            prevPos.copy(rig.root.position);
            const yaw = applyPoseAt(u, false);
            const distMoved = rig.root.position.distanceTo(prevPos);

            // Spin all 4 wheels proportionally to arc distance moved
            if (distMoved > 0.00001) {
              const spinDelta = distMoved / rig.wheelRadius;
              for (const wheel of rig.wheels) {
                wheel.rotation.x += spinDelta;
              }
            }

            // Subtle playful cornering bank
            let yawDelta = yaw - lastYaw;
            if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
            if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
            lastYaw = yaw;
            const targetBank = dt > 0 ? THREE.MathUtils.clamp(-(yawDelta / dt) * 0.14, -0.18, 0.18) : 0;
            bankAngle += (targetBank - bankAngle) * Math.min(1, dt * 8);

            speedNorm = dt > 0 ? Math.min(1, distMoved / (dt * (routeLength / DRIVE_DURATION_SEC) + 1e-5)) : 0;

            // Soft warm-cream exhaust puff trail behind rear bumper
            puffTimer += dt;
            if (puffTimer >= PUFF_INTERVAL_SEC) {
              puffTimer = 0;
              const backX = -Math.sin(yaw) * 0.24;
              const backZ = -Math.cos(yaw) * 0.24;
              spawnParticle(
                rig.root.position.x + backX,
                rig.root.position.y + 0.06,
                rig.root.position.z + backZ,
                backX * 0.25,
                0.24,
                backZ * 0.25,
                0.62,
                0.99,
                0.96,
                0.9,
              );
            }

            engineCueTimer += dt;
            if (engineCueTimer >= 0.48) {
              engineCueTimer = 0;
              onAction?.("car-drive-purr");
            }

            if (t >= 1) {
              subPhase = "arrival";
              phaseElapsed = 0;
              onAction?.("car-arrive");
              pulseRing.trigger(rig.root.position.x, rig.root.position.y + 0.02, rig.root.position.z, 0xfbbf24);
              spawnBurst(10);
            }
          } else {
            // Arrived in Bangkok: settle bank & pause happily before exiting
            u = 1;
            applyPoseAt(1, false);
            bankAngle += (0 - bankAngle) * Math.min(1, dt * 8);
            if (phaseElapsed >= ARRIVAL_PAUSE_SEC && !ctx.holdExit) {
              lifecycle = "exiting";
              phaseElapsed = 0;
              spawnBurst(8);
            }
          }
        } else if (lifecycle === "exiting") {
          const t = Math.min(1, phaseElapsed / EXIT_DURATION_SEC);
          lifecycleScale = Math.max(0.001, 1 - smoothstep01(t));
          if (t >= 1) {
            lifecycle = "finished";
            hoverTarget = 0;
            hoverAmount = 0;
            clickJumpTimer = 0;
            resetHopAndBody();
            rig.root.scale.setScalar(0.001);
            const particlesActive = updateParticles(dt, false);
            root.visible = particlesActive;
            return true;
          }
        }
      }

      // Always assign (never accumulate +=) so paused clicks never detach body from wheels!
      const bob = !ctx.paused
        ? (moving ? Math.sin(ctx.timeSec * 15) * 0.009 * speedNorm : Math.sin(ctx.timeSec * 3.5) * 0.004)
        : 0;
      rig.bodyGroup.position.y = bob;
      rig.bodyGroup.rotation.z = bankAngle;
      rig.antennaPivot.rotation.x = -0.18 * speedNorm + (!ctx.paused ? Math.sin(ctx.timeSec * 9) * 0.06 : 0);
      rig.antennaPivot.rotation.z = -bankAngle * 1.4;

      // Celebratory squash-and-stretch hop lifts the WHOLE carGroup (body + all 4 wheels together)
      let jumping = false;
      let hopHeight = 0;
      let squash = 1;
      let stretch = 1;
      if (clickJumpTimer > 0) {
        jumping = true;
        clickJumpTimer = Math.max(0, clickJumpTimer - dt);
        const progress = 1 - clickJumpTimer / CLICK_JUMP_DURATION_SEC;
        const hop = Math.sin(progress * Math.PI);
        hopHeight = hop * 0.16;
        stretch = 1 + hop * 0.13;
        squash = 1 / Math.sqrt(stretch);
      }
      rig.carGroup.position.y = hopHeight;
      rig.carGroup.scale.set(squash, stretch, squash);
      if (rig.shadowMesh) {
        const shadowScale = 1 - (hopHeight / 0.16) * 0.25;
        rig.shadowMesh.scale.set(shadowScale, 1, shadowScale);
      }

      rig.root.scale.setScalar(lifecycleScale * (1 + 0.14 * hoverAmount));

      const particlesActive = updateParticles(dt, false);
      const ringActive = pulseRing.update(dt);
      const hoverChanged = Math.abs(prevHover - hoverAmount) > 0.0001;
      return !ctx.paused || jumping || particlesActive || ringActive || hoverChanged;
    },

    getWorldAnchor(target: THREE.Vector3): THREE.Vector3 {
      return target.set(
        rig.root.position.x,
        rig.root.position.y + rig.carGroup.position.y + 0.34,
        rig.root.position.z,
      );
    },

    setHovered(hovered: boolean) {
      hoverTarget = hovered ? 1 : 0;
    },

    triggerClick() {
      if (!this.isInteractive()) return;
      clickJumpTimer = CLICK_JUMP_DURATION_SEC;
      pulseRing.trigger(rig.root.position.x, rig.root.position.y + 0.02, rig.root.position.z, 0xfbbf24);
      spawnBurst(14);
    },

    dispose() {
      rig.dispose();
      pulseRing.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      particleTex?.dispose();
    },
  };
}
