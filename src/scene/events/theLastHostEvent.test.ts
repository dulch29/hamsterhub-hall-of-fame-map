import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import type { AwardGroup } from "../../data/demoAwards";
import type { Kid, Project } from "../../types";
import {
  THE_LAST_HOST_EVENT_DESCRIPTOR,
  getMapEventById,
  resolveEventGuideTarget,
} from "./eventRegistry";
import { createMapEventManager } from "./mapEventManager";
import { createTheLastHostEvent, THE_LAST_HOST_COORDS } from "./theLastHostEvent";

function makeProject(id: string, title: string): Project {
  return {
    id,
    title,
    thumbnailUrl: null,
    shortDescription: "Co-op puzzle game on Roblox",
    url: "https://example.com/the-last-host",
    createdAt: "2026-01-01",
  };
}

function makeKid(overrides: Partial<Kid> & { id: string; province: Kid["province"] }): Kid {
  const { id, province, ...rest } = overrides;
  return {
    id,
    displayName: "Test Maker",
    nickname: "ปัณณ์",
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
        title: "National Software Contest (NSC) 2026",
        style: "gold",
        recipients: [kid],
      },
    ],
  };
}

test("THE_LAST_HOST_COORDS projects cleanly onto Nakhon Si Thammarat (TH-80)", () => {
  const p = projectLngLat(THE_LAST_HOST_COORDS);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(THE_LAST_HOST_COORDS.lat > 8.0 && THE_LAST_HOST_COORDS.lat < 9.0);
});

test("createTheLastHostEvent cycles through focused -> panic -> victory expressions, respects holdExit, and disposes cleanly", () => {
  const actor = createTheLastHostEvent({ surfaceY: 0.24 });
  assert.equal(actor.id, "the-last-host-roblox");
  assert.equal(actor.state, "idle");
  assert.equal(actor.isInteractive(), false);
  assert.ok(actor.hitTargets.length > 0);

  actor.start();
  assert.equal(actor.state, "entering");
  assert.equal(actor.isInteractive(), true);

  const seenExpressions = new Set<string>();
  let t = 0;
  // Advance through enter (0.45s) + 16s active session while holding exit
  for (let i = 0; i < 360; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: true });
    seenExpressions.add(actor.getExpression());
  }
  assert.ok(seenExpressions.has("focused"), "should display focused gameplay expression");
  assert.ok(seenExpressions.has("panic"), "should display panic/boss-dodge expression");
  assert.ok(seenExpressions.has("victory"), "should display victory expression");
  assert.equal(actor.state, "active", "holdExit keeps Noob on map while reading bubble");

  // Release holdExit -> exits cleanly
  for (let i = 0; i < 30; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: false });
  }
  assert.equal(actor.state, "finished");
  assert.equal(actor.isInteractive(), false);
  assert.doesNotThrow(() => actor.dispose());
});

test("clicking The Last Host Noob while paused triggers victory reaction without upward drift", () => {
  const actor = createTheLastHostEvent({ surfaceY: 0.24 });
  actor.start();
  for (let i = 0; i < 15; i++) {
    actor.update({ dtSec: 0.05, timeSec: i * 0.05, paused: false, reducedMotion: false });
  }

  const baseAnchor = actor.getWorldAnchor(new THREE.Vector3()).clone();
  actor.triggerClick();
  assert.equal(actor.getExpression(), "victory");

  let maxY = baseAnchor.y;
  for (let i = 0; i < 40; i++) {
    actor.update({ dtSec: 0.05, timeSec: 1 + i * 0.05, paused: true, reducedMotion: false });
    const curr = actor.getWorldAnchor(new THREE.Vector3());
    maxY = Math.max(maxY, curr.y);
  }
  const settled = actor.getWorldAnchor(new THREE.Vector3());
  assert.ok(maxY > baseAnchor.y + 0.05, "Noob should hop on click");
  assert.ok(maxY < baseAnchor.y + 0.25, "hop height must stay bounded");
  assert.ok(Math.abs(settled.y - baseAnchor.y) < 0.001, "Noob must land cleanly back at base y");
  actor.dispose();
});

test("createMapEventManager alternates turns and fires onEventSpawn across all registered events", () => {
  const scene = new THREE.Scene();
  const spawned: string[] = [];
  const manager = createMapEventManager(scene, {
    surfaceY: 0.24,
    initialDelaySec: 0.1,
    cooldownSec: 0.3,
    onEventSpawn: (id) => spawned.push(id),
  });

  let t = 0;
  const order: string[] = [];
  let prev: string | null = null;
  // Simulate ~112 seconds total to cover all 5 events and wrap back to TripOra
  for (let i = 0; i < 2300; i++) {
    t += 0.05;
    manager.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false });
    const active = manager.getActiveEventId();
    if (active && active !== prev) {
      order.push(active);
      prev = active;
    } else if (!active) {
      prev = null;
    }
    if (order.length >= 6) break;
  }

  assert.deepEqual(order.slice(0, 6), [
    "trip-ora-car",
    "the-last-host-roblox",
    "re-slash-katana",
    "project-none-x",
    "escape-rolling",
    "trip-ora-car",
  ]);
  assert.deepEqual(spawned.slice(0, 6), [
    "trip-ora-car",
    "the-last-host-roblox",
    "re-slash-katana",
    "project-none-x",
    "escape-rolling",
    "trip-ora-car",
  ]);
  manager.dispose();
});

test("createMapEventManager.summonEvent switches cleanly to target event and exposes live world anchor", () => {
  const scene = new THREE.Scene();
  const manager = createMapEventManager(scene, {
    surfaceY: 0.24,
    initialDelaySec: 0.05,
    cooldownSec: 0.3,
  });

  // Start TripOra first
  manager.update({ dtSec: 0.05, timeSec: 0.05, paused: false, reducedMotion: false });
  manager.update({ dtSec: 0.05, timeSec: 0.1, paused: false, reducedMotion: false });
  assert.equal(manager.getActiveEventId(), "trip-ora-car");

  // Summon Escape Rolling -> stops TripOra and activates Escape Rolling immediately
  assert.equal(manager.summonEvent("escape-rolling"), true);
  assert.equal(manager.getActiveEventId(), "escape-rolling");

  const anchor = new THREE.Vector3();
  assert.equal(manager.getEventAnchor("escape-rolling", anchor), true);
  assert.ok(Number.isFinite(anchor.x) && Number.isFinite(anchor.y) && Number.isFinite(anchor.z));
  assert.equal(manager.getEventAnchor("trip-ora-car", anchor), false);

  manager.dispose();
});

test("createMapEventManager emits live animation-synced onEventAction SFX cues across all 5 events", () => {
  const scene = new THREE.Scene();
  const cues: string[] = [];
  const manager = createMapEventManager(scene, {
    surfaceY: 0.24,
    initialDelaySec: 0.05,
    cooldownSec: 0.2,
    onEventAction: (id, cue) => cues.push(`${id}:${cue}`),
  });

  let t = 0;
  for (let i = 0; i < 2000; i++) {
    t += 0.05;
    manager.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false });
  }

  assert.ok(cues.includes("trip-ora-car:car-drive-purr"), "expected TripOra driving engine purr cue");
  assert.ok(cues.includes("the-last-host-roblox:game-tap"), "expected Noob gameplay tap cue");
  assert.ok(cues.includes("the-last-host-roblox:game-victory"), "expected Noob victory cue");
  assert.ok(cues.includes("re-slash-katana:katana-swing-1"), "expected Re//Slash katana swing cue");
  assert.ok(cues.includes("re-slash-katana:katana-finisher"), "expected Re//Slash finisher cue");
  assert.ok(cues.includes("project-none-x:buffalo-charge"), "expected buffalo charge cue");
  assert.ok(cues.includes("escape-rolling:meatball-jump"), "expected meatball jump cue");
  manager.dispose();
});

test("getMapEventById and resolveEventGuideTarget resolve The Last Host project or TH-80 fallback", () => {
  const desc = getMapEventById("the-last-host-roblox");
  assert.equal(desc?.title, "The Last Host");
  assert.equal(desc?.videoUrl, "/projects/the-last-host/video.mp4");

  const kidWithProject = makeKid({
    id: "maker-pan",
    province: "TH-80",
    projects: [makeProject("project-the-last-host", "The Last Host")],
  });
  const targetProject = resolveEventGuideTarget(
    THE_LAST_HOST_EVENT_DESCRIPTOR,
    [makeGroup("TH-80", kidWithProject)],
    "review",
  );
  assert.deepEqual(targetProject, {
    kind: "project",
    id: "project-the-last-host",
    label: "The Last Host",
  });

  const kidFallback = makeKid({
    id: "maker-nst",
    province: "TH-80",
    projects: [makeProject("proj-other", "Other")],
  });
  const targetProvince = resolveEventGuideTarget(
    THE_LAST_HOST_EVENT_DESCRIPTOR,
    [makeGroup("TH-80", kidFallback)],
    "review",
  );
  assert.deepEqual(targetProvince, {
    kind: "province",
    id: "TH-80",
    label: "The Last Host",
  });
});
