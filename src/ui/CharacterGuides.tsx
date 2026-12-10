import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { AwardGroup } from "../data/demoAwards";
import { provinceRecipients } from "../data/provinceRecipients";
import { studentCompetitions } from "../data/studentCompetitions";
import { provinceNames } from "../geo/provinces";
import type { AwardSelection } from "../scene/ThailandMap";
import {
  GUIDE_WELCOME,
  GUIDE_MAP_HELP,
  provinceNarrationEvent,
  provinceNarrationHighlights,
  studentNarrationEvent,
} from "./guideContent";
import {
  DEFAULT_PROMO_CTA_LABEL,
  renderMascotText,
  splitEmphasis,
  stripEmphasis,
  type MascotEventKey,
} from "../mascot/mascotScript";
import { useMascotScript } from "../mascot/useMascotScript";
import { GuideChat } from "./GuideChat";
import { useMascotPromos } from "./useMascotPromos";
import { CardImage } from "./PinCard";
import {
  faceSignForDelta,
  facingLabel,
  idlePoseForBehavior,
  pickIdleBehavior,
  pickRaceWinner,
  pickWanderTarget,
  selectExplainerPose,
  selectGuidePose,
  type IdleBehavior,
  type MascotScene,
  type MascotWinner,
  type Rect,
} from "./mascotChoreography";
import {
  EVENT_WATCH_FRAMES,
  FIGHT_FRAMES,
  MASCOT_POSES,
  RIGHT_FACING_EXPLAINER_POSES,
  mascotSpritePath,
  type MascotPose,
} from "./mascotSprites";
import { useTypewriter } from "./typewriter";
import { useGuideChat } from "./useGuideChat";
import { guideNavigation } from "../guide/navigation";
import type { GuideDataset, GuideTarget } from "../guide/contract";
import { getMapEventById, resolveEventGuideTarget } from "../scene/events/eventRegistry";
import type { MapEventDescriptor, MapEventId } from "../scene/events/types";

export const ENABLE_ORANGE_HAMSTER = false;
export const ENABLE_EXPLAINER_SPEECH_BUBBLE = false;
export const ENABLE_STUDENT_MAP_PRESENTER = false;

export type StudentPresenterInfo = {
  id: string;
  name: string;
  portraitUrl: string | null;
  initials: string;
  projectTitle?: string;
};

declare global {
  interface Window {
    __MASCOT_RNG?: () => number;
  }
}

function getMascotRng(): () => number {
  return (typeof window !== "undefined" && window.__MASCOT_RNG) || Math.random;
}

/**
 * Anchors the chat pill directly to the Guide hamster's live position on screen
 * (with `--tail-left` pointing straight at the hamster's head), flipping below
 * if Guide is near the top of the viewport.
 */
type StageAnchor = { left: number; top: number; width: number; height: number } | null;

function anchoredPanel(
  launcher: HTMLElement | null,
  wander: { x: number; y: number },
  vvHeight: number,
  keyboardInset: number,
  stageAnchor: StageAnchor = null,
): { style?: CSSProperties; placement: "above" | "below" } {
  if (typeof window === "undefined") return { placement: "above" };
  if (innerWidth <= 700) {
    if (keyboardInset > 80 || vvHeight <= 520) {
      const bottom = Math.max(10, keyboardInset + 10);
      return { style: { bottom, "--panel-bottom": `${bottom}px` } as CSSProperties, placement: "above" };
    }
    return { placement: "above" };
  }
  if (!stageAnchor && !launcher) return { placement: "above" };
  const panelWidth = Math.min(384, innerWidth - 24);
  const hamsterLeft = stageAnchor ? stageAnchor.left : launcher!.offsetLeft + wander.x;
  const hamsterTop = stageAnchor ? stageAnchor.top : launcher!.offsetTop + wander.y;
  const hamsterWidth = stageAnchor ? stageAnchor.width : launcher!.offsetWidth;
  const hamsterHeight = stageAnchor ? stageAnchor.height : launcher!.offsetHeight;
  const hamsterCenterX = hamsterLeft + hamsterWidth / 2;
  const left = Math.round(Math.min(Math.max(12, hamsterCenterX - 42), innerWidth - panelWidth - 12));
  const tailLeft = Math.round(Math.max(18, Math.min(panelWidth - 54, hamsterCenterX - left - 18)));

  if (keyboardInset > 80) {
    const bottom = keyboardInset + 10;
    return {
      style: { left, bottom, "--panel-bottom": `${bottom}px`, "--tail-left": `${tailLeft}px` } as CSSProperties,
      placement: "above",
    };
  }

  // If Guide wandered near the top edge, open the ask bar directly below Guide instead of clipping off-top.
  if (hamsterTop < 180) {
    const top = Math.round(hamsterTop + hamsterHeight + 12);
    return {
      style: { left, top, bottom: "auto", "--panel-top": `${top}px`, "--tail-left": `${tailLeft}px` } as CSSProperties,
      placement: "below",
    };
  }

  const bottom = Math.round(Math.max(18, vvHeight - hamsterTop + 12));
  return {
    style: { left, bottom, "--panel-bottom": `${bottom}px`, "--tail-left": `${tailLeft}px` } as CSSProperties,
    placement: "above",
  };
}

function anchoredPromo(
  launcher: HTMLElement | null,
  wander: { x: number; y: number },
  vvHeight: number,
): { style?: CSSProperties; placement: "above" | "below" | "side" } {
  if (typeof window === "undefined") return { placement: "above" };
  const boxWidth = Math.min(284, innerWidth - 24);
  if (!launcher) {
    return {
      style: {
        right: 12,
        bottom: 96,
        "--promo-width": `${boxWidth}px`,
        "--promo-tail-left": `${Math.round(boxWidth - 36)}px`,
      } as CSSProperties,
      placement: "above",
    };
  }
  const hamsterLeft = launcher.offsetLeft + wander.x;
  const hamsterTop = launcher.offsetTop + wander.y;
  const hamsterWidth = launcher.offsetWidth;
  const hamsterHeight = launcher.offsetHeight;
  const hamsterCenterX = hamsterLeft + hamsterWidth / 2;
  const landscapePhone = vvHeight <= 500 && innerWidth > vvHeight;

  if (landscapePhone) {
    const sideWidth = Math.min(276, Math.max(200, innerWidth - hamsterWidth - 44));
    const roomRight = innerWidth - (hamsterLeft + hamsterWidth) - 12;
    const left =
      roomRight >= sideWidth + 10
        ? Math.round(hamsterLeft + hamsterWidth + 10)
        : Math.max(12, Math.round(hamsterLeft - sideWidth - 10));
    const bottom = Math.round(Math.max(12, Math.min(vvHeight - 196, vvHeight - (hamsterTop + hamsterHeight))));
    return {
      style: {
        left,
        bottom,
        "--promo-width": `${sideWidth}px`,
      } as CSSProperties,
      placement: "side",
    };
  }

  const left = Math.round(Math.min(Math.max(12, hamsterCenterX - 48), innerWidth - boxWidth - 12));
  const tailLeft = Math.round(Math.max(18, Math.min(boxWidth - 30, hamsterCenterX - left - 6)));

  if (hamsterTop < 220) {
    const top = Math.round(Math.min(Math.max(12, hamsterTop + hamsterHeight + 10), Math.max(12, vvHeight - 210)));
    return {
      style: {
        left,
        top,
        bottom: "auto",
        "--promo-width": `${boxWidth}px`,
        "--promo-tail-left": `${tailLeft}px`,
      } as CSSProperties,
      placement: "below",
    };
  }

  const bottom = Math.round(Math.max(18, vvHeight - hamsterTop + 10));
  return {
    style: {
      left,
      bottom,
      "--promo-width": `${boxWidth}px`,
      "--promo-tail-left": `${tailLeft}px`,
    } as CSSProperties,
    placement: "above",
  };
}

function renderHighlightedCaption(
  typedText: string,
  fullText: string,
  highlights: Array<{ text: string; className: string }>,
) {
  if (!highlights.length || !typedText) return typedText;
  const spans: Array<{ start: number; end: number; className: string }> = [];
  for (const { text, className } of highlights) {
    if (!text) continue;
    const idx = fullText.indexOf(text);
    if (idx !== -1) spans.push({ start: idx, end: idx + text.length, className });
  }
  if (!spans.length) return typedText;
  spans.sort((a, b) => a.start - b.start);

  const nodes: Array<string | ReactNode> = [];
  let cursor = 0;
  for (const span of spans) {
    if (cursor >= typedText.length) break;
    if (span.start > cursor) {
      nodes.push(typedText.slice(cursor, Math.min(span.start, typedText.length)));
    }
    const segStart = Math.max(cursor, span.start);
    const segEnd = Math.min(span.end, typedText.length);
    if (segEnd > segStart) {
      nodes.push(
        <span key={`${span.start}:${span.className}`} className={span.className}>
          {typedText.slice(segStart, segEnd)}
        </span>,
      );
    }
    cursor = Math.max(cursor, segEnd);
  }
  if (cursor < typedText.length) {
    nodes.push(typedText.slice(cursor));
  }
  return nodes;
}

function renderIntroText(template: string) {
  const lines = template.split("\n");
  return lines.map((line, lineIdx) => (
    <Fragment key={lineIdx}>
      {lineIdx > 0 && <br />}
      {splitEmphasis(line).map((seg, segIdx) =>
        seg.strong ? (
          <span key={segIdx} className="guide-chat__intro-highlight">
            {seg.text}
          </span>
        ) : (
          <Fragment key={segIdx}>{seg.text}</Fragment>
        ),
      )}
    </Fragment>
  ));
}

export function CharacterGuides({ groups, group, studentId, competitionId, student, showAll, anchor, exiting, dataset, onTarget, guidingTap, onDialogueDone, fireworkSignal: _fireworkSignal = 0, activeMapEvent = null, onDismissMapEvent, spawnedMapEvent = null, onSelectMapEvent }: {
  groups: AwardGroup[]; group?: AwardGroup; studentId: string | null; competitionId: string | null;
  student?: StudentPresenterInfo | null;
  showAll: boolean; anchor: AwardSelection | null; exiting: boolean;
  dataset: GuideDataset; onTarget: (target: GuideTarget) => void;
  guidingTap?: boolean; onDialogueDone?: (stage: "province" | "student" | "presentation") => void;
  fireworkSignal?: number;
  activeMapEvent?: MapEventDescriptor | null;
  onDismissMapEvent?: () => void;
  spawnedMapEvent?: { id: MapEventId; seq: number } | null;
  onSelectMapEvent?: (id: MapEventId) => void;
}) {
  // Only the hamster is on screen at first; tapping it opens the chat bar anchored directly to where it stands.
  const [open, setOpen] = useState(false);
  const activeProjectId = group && studentId && competitionId
    ? studentCompetitions(group, studentId).find((entry) => entry.award.id === competitionId)?.project?.id
    : undefined;
  const contextTarget: GuideTarget | undefined = group
    ? activeProjectId
      ? { kind: "project", id: activeProjectId, label: "" }
      : { kind: studentId ? "student" : "province", id: studentId ?? group.id, label: "" }
    : undefined;
  const context = contextTarget && guideNavigation(contextTarget, groups, dataset) ? `${contextTarget.kind}:${contextTarget.id}` : undefined;
  const chat = useGuideChat(open, dataset, context, (target) => {
    if (!guideNavigation(target, groups, dataset)) return;
    onTarget(target);
    setOpen(false);
  });
  const [help, setHelp] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(typeof document !== "undefined" ? document.hidden : false);
  const [traveling, setTraveling] = useState(false);
  const [face, setFace] = useState(-1); // sprites face left; -1 mirrors them to face right, 1 keeps them facing left
  const [explainerDelta, setExplainerDelta] = useState({ dx: 0, dy: 0 });
  const [explainerPos, setExplainerPos] = useState({ x: 24, y: 460 });
  const explainerPosRef = useRef(explainerPos);
  explainerPosRef.current = explainerPos;
  const [captionLayout, setCaptionLayout] = useState<{ style?: CSSProperties; placement: "above" | "below" }>({ placement: "above" });
  const [speechLayout, setSpeechLayout] = useState<CSSProperties | undefined>(undefined);
  const [explainerStep, setExplainerStep] = useState(0);
  const [fightPhase, setFightPhase] = useState<"idle" | "run-in" | "fighting" | "done">("idle");
  const [fightFrame, setFightFrame] = useState(0);
  const [provinceWinner, setProvinceWinner] = useState<"guide" | "explainer">("explainer");
  const [racing, setRacing] = useState(false);
  const [winner, setWinner] = useState<MascotWinner>("none");
  const [raceCount, setRaceCount] = useState(0);
  const [guideHovered, setGuideHovered] = useState(false);
  const [explainerHovered, setExplainerHovered] = useState(false);
  const [pointerDown, setPointerDown] = useState(false);
  const [eventCompanion, setEventCompanion] = useState<{
    event: MapEventDescriptor;
    seq: number;
    phase: "startle" | "follow" | "watch";
    showBubble: boolean;
  } | null>(null);
  const [watchFrame, setWatchFrame] = useState<0 | 1>(0);
  const startled = eventCompanion?.phase === "startle";
  const [cardPoseIndex, setCardPoseIndex] = useState(0);
  const promoNow =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("promoNow") === "1";
  const [spawning, setSpawning] = useState(true);
  const [introVisible, setIntroVisible] = useState(false);
  const [introDone, setIntroDone] = useState(promoNow);
  const [idleBehavior, setIdleBehavior] = useState<IdleBehavior>("breathe");
  const introDismissed = useRef(promoNow);
  const holdTimerRef = useRef<number | null>(null);
  const [viewportMetrics, setViewportMetrics] = useState({ vvHeight: 900, keyboardInset: 0 });
  const traveler = useRef<HTMLDivElement>(null);
  const explainerRoamer = useRef<HTMLButtonElement>(null);
  const presenter = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const previousGroup = useRef(group?.id);
  const previousCompetition = useRef<string | null>(null);
  const previousOpen = useRef(open);
  const wasOnStageRef = useRef(false);
  const wasGroupActiveRef = useRef(false);
  const lastTravelTargetRef = useRef<{ x: number; y: number } | null>(null);
  const returningRef = useRef(false);
  const travelAnimRef = useRef<Animation | null>(null);
  const lastStagePosRef = useRef<{ x: number; y: number } | null>(null);
  const script = useMascotScript();

  const stageResolution: { event: MascotEventKey | null; text: string } = (() => {
    if (exiting) return { event: null, text: GUIDE_MAP_HELP };
    if (group && competitionId) {
      const row = studentId ? provinceRecipients(group).find((item) => item.kid.id === studentId) : undefined;
      const name = row ? (row.kid.nickname?.trim() || row.kid.displayName) : "";
      const compEntry = studentId ? studentCompetitions(group, studentId).find((entry) => entry.award.id === competitionId) : undefined;
      const project = compEntry?.project?.title ?? "";
      const competition = compEntry?.award.title.trim() ?? "";
      return {
        event: "presentation",
        text: stripEmphasis(renderMascotText(script.events.presentation.text, { name, project, competition })),
      };
    }
    if (group && studentId) {
      const res = studentNarrationEvent(group, studentId, script);
      return { event: res.key, text: res.text };
    }
    if (group && showAll) {
      const province = provinceNames[group.province];
      const count = provinceRecipients(group).length;
      return {
        event: "viewAll",
        text: stripEmphasis(renderMascotText(script.events.viewAll.text, { province, count })),
      };
    }
    if (group) {
      const res = provinceNarrationEvent(group, script);
      return { event: res.key, text: res.text };
    }
    return { event: null, text: help ? GUIDE_MAP_HELP : GUIDE_WELCOME };
  })();

  const stageEvent = stageResolution.event;
  const text = stageResolution.text;
  // Hold typing until the mascot fight finishes so the winner always starts speaking after taking the stage.
  const typedText = group && !exiting && fightPhase !== "done" ? "" : text;
  const typed = useTypewriter(typedText, { instant: paused || hidden });
  const hasPeers = Boolean(group && !showAll && provinceRecipients(group).length > 1);

  useEffect(() => {
    if (typeof Image === "undefined") return;
    const preload = () => {
      const mascots = ENABLE_ORANGE_HAMSTER ? (["guide", "explainer"] as const) : (["explainer"] as const);
      for (const mascot of mascots) {
        for (const pose of MASCOT_POSES) {
          const img = new Image();
          img.src = mascotSpritePath(mascot, pose);
        }
      }
      for (const frame of EVENT_WATCH_FRAMES) {
        const img = new Image();
        img.src = frame;
      }
      if (ENABLE_ORANGE_HAMSTER) {
        for (const frame of FIGHT_FRAMES) {
          const img = new Image();
          img.src = frame;
        }
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(preload, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const stagePoseOverride = stageEvent && script.events[stageEvent].pose !== "auto"
    ? script.events[stageEvent].pose
    : undefined;
  const isCardStage = Boolean(group && (studentId || competitionId) && !exiting);
  const CARD_POSES: readonly MascotPose[] = ["curious", "point", "talk", "pet"];
  const activeCardPose = isCardStage && !stagePoseOverride ? CARD_POSES[cardPoseIndex] : undefined;

  useEffect(() => {
    if (!isCardStage || stagePoseOverride) {
      setCardPoseIndex(0);
      return;
    }
    // When viewing a student profile or project presentation, cycle admiring poses (curious "wow", point, talk, pet)
    setCardPoseIndex(0);
    const timer = window.setInterval(() => {
      setCardPoseIndex((prev) => (prev + 1) % 4);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isCardStage, stagePoseOverride, studentId, competitionId]);

  useLayoutEffect(() => {
    const syncViewport = () => {
      const vv = window.visualViewport;
      const vvHeight = Math.round(vv?.height ?? window.innerHeight);
      const vvOffsetTop = Math.round(vv?.offsetTop ?? 0);
      const keyboardInset = Math.max(0, Math.round(window.innerHeight - vvHeight - vvOffsetTop));
      setViewportMetrics({ vvHeight, keyboardInset });
    };
    syncViewport();
    window.visualViewport?.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("scroll", syncViewport);
    window.addEventListener("resize", syncViewport);
    return () => {
      window.visualViewport?.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("scroll", syncViewport);
      window.removeEventListener("resize", syncViewport);
    };
  }, []);

  // Phase 3 province fight: when a province is clicked, Guide runs to Explainer and they fight to win who explains!
  useLayoutEffect(() => {
    if (!group || exiting) {
      previousGroup.current = undefined;
      setFightPhase("idle");
      return;
    }
    const isNewProvince = previousGroup.current !== group.id;
    if (isNewProvince) {
      setOpen(false);
      previousGroup.current = group.id;
      if (!ENABLE_ORANGE_HAMSTER) {
        setProvinceWinner("explainer");
        setFightPhase("done");
        return;
      }
      const provWinner = pickRaceWinner(getMascotRng());
      setProvinceWinner(provWinner);
      const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (paused || hidden || reduced) {
        setFightPhase("done");
        return;
      }
      setFightPhase("run-in");
      setFightFrame(0);
    }
  }, [group?.id, exiting, paused, hidden]);

  useEffect(() => {
    if (fightPhase === "idle" || fightPhase === "done") return;
    if (paused || hidden || competitionId) {
      setFightPhase("done");
      return;
    }
    if (fightPhase === "run-in") {
      const timer = window.setTimeout(() => setFightPhase("fighting"), 420);
      return () => window.clearTimeout(timer);
    }
    if (fightPhase === "fighting") {
      const frameTimer = window.setInterval(() => setFightFrame((f) => (f + 1) % FIGHT_FRAMES.length), 220);
      const doneTimer = window.setTimeout(() => setFightPhase("done"), 1100);
      return () => {
        window.clearInterval(frameTimer);
        window.clearTimeout(doneTimer);
      };
    }
  }, [fightPhase, paused, hidden, competitionId]);

  const lastCompletedDialogue = useRef("");
  useEffect(() => {
    if (!group || exiting || fightPhase !== "done") {
      lastCompletedDialogue.current = "";
      return;
    }
    if (typedText.length > 0 && (!typed.done || typed.text.length === 0)) return;
    const stage: "province" | "student" | "presentation" = competitionId ? "presentation" : studentId ? "student" : "province";
    const key = `${group.id}:${stage}:${typedText}`;
    if (lastCompletedDialogue.current === key) return;
    lastCompletedDialogue.current = key;
    onDialogueDone?.(stage);
  }, [group, exiting, fightPhase, competitionId, studentId, typedText, typed.done, typed.text.length, onDialogueDone]);

  // Phase 3 race to province on each project click: both run and one randomly wins before the student jumps in to explain alone.
  useLayoutEffect(() => {
    if (!competitionId || exiting) {
      previousCompetition.current = null;
      setRacing(false);
      if (!group || exiting) setWinner("none");
      return;
    }
    if (previousCompetition.current !== competitionId) {
      previousCompetition.current = competitionId;
      const chosen = pickRaceWinner(getMascotRng());
      setWinner(chosen);
      setRaceCount((count) => count + 1);
      const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!paused && !hidden && !reduced) {
        setRacing(true);
        const timer = window.setTimeout(() => setRacing(false), 340);
        return () => window.clearTimeout(timer);
      }
      setRacing(false);
    }
  }, [competitionId, group?.id, exiting, paused, hidden]);

  const activeScene: MascotScene = !group || exiting
    ? "tour"
    : competitionId
      ? (racing ? "race" : "student-solo")
      : "rivalry";
  const fighting = activeScene === "rivalry" && fightPhase === "fighting";
  const runningToFight = activeScene === "rivalry" && fightPhase === "run-in";
  const arguing = activeScene === "rivalry" && !traveling && !fighting;

  useEffect(() => {
    if (!traveling && !arguing && !racing) { setExplainerStep(0); return; }
    const timer = window.setInterval(() => setExplainerStep((value) => 1 - value), (traveling || racing) ? 140 : 380);
    return () => window.clearInterval(timer);
  }, [traveling, arguing, racing]);

  useLayoutEffect(() => {
    if (open && !previousOpen.current) panel.current?.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: true });
    previousOpen.current = open;
  }, [open]);

  useLayoutEffect(() => {
    const root = document.querySelector(".map-preview");
    if (!root) return;
    const sync = () => setPaused(Boolean(root.querySelector('.map-stage[data-motion="paused"], .map-canvas[data-context="recovering"]')));
    const observer = new MutationObserver(sync);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-motion", "data-context"] });
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    sync();
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", visibility); };
  }, []);

  useEffect(() => () => {
    travelAnimRef.current?.cancel();
    travelAnimRef.current = null;
  }, []);

  const useAnchor = Boolean(group && !studentId && !showAll);
  const anchorX = useAnchor ? anchor?.x ?? null : null;
  const anchorY = useAnchor ? anchor?.y ?? null : null;

  useLayoutEffect(() => {
    const move = () => {
      const element = traveler.current;
      if (!element) return;
      const isGroupActive = Boolean(group && !exiting);
      const enteringStage = isGroupActive && !wasGroupActiveRef.current;
      wasGroupActiveRef.current = isGroupActive;
      if (!isGroupActive) {
        lastTravelTargetRef.current = null;
        travelAnimRef.current?.cancel();
        travelAnimRef.current = null;
        setTraveling(false);
        return;
      }

      let x = 24, y = innerHeight - 230;
      const target = document.querySelector<HTMLElement>(studentId ? ".student-preview" : showAll ? ".province-recipients" : ".map-canvas");
      const targetBounds = (studentId || showAll) && target ? target.getBoundingClientRect() : null;
      const landscapePhone = innerHeight <= 500 && innerWidth > innerHeight;
      if (landscapePhone) {
        if (targetBounds) {
          x = targetBounds.x >= 96 ? Math.max(12, targetBounds.x - 84) : 12;
          y = Math.max(66, Math.min(innerHeight - 130, targetBounds.y + 12));
        } else {
          x = 12;
          y = Math.max(66, Math.min(innerHeight - 130, innerHeight - 150));
        }
      } else if (innerWidth <= 700) {
        x = 12;
        y = studentId ? (hasPeers && innerWidth < 600 ? 128 : 74) : showAll ? 240 : 180;
      } else if (group && targetBounds) {
        if (showAll && !studentId) {
          x = targetBounds.left >= 130
            ? Math.max(16, Math.round(targetBounds.left - 108))
            : Math.min(innerWidth - 130, Math.round(targetBounds.right + 20));
          y = Math.max(80, Math.round(targetBounds.top + 8));
        } else {
          const spaceLeft = targetBounds.left >= 140;
          const hasLogo = Boolean(target?.querySelector(".competition-bubble"));
          x = spaceLeft
            ? Math.max(16, Math.round(targetBounds.left - 130))
            : Math.min(innerWidth - 130, Math.round(targetBounds.right + 24));
          y = Math.min(innerHeight - 210, Math.max(120, Math.round(targetBounds.top + (hasLogo ? 148 : 80))));
        }
      } else if (group && anchor) {
        x = Math.max(24, anchor.x - 260);
        y = Math.min(innerHeight - 210, anchor.y + 80);
      }
      const nextFloorY = (innerWidth > 700 && !landscapePhone && group && targetBounds && showAll && !studentId)
        ? 80
        : (landscapePhone ? 66 : innerWidth <= 700 ? 74 : 170);
      y = Math.max(nextFloorY, y);

      // When a student project opens, keep the mascot in place unless map-side presenter is enabled.
      const asideX = ENABLE_STUDENT_MAP_PRESENTER && competitionId ? Math.max(8, x - (innerWidth <= 700 ? 48 : 110)) : x;
      const asideY = ENABLE_STUDENT_MAP_PRESENTER && competitionId ? Math.min(innerHeight - 110, y + (innerWidth <= 700 ? 72 : 36)) : y;
      setExplainerPos({ x, y });
      lastStagePosRef.current = { x: asideX, y: asideY };

      if (innerWidth > 700 && !landscapePhone) {
        const safeLeft = 16;
        const safeRight = targetBounds && targetBounds.left > 210 ? Math.max(180, targetBounds.left - 16) : innerWidth - 16;
        const maxWidth = Math.min(340, Math.max(180, safeRight - safeLeft));
        const hamsterCenterX = asideX + 60;
        const placement = asideY < 136 ? "below" : "above";
        if (hamsterCenterX + maxWidth / 2 > safeRight) {
          const absRight = Math.min(safeRight, asideX + 120);
          const captionRight = Math.round(asideX + 120 - absRight);
          const tailRight = Math.round(Math.max(16, Math.min(120, absRight - hamsterCenterX - 5)));
          setCaptionLayout({
            placement,
            style: {
              "--caption-left": "auto",
              "--caption-right": `${captionRight}px`,
              "--caption-transform": "none",
              "--caption-max-width": `${Math.round(maxWidth)}px`,
              "--caption-tail-left": "auto",
              "--caption-tail-right": `${tailRight}px`,
              "--caption-tail-transform": "rotate(45deg)",
              "--caption-tail-transform-below": "rotate(225deg)",
            } as CSSProperties,
          });
        } else if (hamsterCenterX - maxWidth / 2 < safeLeft) {
          const absLeft = Math.max(safeLeft, asideX);
          const captionLeft = Math.round(absLeft - asideX);
          const tailLeft = Math.round(Math.max(16, Math.min(120, hamsterCenterX - absLeft - 5)));
          setCaptionLayout({
            placement,
            style: {
              "--caption-left": `${captionLeft}px`,
              "--caption-right": "auto",
              "--caption-transform": "none",
              "--caption-max-width": `${Math.round(maxWidth)}px`,
              "--caption-tail-left": `${tailLeft}px`,
              "--caption-tail-right": "auto",
              "--caption-tail-transform": "rotate(45deg)",
              "--caption-tail-transform-below": "rotate(225deg)",
            } as CSSProperties,
          });
        } else {
          setCaptionLayout({
            placement,
            style: {
              "--caption-left": "50%",
              "--caption-right": "auto",
              "--caption-transform": "translateX(-50%)",
              "--caption-max-width": `${Math.round(maxWidth)}px`,
              "--caption-tail-left": "50%",
              "--caption-tail-right": "auto",
              "--caption-tail-transform": "translateX(-50%) rotate(45deg)",
              "--caption-tail-transform-below": "translateX(-50%) rotate(225deg)",
            } as CSSProperties,
          });
        }
      } else {
        setCaptionLayout({ placement: "above", style: undefined });
      }

      if (
        !enteringStage &&
        isGroupActive &&
        lastTravelTargetRef.current &&
        Math.abs(lastTravelTargetRef.current.x - asideX) < 2 &&
        Math.abs(lastTravelTargetRef.current.y - asideY) < 2
      ) {
        return;
      }
      lastTravelTargetRef.current = isGroupActive ? { x: asideX, y: asideY } : null;

      const from = getComputedStyle(element).transform;
      travelAnimRef.current?.cancel();
      travelAnimRef.current = null;

      let startTransform = from;
      let startX = 24;
      let startY = 460;
      if ((enteringStage || from === "none") && launcher.current) {
        const lRect = launcher.current.getBoundingClientRect();
        if (lRect.width > 0) {
          const travelerW = element.offsetWidth || (innerWidth <= 700 ? 56 : 120);
          const travelerH = element.offsetHeight || (innerWidth <= 700 ? 64 : 138);
          startX = Math.round(lRect.left + lRect.width / 2 - travelerW / 2);
          startY = Math.round(lRect.bottom - travelerH);
          startTransform = `translate(${startX}px, ${startY}px)`;
        }
      } else if (from !== "none") {
        const current = new DOMMatrixReadOnly(from);
        startX = current.e;
        startY = current.f;
      }
      if (startTransform === "none") {
        startTransform = "translate(24px, 460px)";
      }

      const to = `translate(${asideX}px, ${asideY}px)`;
      element.style.transform = to;
      const dx = asideX - startX;
      const dy = asideY - startY;
      setExplainerDelta({ dx, dy });
      const settleFace = (innerWidth > 700 && !landscapePhone && group && targetBounds && (showAll || studentId))
        ? (targetBounds.left + targetBounds.width / 2 > asideX ? -1 : 1)
        : (asideX <= innerWidth * 0.55 ? -1 : 1);
      if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || !group || exiting || paused || hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setFace(settleFace);
        setTraveling(false); return;
      }
      setFace(faceSignForDelta(dx, -1));
      const duration = Math.round(Math.min(920, Math.max(380, (Math.hypot(dx, dy) / 380) * 1000)));
      const anim = element.animate([{ transform: startTransform }, { transform: to }],
        { duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      travelAnimRef.current = anim;
      setTraveling(true);
      void anim.finished.then(() => {
        if (travelAnimRef.current === anim) travelAnimRef.current = null;
        setFace(settleFace);
        setTraveling(false);
      }, () => {});
    };
    move();
    window.addEventListener("resize", move);
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    preference.addEventListener("change", move);
    return () => {
      window.removeEventListener("resize", move);
      preference.removeEventListener("change", move);
    };
  }, [group?.id, studentId, showAll, competitionId, anchorX, anchorY, paused, hidden, exiting, hasPeers]);

  // Student portrait jumps in an arc from the card identity to the Explainer's spot when a project opens!
  useLayoutEffect(() => {
    let jumpAnim: Animation | undefined;
    const placePresenter = (animateJump: boolean) => {
      const element = presenter.current;
      if (!element || !competitionId || !student || exiting) {
        setSpeechLayout(undefined);
        return;
      }
      const landscapePhone = innerHeight <= 500 && innerWidth > innerHeight;
      const target = document.querySelector<HTMLElement>(".student-preview");
      const bounds = target?.getBoundingClientRect();
      let x = 24;
      let y = 160;
      if (landscapePhone) {
        x = bounds && bounds.x >= 96 ? Math.max(12, Math.round((bounds.x - 64) / 2)) : 12;
        y = 104;
      } else if (innerWidth <= 700) {
        x = 12;
        y = 156;
      } else if (innerWidth >= 1000 && bounds) {
        x = Math.max(24, Math.round(bounds.x - 208));
        y = Math.max(160, Math.min(innerHeight - 210, Math.round(bounds.y + 135)));
      } else if (bounds) {
        x = Math.max(24, Math.round(bounds.x - 190));
        y = Math.max(160, Math.min(innerHeight - 210, Math.round(bounds.y + 110)));
      }
      if (innerWidth > 700 && !landscapePhone && bounds && bounds.left > 200) {
        const safeLeft = 16;
        const safeRight = Math.max(180, bounds.left - 16);
        const maxWidth = Math.min(260, Math.max(140, safeRight - safeLeft));
        const presenterCenterX = x + 70;
        const absLeft = Math.max(safeLeft, Math.min(safeRight - maxWidth, presenterCenterX - maxWidth / 2));
        const tailLeft = Math.round(Math.max(16, Math.min(maxWidth - 26, presenterCenterX - absLeft)));
        setSpeechLayout({
          "--speech-left": `${Math.round(absLeft - x)}px`,
          "--speech-transform": "none",
          "--speech-max-width": `${Math.round(maxWidth)}px`,
          "--speech-tail-left": `${tailLeft}px`,
        } as CSSProperties);
      } else {
        setSpeechLayout(undefined);
      }
      const to = `translate(${x}px, ${y}px)`;
      element.style.transform = to;
      if (animateJump && !paused && !hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const identity = document.querySelector<HTMLElement>(".student-preview__identity");
        const fromRect = identity?.getBoundingClientRect();
        const fromX = fromRect ? Math.round(fromRect.x) : x + 120;
        const fromY = fromRect ? Math.round(fromRect.y) : y - 40;
        const midX = Math.round((fromX + x) / 2);
        const midY = Math.max(16, Math.min(fromY, y) - 58);
        jumpAnim?.cancel();
        jumpAnim = element.animate(
          [
            { transform: `translate(${fromX}px, ${fromY}px) scale(0.86)`, opacity: 0.9 },
            { transform: `translate(${midX}px, ${midY}px) scale(1.08)`, offset: 0.48, opacity: 1 },
            { transform: `translate(${x}px, ${y + 6}px) scale(0.96, 1.04)`, offset: 0.85, opacity: 1 },
            { transform: to, opacity: 1 },
          ],
          { duration: 480, easing: "cubic-bezier(.22, 1, .36, 1)" },
        );
      }
    };
    placePresenter(true);
    const onResize = () => placePresenter(false);
    window.addEventListener("resize", onResize);
    return () => {
      jumpAnim?.cancel();
      window.removeEventListener("resize", onResize);
    };
  }, [competitionId, student?.id, showAll, exiting, viewportMetrics.vvHeight, paused, hidden]);

  useEffect(() => { if (paused || hidden) setTraveling(false); }, [paused, hidden]);

  // Clicking empty space (anywhere outside the chat and the hamster) closes the chat; focus stays where the user clicked.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".guide-panel, .guide-launcher, .explainer-roam, .explainer__trigger")) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  // Guide wanders across the map while idle; freezes IN PLACE when chat opens; runs to Explainer when a province is clicked!
  const [wander, setWander] = useState({ x: 0, y: 0, dx: 0, dy: 0, ms: 0, face: -1, moving: false });
  const [step, setStep] = useState(0);
  const [dragging, setDragging] = useState(false);
  const position = useRef({ x: 0, y: 0 });
  const tourTicks = useRef(0);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  const promoEligible =
    !group &&
    !exiting &&
    !open &&
    !dragging &&
    introDone &&
    !paused &&
    !hidden &&
    !runningToFight &&
    !fighting;
  const {
    activePromo,
    dismiss: dismissPromo,
    setInteracting: setPromoInteracting,
  } = useMascotPromos({
    promos: script.promos,
    eligible: promoEligible,
    immediate: promoNow,
    rng: getMascotRng(),
  });
  const hasActivePromo = Boolean(activePromo);

  useLayoutEffect(() => {
    if (!activePromo || !launcher.current) return;
    const raw = getComputedStyle(launcher.current).transform;
    if (raw && raw !== "none") {
      const matrix = new DOMMatrixReadOnly(raw);
      const liveX = Math.round(matrix.e);
      const liveY = Math.round(matrix.f);
      position.current = { x: liveX, y: liveY };
      setWander((v) => ({ ...v, x: liveX, y: liveY, dx: 0, dy: 0, ms: 0, moving: false }));
    } else {
      setWander((v) => ({ ...v, dx: 0, dy: 0, ms: 0, moving: false }));
    }
  }, [activePromo?.key]);

  useEffect(() => {
    const element = launcher.current;
    if (!element) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SPEED = 90;
    let timer = 0;
    let behaviorTimer = 0;

    const syncLivePosition = () => {
      const raw = getComputedStyle(element).transform;
      if (raw && raw !== "none") {
        const matrix = new DOMMatrixReadOnly(raw);
        position.current = { x: Math.round(matrix.e), y: Math.round(matrix.f) };
      }
    };

    const walkTo = (x: number, y: number, animate: boolean, forcedMs?: number) => {
      syncLivePosition();
      const dx = x - position.current.x;
      const dy = y - position.current.y;
      const nextFace = Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 ? -1 : faceSignForDelta(dx, -1);
      const ms = animate ? (forcedMs ?? Math.max(520, Math.round((Math.hypot(dx, dy) / SPEED) * 1000))) : 0;
      position.current = { x, y };
      setWander({ x, y, dx, dy, ms, face: nextFace, moving: ms > 0 });
      return ms;
    };

    // When chat is open, user is dragging Guide, intro speech is active, or a promo/event/companion is active, pause idle wandering.
    if (open || dragging || !introDone || hasActivePromo || Boolean(activeMapEvent) || Boolean(eventCompanion)) {
      setIdleBehavior("breathe");
      return;
    }

    // When a province is clicked, Guide runs straight toward Explainer's position to fight!
    if (runningToFight && !reduced && !paused && !hidden) {
      const targetPos = explainerPosRef.current;
      const targetX = Math.round(targetPos.x - element.offsetLeft - 24);
      const targetY = Math.round(targetPos.y - element.offsetTop + 12);
      const ms = walkTo(targetX, targetY, true, 380);
      if (ms) timer = window.setTimeout(() => setWander((v) => ({ ...v, moving: false, dx: 0, dy: 0 })), ms);
      return () => window.clearTimeout(timer);
    }

    const still = Boolean(group) || paused || hidden || reduced;
    if (still) {
      setIdleBehavior("breathe");
      if (!group && !fighting && !returningRef.current && (position.current.x !== 0 || position.current.y !== 0)) {
        const animate = !reduced && !hidden && !paused;
        const ms = walkTo(0, 0, animate);
        if (ms) timer = window.setTimeout(() => setWander((value) => ({ ...value, moving: false, dx: 0, dy: 0, face: -1 })), ms);
      }
      return () => window.clearTimeout(timer);
    }

    const readRects = (selector: string): Rect[] =>
      [...document.querySelectorAll<HTMLElement>(selector)]
        .filter((node) => node.offsetWidth > 0 && node.offsetHeight > 0)
        .map((node) => {
          const r = node.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
    const go = () => {
      if (returningRef.current) {
        timer = window.setTimeout(go, 400);
        return;
      }
      const baseLeft = element.offsetLeft;
      const baseTop = element.offsetTop;
      const baseRect: Rect = {
        left: baseLeft,
        top: baseTop,
        right: baseLeft + element.offsetWidth,
        bottom: baseTop + element.offsetHeight,
      };
      const medals = readRects(".map-marker");
      const obstacles = [
        ...medals,
        ...readRects(".brand-mark, .credits-link, .guide-panel, .province-recipients, .student-preview"),
      ];
      const visitMedal = tourTicks.current % 2 === 0;
      tourTicks.current += 1;
      const target = pickWanderTarget({
        baseRect,
        viewport: { width: innerWidth, height: innerHeight },
        obstacles,
        medals,
        visitMedal,
        currentPos: position.current,
        rng: getMascotRng(),
      });
      setIdleBehavior("breathe");
      const ms = walkTo(target.x, target.y, true);
      timer = window.setTimeout(() => {
        setWander((value) => ({ ...value, moving: false, dx: 0, dy: 0 }));
        const nextIdle = pickIdleBehavior({ nearMedal: visitMedal, rng: getMascotRng() });
        setIdleBehavior(nextIdle);
        if (nextIdle === "look-around") {
          behaviorTimer = window.setTimeout(() => {
            setWander((value) => ({ ...value, face: value.face === 1 ? -1 : 1 }));
          }, 850);
        } else if (nextIdle === "hop") {
          behaviorTimer = window.setTimeout(() => setIdleBehavior("breathe"), 740);
        } else if (nextIdle === "peek-back") {
          behaviorTimer = window.setTimeout(() => setIdleBehavior("breathe"), 1200);
        }
        timer = window.setTimeout(go, 2000 + Math.round(getMascotRng()() * 1600));
      }, ms);
    };
    timer = window.setTimeout(go, 800 + Math.round(getMascotRng()() * 600));
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(behaviorTimer);
    };
  }, [open, group, paused, hidden, runningToFight, fighting, dragging, introDone, hasActivePromo, activeMapEvent, eventCompanion]);

  useEffect(() => {
    if (!wander.moving) { setStep(0); return; }
    const cadenceMs = eventCompanion?.phase === "follow" ? 130 : 190;
    const timer = window.setInterval(() => setStep((value) => 1 - value), cadenceMs);
    return () => window.clearInterval(timer);
  }, [wander.moving, eventCompanion?.phase]);

  // Grey Explainer also roams the map while idle (non-interactive) and sprints in to fight when an award is clicked.
  const [explainerWander, setExplainerWander] = useState({ x: 0, y: 0, dx: 0, dy: 0, ms: 0, face: -1, moving: false });
  const [explainerRoamStep, setExplainerRoamStep] = useState(0);
  const explainerRoamPos = useRef({ x: 0, y: 0 });
  const explainerTourTicks = useRef(1);

  useEffect(() => {
    const element = explainerRoamer.current;
    if (!element) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SPEED = 95;
    let timer = 0;

    const walkTo = (x: number, y: number, animate: boolean, forcedMs?: number) => {
      const dx = x - explainerRoamPos.current.x;
      const dy = y - explainerRoamPos.current.y;
      const nextFace = Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 ? -1 : faceSignForDelta(dx, -1);
      const ms = animate ? (forcedMs ?? Math.max(540, Math.round((Math.hypot(dx, dy) / SPEED) * 1000))) : 0;
      explainerRoamPos.current = { x, y };
      setExplainerWander({ x, y, dx, dy, ms, face: nextFace, moving: ms > 0 });
      return ms;
    };

    if (runningToFight && !reduced && !paused && !hidden) {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
      explainerRoamPos.current = { x: Math.round(matrix.e), y: Math.round(matrix.f) };
      const targetX = Math.round(explainerPos.x - element.offsetLeft + 24);
      const targetY = Math.round(explainerPos.y - element.offsetTop + 12);
      const ms = walkTo(targetX, targetY, true, 380);
      if (ms) timer = window.setTimeout(() => setExplainerWander((v) => ({ ...v, moving: false, dx: 0, dy: 0 })), ms);
      return () => window.clearTimeout(timer);
    }

    const still = Boolean(group) || paused || hidden || reduced;
    if (still) {
      if (!fighting && (explainerRoamPos.current.x !== 0 || explainerRoamPos.current.y !== 0)) {
        const animate = !reduced && !hidden && !paused;
        const ms = walkTo(0, 0, animate);
        if (ms) timer = window.setTimeout(() => setExplainerWander((value) => ({ ...value, moving: false, dx: 0, dy: 0, face: -1 })), ms);
      }
      return () => window.clearTimeout(timer);
    }

    const readRects = (selector: string): Rect[] =>
      [...document.querySelectorAll<HTMLElement>(selector)]
        .filter((node) => node.offsetWidth > 0 && node.offsetHeight > 0)
        .map((node) => {
          const r = node.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
    const go = () => {
      const baseLeft = element.offsetLeft;
      const baseTop = element.offsetTop;
      const baseRect: Rect = {
        left: baseLeft,
        top: baseTop,
        right: baseLeft + element.offsetWidth,
        bottom: baseTop + element.offsetHeight,
      };
      const medals = readRects(".map-marker");
      const obstacles = [
        ...medals,
        ...readRects(".brand-mark, .credits-link, .guide-panel, .guide-launcher, .province-recipients, .student-preview"),
      ];
      const visitMedal = explainerTourTicks.current % 2 === 0;
      explainerTourTicks.current += 1;
      const target = pickWanderTarget({
        baseRect,
        viewport: { width: innerWidth, height: innerHeight },
        obstacles,
        medals,
        visitMedal,
        rng: getMascotRng(),
      });
      const ms = walkTo(target.x, target.y, true);
      timer = window.setTimeout(() => {
        setExplainerWander((value) => ({ ...value, moving: false, dx: 0, dy: 0 }));
        timer = window.setTimeout(go, 3100 + Math.round(getMascotRng()() * 3400));
      }, ms);
    };
    timer = window.setTimeout(go, 1200 + Math.round(getMascotRng()() * 1400));
    return () => window.clearTimeout(timer);
  }, [group, paused, hidden, runningToFight, fighting, explainerPos.x, explainerPos.y]);

  useEffect(() => {
    if (!explainerWander.moving) { setExplainerRoamStep(0); return; }
    const timer = window.setInterval(() => setExplainerRoamStep((value) => 1 - value), 200);
    return () => window.clearInterval(timer);
  }, [explainerWander.moving]);

  const minimize = () => { setOpen(false); launcher.current?.focus({ preventScroll: true }); };
  const handleLauncherClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (eventCompanion?.showBubble && onSelectMapEvent) {
      const targetId = eventCompanion.event.id;
      setEventCompanion(null);
      onSelectMapEvent(targetId);
      return;
    }
    if (open) {
      minimize();
      return;
    }
    // Freeze Guide at its exact live CSS transform so the ask bar anchors right above it where it stands.
    if (launcher.current) {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(launcher.current).transform);
      const liveX = Math.round(matrix.e);
      const liveY = Math.round(matrix.f);
      position.current = { x: liveX, y: liveY };
      setWander((v) => ({ ...v, x: liveX, y: liveY, dx: 0, dy: 0, ms: 0, moving: false }));
    }
    setOpen(true);
    setHelp(false);
  };

  useEffect(() => () => {
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
  }, []);

  const handleLauncherPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || guideOnStage) return;
    setPointerDown(true);
    const element = launcher.current;
    let liveX = position.current.x;
    let liveY = position.current.y;
    if (element) {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
      liveX = Math.round(matrix.e);
      liveY = Math.round(matrix.f);
      position.current = { x: liveX, y: liveY };
      setWander((v) => ({ ...v, x: liveX, y: liveY, dx: 0, dy: 0, ms: 0, moving: false }));
    }
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: liveX, originY: liveY, moved: false };
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      if (dragRef.current) {
        setDragging(true);
      }
    }, 220);
  };

  const handleLauncherPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      drag.moved = true;
      setDragging(true);
      setOpen(false);
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {}
    }
    const element = launcher.current;
    let nextX = Math.round(drag.originX + dx);
    let nextY = Math.round(drag.originY + dy);
    if (element) {
      const minX = 8 - element.offsetLeft;
      const maxX = Math.max(minX, innerWidth - element.offsetWidth - 8 - element.offsetLeft);
      const minY = 8 - element.offsetTop;
      const maxY = Math.max(minY, innerHeight - element.offsetHeight - 8 - element.offsetTop);
      nextX = Math.round(Math.min(maxX, Math.max(minX, nextX)));
      nextY = Math.round(Math.min(maxY, Math.max(minY, nextY)));
    }
    const face = Math.abs(dx) >= 2 ? faceSignForDelta(dx, wander.face) : wander.face;
    position.current = { x: nextX, y: nextY };
    setWander({ x: nextX, y: nextY, dx, dy, ms: 0, face, moving: false });
  };

  const finishLauncherDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setPointerDown(false);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const wasMoved = drag.moved;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {}
    }
    if (wasMoved) {
      suppressClickRef.current = true;
    } else {
      suppressClickRef.current = false;
    }
    setDragging(false);
  };

  useEffect(() => {
    if (!activeMapEvent) return;
    setEventCompanion(null);
    setOpen(false);
    setHelp(false);
    if (launcher.current) {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(launcher.current).transform);
      const liveX = Math.round(matrix.e);
      const liveY = Math.round(matrix.f);
      position.current = { x: liveX, y: liveY };
      setWander((v) => ({ ...v, x: liveX, y: liveY, dx: 0, dy: 0, ms: 0, moving: false }));
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onDismissMapEvent?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeMapEvent, onDismissMapEvent]);

  const readEventScreenCenter = (eventId: MapEventId): { x: number; y: number } | null => {
    if (typeof document === "undefined") return null;
    const node = document.querySelector<HTMLElement>(`[data-map-event="${eventId}"]`);
    if (!node || node.style.display === "none") return null;
    const r = node.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  useEffect(() => {
    if (!spawnedMapEvent) return;
    if (open || group || exiting || dragging || paused || hidden || Boolean(activeMapEvent)) return;
    const event = getMapEventById(spawnedMapEvent.id);
    if (!event?.spawnReaction) return;

    // Swap out the first-load intro bubble so the Hamster reacts to the spawning event right away.
    introDismissed.current = true;
    setIntroVisible(false);
    setIntroDone(true);

    // Freeze Hamster at its live position and turn directly toward the spawned 3D event.
    if (launcher.current) {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(launcher.current).transform);
      const liveX = Math.round(matrix.e);
      const liveY = Math.round(matrix.f);
      const centerX = launcher.current.offsetLeft + liveX + launcher.current.offsetWidth / 2;
      const evCenter = readEventScreenCenter(event.id);
      const faceTowardEvent = evCenter
        ? faceSignForDelta(evCenter.x - centerX, -1)
        : (typeof window !== "undefined" && centerX > window.innerWidth * 0.55 ? 1 : -1);
      position.current = { x: liveX, y: liveY };
      setWander((v) => ({ ...v, x: liveX, y: liveY, dx: 0, dy: 0, ms: 0, face: faceTowardEvent, moving: false }));
    }

    setEventCompanion({ event, seq: spawnedMapEvent.seq, phase: "startle", showBubble: true });
    const followTimer = window.setTimeout(() => {
      setEventCompanion((prev) => (prev && prev.seq === spawnedMapEvent.seq ? { ...prev, phase: "follow" } : prev));
    }, 620);
    const hideBubbleTimer = window.setTimeout(() => {
      setEventCompanion((prev) => (prev && prev.seq === spawnedMapEvent.seq ? { ...prev, showBubble: false } : prev));
    }, event.spawnReaction.durationMs);

    return () => {
      window.clearTimeout(followTimer);
      window.clearTimeout(hideBubbleTimer);
    };
  }, [spawnedMapEvent, open, group, exiting, dragging, paused, hidden, activeMapEvent]);

  // Live cat-like chase (TripOra: 60fps velocity steering) & sit-and-watch (The Last Host) beside the active 3D event
  useEffect(() => {
    if (!eventCompanion || eventCompanion.phase === "startle") return;
    if (open || group || exiting || dragging || paused || hidden || Boolean(activeMapEvent)) return;
    const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const behavior = eventCompanion.event.spawnReaction?.behavior ?? "chase";
    const eventId = eventCompanion.event.id;
    const seq = eventCompanion.seq;

    if (behavior === "chase") {
      const element = launcher.current;
      if (!element) return;

      const initMatrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
      let curX = initMatrix.e;
      let curY = initMatrix.f;
      let vx = 0;
      let vy = 0;
      let lastNow = performance.now();
      let missingSec = 0;
      let wasMoving = false;
      let currentFace = -1;
      let rafId = 0;
      let cancelled = false;

      element.style.transitionDuration = "0ms";

      const stepChase = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;

        const evCenter = readEventScreenCenter(eventId);
        if (!evCenter) {
          missingSec += dt;
          if (missingSec >= 0.5) {
            setEventCompanion((prev) => (prev && prev.seq === seq ? null : prev));
            return;
          }
          rafId = requestAnimationFrame(stepChase);
          return;
        }
        missingSec = 0;

        const w = element.offsetWidth || 64;
        const h = element.offsetHeight || 72;
        const curCenterX = element.offsetLeft + curX + w / 2;

        // Safe sidekick offset beside the car so Hamster never blocks clicking it
        const sideOffset = evCenter.x > 110 ? -74 : 74;
        const desiredScreenX = evCenter.x + sideOffset - w / 2;
        const desiredScreenY = evCenter.y + 12 - h / 2;

        const minX = 8 - element.offsetLeft;
        const maxX = Math.max(minX, innerWidth - w - 8 - element.offsetLeft);
        const minY = 56 - element.offsetTop;
        const maxY = Math.max(minY, innerHeight - h - 12 - element.offsetTop);

        const targetX = Math.min(maxX, Math.max(minX, desiredScreenX - element.offsetLeft));
        const targetY = Math.min(maxY, Math.max(minY, desiredScreenY - element.offsetTop));
        const dx = targetX - curX;
        const dy = targetY - curY;
        const dist = Math.hypot(dx, dy);

        // Critically-damped velocity steering: smooth acceleration & zero stop-start CSS jitter
        const desiredSpeed = dist > 5 ? Math.min(240, dist * 4.2) : 0;
        const desiredVx = dist > 0.01 ? (dx / dist) * desiredSpeed : 0;
        const desiredVy = dist > 0.01 ? (dy / dist) * desiredSpeed : 0;
        const blend = 1 - Math.exp(-9 * dt);
        vx += (desiredVx - vx) * blend;
        vy += (desiredVy - vy) * blend;

        curX += vx * dt;
        curY += vy * dt;

        element.style.transitionDuration = "0ms";
        element.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0)`;
        position.current = { x: Math.round(curX), y: Math.round(curY) };

        const speed = Math.hypot(vx, vy);
        const isMoving = wasMoving ? speed > 14 : speed > 32;
        const faceToEvent = faceSignForDelta(evCenter.x - curCenterX, currentFace);
        const nextFace = isMoving && Math.abs(vx) > 45 ? faceSignForDelta(vx, faceToEvent) : faceToEvent;

        if (isMoving !== wasMoving || nextFace !== currentFace) {
          wasMoving = isMoving;
          currentFace = nextFace;
          setWander({
            x: Math.round(curX),
            y: Math.round(curY),
            dx: isMoving ? Math.round(vx) : 0,
            dy: isMoving ? Math.round(vy) : 0,
            ms: 0,
            face: nextFace,
            moving: isMoving,
          });
        }

        rafId = requestAnimationFrame(stepChase);
      };

      rafId = requestAnimationFrame(stepChase);
      return () => {
        cancelled = true;
        cancelAnimationFrame(rafId);
        const rx = Math.round(curX);
        const ry = Math.round(curY);
        position.current = { x: rx, y: ry };
        setWander({ x: rx, y: ry, dx: 0, dy: 0, ms: 0, face: currentFace, moving: false });
      };
    }

    // "watch" behavior (The Last Host): single smooth trot beside the stationary Noob, then sit & watch
    let missingTicks = 0;
    const tickWatch = () => {
      const element = launcher.current;
      if (!element) return;
      const evCenter = readEventScreenCenter(eventId);
      if (!evCenter) {
        missingTicks += 1;
        if (missingTicks >= 2) {
          setEventCompanion((prev) => (prev && prev.seq === seq ? null : prev));
        }
        return;
      }
      missingTicks = 0;

      const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
      const curX = Math.round(matrix.e);
      const curY = Math.round(matrix.f);
      const w = element.offsetWidth || 64;
      const h = element.offsetHeight || 72;
      const curCenterX = element.offsetLeft + curX + w / 2;

      const sideOffset = evCenter.x > 110 ? -74 : 74;
      const desiredScreenX = evCenter.x + sideOffset - w / 2;
      const desiredScreenY = evCenter.y + 12 - h / 2;

      const minX = 8 - element.offsetLeft;
      const maxX = Math.max(minX, innerWidth - w - 8 - element.offsetLeft);
      const minY = 56 - element.offsetTop;
      const maxY = Math.max(minY, innerHeight - h - 12 - element.offsetTop);

      const targetX = Math.round(Math.min(maxX, Math.max(minX, desiredScreenX - element.offsetLeft)));
      const targetY = Math.round(Math.min(maxY, Math.max(minY, desiredScreenY - element.offsetTop)));
      const dx = targetX - curX;
      const dy = targetY - curY;
      const dist = Math.hypot(dx, dy);
      const faceToEvent = faceSignForDelta(evCenter.x - curCenterX, -1);

      if (dist > 16) {
        const ms = Math.min(1300, Math.max(280, Math.round((dist / 175) * 1000)));
        const moveFace = Math.abs(dx) > 4 ? faceSignForDelta(dx, faceToEvent) : faceToEvent;
        position.current = { x: targetX, y: targetY };
        setWander({ x: targetX, y: targetY, dx, dy, ms, face: moveFace, moving: true });
      } else {
        position.current = { x: curX, y: curY };
        setWander({ x: curX, y: curY, dx: 0, dy: 0, ms: 0, face: faceToEvent, moving: false });
        setEventCompanion((prev) =>
          prev && prev.seq === seq && prev.phase !== "watch" ? { ...prev, phase: "watch" } : prev,
        );
      }
    };

    tickWatch();
    const timer = window.setInterval(tickWatch, 280);
    return () => window.clearInterval(timer);
  }, [eventCompanion?.seq, eventCompanion?.phase, open, group, exiting, dragging, paused, hidden, activeMapEvent]);

  // Alternate sitting-and-watching sprite frames (watch1 chin-on-paws <-> watch2 munching popcorn)
  useEffect(() => {
    if (eventCompanion?.phase !== "watch" || paused || hidden) {
      setWatchFrame(0);
      return;
    }
    const timer = window.setInterval(() => setWatchFrame((f) => (f === 0 ? 1 : 0)), 1450);
    return () => window.clearInterval(timer);
  }, [eventCompanion?.phase, paused, hidden]);

  useEffect(() => {
    if (open || group || exiting || dragging || Boolean(activeMapEvent)) {
      setEventCompanion(null);
    }
  }, [open, group, exiting, dragging, activeMapEvent]);

  const isHoverIdle = guideHovered && !pointerDown && !dragging && !wander.moving && !open && !racing && !runningToFight;
  const rawGuidePose = dragging
    ? (script.events.drag.pose !== "auto" ? script.events.drag.pose : "roll")
    : selectGuidePose({
        moving: wander.moving || racing || runningToFight,
        step,
        dx: wander.dx,
        dy: wander.dy,
        open,
        scene: activeScene,
        arguing,
        jumping: false,
        hovered: isHoverIdle,
        startled,
        introSpeaking: introVisible && !open && !spawning,
        idlePose: idlePoseForBehavior(idleBehavior),
      });
  const guidePose = (!dragging && !wander.moving && !racing && !runningToFight && !startled)
    ? (activeMapEvent && !open && !spawning
      ? activeMapEvent.pose
      : eventCompanion && !open && !spawning
        ? "curious"
      : isHoverIdle && script.events.hover.pose !== "auto"
      ? script.events.hover.pose
      : introVisible && !open && !spawning && script.events.intro.pose !== "auto"
        ? script.events.intro.pose
        : activePromo && !open && !spawning
          ? activePromo.pose
          : rawGuidePose)
    : rawGuidePose;
  const isWatchingEvent = Boolean(
    eventCompanion?.phase === "watch" && !wander.moving && !open && !activeMapEvent && !dragging && !spawning,
  );
  const primaryMascot = ENABLE_ORANGE_HAMSTER ? "guide" : "explainer";
  const guideSpriteSrc = isWatchingEvent
    ? EVENT_WATCH_FRAMES[watchFrame]
    : mascotSpritePath(primaryMascot, guidePose);
  const guideSpriteScaleX = !isWatchingEvent && primaryMascot === "explainer" && RIGHT_FACING_EXPLAINER_POSES.has(guidePose)
    ? -wander.face
    : wander.face;
  const activeExplainerMascot = ENABLE_ORANGE_HAMSTER
    ? (fightPhase === "done" ? provinceWinner : "explainer")
    : "explainer";
  const provinceLoser = provinceWinner === "guide" ? "explainer" : "guide";
  const showLoserCrying = ENABLE_ORANGE_HAMSTER && Boolean(group && fightPhase === "done" && !exiting);
  const guideOnStage = Boolean(group && !exiting && !runningToFight);

  useLayoutEffect(() => {
    const wasOnStage = wasOnStageRef.current;
    wasOnStageRef.current = guideOnStage;
    if (!wasOnStage || guideOnStage) return;
    const element = launcher.current;
    if (!element) return;
    const travelerEl = traveler.current;
    const travelerRect = travelerEl?.getBoundingClientRect();
    const fallbackW = innerWidth <= 700 ? 56 : 120;
    const fallbackH = innerWidth <= 700 ? 64 : 138;
    const stageW = travelerRect && travelerRect.width ? travelerRect.width : fallbackW;
    const stageH = travelerRect && travelerRect.height ? travelerRect.height : fallbackH;
    const stageLeft = lastStagePosRef.current?.x ?? (travelerRect && travelerRect.width ? travelerRect.left : element.offsetLeft);
    const stageTop = lastStagePosRef.current?.y ?? (travelerRect && travelerRect.height ? travelerRect.top : element.offsetTop);
    const stageCenterX = stageLeft + stageW / 2;
    const stageBottomY = stageTop + stageH;

    const minX = 8 - element.offsetLeft;
    const maxX = Math.max(minX, innerWidth - element.offsetWidth - 8 - element.offsetLeft);
    const minY = 8 - element.offsetTop;
    const maxY = Math.max(minY, innerHeight - element.offsetHeight - 8 - element.offsetTop);
    const startX = Math.round(Math.min(maxX, Math.max(minX, stageCenterX - element.offsetWidth / 2 - element.offsetLeft)));
    const startY = Math.round(Math.min(maxY, Math.max(minY, stageBottomY - element.offsetHeight - element.offsetTop)));
    position.current = { x: startX, y: startY };
    returningRef.current = false;

    // Synchronously commit the starting transform with 0ms duration and flush layout so CSS transition never skips the start frame.
    element.style.transitionDuration = "0ms";
    element.style.transform = `translate(${startX}px, ${startY}px)`;
    void element.offsetWidth;
    setWander({ x: startX, y: startY, dx: 0, dy: 0, ms: 0, face: -1, moving: false });
  }, [guideOnStage, paused, hidden]);
  const explainerRoamPose = (explainerWander.moving || runningToFight)
    ? (explainerRoamStep === 0 ? "walk1" : "walk2")
    : "pet";
  useEffect(() => {
    const timer = window.setTimeout(() => setSpawning(false), 560);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (introDismissed.current) return;
    if (open || group || exiting || dragging) {
      introDismissed.current = true;
      setIntroVisible(false);
      setIntroDone(true);
      return;
    }
    let hideTimer = 0;
    const showTimer = window.setTimeout(() => {
      setIntroVisible(true);
      hideTimer = window.setTimeout(() => {
        setIntroVisible(false);
        introDismissed.current = true;
        setIntroDone(true);
      }, 7500);
    }, 580);
    return () => {
      window.clearTimeout(showTimer);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [open, group, exiting, dragging]);
  const loserLeft = typeof window !== "undefined" && innerWidth <= 700
    ? (competitionId ? Math.max(8, explainerPos.x - 4) : Math.min(innerWidth - 64, explainerPos.x + 52))
    : (competitionId ? Math.max(8, explainerPos.x - 196) : Math.max(12, explainerPos.x + 112));
  const loserTop = typeof window !== "undefined" && innerWidth <= 700
    ? (competitionId ? Math.min(innerHeight - 76, explainerPos.y + 72) : Math.min(innerHeight - 76, explainerPos.y + 44))
    : Math.min(typeof window !== "undefined" ? innerHeight - 96 : 600, explainerPos.y + 44);
  const explainerPointing = Boolean(group && showAll && !studentId && !competitionId && !exiting && !ENABLE_EXPLAINER_SPEECH_BUBBLE);
  const watchingCard = Boolean(group && studentId && !competitionId && !exiting);
  const hoverPoseOverride = explainerHovered && !open && !traveling && !fighting && !runningToFight && script.events.hover.pose !== "auto"
    ? script.events.hover.pose
    : undefined;
  const explainerPose = selectExplainerPose({
    traveling: traveling || racing,
    step: explainerStep,
    dx: explainerDelta.dx,
    dy: explainerDelta.dy,
    typing: !typed.done,
    scene: activeScene,
    arguing,
    jumping: false,
    hovered: explainerHovered,
    pointing: explainerPointing,
    startled: isCardStage ? false : startled,
    watchingCard,
    cardPose: activeCardPose,
    overridePose: hoverPoseOverride ?? stagePoseOverride,
  });
  const explainerSpriteScaleX = explainerPose === "point" && !isCardStage ? -face : face;
  const guideTalking = !wander.moving && (open || chat.loading || arguing);
  const explainerTalking = !traveling && Boolean(group && !competitionId && !exiting && (!typed.done || arguing || (isCardStage && activeCardPose === "talk")));
  const compactKeyboard = open && (viewportMetrics.vvHeight <= 520 || viewportMetrics.keyboardInset > 80);
  const stageAnchor: StageAnchor = guideOnStage
    ? {
        left: (lastStagePosRef.current ?? explainerPos).x,
        top: (lastStagePosRef.current ?? explainerPos).y,
        width: typeof window !== "undefined" && innerWidth <= 700 ? 44 : 140,
        height: typeof window !== "undefined" && innerWidth <= 700 ? 48 : 160,
      }
    : null;
  const panelAnchor = anchoredPanel(launcher.current, wander, viewportMetrics.vvHeight, viewportMetrics.keyboardInset, stageAnchor);
  const promoAnchor = anchoredPromo(launcher.current, wander, viewportMetrics.vvHeight);
  const showMapEventBubble = Boolean(activeMapEvent && !open && !guideOnStage && !dragging && !runningToFight);
  const showSpawnBubble = Boolean(
    eventCompanion?.showBubble && eventCompanion.event.spawnReaction && !showMapEventBubble && !open && !guideOnStage && !dragging && !runningToFight,
  );
  const mapEventTyped = useTypewriter(
    showMapEventBubble && activeMapEvent ? activeMapEvent.dialogue : "",
    { instant: paused || hidden },
  );
  const mapEventTarget = activeMapEvent ? resolveEventGuideTarget(activeMapEvent, groups, dataset) : null;
  const showPromoBubble = Boolean(activePromo && !showMapEventBubble && !Boolean(eventCompanion) && !open && !guideOnStage && !dragging && !runningToFight);

  return <aside className="character-guides" aria-label="ผู้ช่วยสำรวจ Hall of Fame"
    style={{ "--vv-height": `${viewportMetrics.vvHeight}px`, "--vv-keyboard": `${viewportMetrics.keyboardInset}px` } as CSSProperties}
    data-keyboard={compactKeyboard ? "true" : undefined}
    data-paused={paused || hidden}
    data-stage={competitionId ? "presentation" : studentId ? "student" : group ? "province" : "welcome"}
    data-scene={activeScene}
    data-fighting={fighting ? "true" : "false"}
    data-province-winner={group && !exiting ? provinceWinner : "none"}
    data-winner={competitionId && !exiting ? winner : "none"}
    data-race-count={raceCount}>
    <button ref={launcher} className="guide-launcher" aria-expanded={open} aria-controls="guide-panel" aria-label={open ? "ย่อ Guide" : "เปิด Guide"}
      data-moving={wander.moving || racing || runningToFight} data-talking={guideTalking} data-pose={guidePose} data-facing={facingLabel(wander.face)}
      data-startled={startled ? "true" : undefined}
      data-spawning={spawning ? "true" : undefined}
      data-idle={!wander.moving && !dragging && !spawning && !open && !runningToFight ? idleBehavior : undefined}
      data-dragging={dragging ? "true" : undefined}
      data-hovered={isHoverIdle ? "true" : undefined}
      data-hidden-in-fight={guideOnStage ? "true" : undefined}
      aria-hidden={guideOnStage || undefined}
      tabIndex={guideOnStage ? -1 : undefined}
      style={{ transform: `translate(${wander.x}px, ${wander.y}px)`, transitionDuration: `${wander.ms}ms` }}
      onPointerDown={handleLauncherPointerDown}
      onPointerMove={handleLauncherPointerMove}
      onPointerUp={finishLauncherDrag}
      onPointerCancel={finishLauncherDrag}
      onPointerEnter={(e) => { if (e.pointerType !== "touch") setGuideHovered(true); }}
      onPointerLeave={() => {
        setGuideHovered(false);
        if (!dragRef.current) setPointerDown(false);
      }}
      onDragStart={(event) => event.preventDefault()}
      onClick={handleLauncherClick}>
      {introVisible && !open && !guideOnStage && !dragging && !runningToFight && script.events.intro.text !== "" && (
        <span className="guide-intro-bubble" aria-hidden="true">
          {renderIntroText(script.events.intro.text)}
        </span>
      )}
      {showSpawnBubble && eventCompanion?.event.spawnReaction && (
        <span
          key={`spawn-${eventCompanion.seq}`}
          className="guide-intro-bubble guide-spawn-bubble"
          data-map-event-spawn-bubble={eventCompanion.event.id}
          aria-live="polite"
        >
          {eventCompanion.event.spawnReaction.text}
        </span>
      )}
      {isHoverIdle && !introVisible && !showPromoBubble && !showMapEventBubble && !showSpawnBubble && (
        <span className="guide-hover-bubble" aria-hidden="true">
          {script.events.hover.text ? script.events.hover.text : (
            <>
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </>
          )}
        </span>
      )}
      <img src={guideSpriteSrc} alt="" draggable={false}
        style={{ transform: `scaleX(${guideSpriteScaleX})` }} />
    </button>
    {showMapEventBubble && activeMapEvent && (
      <div
        key={activeMapEvent.id}
        className="guide-promo guide-event"
        data-map-event-bubble={activeMapEvent.id}
        role="region"
        aria-live="polite"
        aria-label={`แนะนำ ${activeMapEvent.title}`}
        data-placement={promoAnchor.placement}
        style={promoAnchor.style}
      >
        <div className="guide-promo__text-box">
          <p className="guide-promo__text">
            {renderHighlightedCaption(
              mapEventTyped.text,
              activeMapEvent.dialogue,
              activeMapEvent.highlights.map((text) => ({
                text,
                className: "guide-chat__intro-highlight",
              })),
            )}
          </p>
        </div>
        <div className="guide-promo__link-card">
          <div className="guide-promo__card-head">
            <span className="guide-promo__category">{activeMapEvent.badge}</span>
            {activeMapEvent.cameraMode === "follow" && (
              <span className="guide-event__follow-tag" data-follow-indicator="">
                <span className="guide-event__follow-dot" aria-hidden="true" />
                กำลังติดตาม
              </span>
            )}
            <button
              type="button"
              className="guide-promo__close"
              aria-label="ปิดแนะนำกิจกรรม"
              onClick={onDismissMapEvent}
            >
              ×
            </button>
          </div>
          <span className="guide-promo__card-title">{activeMapEvent.title}</span>
          {activeMapEvent.videoUrl && (
            <div className="guide-event__video-wrap">
              <video
                className="guide-event__video"
                src={activeMapEvent.videoUrl}
                poster={activeMapEvent.videoPosterUrl}
                controls
                muted
                loop
                playsInline
                autoPlay={
                  !paused &&
                  !hidden &&
                  !(typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches)
                }
                preload="metadata"
                aria-label={`คลิปตัวอย่างเกม ${activeMapEvent.title}`}
              />
            </div>
          )}
          <div className="guide-event__actions">
            {mapEventTarget && (
              <button
                type="button"
                className="guide-event__action guide-event__action--primary"
                onClick={() => {
                  onTarget(mapEventTarget);
                  onDismissMapEvent?.();
                }}
              >
                {activeMapEvent.mapPinLabel}
              </button>
            )}
            <a
              className="guide-event__action guide-event__action--secondary"
              href={activeMapEvent.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{activeMapEvent.externalLabel}</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>
    )}
    {showPromoBubble && activePromo && (
      <div
        key={activePromo.key}
        className="guide-promo"
        role="region"
        aria-label="แนะนำคอร์สและค่าย Hamster Hub"
        data-placement={promoAnchor.placement}
        style={promoAnchor.style}
        onPointerEnter={() => setPromoInteracting(true)}
        onPointerLeave={() => setPromoInteracting(false)}
        onFocus={() => setPromoInteracting(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setPromoInteracting(false);
          }
        }}
      >
        {activePromo.message && activePromo.message.text.trim() !== "" && (
          <div className="guide-promo__text-box">
            <p className="guide-promo__text">{renderIntroText(activePromo.message.text)}</p>
          </div>
        )}
        <div className="guide-promo__link-card">
          <div className="guide-promo__card-head">
            {activePromo.item.category ? (
              <span className="guide-promo__category">{activePromo.item.category}</span>
            ) : (
              <span />
            )}
            <button
              type="button"
              className="guide-promo__close"
              aria-label="ปิดประกาศ"
              onClick={dismissPromo}
            >
              ×
            </button>
          </div>
          {activePromo.item.linkUrl ? (
            <a
              className="guide-promo__card-link"
              href={activePromo.item.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="guide-promo__card-title">{activePromo.item.name}</span>
              <span className="guide-promo__card-cta">
                <span>{activePromo.item.ctaLabel || DEFAULT_PROMO_CTA_LABEL}</span>
                <span className="guide-promo__card-arrow" aria-hidden="true">↗</span>
              </span>
            </a>
          ) : (
            <div className="guide-promo__card-static">
              <span className="guide-promo__card-title">{activePromo.item.name}</span>
              {activePromo.item.ctaLabel && (
                <span className="guide-promo__card-cta guide-promo__card-cta--muted">
                  {activePromo.item.ctaLabel}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    )}
    {ENABLE_ORANGE_HAMSTER && (
      <button ref={explainerRoamer} type="button" className="explainer-roam"
        aria-expanded={open} aria-controls="guide-panel" aria-label={open ? "ย่อ Guide" : "เปิด Guide"}
        data-moving={explainerWander.moving || runningToFight}
        data-pose={explainerRoamPose}
        data-facing={facingLabel(explainerWander.face)}
        data-hidden-in-fight={guideOnStage ? "true" : undefined}
        aria-hidden={guideOnStage || undefined}
        tabIndex={guideOnStage ? -1 : undefined}
        style={{ transform: `translate(${explainerWander.x}px, ${explainerWander.y}px)`, transitionDuration: `${explainerWander.ms}ms` }}
        onClick={handleLauncherClick}>
        <img src={mascotSpritePath("explainer", explainerRoamPose)} alt="" draggable={false}
          style={{ transform: `scaleX(${explainerWander.face})` }} />
      </button>
    )}
    {open && <section ref={panel} id="guide-panel" className="guide-panel" aria-label="Guide ช่วยสำรวจ"
      data-placement={panelAnchor.placement}
      style={panelAnchor.style}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); minimize(); } }}>
      <h2 className="visually-hidden" tabIndex={-1}>Guide</h2>
      <button type="button" className="guide-panel__close" onClick={minimize} aria-label="ปิด Guide">×</button>
      <GuideChat chat={chat} groups={groups} dataset={dataset} context={context} onTarget={(target) => { onTarget(target); setOpen(false); }} />
    </section>}
    {fighting && (
      <div className="mascot-fight" data-frame={fightFrame + 1}
        style={{ transform: `translate(${Math.max(12, explainerPos.x - 24)}px, ${Math.max(72, explainerPos.y - 16)}px)` }}
        aria-hidden="true">
        <img src={FIGHT_FRAMES[fightFrame]} alt="" />
      </div>
    )}
    {showLoserCrying && (
      <div className="mascot-loser" data-crying="true" data-mascot={provinceLoser}
        style={{ transform: `translate(${loserLeft}px, ${loserTop}px)` }}
        aria-hidden="true">
        <img src={mascotSpritePath(provinceLoser, "cry")} alt="" />
      </div>
    )}
    <div ref={traveler} className="explainer"
      data-visible={Boolean(group && (!competitionId || !ENABLE_STUDENT_MAP_PRESENTER) && !exiting)}
      data-aside={ENABLE_STUDENT_MAP_PRESENTER && Boolean(group && competitionId && !exiting) ? "true" : undefined}
      data-hidden-in-fight={fighting || runningToFight ? "true" : undefined}
      data-traveling={traveling}
      data-startled={startled ? "true" : undefined}
      data-talking={explainerTalking} data-pose={explainerPose} data-facing={facingLabel(face)}
      data-guiding-tap={guidingTap ? "true" : undefined}
      aria-hidden={!group || (ENABLE_STUDENT_MAP_PRESENTER && Boolean(competitionId)) || exiting}
      onPointerEnter={(e) => { if (e.pointerType !== "touch") setExplainerHovered(true); }}
      onPointerLeave={() => setExplainerHovered(false)}>
      <button type="button" className="explainer__trigger"
        aria-expanded={open} aria-controls="guide-panel"
        aria-label={open ? "ย่อ Guide" : "ถาม Guide"}
        disabled={!group || exiting || fighting || runningToFight}
        onClick={() => { setOpen((prev) => !prev); setHelp(false); }}>
        {explainerHovered && !open && !traveling && !fighting && !runningToFight && (
          <span className="guide-hover-bubble" aria-hidden="true">
            {script.events.hover.text ? script.events.hover.text : (
              <>
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </>
            )}
          </span>
        )}
        <img className="explainer__body" src={mascotSpritePath(activeExplainerMascot, explainerPose)}
          alt={activeExplainerMascot === "guide" ? "Guide แฮมสเตอร์สีส้ม" : "Explainer แฮมสเตอร์หมวกเหลือง"}
          style={{ transform: `scaleX(${explainerSpriteScaleX})` }} />
      </button>
      {Boolean(group && !exiting && text !== "") && (
        <div className="explainer__caption" style={captionLayout.style} data-caption-placement={captionLayout.placement}><strong>{activeExplainerMascot === "guide" ? "Guide" : "Explainer"}</strong>
          {ENABLE_ORANGE_HAMSTER && activeScene === "rivalry" && (
            <span className="explainer__rivalry" data-rivalry="true" aria-hidden="true">
              {provinceWinner === "guide"
                ? "Guide ชนะศึกแย่งไมค์! ขอเล่าจังหวัดนี้เอง!"
                : "Explainer ชนะศึกแย่งไมค์! หลบไป ฉันจะเล่าเอง!"}
            </span>
          )}
          <p aria-hidden="true" data-typing={!typed.done}>
            {stageEvent === "province" && group
              ? renderHighlightedCaption(typed.text, text, provinceNarrationHighlights(group))
              : typed.text}
          </p>
          <p className="visually-hidden">{text}</p></div>
      )}
    </div>
    {ENABLE_STUDENT_MAP_PRESENTER && competitionId && student && !exiting && (
      <div ref={presenter} className="student-presenter" data-visible="true" data-intervene="true" data-winner={winner}>
        <div className="student-presenter__speech" style={speechLayout}>
          <p>{student.projectTitle ? `กำลังนำเสนอ ${student.projectTitle}` : "กำลังนำเสนอผลงาน"}</p>
        </div>
        <span className="student-portrait student-presenter__portrait">
          <CardImage allowLocal key={student.portraitUrl} url={student.portraitUrl} initials={student.initials} />
        </span>
        <div className="student-presenter__name">
          <strong>{student.name}</strong>
        </div>
      </div>
    )}
  </aside>;
}
