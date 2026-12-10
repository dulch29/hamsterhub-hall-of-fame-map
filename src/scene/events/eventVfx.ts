import * as THREE from "three";

/**
 * Shared procedural Three.js VFX helpers for Living Map Events.
 * All CanvasTexture constructors guard `typeof document !== "undefined"` so unit
 * tests run cleanly in Node without DOM mocks, and stay 100% CSP-compliant.
 */

export function createSoftPuffTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.45, "rgba(255, 255, 255, 0.65)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createStarSparkTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;

  // Soft warm core halo
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.44);
  halo.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  halo.addColorStop(0.4, "rgba(255, 255, 255, 0.35)");
  halo.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Crisp 4-point star flare
  ctx.fillStyle = "rgba(255, 255, 255, 1)";
  ctx.beginPath();
  ctx.moveTo(cx, 4);
  ctx.quadraticCurveTo(cx + 3, cy - 3, size - 4, cy);
  ctx.quadraticCurveTo(cx + 3, cy + 3, cx, size - 4);
  ctx.quadraticCurveTo(cx - 3, cy + 3, 4, cy);
  ctx.quadraticCurveTo(cx - 3, cy - 3, cx, 4);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createPixelSpriteTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Crisp rounded pixel square with bright inner highlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.beginPath();
  const pad = 5;
  const r = 4;
  const w = size - pad * 2;
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + w - r, pad);
  ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
  ctx.lineTo(pad + w, pad + w - r);
  ctx.quadraticCurveTo(pad + w, pad + w, pad + w - r, pad + w);
  ctx.lineTo(pad + r, pad + w);
  ctx.quadraticCurveTo(pad, pad + w, pad, pad + w - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export interface PulseRingVfx {
  readonly mesh: THREE.Mesh;
  trigger(x: number, y: number, z: number, colorHex?: number): void;
  update(dtSec: number): boolean;
  reset(): void;
  dispose(): void;
}

/**
 * Lightweight expanding ground pulse ring (for TripOra check-ins and The Last Host
 * gaming bursts / stage-clear moments). Zero per-frame allocations.
 */
export function createPulseRing(defaultColorHex: number, maxRadius = 0.56, durationSec = 0.65): PulseRingVfx {
  const geo = new THREE.RingGeometry(0.76, 1.0, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: defaultColorHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.renderOrder = 3;

  let active = false;
  let elapsed = 0;

  return {
    mesh,
    trigger(x, y, z, colorHex) {
      if (colorHex !== undefined) mat.color.setHex(colorHex);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.12);
      mat.opacity = 0.85;
      mesh.visible = true;
      active = true;
      elapsed = 0;
    },
    update(dtSec) {
      if (!active) return false;
      elapsed += dtSec;
      const t = Math.min(1, elapsed / durationSec);
      const eased = 1 - Math.pow(1 - t, 3);
      const radius = THREE.MathUtils.lerp(0.14, maxRadius, eased);
      mesh.scale.setScalar(radius);
      mat.opacity = (1 - t) * 0.8;
      if (t >= 1) {
        active = false;
        mesh.visible = false;
        mat.opacity = 0;
        return false;
      }
      return true;
    },
    reset() {
      active = false;
      elapsed = 0;
      mesh.visible = false;
      mat.opacity = 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
