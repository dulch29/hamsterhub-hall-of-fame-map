import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import type { AwardGroup } from "../../data/demoAwards";
import type { Kid, Project } from "../../types";
import {
  PROJECT_NONE_X_EVENT_DESCRIPTOR,
  getMapEventById,
  resolveEventGuideTarget,
} from "./eventRegistry";
import { createProjectNoneXEvent, PROJECT_NONE_X_COORDS } from "./projectNoneXEvent";

function makeProject(id: string, title: string): Project {
  return {
    id,
    title,
    thumbnailUrl: null,
    shortDescription: "Physics RTS game on Roblox",
    url: "https://drive.google.com/file/d/1E7ZXnVFuVBDC7QA0rNMAPhl8rUL1xpEF/view?usp=sharing",
    createdAt: "2026-01-01",
  };
}

function makeKid(overrides: Partial<Kid> & { id: string; province: Kid["province"] }): Kid {
  const { id, province, ...rest } = overrides;
  return {
    id,
    displayName: "Test Maker",
    nickname: "โกเท็น",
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
        title: "IoTE KMITL 2026 Showcase",
        style: "gold",
        recipients: [kid],
      },
    ],
  };
}

test("PROJECT_NONE_X_COORDS projects cleanly onto Suphan Buri (TH-72)", () => {
  const p = projectLngLat(PROJECT_NONE_X_COORDS);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(PROJECT_NONE_X_COORDS.lng > 99.2 && PROJECT_NONE_X_COORDS.lng < 100.3);
  assert.ok(PROJECT_NONE_X_COORDS.lat > 14.0 && PROJECT_NONE_X_COORDS.lat < 15.1);
});

test("createProjectNoneXEvent charges water buffalo into enemy tower, respects holdExit, and disposes cleanly", () => {
  const actor = createProjectNoneXEvent({ surfaceY: 0.24 });
  assert.equal(actor.id, "project-none-x");
  assert.equal(actor.state, "idle");
  assert.equal(actor.isInteractive(), false);
  assert.ok(actor.hitTargets.length > 0);

  actor.start();
  assert.equal(actor.state, "entering");
  assert.equal(actor.isInteractive(), true);

  const buffalo = actor.root.getObjectByName("project-none-x-buffalo");
  const redTower = actor.root.getObjectByName("project-none-x-red-tower");
  assert.ok(buffalo, "expected charging water buffalo in scene graph");
  assert.ok(redTower, "expected red enemy tower in scene graph");

  let sawBuffaloRam = false;
  let sawTowerCollapse = false;
  let t = 0;
  // Advance past enter + full 16s active battle (4 charge volleys including 3rd-hit tower collapse) while holding exit
  for (let i = 0; i < 360; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: true });
    if (buffalo.visible && buffalo.position.x > 0.1) sawBuffaloRam = true;
    if (redTower.scale.y < 0.35) sawTowerCollapse = true;
  }
  assert.ok(sawBuffaloRam, "expected water buffalo to charge forward and ram the red tower");
  assert.ok(sawTowerCollapse, "expected red enemy tower to collapse on 3rd buffalo ram");
  assert.equal(actor.state, "active", "holdExit keeps PROJECT NONE X active while reading Hamster card");

  // Release holdExit -> finishes cleanly
  for (let i = 0; i < 30; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: false });
  }
  assert.equal(actor.state, "finished");
  assert.equal(actor.isInteractive(), false);
  assert.doesNotThrow(() => actor.dispose());
});

test("clicking PROJECT NONE X while paused triggers bounded hop without upward drift", () => {
  const actor = createProjectNoneXEvent({ surfaceY: 0.24 });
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
  assert.ok(maxY > baseAnchor.y + 0.05, "PROJECT NONE X should visibly hop on click");
  assert.ok(maxY < baseAnchor.y + 0.25, "hop height must stay bounded");
  assert.ok(Math.abs(settled.y - baseAnchor.y) < 0.001, "must land cleanly back at base y");
  actor.dispose();
});

test("getMapEventById and resolveEventGuideTarget resolve PROJECT NONE X project or TH-72 fallback", () => {
  const desc = getMapEventById("project-none-x");
  assert.equal(desc?.title, "PROJECT NONE X");
  assert.equal(desc?.provinceCode, "TH-72");
  assert.equal(desc?.videoUrl, "/projects/project-none-x/video.mp4");
  assert.ok(desc?.spawnReaction?.text.includes("สุพรรณบุรี"));

  const kidWithProject = makeKid({
    id: "student-goten",
    province: "TH-72",
    projects: [makeProject("project-none-x", "ProjectNoneX")],
  });
  assert.deepEqual(
    resolveEventGuideTarget(PROJECT_NONE_X_EVENT_DESCRIPTOR, [makeGroup("TH-72", kidWithProject)], "review"),
    { kind: "project", id: "project-none-x", label: "ProjectNoneX" },
  );

  const kidFallback = makeKid({
    id: "maker-suphan",
    province: "TH-72",
    projects: [makeProject("other", "Other")],
  });
  assert.deepEqual(
    resolveEventGuideTarget(PROJECT_NONE_X_EVENT_DESCRIPTOR, [makeGroup("TH-72", kidFallback)], "review"),
    { kind: "province", id: "TH-72", label: "PROJECT NONE X" },
  );
});
