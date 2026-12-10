import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import { RE_SLASH_EVENT_DESCRIPTOR } from "./eventRegistry";
import { createPulseRing, createStarSparkTexture } from "./eventVfx";
import { createReSlashModel } from "./reSlashModel";
import type { MapEventActionCue, MapEventActor, MapEventLifecycle, MapEventUpdateContext } from "./types";

/** Samut Prakan (TH-11) coordinates slightly southeast of Bangkok pin so Re//Slash stands clear. */
export const RE_SLASH_COORDS = { lng: 100.68, lat: 13.56 } as const;

const ENTER_DURATION_SEC = 0.45;
const ACTIVE_DURATION_SEC = 15.5;
const EXIT_DURATION_SEC = 0.45;
const COMBO_CYCLE_SEC = 2.4;
const CYCLES_PER_MONSTER = 2;
const MONSTER_WAVE_SEC = COMBO_CYCLE_SEC * CYCLES_PER_MONSTER;
const MONSTER_POP_SEC = 0.34;
const CLICK_HOP_DURATION_SEC = 0.46;
const SLASH_FLASH_SEC = 0.24;
const MAX_PARTICLES = 40;

interface SlashSpark {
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

export function createReSlashEvent(options: {
  surfaceY: number;
  onAction?: (cue: MapEventActionCue) => void;
}): MapEventActor {
  const { surfaceY, onAction } = options;
  const root = new THREE.Group();
  root.name = "map-event-re-slash";
  root.visible = false;

  const projected = projectLngLat(RE_SLASH_COORDS);
  const origin = new THREE.Vector3(projected.x, surfaceY, -projected.y);

  const rig = createReSlashModel();
  rig.root.position.copy(origin);
  rig.root.rotation.y = -0.3;
  root.add(rig.root);

  const pulseRing = createPulseRing(0xf43f5e, 0.6, 0.62);
  root.add(pulseRing.mesh);

  // Pooled star impact sparks
  const particles: SlashSpark[] = Array.from({ length: MAX_PARTICLES }, () => ({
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

  const spawnSparks = (count: number) => {
    const palette: readonly [number, number, number][] = [
      [0.99, 0.88, 0.2], // yellow impact star (matches poster.jpg!)
      [0.96, 0.25, 0.37], // crimson blade flash
      [0.91, 0.47, 0.98], // magenta slash seam
    ];
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = particles[i]!;
      if (p.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + (spawned % 3) * 0.21;
      const speed = 0.45 + (spawned % 4) * 0.16;
      const [r, g, b] = palette[spawned % palette.length]!;
      p.active = true;
      p.age = 0;
      p.life = 0.45 + (spawned % 3) * 0.08;
      p.x = origin.x;
      p.y = origin.y + 0.26;
      p.z = origin.z;
      p.vx = Math.cos(angle) * speed;
      p.vy = 0.48 + (spawned % 3) * 0.18;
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
  let slashFlashTimer = 0;
  let slashColorHex = 0xf43f5e;
  let slashTiltZ = 0.52;
  let lastComboBeat = -1;
  let activeMonsterIndex = 0;
  let lastWaveIndex = 0;
  let monsterPopTimer = 0;
  let wasReducedMotion = false;

  const triggerSlashVfx = (colorHex: number, tiltZ: number, sparkCount: number, withRing = false) => {
    slashFlashTimer = SLASH_FLASH_SEC;
    slashColorHex = colorHex;
    slashTiltZ = tiltZ;
    spawnSparks(sparkCount);
    if (withRing) {
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, colorHex);
    }
  };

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
      p.vy -= 0.7 * dtSec;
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

  const resetMonsterSplit = (index: number) => {
    const monster = rig.monsters[index];
    if (!monster) return;
    monster.top.position.set(0, 0, 0);
    monster.top.rotation.set(0, 0, 0);
    monster.bottom.position.set(0, 0, 0);
    monster.seamGlowMat.emissiveIntensity = 0.7;
  };

  const applyPoisedPose = () => {
    rig.stageGroup.position.y = 0;
    rig.stageGroup.scale.set(1, 1, 1);
    rig.monsterGroup.position.set(0, 0.24, 0);
    rig.monsterGroup.scale.set(1, 1, 1);
    for (let i = 0; i < rig.monsterCount; i++) {
      resetMonsterSplit(i);
    }
    rig.katanaOrbit.rotation.set(0, -0.5, 0);
    rig.katanaBladeGroup.rotation.set(0.25, 0, -0.55);
    rig.slashArcMesh.visible = false;
    rig.slashArcMat.opacity = 0;
    if (rig.shadowMesh) rig.shadowMesh.scale.set(1, 1, 1);
  };

  applyPoisedPose();

  return {
    id: RE_SLASH_EVENT_DESCRIPTOR.id,
    descriptor: RE_SLASH_EVENT_DESCRIPTOR,
    root,
    hitTargets: [rig.hitTarget],

    get state(): MapEventLifecycle {
      return lifecycle;
    },

    start() {
      lifecycle = "entering";
      phaseElapsed = 0;
      clickHopTimer = 0;
      slashFlashTimer = 0;
      lastComboBeat = -1;
      activeMonsterIndex = 0;
      lastWaveIndex = 0;
      monsterPopTimer = 0;
      rig.setActiveMonster(0);
      root.visible = true;
      rig.root.scale.setScalar(0.01);
      applyPoisedPose();
      pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, 0xe879f9);
      spawnSparks(10);
    },

    stop() {
      lifecycle = "idle";
      phaseElapsed = 0;
      hoverTarget = 0;
      hoverAmount = 0;
      clickHopTimer = 0;
      slashFlashTimer = 0;
      monsterPopTimer = 0;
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
        slashFlashTimer = 0;
        activeMonsterIndex = 0;
        lastWaveIndex = 0;
        monsterPopTimer = 0;
        rig.setActiveMonster(0);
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
      let monsterBob = 0;
      let monsterScale = 1;
      let splitAmount = 0;
      let splitShiftX = 0;
      let katanaOrbitY = -0.5;
      let katanaTiltZ = -0.55;
      let katanaTiltX = 0.25;

      if (!ctx.paused) {
        phaseElapsed += dt;

        if (lifecycle === "entering") {
          const t = Math.min(1, phaseElapsed / ENTER_DURATION_SEC);
          lifecycleScale = Math.max(0.01, easeOutBack(t));
          if (t >= 1) {
            lifecycle = "active";
            phaseElapsed = 0;
            lastComboBeat = -1;
            lastWaveIndex = 0;
            activeMonsterIndex = 0;
            monsterPopTimer = 0;
            rig.setActiveMonster(0);
          }
        } else if (lifecycle === "active") {
          const cycleIndex = Math.floor(phaseElapsed / COMBO_CYCLE_SEC);
          const localT = phaseElapsed % COMBO_CYCLE_SEC;
          const waveIndex = Math.floor(phaseElapsed / MONSTER_WAVE_SEC);
          const cycleInMonster = cycleIndex % CYCLES_PER_MONSTER;

          if (waveIndex !== lastWaveIndex) {
            resetMonsterSplit(activeMonsterIndex);
            lastWaveIndex = waveIndex;
            activeMonsterIndex = waveIndex % rig.monsterCount;
            const nextMonster = rig.setActiveMonster(activeMonsterIndex);
            monsterPopTimer = MONSTER_POP_SEC;
            spawnSparks(12);
            pulseRing.trigger(origin.x, origin.y + 0.02, origin.z, nextMonster.accentHex);
            onAction?.("monster-swap");
          }

          if (monsterPopTimer > 0) {
            monsterPopTimer = Math.max(0, monsterPopTimer - dt);
            const popProgress = 1 - monsterPopTimer / MONSTER_POP_SEC;
            monsterScale = Math.max(0.01, easeOutBack(popProgress));
          }

          monsterBob = Math.sin(ctx.timeSec * 5.2) * 0.022;

          if (localT < 0.55) {
            // Wind-up ready stance
            const w = smoothstep01(localT / 0.55);
            katanaOrbitY = THREE.MathUtils.lerp(-0.4, -1.15, w);
            katanaTiltZ = -0.65;
          } else if (localT < 0.9) {
            // Strike 1: Diagonal Crimson Slash!
            const beatId = cycleIndex * 3 + 0;
            if (lastComboBeat !== beatId) {
              lastComboBeat = beatId;
              triggerSlashVfx(0xf43f5e, 0.52, 8, false);
              onAction?.("katana-swing-1");
            }
            const s = smoothstep01((localT - 0.55) / 0.35);
            katanaOrbitY = THREE.MathUtils.lerp(-1.15, 1.35, s);
            katanaTiltZ = THREE.MathUtils.lerp(-0.7, 0.75, s);
            splitAmount = Math.sin(s * Math.PI) * 0.048;
            splitShiftX = Math.sin(s * Math.PI) * 0.028;
          } else if (localT < 1.3) {
            // Strike 2: Reverse Magenta Cross-Slash!
            const beatId = cycleIndex * 3 + 1;
            if (lastComboBeat !== beatId) {
              lastComboBeat = beatId;
              triggerSlashVfx(0xe879f9, -0.52, 9, false);
              onAction?.("katana-swing-2");
            }
            const s = smoothstep01((localT - 0.9) / 0.4);
            katanaOrbitY = THREE.MathUtils.lerp(1.35, -1.25, s);
            katanaTiltZ = THREE.MathUtils.lerp(0.75, -0.8, s);
            splitAmount = Math.sin(s * Math.PI) * 0.055;
            splitShiftX = -Math.sin(s * Math.PI) * 0.032;
          } else if (localT < 1.8) {
            // Strike 3: 360° Spin Finisher!
            const beatId = cycleIndex * 3 + 2;
            if (lastComboBeat !== beatId) {
              lastComboBeat = beatId;
              triggerSlashVfx(0xf43f5e, 0.08, 14, true);
              onAction?.("katana-finisher");
            }
            const s = smoothstep01((localT - 1.3) / 0.5);
            katanaOrbitY = -1.25 + s * Math.PI * 2;
            katanaTiltX = 1.25;
            katanaTiltZ = 0.0;
            splitAmount = Math.sin(s * Math.PI) * 0.082;
            splitShiftX = Math.sin(s * Math.PI) * 0.038;
          } else {
            // Recover (Round 1) or Defeat-Dissolve (Round 2 before swapping to next monster)
            const r = smoothstep01((localT - 1.8) / 0.6);
            katanaOrbitY = THREE.MathUtils.lerp(Math.PI * 2 - 1.25, -0.4, r);
            katanaTiltX = THREE.MathUtils.lerp(1.25, 0.25, r);
            katanaTiltZ = THREE.MathUtils.lerp(0, -0.65, r);
            if (cycleInMonster === CYCLES_PER_MONSTER - 1) {
              splitAmount = THREE.MathUtils.lerp(0.055, 0.12, r);
              splitShiftX = THREE.MathUtils.lerp(0.025, 0.075, r);
              monsterScale = Math.max(0.01, 1 - smoothstep01((localT - 1.88) / 0.44));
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
            slashFlashTimer = 0;
            monsterPopTimer = 0;
            applyPoisedPose();
            rig.root.scale.setScalar(0.001);
            const particlesActive = updateParticles(dt, false);
            const ringActive = pulseRing.update(dt);
            root.visible = particlesActive || ringActive;
            return true;
          }
        }
      } else {
        // Keep active monster solid & readable while paused on Hamster card
        monsterScale = 1;
      }

      // Apply active monster & katana poses via explicit assignment (never +=)
      const activeMonster = rig.monsters[activeMonsterIndex]!;
      rig.monsterGroup.position.set(0, 0.24 + monsterBob, 0);
      rig.monsterGroup.scale.setScalar(monsterScale);
      activeMonster.top.position.set(splitShiftX, splitAmount, 0);
      activeMonster.top.rotation.set(0, 0, -splitShiftX * 4.2);
      activeMonster.bottom.position.set(-splitShiftX * 0.5, -splitAmount * 0.35, 0);
      activeMonster.seamGlowMat.emissiveIntensity = 0.7 + (splitAmount > 0.005 ? 1.4 : 0);

      rig.katanaOrbit.rotation.set(0, katanaOrbitY, 0);
      rig.katanaBladeGroup.rotation.set(katanaTiltX, 0, katanaTiltZ);

      // Update additive 3D crescent slash arc flash
      let slashing = false;
      if (slashFlashTimer > 0) {
        slashing = true;
        slashFlashTimer = Math.max(0, slashFlashTimer - dt);
        const progress = 1 - slashFlashTimer / SLASH_FLASH_SEC;
        rig.slashArcMesh.visible = true;
        rig.slashArcMat.color.setHex(slashColorHex);
        rig.slashArcMat.opacity = (1 - progress) * 0.92;
        rig.slashArcMesh.rotation.set(Math.PI * 0.45, progress * 2.2, slashTiltZ);
        rig.slashArcMesh.scale.setScalar(0.88 + progress * 0.42);
      } else {
        rig.slashArcMesh.visible = false;
        rig.slashArcMat.opacity = 0;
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
      return !ctx.paused || hopping || slashing || particlesActive || ringActive || hoverChanged;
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
      triggerSlashVfx(0xf43f5e, 0.35, 16, true);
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
