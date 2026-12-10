import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { projectLngLat } from "../../geo/project";
import type { AwardGroup } from "../../data/demoAwards";
import type { Kid, Project } from "../../types";
import {
  TRIPORA_EVENT_DESCRIPTOR,
  getMapEventById,
  resolveEventGuideTarget,
} from "./eventRegistry";
import { createMapEventManager } from "./mapEventManager";
import { createTripOraEvent, TRIPORA_ROUTE_WAYPOINTS } from "./tripOraEvent";

function makeProject(id: string, title: string): Project {
  return {
    id,
    title,
    thumbnailUrl: null,
    shortDescription: "Test project",
    url: "https://example.com/project",
    createdAt: "2026-01-01",
  };
}

function makeKid(overrides: Partial<Kid> & { id: string; province: Kid["province"] }): Kid {
  const { id, province, ...rest } = overrides;
  return {
    id,
    displayName: "Test Maker",
    nickname: "Maker",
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
        title: "NSC 2026",
        style: "gold",
        recipients: [kid],
      },
    ],
  };
}

test("TRIPORA_ROUTE_WAYPOINTS starts in Hat Yai and ends in Bangkok with finite projections", () => {
  assert.ok(TRIPORA_ROUTE_WAYPOINTS.length >= 6);
  const start = TRIPORA_ROUTE_WAYPOINTS[0]!;
  const end = TRIPORA_ROUTE_WAYPOINTS[TRIPORA_ROUTE_WAYPOINTS.length - 1]!;
  assert.ok(start.lat < 7.5 && start.lng > 100, "starts near Hat Yai / Songkhla");
  assert.ok(end.lat > 13.5 && end.lat < 14.0, "ends near Bangkok");

  for (const wp of TRIPORA_ROUTE_WAYPOINTS) {
    const projected = projectLngLat(wp);
    assert.ok(Number.isFinite(projected.x) && Number.isFinite(projected.y));
  }
});

test("createTripOraEvent completes one limited Hat Yai -> Bangkok run, respects holdExit, and disposes cleanly", () => {
  const actor = createTripOraEvent({ surfaceY: 0.24 });
  assert.equal(actor.id, "trip-ora-car");
  assert.equal(actor.state, "idle");
  assert.equal(actor.isInteractive(), false);
  assert.ok(actor.hitTargets.length > 0);

  actor.start();
  assert.equal(actor.state, "entering");
  assert.equal(actor.isInteractive(), true);

  // Advance past enter (0.45s) + 2s of driving
  let t = 0;
  for (let i = 0; i < 80; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false });
  }
  assert.equal(actor.state, "active");
  const midPos = actor.getWorldAnchor(new THREE.Vector3()).clone();
  const startProj = projectLngLat(TRIPORA_ROUTE_WAYPOINTS[0]!);
  assert.ok(
    Math.hypot(midPos.x - startProj.x, midPos.z - -startProj.y) > 0.1,
    "car should move north along Thailand route",
  );

  // Advance through the rest of the 18s trip + 3s arrival pause while holding exit
  for (let i = 0; i < 450; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: true });
  }
  assert.equal(actor.state, "active", "holdExit keeps the car in Bangkok while reading the bubble");

  // Release holdExit -> car exits cleanly and reaches finished
  for (let i = 0; i < 40; i++) {
    t += 0.05;
    actor.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false, holdExit: false });
  }
  assert.equal(actor.state, "finished");
  assert.equal(actor.isInteractive(), false);

  assert.doesNotThrow(() => actor.dispose());
});

test("clicking TripOra car while paused never detaches car body or drifts upward", () => {
  const actor = createTripOraEvent({ surfaceY: 0.24 });
  actor.start();
  // Settle enter phase
  for (let i = 0; i < 15; i++) {
    actor.update({ dtSec: 0.05, timeSec: i * 0.05, paused: false, reducedMotion: false });
  }

  const baseAnchor = actor.getWorldAnchor(new THREE.Vector3()).clone();
  actor.triggerClick();

  // Run 40 paused frames (2 seconds > 0.45s hop duration)
  let maxY = baseAnchor.y;
  for (let i = 0; i < 40; i++) {
    actor.update({ dtSec: 0.05, timeSec: 1 + i * 0.05, paused: true, reducedMotion: false });
    const current = actor.getWorldAnchor(new THREE.Vector3());
    maxY = Math.max(maxY, current.y);
  }
  const settledAnchor = actor.getWorldAnchor(new THREE.Vector3());
  assert.ok(maxY > baseAnchor.y + 0.05, "car should visibly hop upward on click");
  assert.ok(maxY < baseAnchor.y + 0.25, "hop height must stay bounded, never fly into the sky");
  assert.ok(
    Math.abs(settledAnchor.y - baseAnchor.y) < 0.001,
    `car must land cleanly back at base y=${baseAnchor.y}, got ${settledAnchor.y}`,
  );
  actor.dispose();
});

test("createMapEventManager runs turn-taking schedule with initial delay and cooldown rotation", () => {
  const scene = new THREE.Scene();
  const manager = createMapEventManager(scene, {
    surfaceY: 0.24,
    initialDelaySec: 0.2,
    cooldownSec: 0.5,
  });

  // Before initial delay elapses, no event is active
  manager.update({ dtSec: 0.05, timeSec: 0.05, paused: false, reducedMotion: false });
  assert.equal(manager.getActiveEventId(), null);

  // After initial delay, TripOra starts its limited turn
  for (let i = 0; i < 6; i++) {
    manager.update({ dtSec: 0.05, timeSec: 0.1 + i * 0.05, paused: false, reducedMotion: false });
  }
  assert.equal(manager.getActiveEventId(), "trip-ora-car");

  // Run until TripOra finishes its single trip (~22s)
  let t = 0.5;
  let sawCooldown = false;
  for (let i = 0; i < 500; i++) {
    t += 0.05;
    manager.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false });
    if (manager.getActiveEventId() === null) {
      sawCooldown = true;
      break;
    }
  }
  assert.equal(sawCooldown, true, "event should finish its limited run and enter cooldown");

  // Advance past exit animation (0.45s) + cooldown (0.5s) -> next turn starts automatically
  for (let i = 0; i < 24; i++) {
    t += 0.05;
    manager.update({ dtSec: 0.05, timeSec: t, paused: false, reducedMotion: false });
  }
  assert.equal(manager.getActiveEventId(), "the-last-host-roblox", "next event turn rotates to The Last Host after cooldown");

  manager.dispose();
});

test("getMapEventById and resolveEventGuideTarget resolve TripOra project or TH-90 fallback", () => {
  const desc = getMapEventById("trip-ora-car");
  assert.equal(desc?.title, "TripOra");
  assert.ok(desc?.spawnReaction && desc.spawnReaction.text.length > 0 && desc.spawnReaction.durationMs >= 2000);
  assert.equal(getMapEventById(null), null);

  const kidWithTripOra = makeKid({
    id: "maker-hatyai",
    province: "TH-90",
    projects: [makeProject("proj-tripora", "TripOra 3D Travel Planner")],
  });
  const groupWithProject = makeGroup("TH-90", kidWithTripOra);
  const projectTarget = resolveEventGuideTarget(TRIPORA_EVENT_DESCRIPTOR, [groupWithProject], "review");
  assert.deepEqual(projectTarget, {
    kind: "project",
    id: "proj-tripora",
    label: "TripOra 3D Travel Planner",
  });

  const kidInSongkhla = makeKid({
    id: "maker-songkhla",
    province: "TH-90",
    projects: [makeProject("proj-other", "Other App")],
  });
  const songkhlaTarget = resolveEventGuideTarget(
    TRIPORA_EVENT_DESCRIPTOR,
    [makeGroup("TH-90", kidInSongkhla)],
    "review",
  );
  assert.deepEqual(songkhlaTarget, {
    kind: "province",
    id: "TH-90",
    label: "TripOra",
  });

  const kidInBangkok = makeKid({
    id: "maker-bkk",
    province: "TH-10",
    projects: [],
  });
  const missingTarget = resolveEventGuideTarget(
    TRIPORA_EVENT_DESCRIPTOR,
    [makeGroup("TH-10", kidInBangkok)],
    "review",
  );
  assert.equal(missingTarget, null);
});
