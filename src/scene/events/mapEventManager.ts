import * as THREE from "three";
import { createEscapeRollingEvent } from "./escapeRollingEvent";
import { createProjectNoneXEvent } from "./projectNoneXEvent";
import { createReSlashEvent } from "./reSlashEvent";
import { createTheLastHostEvent } from "./theLastHostEvent";
import { createTripOraEvent } from "./tripOraEvent";
import type {
  MapEventActionCue,
  MapEventActor,
  MapEventDescriptor,
  MapEventId,
  MapEventUpdateContext,
} from "./types";

const INITIAL_DELAY_SEC = 1.0;
const COOLDOWN_SEC = 4.5;

export interface MapEventManager {
  update(ctx: MapEventUpdateContext): boolean;
  setPinnedEvent(id: MapEventId | null): void;
  getActiveEventId(): MapEventId | null;
  getEventAnchor(id: MapEventId, target: THREE.Vector3): boolean;
  summonEvent(id: MapEventId): boolean;
  pick(clientX: number, clientY: number, rect: DOMRect, camera: THREE.Camera): MapEventDescriptor | null;
  hover(clientX: number, clientY: number, rect: DOMRect, camera: THREE.Camera): {
    descriptor: MapEventDescriptor | null;
    changed: boolean;
  };
  clearHover(): boolean;
  triggerClick(id: MapEventId): void;
  syncOverlayButtons(
    container: HTMLElement,
    camera: THREE.Camera,
    width: number,
    height: number,
    onSelect: (id: MapEventId) => void,
  ): void;
  dispose(): void;
}

/**
 * Turn-taking Living Map Event scheduler:
 * Runs one limited-duration event at a time, waits a calm cooldown, then rotates
 * to the next registered event (TripOra -> cooldown -> The Last Host -> ...).
 */
export function createMapEventManager(
  scene: THREE.Scene,
  options: {
    surfaceY: number;
    initialDelaySec?: number;
    cooldownSec?: number;
    actors?: MapEventActor[];
    onEventSpawn?: (id: MapEventId) => void;
    onEventAction?: (id: MapEventId, cue: MapEventActionCue) => void;
  },
): MapEventManager {
  const eventsGroup = new THREE.Group();
  eventsGroup.name = "living-map-events";
  scene.add(eventsGroup);

  const actors: MapEventActor[] = options.actors ?? [
    createTripOraEvent({
      surfaceY: options.surfaceY,
      onAction: (cue) => options.onEventAction?.("trip-ora-car", cue),
    }),
    createTheLastHostEvent({
      surfaceY: options.surfaceY,
      onAction: (cue) => options.onEventAction?.("the-last-host-roblox", cue),
    }),
    createReSlashEvent({
      surfaceY: options.surfaceY,
      onAction: (cue) => options.onEventAction?.("re-slash-katana", cue),
    }),
    createProjectNoneXEvent({
      surfaceY: options.surfaceY,
      onAction: (cue) => options.onEventAction?.("project-none-x", cue),
    }),
    createEscapeRollingEvent({
      surfaceY: options.surfaceY,
      onAction: (cue) => options.onEventAction?.("escape-rolling", cue),
    }),
  ];
  const actorById = new Map<MapEventId, MapEventActor>();
  const targetToActor = new Map<THREE.Object3D, MapEventActor>();
  const allHitTargets: THREE.Object3D[] = [];

  for (const actor of actors) {
    eventsGroup.add(actor.root);
    actorById.set(actor.id, actor);
    for (const target of actor.hitTargets) {
      targetToActor.set(target, actor);
      allHitTargets.push(target);
    }
  }

  const cooldownDuration = options.cooldownSec ?? COOLDOWN_SEC;
  let activeIndex = -1;
  let cooldownRemaining = options.initialDelaySec ?? INITIAL_DELAY_SEC;
  let pinnedEventId: MapEventId | null = null;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const anchorVec = new THREE.Vector3();
  let hoveredId: MapEventId | null = null;
  const overlayButtons = new Map<MapEventId, HTMLButtonElement>();
  let currentOnSelect: ((id: MapEventId) => void) | null = null;

  const raycastActor = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
  ): MapEventActor | null => {
    if (rect.width <= 0 || rect.height <= 0) return null;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(allHitTargets, false);
    for (const hit of hits) {
      const actor = targetToActor.get(hit.object);
      if (actor && actor.isInteractive()) return actor;
    }
    return null;
  };

  return {
    setPinnedEvent(id) {
      pinnedEventId = id;
    },

    getActiveEventId() {
      if (activeIndex < 0 || activeIndex >= actors.length) return null;
      const actor = actors[activeIndex]!;
      return actor.isInteractive() ? actor.id : null;
    },

    getEventAnchor(id, target) {
      const actor = actorById.get(id);
      if (!actor || !actor.isInteractive()) return false;
      actor.getWorldAnchor(target);
      return true;
    },

    summonEvent(id) {
      const idx = actors.findIndex((actor) => actor.id === id);
      if (idx < 0) return false;
      const targetActor = actors[idx]!;
      if (targetActor.isInteractive()) {
        activeIndex = idx;
        return true;
      }
      for (const actor of actors) {
        if (actor !== targetActor) {
          actor.stop();
        }
      }
      hoveredId = null;
      activeIndex = idx;
      cooldownRemaining = cooldownDuration;
      targetActor.start();
      options.onEventSpawn?.(targetActor.id);
      return true;
    },

    update(ctx: MapEventUpdateContext): boolean {
      if (actors.length === 0) return false;
      const dt = Math.min(Math.max(ctx.dtSec, 0), 0.064);

      if (ctx.reducedMotion) {
        let dirty = false;
        if (activeIndex < 0) {
          activeIndex = 0;
          for (const actor of actors) actor.start();
        }
        for (const actor of actors) {
          if (actor.update({ ...ctx, holdExit: true })) dirty = true;
        }
        return dirty;
      }

      const currentActor = activeIndex >= 0 ? actors[activeIndex]! : null;
      const needsNextTurn = !currentActor || currentActor.state === "idle" || currentActor.state === "finished";

      let dirty = false;
      if (needsNextTurn && !ctx.paused) {
        cooldownRemaining -= dt;
        if (cooldownRemaining <= 0) {
          activeIndex = (activeIndex + 1) % actors.length;
          const nextActor = actors[activeIndex]!;
          nextActor.start();
          options.onEventSpawn?.(nextActor.id);
          cooldownRemaining = cooldownDuration;
          dirty = true;
        }
      }

      for (const actor of actors) {
        const holdExit = pinnedEventId === actor.id || hoveredId === actor.id;
        if (actor.update({ ...ctx, holdExit })) {
          dirty = true;
        }
      }

      if (hoveredId && !actorById.get(hoveredId)?.isInteractive()) {
        hoveredId = null;
      }

      // Return true while counting down cooldown when unpaused so the RAF loop wakes the next event turn
      return dirty || (needsNextTurn && !ctx.paused);
    },

    pick(clientX, clientY, rect, camera) {
      return raycastActor(clientX, clientY, rect, camera)?.descriptor ?? null;
    },

    hover(clientX, clientY, rect, camera) {
      const actor = raycastActor(clientX, clientY, rect, camera);
      const nextId = actor?.id ?? null;
      const changed = nextId !== hoveredId;
      if (changed) {
        if (hoveredId) actorById.get(hoveredId)?.setHovered(false);
        if (actor) actor.setHovered(true);
        hoveredId = nextId;
      }
      return { descriptor: actor?.descriptor ?? null, changed };
    },

    clearHover() {
      if (!hoveredId) return false;
      actorById.get(hoveredId)?.setHovered(false);
      hoveredId = null;
      return true;
    },

    triggerClick(id) {
      actorById.get(id)?.triggerClick();
    },

    syncOverlayButtons(container, camera, width, height, onSelect) {
      currentOnSelect = onSelect;
      for (const actor of actors) {
        let button = overlayButtons.get(actor.id);
        if (!button) {
          button = document.createElement("button");
          button.type = "button";
          button.className = "map-event-marker";
          button.dataset.mapEvent = actor.id;
          button.setAttribute("aria-label", actor.descriptor.ariaLabel);
          const label = document.createElement("span");
          label.className = "map-event-marker__label";
          label.setAttribute("aria-hidden", "true");
          label.textContent = actor.descriptor.title;
          button.append(label);
          button.addEventListener("pointerenter", () => {
            if (!actor.isInteractive()) return;
            actor.setHovered(true);
            hoveredId = actor.id;
          });
          button.addEventListener("pointerleave", () => {
            actor.setHovered(false);
            if (hoveredId === actor.id) hoveredId = null;
          });
          button.addEventListener("click", (event) => {
            event.stopPropagation();
            if (!actor.isInteractive()) return;
            currentOnSelect?.(actor.id);
          });
          container.append(button);
          overlayButtons.set(actor.id, button);
        }

        if (!actor.isInteractive()) {
          button.style.display = "none";
          button.tabIndex = -1;
          continue;
        }

        actor.getWorldAnchor(anchorVec).project(camera);
        const x = ((anchorVec.x + 1) * width) / 2;
        const y = ((1 - anchorVec.y) * height) / 2;
        const visible = x > -32 && x < width + 32 && y > -32 && y < height + 32;
        if (!visible) {
          button.style.display = "none";
          button.tabIndex = -1;
        } else {
          button.style.display = "";
          button.tabIndex = 0;
          button.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      }
    },

    dispose() {
      for (const button of overlayButtons.values()) {
        button.remove();
      }
      overlayButtons.clear();
      for (const actor of actors) {
        actor.dispose();
      }
      scene.remove(eventsGroup);
    },
  };
}
