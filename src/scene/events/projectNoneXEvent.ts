import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import { PROJECT_NONE_X_EVENT_DESCRIPTOR } from "./eventRegistry";
import { createPulseRing, createStarSparkTexture } from "./eventVfx";
import { createProjectNoneXModel } from "./projectNoneXModel";
import type { MapEventActionCue, MapEventActor, MapEventLifecycle, MapEventUpdateContext } from "./types";

/** Suphan Buri (TH-72) coordinates slightly south-southeast of the province center so the mini RTS board stands clear of the pin. */
export const PROJECT_NONE_X_COORDS = { lng: 99.92, lat: 14.38 } as const;

const ENTER_DURATION_SEC = 0.45;
const ACTIVE_DURATION_SEC = 16.0;
const EXIT_DURATION_SEC = 0.45;
const BATTLE_CYCLE_SEC = 4.0;
const CLICK_HOP_DURATION_SEC = 0.46;
const IMPACT_FLASH_SEC = 0.28;
const MAX_PARTICLES = 42;
const OUTER_LANE_Z = 0.095;

interface BattleSpark {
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

export function createProjectNoneXEvent(options: {
  surfaceY: number;
  onAction?: (cue: MapEventActionCue) => void;
}): MapEventActor {
  const { surfaceY, onAction } = options;
  const root = new THREE.Group();
  root.name = "map-event-project-none-x";
  root.visible = false;

  const projected = projectLngLat(PROJECT_NONE_X_COORDS);
  const origin = new THREE.Vector3(projected.x, surfaceY, -projected.y);

  const rig = createProjectNoneXModel();
  rig.root.position.copy(origin);
  rig.root.rotation.y = -0.22;
  root.add(rig.root);

  const pulseRing = createPulseRing(0x38bdf8, 0.62, 0.65);
  root.add(pulseRing.mesh);

  // Pooled charge & ram impact sparks
  const particles: BattleSpark[] = Array.from({ length: MAX_PARTICLES }, () => ({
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
    size: 0.18,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.NormalBlending,
    ...(starTex ? { map: starTex } : {}),
  });
  const particlePoints = new THREE.Points(particleGeo, particleMat);
  particlePoints.frustumCulled = false;
  particlePoints.renderOrder = 6;
  root.add(particlePoints);

  const spawnSparks = (count: number, offsetX = 0, offsetY = 0.18) => {
    const palette: readonly [number, number, number][] = [
      [0.22, 0.74, 0.97], // cyan charge aura
      [0.99, 0.75, 0.15], // golden horn charge
      [0.96, 0.25, 0.37], // crimson tower impact
    ];
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = particles[i]!;
      if (p.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + (spawned % 3) * 0.2;
      const speed = 0.4 + (spawned % 4) * 0.15;
      const [r, g, b] = palette[spawned % palette.length]!;
      p.active = true;
      p.age = 0;
      p.life = 0.44 + (spawned % 3) * 0.08;
      p.x = origin.x + offsetX;
      p.y = origin.y + offsetY;
      p.z = origin.z;
      p.vx = Math.cos(angle) * speed;
      p.vy = 0.46 + (spawned % 3) * 0.18;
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
  let impactFlashTimer = 0;
  let lastBeatId = -1;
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
    rig.blueTowerGroup.rotation.set(0, 0, 0);
    rig.blueTowerGroup.scale.set(1, 1, 1);
    rig.redTowerGroup.rotation.set(0, 0, 0);
    rig.redTowerGroup.scale.set(1, 1, 1);
    rig.redTowerMat.emissiveIntensity = 0.3;
    rig.setRedHp(1);
    rig.blueCrystalMesh.position.y = 0.208;
    rig.redCrystalMesh.position.y = 0.208;
    rig.blueUnits[0].position.set(-0.07, 0.04, -OUTER_LANE_Z);
    rig.blueUnits[1].position.set(-0.05, 0.04, OUTER_LANE_Z);
    rig.redUnits[0].position.set(0.07, 0.04, -OUTER_LANE_Z);
    rig.redUnits[1].position.set(0.05, 0.04, OUTER_LANE_Z);
    rig.buffaloGroup.visible = true;
    rig.buffaloGroup.position.set(-0.01, 0.044, 0);
    rig.buffaloGroup.scale.set(1, 1, 1);
    rig.buffaloHead.rotation.set(0, 0, -0.25);
    for (const leg of rig.buffaloLegs) leg.rotation.set(0, 0, 0);
    rig.buffaloAuraMesh.visible = true;
    rig.buffaloAuraMat.color.setHex(0xfbbf24);
    rig.buffaloAuraMat.opacity = 0.65;
    rig.buffaloAuraMesh.scale.set(1, 1, 1);
    rig.impactRingMesh.visible = false;
    rig.impactRingMat.opacity = 0;
    if (rig.shadowMesh) rig.shadowMesh.scale.set(1, 1, 1);
  };

  applyPoisedPose();

  return {
    id: PROJECT_NONE_X_EVENT_DESCRIPTOR.id,
    descriptor: PROJECT_NONE_X_EVENT_DESCRIPTOR,
    root,
    hitTargets: [rig.hitTarget],

    get state(): MapEventLifecycle {
      return lifecycle;
    },

    start() {
      lifecycle = "entering";
      phaseElapsed = 0;
      clickHopTimer = 0;
      impactFlashTimer = 0;
      lastBeatId = -1;
      root.visible = true;
      rig.root.scale.setScalar(0.01);
      applyPoisedPose();
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0x38bdf8);
      spawnSparks(10);
    },

    stop() {
      lifecycle = "idle";
      phaseElapsed = 0;
      hoverTarget = 0;
      hoverAmount = 0;
      clickHopTimer = 0;
      impactFlashTimer = 0;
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
        impactFlashTimer = 0;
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
      let crystalSpin = ctx.timeSec * 2.4;
      let crystalBob = Math.sin(ctx.timeSec * 4.5) * 0.012;
      let blueUnitX0 = -0.09;
      let blueUnitX1 = -0.07;
      let redUnitX0 = 0.09;
      let redUnitX1 = 0.07;
      let unitHop0 = 0;
      let unitHop1 = 0;

      // Charging buffalo pose state
      let buffaloVisible = true;
      let buffaloX = -0.01;
      let buffaloY = 0.044;
      let buffaloScaleX = 1;
      let buffaloScaleY = 1;
      let buffaloScaleZ = 1;
      let buffaloHeadPitch = -0.25;
      let legFL = 0;
      let legFR = 0;
      let legBL = 0;
      let legBR = 0;
      let auraVisible = false;
      let auraColorHex = 0x38bdf8;
      let auraOpacity = 0;
      let auraScale = 1;
      let chargeGlowBoost = 0;

      // Red tower state
      let redTowerTiltZ = 0;
      let redTowerScaleX = 1;
      let redTowerScaleY = 1;
      let redTowerScaleZ = 1;
      let redTowerEmissive = 0.3;
      let redHpFraction = 1;

      if (!ctx.paused) {
        phaseElapsed += dt;

        if (lifecycle === "entering") {
          const t = Math.min(1, phaseElapsed / ENTER_DURATION_SEC);
          lifecycleScale = Math.max(0.01, easeOutBack(t));
          if (t >= 1) {
            lifecycle = "active";
            phaseElapsed = 0;
            lastBeatId = -1;
          }
        } else if (lifecycle === "active") {
          const volleyIndex = Math.floor(phaseElapsed / BATTLE_CYCLE_SEC);
          const localT = phaseElapsed % BATTLE_CYCLE_SEC;
          const hitsOnCurrentTower = volleyIndex % 3;

          const hpBeforeHit = [1.0, 0.68, 0.36][hitsOnCurrentTower]!;
          const hpAfterHit = [0.68, 0.36, 0.04][hitsOnCurrentTower]!;
          redHpFraction = localT >= 2.55 ? hpAfterHit : hpBeforeHit;

          if (localT < 1.15) {
            // Phase 1: Outer units march & clash; Buffalo deploys & trots to charge mark!
            const march = smoothstep01(localT / 1.15);
            blueUnitX0 = THREE.MathUtils.lerp(-0.11, -0.026, march);
            blueUnitX1 = THREE.MathUtils.lerp(-0.095, -0.026, march);
            redUnitX0 = THREE.MathUtils.lerp(0.11, 0.026, march);
            redUnitX1 = THREE.MathUtils.lerp(0.095, 0.026, march);
            unitHop0 = Math.abs(Math.sin(localT * 10.5)) * 0.018;
            unitHop1 = Math.abs(Math.sin(localT * 10.5 + 1.4)) * 0.018;

            const pop = localT < 0.28 ? Math.max(0.01, easeOutBack(localT / 0.28)) : 1;
            buffaloScaleX = pop;
            buffaloScaleY = pop;
            buffaloScaleZ = pop;
            buffaloX = THREE.MathUtils.lerp(-0.115, -0.09, march);
            buffaloHeadPitch = -0.08;
            const trot = Math.sin(localT * 14) * 0.35;
            legFL = trot;
            legFR = -trot;
            legBL = -trot;
            legBR = trot;
          } else if (localT < 2.05) {
            // Phase 2: CHARGE-UP! Buffalo hunkers, lowers horns, vibrates, paws ground & glows!
            const chargeBeatId = volleyIndex * 3 + 0;
            if (lastBeatId !== chargeBeatId) {
              lastBeatId = chargeBeatId;
              spawnSparks(9, -0.09, 0.12);
              onAction?.("buffalo-charge");
            }

            const c = smoothstep01((localT - 1.15) / 0.9);
            const shake = Math.sin(localT * 54) * (0.004 + c * 0.006);
            buffaloX = -0.09 + shake;
            buffaloScaleX = THREE.MathUtils.lerp(1.0, 0.86, c);
            buffaloScaleY = THREE.MathUtils.lerp(1.0, 0.88, c);
            buffaloScaleZ = THREE.MathUtils.lerp(1.0, 1.14, c);
            buffaloHeadPitch = THREE.MathUtils.lerp(-0.12, -0.4, c);

            // Front-right hoof scrapes/paws ground rhythmically
            legFR = Math.sin(localT * 20) * 0.62;
            legFL = -0.18;
            legBL = 0.22;
            legBR = 0.22;

            auraVisible = true;
            auraColorHex = c > 0.55 ? 0xfbbf24 : 0x38bdf8;
            auraOpacity = 0.45 + c * 0.45;
            auraScale = 1.25 - c * 0.32 + Math.sin(localT * 28) * 0.06;
            chargeGlowBoost = 0.4 + c * 1.1;

            blueUnitX0 = -0.036;
            blueUnitX1 = -0.03;
            redUnitX0 = 0.036;
            redUnitX1 = 0.03;
          } else if (localT < 2.55) {
            // Phase 3: FULL-SPEED RAM DASH straight into Red Enemy Tower!
            const dashBeatId = volleyIndex * 3 + 1;
            if (lastBeatId !== dashBeatId) {
              lastBeatId = dashBeatId;
              spawnSparks(10, -0.06, 0.14);
            }

            const p = (localT - 2.05) / 0.5;
            const dashEased = p * p; // accelerating charge!
            buffaloX = THREE.MathUtils.lerp(-0.09, 0.135, dashEased);
            buffaloY = 0.044 + Math.abs(Math.sin(localT * 28)) * 0.016;
            buffaloScaleX = 1.24;
            buffaloScaleY = 0.88;
            buffaloScaleZ = 0.94;
            buffaloHeadPitch = -0.36;

            const gallop = Math.sin(localT * 38) * 0.72;
            legFL = gallop;
            legFR = gallop * 0.85;
            legBL = -gallop;
            legBR = -gallop * 0.85;

            auraVisible = true;
            auraColorHex = 0xfbbf24;
            auraOpacity = 0.88;
            auraScale = 1.05 + p * 0.28;
            chargeGlowBoost = 1.5;

            blueUnitX0 = -0.045;
            blueUnitX1 = -0.04;
            redUnitX0 = 0.045;
            redUnitX1 = 0.04;
          } else if (localT < 3.35) {
            // Phase 4: TOWER RAM IMPACT & KNOCKBACK / 3rd-Hit Collapse!
            const impactBeatId = volleyIndex * 3 + 2;
            if (lastBeatId !== impactBeatId) {
              lastBeatId = impactBeatId;
              impactFlashTimer = IMPACT_FLASH_SEC;
              spawnSparks(hitsOnCurrentTower === 2 ? 18 : 14, 0.16, 0.18);
              pulseRing.trigger(
                origin.x + 0.16,
                origin.y + 0.03,
                origin.z,
                hitsOnCurrentTower === 2 ? 0xfbbf24 : 0x38bdf8,
              );
              onAction?.(hitsOnCurrentTower === 2 ? "tower-collapse" : "buffalo-ram");
            }

            const p = (localT - 2.55) / 0.8;
            const bounce = smoothstep01(p);
            buffaloX = THREE.MathUtils.lerp(0.135, 0.072, bounce);
            buffaloY = 0.044 + Math.sin(p * Math.PI) * 0.032;
            buffaloScaleX = 1 - Math.sin(p * Math.PI) * 0.16;
            buffaloScaleY = 1 + Math.sin(p * Math.PI) * 0.12;
            buffaloHeadPitch = THREE.MathUtils.lerp(-0.36, 0.22, bounce);

            if (hitsOnCurrentTower === 2) {
              // Dramatic 3rd-ram tower collapse!
              const collapse = smoothstep01(p);
              redTowerTiltZ = -collapse * 0.65;
              const s = Math.max(0.08, 1 - collapse * 0.92);
              redTowerScaleX = s;
              redTowerScaleY = s;
              redTowerScaleZ = s;
              redTowerEmissive = 0.3 + (1 - collapse) * 1.4;
            } else {
              const recoil = Math.sin(p * Math.PI);
              redTowerTiltZ = -recoil * 0.24;
              redTowerScaleY = 1 - recoil * 0.15;
              redTowerScaleX = 1 + recoil * 0.11;
              redTowerScaleZ = 1 + recoil * 0.11;
              redTowerEmissive = 0.3 + recoil * 1.25;
            }

            blueUnitX0 = -0.05;
            blueUnitX1 = -0.04;
            redUnitX0 = 0.06;
            redUnitX1 = 0.05;
          } else {
            // Phase 5: Recall buffalo & Respawn Red Tower on 3rd hit
            const r = smoothstep01((localT - 3.35) / 0.65);
            const shrink = Math.max(0.01, 1 - smoothstep01((localT - 3.35) / 0.45));
            buffaloX = 0.072;
            buffaloScaleX = shrink;
            buffaloScaleY = shrink;
            buffaloScaleZ = shrink;
            buffaloVisible = shrink > 0.02;

            blueUnitX0 = THREE.MathUtils.lerp(-0.05, -0.11, r);
            blueUnitX1 = THREE.MathUtils.lerp(-0.04, -0.095, r);
            redUnitX0 = THREE.MathUtils.lerp(0.06, 0.11, r);
            redUnitX1 = THREE.MathUtils.lerp(0.05, 0.095, r);
            if (hitsOnCurrentTower === 2) {
              const pop = Math.max(0.08, easeOutBack(r));
              redTowerScaleX = pop;
              redTowerScaleY = pop;
              redTowerScaleZ = pop;
              redHpFraction = r > 0.35 ? 1.0 : 0.04;
            }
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
            impactFlashTimer = 0;
            applyPoisedPose();
            rig.root.scale.setScalar(0.001);
            const particlesActive = updateParticles(dt, false);
            const ringActive = pulseRing.update(dt);
            root.visible = particlesActive || ringActive;
            return true;
          }
        }
      } else {
        // Keep buffalo poised mid-charge & readable while paused on Hamster card
        auraVisible = true;
        auraColorHex = 0xfbbf24;
        auraOpacity = 0.65;
      }

      // Explicit assignment only (never +=)
      rig.blueCrystalMesh.rotation.set(0, crystalSpin, 0);
      rig.blueCrystalMesh.position.y = 0.208 + crystalBob;
      rig.redCrystalMesh.rotation.set(0, -crystalSpin, 0);
      rig.redCrystalMesh.position.y = 0.208 - crystalBob;

      rig.blueUnits[0].position.set(blueUnitX0, 0.04 + unitHop0, -OUTER_LANE_Z);
      rig.blueUnits[1].position.set(blueUnitX1, 0.04 + unitHop1, OUTER_LANE_Z);
      rig.redUnits[0].position.set(redUnitX0, 0.04 + unitHop1, -OUTER_LANE_Z);
      rig.redUnits[1].position.set(redUnitX1, 0.04 + unitHop0, OUTER_LANE_Z);

      rig.buffaloGroup.visible = buffaloVisible;
      rig.buffaloGroup.position.set(buffaloX, buffaloY, 0);
      rig.buffaloGroup.scale.set(buffaloScaleX, buffaloScaleY, buffaloScaleZ);
      rig.buffaloHead.rotation.set(0, 0, buffaloHeadPitch);
      rig.buffaloLegs[0].rotation.set(0, 0, legFL);
      rig.buffaloLegs[1].rotation.set(0, 0, legFR);
      rig.buffaloLegs[2].rotation.set(0, 0, legBL);
      rig.buffaloLegs[3].rotation.set(0, 0, legBR);

      rig.buffaloAuraMesh.visible = auraVisible;
      rig.buffaloAuraMat.color.setHex(auraColorHex);
      rig.buffaloAuraMat.opacity = auraOpacity;
      rig.buffaloAuraMesh.scale.setScalar(auraScale);
      rig.buffaloAuraMesh.rotation.set(crystalSpin * 2.5, 0, 0);
      rig.buffaloEyeMat.emissiveIntensity = 1.1 + 0.75 * hoverAmount + chargeGlowBoost;
      rig.buffaloHornTipMat.emissiveIntensity = 0.75 + 0.75 * hoverAmount + chargeGlowBoost;

      rig.redTowerGroup.rotation.set(0, 0, redTowerTiltZ);
      rig.redTowerGroup.scale.set(redTowerScaleX, redTowerScaleY, redTowerScaleZ);
      rig.redTowerMat.emissiveIntensity = redTowerEmissive;
      rig.setRedHp(redHpFraction);

      // Additive impact shockwave ring
      let flashing = false;
      if (impactFlashTimer > 0) {
        flashing = true;
        impactFlashTimer = Math.max(0, impactFlashTimer - dt);
        const progress = 1 - impactFlashTimer / IMPACT_FLASH_SEC;
        rig.impactRingMesh.visible = true;
        rig.impactRingMat.opacity = (1 - progress) * 0.92;
        rig.impactRingMesh.scale.setScalar(0.6 + progress * 1.35);
      } else {
        rig.impactRingMesh.visible = false;
        rig.impactRingMat.opacity = 0;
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
      return !ctx.paused || hopping || flashing || particlesActive || ringActive || hoverChanged;
    },

    getWorldAnchor(target: THREE.Vector3): THREE.Vector3 {
      return target.set(
        origin.x,
        origin.y + rig.stageGroup.position.y + 0.42,
        origin.z,
      );
    },

    setHovered(hovered: boolean) {
      hoverTarget = hovered ? 1 : 0;
    },

    triggerClick() {
      if (!this.isInteractive()) return;
      clickHopTimer = CLICK_HOP_DURATION_SEC;
      impactFlashTimer = IMPACT_FLASH_SEC;
      spawnSparks(16, 0.14, 0.2);
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0xfbbf24);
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
