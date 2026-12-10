import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import type { AwardGroup } from "../../data/demoAwards";
import type { Kid, Project } from "../../types";
import {
  ESCAPE_ROLLING_EVENT_DESCRIPTOR,
  getMapEventById,
  resolveEventGuideTarget,
} from "./eventRegistry";
import { createEscapeRollingEvent, ESCAPE_ROLLING_COORDS } from "./escapeRollingEvent";

function makeProject(id: string, title: string): Project {
  return {
    id,
    title,
    thumbnailUrl: null,
    shortDescription: "Meatball platformer inside a boiling suki hotpot",
    url: "https://www.hamsterhub.co/nest/p/escape-rolling-fd6f2396",
    createdAt: "2026-01-01",
  };
}

function makeKid(overrides: Partial<Kid> & { id: string; province: Kid["province"] }): Kid {
  const { id, province, ...rest } = overrides;
  return {
    id,
    displayName: "Test Maker",
    nickname: "เป๊ป",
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
        title: "HamsterHub GameJamX",
        style: "gold",
        recipients: [kid],
      },
    ],
  };
}

test("ESCAPE_ROLLING_COORDS projects cleanly near Bangkok (TH-10)", () => {
  const p = projectLngLat(ESCAPE_ROLLING_COORDS);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(ESCAPE_ROLLING_COORDS.lat > 13.4 && ESCAPE_ROLLING_COORDS.lat < 14.0);
});

test("createEscapeRollingEvent bounces meatball over hotpot veggies, respects holdExit, and disposes cleanly", () => {
  const actor = createEscapeRollingEvent({ surfaceY: 0.24 });
  assert.equal(actor.id, "escape-rolling");
  assert.equal(actor.state, "idle");
  assert.equal(actor.isInteractive(), false);
  assert.ok(actor.hitTargets.length > 0);

  actor.start();
  assert.equal(actor.state, "entering");
  assert.equal(actor.isInteractive(), true);

  const meatball = actor.root.getObjectByName("escape-rolling-meatball");
  assert.ok(meatball, "expected chibi meatball in scene graph");

  let maxJumpY = 0;
  let t = 0;
  // Advance past enter + full 15.5s active hotpot session while holding exit
  for (let i = 0; i < 340; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: true });
    if (meatball.position.y > maxJumpY) maxJumpY = meatball.position.y;
  }
  assert.ok(maxJumpY > 0.32, "expected meatball to jump high over veggies in the hotpot");
  assert.equal(actor.state, "active", "holdExit keeps Escape Rolling active while reading Hamster card");

  // Release holdExit -> finishes cleanly
  for (let i = 0; i < 30; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: false });
  }
  assert.equal(actor.state, "finished");
  assert.equal(actor.isInteractive(), false);
  assert.doesNotThrow(() => actor.dispose());
});

test("clicking Escape Rolling while paused triggers bounded hop without upward drift", () => {
  const actor = createEscapeRollingEvent({ surfaceY: 0.24 });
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
  assert.ok(maxY > baseAnchor.y + 0.05, "Escape Rolling hotpot should visibly hop on click");
  assert.ok(maxY < baseAnchor.y + 0.25, "hop height must stay bounded");
  assert.ok(Math.abs(settled.y - baseAnchor.y) < 0.001, "must land cleanly back at base y");
  actor.dispose();
});

test("getMapEventById and resolveEventGuideTarget resolve Escape Rolling project or TH-10 fallback", () => {
  const desc = getMapEventById("escape-rolling");
  assert.equal(desc?.title, "Escape Rolling");
  assert.ok(desc?.videoUrl?.includes("video-escape-rolling"));
  assert.ok(desc?.videoPosterUrl?.includes("cover-fp_i6P"));
  assert.ok(desc?.spawnReaction?.text.includes("หม้อสุกี้"));

  const kidWithProject = makeKid({
    id: "maker-pep",
    province: "TH-10",
    projects: [makeProject("godang-escape-rolling-fd6f2396", "Escape Rolling")],
  });
  assert.deepEqual(
    resolveEventGuideTarget(ESCAPE_ROLLING_EVENT_DESCRIPTOR, [makeGroup("TH-10", kidWithProject)], "review"),
    { kind: "project", id: "godang-escape-rolling-fd6f2396", label: "Escape Rolling" },
  );

  const kidFallback = makeKid({
    id: "maker-bkk",
    province: "TH-10",
    projects: [makeProject("other", "Other")],
  });
  assert.deepEqual(
    resolveEventGuideTarget(ESCAPE_ROLLING_EVENT_DESCRIPTOR, [makeGroup("TH-10", kidFallback)], "review"),
    { kind: "province", id: "TH-10", label: "Escape Rolling" },
  );
});
