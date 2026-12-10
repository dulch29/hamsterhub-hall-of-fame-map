import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import type { AwardGroup } from "../../data/demoAwards";
import type { Kid, Project } from "../../types";
import {
  RE_SLASH_EVENT_DESCRIPTOR,
  getMapEventById,
  resolveEventGuideTarget,
} from "./eventRegistry";
import { createReSlashEvent, RE_SLASH_COORDS } from "./reSlashEvent";

function makeProject(id: string, title: string): Project {
  return {
    id,
    title,
    thumbnailUrl: null,
    shortDescription: "Hack and Slash action game",
    url: "https://youtu.be/LhUO186ZWG8",
    createdAt: "2026-01-01",
  };
}

function makeKid(overrides: Partial<Kid> & { id: string; province: Kid["province"] }): Kid {
  const { id, province, ...rest } = overrides;
  return {
    id,
    displayName: "Test Maker",
    nickname: "ดินสอ",
    avatarUrl: null,
    province,
    showOnMap: true,
    profileUrl: "https://example.com/maker",
    projects: [],
    featuredProjectId: null,
    featuredProject: null,
    ...rest,
  };
}

function makeGroup(province: Kid["province"], kid: Kid): AwardGroup {
  return {
    id: province,
    province,
    leadKidId: kid.id,
    awards: [
      {
        id: `award-${kid.id}`,
        title: "Asian Game Talent Showcase 2026",
        style: "gold",
        recipients: [kid],
      },
    ],
  };
}

test("RE_SLASH_COORDS projects cleanly onto Samut Prakan (TH-11)", () => {
  const p = projectLngLat(RE_SLASH_COORDS);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(RE_SLASH_COORDS.lat > 13.4 && RE_SLASH_COORDS.lat < 13.7);
});

test("createReSlashEvent runs 3-hit combo lifecycle, respects holdExit, and disposes cleanly", () => {
  const actor = createReSlashEvent({ surfaceY: 0.24 });
  assert.equal(actor.id, "re-slash-katana");
  assert.equal(actor.state, "idle");
  assert.equal(actor.isInteractive(), false);
  assert.ok(actor.hitTargets.length > 0);

  actor.start();
  assert.equal(actor.state, "entering");
  assert.equal(actor.isInteractive(), true);

  // Advance past enter + full 15.5s active combo session while holding exit
  let t = 0;
  for (let i = 0; i < 340; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: true });
  }
  assert.equal(actor.state, "active", "holdExit keeps Re//Slash active while reading Hamster card");

  // Release holdExit -> finishes cleanly
  for (let i = 0; i < 30; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: false });
  }
  assert.equal(actor.state, "finished");
  assert.equal(actor.isInteractive(), false);
  assert.doesNotThrow(() => actor.dispose());
});

test("clicking Re//Slash while paused triggers bounded critical hop without upward drift", () => {
  const actor = createReSlashEvent({ surfaceY: 0.24 });
  actor.start();
  for (let i = 0; i < 15; i++) {
    actor.update({ dtSec: 0.05, timeSec: i * 0.05, paused: false, reducedMotion: false });
  }

  const baseAnchor = actor.getWorldAnchor(new THREE.Vector3()).clone();
  actor.triggerClick();

  let maxY = baseAnchor.y;
  for (let i = 0; i < 40; i++) {
    actor.update({ dtSec: 0.05, timeSec: 1 + i * 0.05, paused: true, reducedMotion: false });
    const curr = actor.getWorldAnchor(new THREE.Vector3());
    maxY = Math.max(maxY, curr.y);
  }
  const settled = actor.getWorldAnchor(new THREE.Vector3());
  assert.ok(maxY > baseAnchor.y + 0.05, "Re//Slash should visibly hop on click");
  assert.ok(maxY < baseAnchor.y + 0.25, "hop height must stay bounded");
  assert.ok(Math.abs(settled.y - baseAnchor.y) < 0.001, "must land cleanly back at base y");
  actor.dispose();
});

test("getMapEventById and resolveEventGuideTarget resolve Re//Slash project or TH-11 fallback", () => {
  const desc = getMapEventById("re-slash-katana");
  assert.equal(desc?.title, "Re//Slash");
  assert.equal(desc?.videoUrl, "/projects/re-slash/video.mp4");
  assert.ok(desc?.spawnReaction?.text.includes("สมุทรปราการ"));

  const kidWithProject = makeKid({
    id: "maker-dinso",
    province: "TH-11",
    projects: [makeProject("project-reslash", "Re//Slash")],
  });
  assert.deepEqual(
    resolveEventGuideTarget(RE_SLASH_EVENT_DESCRIPTOR, [makeGroup("TH-11", kidWithProject)], "review"),
    { kind: "project", id: "project-reslash", label: "Re//Slash" },
  );

  const kidFallback = makeKid({
    id: "maker-sp",
    province: "TH-11",
    projects: [makeProject("other", "Other")],
  });
  assert.deepEqual(
    resolveEventGuideTarget(RE_SLASH_EVENT_DESCRIPTOR, [makeGroup("TH-11", kidFallback)], "review"),
    { kind: "province", id: "TH-11", label: "Re//Slash" },
  );
});

function getVisibleMonsterName(root: THREE.Object3D): string {
  const visible: string[] = [];
  for (let i = 0; i < 4; i++) {
    const obj = root.getObjectByName(`re-slash-monster-${i}`);
    assert.ok(obj, `expected re-slash-monster-${i} in scene graph`);
    if (obj.visible) visible.push(obj.name);
  }
  assert.equal(visible.length, 1, `expected exactly 1 visible monster, got ${visible.join(", ")}`);
  return visible[0]!;
}

test("swaps to a new monster every 2 slash combo cycles continuously until exit", () => {
  const actor = createReSlashEvent({ surfaceY: 0.24 });
  actor.start();

  let t = 0;
  const step = (durationSec: number, holdExit = true) => {
    const steps = Math.round(durationSec / 0.05);
    for (let i = 0; i < steps; i++) {
      t += 0.05;
      actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit });
    }
  };

  // Finish 0.45s enter + 1.0s into active (Round 1 of Monster 0)
  step(0.5);
  assert.equal(actor.state, "active");
  step(1.0);
  assert.equal(getVisibleMonsterName(actor.root), "re-slash-monster-0");

  // Still Monster 0 during Round 2 (t_active = 3.5s < 4.8s)
  step(2.5);
  assert.equal(getVisibleMonsterName(actor.root), "re-slash-monster-0");

  // Cross 4.8s (2 combos complete) -> swaps to Monster 1
  step(1.5);
  assert.equal(getVisibleMonsterName(actor.root), "re-slash-monster-1");

  // Cross 9.6s (4 combos complete) -> swaps to Monster 2
  step(4.8);
  assert.equal(getVisibleMonsterName(actor.root), "re-slash-monster-2");

  // Cross 14.4s (6 combos complete, held open) -> swaps to Monster 3
  step(4.8);
  assert.equal(getVisibleMonsterName(actor.root), "re-slash-monster-3");

  // Cross 19.2s (8 combos complete, held open) -> wraps back to Monster 0
  step(4.8);
  assert.equal(getVisibleMonsterName(actor.root), "re-slash-monster-0");

  // Release holdExit -> exits cleanly
  step(1.5, false);
  assert.equal(actor.state, "finished");
  assert.doesNotThrow(() => actor.dispose());
});
