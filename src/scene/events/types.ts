import type * as THREE from "three";
import type { ProvinceCode } from "../../types";
import type { MascotPose } from "../../ui/mascotSprites";

/**
 * Unique identifier for interactive 3D Living Map Events.
 * Extend this union as new events are added (e.g. `"the-last-host-roblox"`).
 */
export type MapEventId =
  | "trip-ora-car"
  | "the-last-host-roblox"
  | "re-slash-katana"
  | "project-none-x"
  | "escape-rolling";

export type MapEventSoundKind = "car-horn" | "game-blip" | "katana-slash" | "rts-cannon" | "hotpot-boing";

export type MapEventActionCue =
  | "katana-swing-1"
  | "katana-swing-2"
  | "katana-finisher"
  | "monster-swap"
  | "car-drive-purr"
  | "car-arrive"
  | "game-tap"
  | "game-panic"
  | "game-victory"
  | "buffalo-charge"
  | "buffalo-ram"
  | "tower-collapse"
  | "meatball-jump";

export type MapEventLifecycle = "idle" | "entering" | "active" | "exiting" | "finished";

export interface MapEventSpawnReaction {
  readonly text: string;
  readonly durationMs: number;
  /** `"chase"` scampers beside a moving event; `"watch"` trots over and sits watching with popcorn. */
  readonly behavior: "chase" | "watch";
}

export interface MapEventDescriptor {
  readonly id: MapEventId;
  readonly title: string;
  readonly badge: string;
  readonly ariaLabel: string;
  readonly provinceCode: ProvinceCode;
  readonly projectTitleHint: string;
  readonly externalUrl: string;
  readonly externalLabel: string;
  readonly mapPinLabel: string;
  readonly videoUrl?: string;
  readonly videoPosterUrl?: string;
  readonly spawnReaction?: MapEventSpawnReaction;
  /** Plain Thai dialogue without markdown markers so typewriter never flashes raw syntax. */
  readonly dialogue: string;
  /** Substrings in `dialogue` to highlight cleanly in the Hamster speech bubble. */
  readonly highlights: readonly string[];
  readonly pose: MascotPose;
  readonly soundKind: MapEventSoundKind;
  readonly cameraMode: "focus" | "follow";
  readonly focusZoom: number;
  readonly secretHint: string;
}

export interface MapEventUpdateContext {
  readonly dtSec: number;
  readonly timeSec: number;
  readonly paused: boolean;
  readonly reducedMotion: boolean;
  /** When true, holds the actor in active/arrival state instead of despawning mid-interaction. */
  readonly holdExit?: boolean;
}

export interface MapEventActor {
  readonly id: MapEventId;
  readonly descriptor: MapEventDescriptor;
  readonly root: THREE.Group;
  readonly hitTargets: readonly THREE.Object3D[];
  readonly state: MapEventLifecycle;
  /** Launches one limited-run cycle of this event. */
  start(): void;
  /** Immediately resets this event back to idle and hides its visuals. */
  stop(): void;
  /** True while the actor is visible and clickable/focusable. */
  isInteractive(): boolean;
  /** Advances motion/VFX; returns true when visuals changed and the scene should render. */
  update(ctx: MapEventUpdateContext): boolean;
  /** Writes the 3D world anchor (for projecting the accessible DOM overlay button) into `target`. */
  getWorldAnchor(target: THREE.Vector3): THREE.Vector3;
  setHovered(hovered: boolean): void;
  triggerClick(): void;
  dispose(): void;
}
