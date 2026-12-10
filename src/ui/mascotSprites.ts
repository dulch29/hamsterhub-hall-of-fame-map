export type MascotId = "guide" | "explainer";
export type MascotPose = "pet" | "walk1" | "walk2" | "talk" | "back" | "jump" | "argue" | "cry" | "roll" | "curious" | "point" | "startle";

export const MASCOT_POSES: readonly MascotPose[] = [
  "pet",
  "walk1",
  "walk2",
  "talk",
  "back",
  "jump",
  "argue",
  "cry",
  "roll",
  "curious",
  "point",
  "startle",
];

export const FIGHT_FRAMES = [
  "/demo/fight-1.png",
  "/demo/fight-2.png",
  "/demo/fight-3.png",
] as const;

export const EVENT_WATCH_FRAMES = [
  "/demo/explainer-watch1.png",
  "/demo/explainer-watch2.png",
] as const;

/** Explainer poses drawn natively facing RIGHT (unlike walk/pet/watch which face LEFT). */
export const RIGHT_FACING_EXPLAINER_POSES: ReadonlySet<MascotPose> = new Set([
  "curious",
  "startle",
]);

export function mascotSpritePath(mascot: MascotId, pose: MascotPose): string {
  return `/demo/${mascot}-${pose}.png`;
}
