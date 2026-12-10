import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import { ESCAPE_ROLLING_EVENT_DESCRIPTOR } from "./eventRegistry";
import { createEscapeRollingModel } from "./escapeRollingModel";
import { createPulseRing, createStarSparkTexture } from "./eventVfx";
import type { MapEventActionCue, MapEventActor, MapEventLifecycle, MapEventUpdateContext } from "./types";

/** Open coastal spot west-southwest of Bangkok (TH-10) pin so the steaming hotpot stands clear. */
export const ESCAPE_ROLLING_COORDS = { lng: 100.12, lat: 13.66 } as const;

const ENTER_DURATION_SEC = 0.45;
const ACTIVE_DURATION_SEC = 15.5;
const EXIT_DURATION_SEC = 0.45;
const LAP_DURATION_SEC = 3.2;
const JUMPS_PER_LAP = 4;
const ORBIT_RADIUS = 0.115;
const BASE_MEATBALL_Y = 0.225;
const CLICK_HOP_DURATION_SEC = 0.46;
const MAX_PARTICLES = 38;

interface SplashSpark {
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

export function createEscapeRollingEvent(options: {
  surfaceY: number;
  onAction?: (cue: MapEventActionCue) => void;
}): MapEventActor {
  const { surfaceY, onAction } = options;
  const root = new THREE.Group();
  root.name = "map-event-escape-rolling";
  root.visible = false;

  const projected = projectLngLat(ESCAPE_ROLLING_COORDS);
  const origin = new THREE.Vector3(projected.x, surfaceY, -projected.y);

  const rig = createEscapeRollingModel();
  rig.root.position.copy(origin);
  root.add(rig.root);

  const pulseRing = createPulseRing(0xf97316, 0.6, 0.64);
  root.add(pulseRing.mesh);

  // Pooled golden broth & steam sparks
  const particles: SplashSpark[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    age: 0,
    life: 0.5,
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

  const starTex = createStarSparkTexture();
  const particleMat = new THREE.PointsMaterial({
    size: 0.17,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: THREE.NormalBlending,
    ...(starTex ? { map: starTex } : {}),
  });
  const particlePoints = new THREE.Points(particleGeo, particleMat);
  particlePoints.frustumCulled = false;
  particlePoints.renderOrder = 6;
  root.add(particlePoints);

  const spawnSparks = (count: number, offsetX = 0, offsetY = 0.24, offsetZ = 0) => {
    const palette: readonly [number, number, number][] = [
      [0.98, 0.57, 0.24], // warm suki orange
      [0.99, 0.85, 0.3], // golden broth droplet
      [0.97, 0.98, 0.99], // crisp steam white
    ];
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = particles[i]!;
      if (p.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + (spawned % 3) * 0.22;
      const speed = 0.34 + (spawned % 4) * 0.13;
      const [r, g, b] = palette[spawned % palette.length]!;
      p.active = true;
      p.age = 0;
      p.life = 0.42 + (spawned % 3) * 0.08;
      p.x = origin.x + offsetX;
      p.y = origin.y + offsetY;
      p.z = origin.z + offsetZ;
      p.vx = Math.cos(angle) * speed;
      p.vy = 0.48 + (spawned % 3) * 0.16;
      p.vz = Math.sin(angle) * speed;
      p.r = r;
      p.g = g;
      p.b = b;
      spawned++;
    }
  };

  // State
  let lifecycle: MapEventLifecycle = "idle";
  let phaseElapsed = 0;
  let hoverTarget = 0;
  let hoverAmount = 0;
  let clickHopTimer = 0;
  let lastJumpBeat = -1;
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
      p.vy -= 0.72 * dtSec;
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

  const applyPoisedPose = () => {
    rig.stageGroup.position.y = 0;
    rig.stageGroup.scale.set(1, 1, 1);
    rig.veggieOrbitGroup.rotation.set(0, 0.35, 0);
    rig.meatballGroup.position.set(0.06, BASE_MEATBALL_Y + 0.11, 0.08);
    rig.meatballGroup.rotation.set(0, 0.3, 0);
    rig.meatballBodyGroup.scale.set(0.96, 1.06, 0.96);
    rig.meatballBodyGroup.rotation.set(0, 0, 0);
    for (const b of rig.brothBubbles) {
      b.mesh.scale.setScalar(0.75);
      b.mesh.position.set(b.x, 0.184, b.z);
    }
    for (const puff of rig.steamPuffs) {
      const h = puff.phaseOffset;
      puff.mesh.position.set(
        Math.cos(puff.angle) * puff.radius,
        0.22 + h * 0.22,
        Math.sin(puff.angle) * puff.radius,
      );
      puff.mesh.scale.setScalar(0.55 + h * 0.85);
      puff.mat.opacity = Math.sin(h * Math.PI) * 0.42;
    }
    if (rig.shadowMesh) rig.shadowMesh.scale.set(1, 1, 1);
  };

  applyPoisedPose();

  return {
    id: ESCAPE_ROLLING_EVENT_DESCRIPTOR.id,
    descriptor: ESCAPE_ROLLING_EVENT_DESCRIPTOR,
    root,
    hitTargets: [rig.hitTarget],

    get state(): MapEventLifecycle {
      return lifecycle;
    },

    start() {
      lifecycle = "entering";
      phaseElapsed = 0;
      clickHopTimer = 0;
      lastJumpBeat = -1;
      root.visible = true;
      rig.root.scale.setScalar(0.01);
      applyPoisedPose();
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0xf97316);
      spawnSparks(10);
    },

    stop() {
      lifecycle = "idle";
      phaseElapsed = 0;
      hoverTarget = 0;
      hoverAmount = 0;
      clickHopTimer = 0;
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
        hoverAmount = hoverTarget;
        rig.setHighlight(hoverAmount);
        rig.root.scale.setScalar(1 + 0.12 * hoverAmount);
        applyPoisedPose();
        pulseRing.reset();
        updateParticles(0, true);
        return changed;
      }
      wasReducedMotion = false;

      const hoverLerp = Math.min(1, dt * 12);
      const prevHover = hoverAmount;
      hoverAmount += (hoverTarget - hoverAmount) * hoverLerp;
      if (Math.abs(hoverTarget - hoverAmount) < 0.002) hoverAmount = hoverTarget;
      rig.setHighlight(hoverAmount);

      let lifecycleScale = 1;
      let veggieRotY = 0.35;
      let meatballX = 0.06;
      let meatballY = BASE_MEATBALL_Y + 0.11;
      let meatballZ = 0.08;
      let meatballFacingY = 0.3;
      let meatballRollX = 0;
      let meatballScaleX = 1;
      let meatballScaleY = 1;
      let meatballScaleZ = 1;

      if (!ctx.paused) {
        phaseElapsed += dt;

        if (lifecycle === "entering") {
          const t = Math.min(1, phaseElapsed / ENTER_DURATION_SEC);
          lifecycleScale = Math.max(0.01, easeOutBack(t));
          if (t >= 1) {
            lifecycle = "active";
            phaseElapsed = 0;
            lastJumpBeat = -1;
          }
        } else if (lifecycle === "active") {
          // Swirl veggies counter-clockwise in the boiling broth
          veggieRotY = -phaseElapsed * 0.55;

          // Panicked meatball orbits clockwise, jumping over each veggie!
          const orbitAngle = (phaseElapsed / LAP_DURATION_SEC) * Math.PI * 2;
          meatballX = Math.cos(orbitAngle) * ORBIT_RADIUS;
          meatballZ = Math.sin(orbitAngle) * ORBIT_RADIUS;
          // Face tangent direction of clockwise orbit
          meatballFacingY = -orbitAngle;

          const totalJumps = (phaseElapsed * JUMPS_PER_LAP) / LAP_DURATION_SEC;
          const jumpIndex = Math.floor(totalJumps);
          const jumpPhase = totalJumps - jumpIndex;
          const jumpArc = Math.sin(jumpPhase * Math.PI);
          meatballY = BASE_MEATBALL_Y + jumpArc * 0.145;

          // Squash on landing/takeoff, stretch in mid-air + forward tumble roll
          if (jumpPhase < 0.14 || jumpPhase > 0.86) {
            meatballScaleY = 0.8;
            meatballScaleX = 1.14;
            meatballScaleZ = 1.14;
          } else {
            meatballScaleY = 1 + jumpArc * 0.14;
            const inv = 1 / Math.sqrt(meatballScaleY);
            meatballScaleX = inv;
            meatballScaleZ = inv;
          }
          meatballRollX = jumpPhase * Math.PI * 2;

          if (lastJumpBeat !== jumpIndex) {
            lastJumpBeat = jumpIndex;
            spawnSparks(6, meatballX, 0.2, meatballZ);
            onAction?.("meatball-jump");
          }

          if (phaseElapsed >= ACTIVE_DURATION_SEC && !ctx.holdExit) {
            lifecycle = "exiting";
            phaseElapsed = 0;
            spawnSparks(10);
          }
        } else if (lifecycle === "exiting") {
          const t = Math.min(1, phaseElapsed / EXIT_DURATION_SEC);
          lifecycleScale = Math.max(0.001, 1 - smoothstep01(t));
          if (t >= 1) {
            lifecycle = "finished";
            hoverTarget = 0;
            hoverAmount = 0;
            clickHopTimer = 0;
            applyPoisedPose();
            rig.root.scale.setScalar(0.001);
            const particlesActive = updateParticles(dt, false);
            const ringActive = pulseRing.update(dt);
            root.visible = particlesActive || ringActive;
            return true;
          }
        }
      }

      // Apply hotpot, meatball, bubbles & steam transforms via explicit assignment (never +=)
      rig.veggieOrbitGroup.rotation.set(0, veggieRotY, 0);
      rig.veggieOrbitGroup.position.y = 0.185 + Math.sin(ctx.timeSec * 4.2) * 0.004;

      rig.meatballGroup.position.set(meatballX, meatballY, meatballZ);
      rig.meatballGroup.rotation.set(0, meatballFacingY, 0);
      rig.meatballBodyGroup.scale.set(meatballScaleX, meatballScaleY, meatballScaleZ);
      rig.meatballBodyGroup.rotation.set(meatballRollX, 0, 0);

      // Bubbling broth & warm stove glow pulse
      const boilTime = ctx.paused ? 0.5 : ctx.timeSec;
      rig.burnerGlowMat.emissiveIntensity =
        1.0 + 0.7 * hoverAmount + Math.sin(boilTime * 6.5) * 0.25;

      for (const b of rig.brothBubbles) {
        const bp = (boilTime * 1.15 + b.phaseOffset) % 1;
        const s = bp < 0.85 ? Math.sin((bp / 0.85) * Math.PI) : 0.01;
        b.mesh.scale.setScalar(Math.max(0.01, s));
        b.mesh.position.set(b.x, 0.182 + s * 0.008, b.z);
      }

      for (const puff of rig.steamPuffs) {
        const sp = (boilTime * 0.55 + puff.phaseOffset) % 1;
        const sway = Math.sin(boilTime * 2.4 + puff.angle) * 0.018;
        puff.mesh.position.set(
          Math.cos(puff.angle) * puff.radius + sway,
          0.19 + sp * 0.29,
          Math.sin(puff.angle) * puff.radius,
        );
        puff.mesh.scale.setScalar(0.45 + sp * 1.05);
        puff.mat.opacity = Math.sin(sp * Math.PI) * 0.45;
      }

      // Bounded click hop lifting entire stageGroup together
      let hopping = false;
      let hopHeight = 0;
      let squash = 1;
      let stretch = 1;
      if (clickHopTimer > 0) {
        hopping = true;
        clickHopTimer = Math.max(0, clickHopTimer - dt);
        const progress = 1 - clickHopTimer / CLICK_HOP_DURATION_SEC;
        const hop = Math.sin(progress * Math.PI);
        hopHeight = hop * 0.16;
        stretch = 1 + hop * 0.11;
        squash = 1 / Math.sqrt(stretch);
      }
      rig.stageGroup.position.y = hopHeight;
      rig.stageGroup.scale.set(squash, stretch, squash);
      if (rig.shadowMesh) {
        const s = 1 - (hopHeight / 0.16) * 0.24;
        rig.shadowMesh.scale.set(s, 1, s);
      }

      rig.root.scale.setScalar(lifecycleScale * (1 + 0.14 * hoverAmount));

      const particlesActive = updateParticles(dt, false);
      const ringActive = pulseRing.update(dt);
      const hoverChanged = Math.abs(prevHover - hoverAmount) > 0.0001;
      return !ctx.paused || hopping || particlesActive || ringActive || hoverChanged;
    },

    getWorldAnchor(target: THREE.Vector3): THREE.Vector3 {
      return target.set(
        origin.x,
        origin.y + rig.stageGroup.position.y + 0.44,
        origin.z,
      );
    },

    setHovered(hovered: boolean) {
      hoverTarget = hovered ? 1 : 0;
    },

    triggerClick() {
      if (!this.isInteractive()) return;
      clickHopTimer = CLICK_HOP_DURATION_SEC;
      spawnSparks(16, 0, 0.28, 0);
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0xf97316);
    },

    dispose() {
      rig.dispose();
      pulseRing.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      starTex?.dispose();
    },
  };
}
