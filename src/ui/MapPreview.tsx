import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { loadProvinces, type ProvinceFeature } from "../geo/provinces";
import { createDiscoveryDemo } from "../mock/discovery";
import { parseLocalPreview } from "../data/localPreview";
import { provinceRecipients } from "../data/provinceRecipients";
import { studentCompetitions } from "../data/studentCompetitions";
import { provinceNames } from "../geo/provinces";
import type { AwardSelection } from "../scene/ThailandMap";
import type { MapFailure } from "../scene/mapFailure";
import { MapBoundary } from "./MapBoundary";
import { AwardDiscovery } from "./AwardDiscovery";
import { useBubbleSound } from "./useBubbleSound";
import { useEventSound } from "./useEventSound";
import { useSecretEvents } from "./useSecretEvents";
import { SecretCodex } from "./SecretCodex";
import { getMapEventById } from "../scene/events/eventRegistry";
import type { MapEventId } from "../scene/events/types";
import { CharacterGuides, ENABLE_EXPLAINER_SPEECH_BUBBLE } from "./CharacterGuides";
import { initialsFor } from "./PinCard";
import { resolveStudentPortrait } from "./studentPortrait";
import { guideNavigation } from '../guide/navigation';
import type { GuideDataset } from '../guide/contract';
import type { Kid } from "../types";
import type { AwardGroup } from "../data/demoAwards";
import "./discovery.css";
import "./guides.css";

const thailandMapModule = import("../scene/ThailandMap");
const ThailandMap = lazy(() => thailandMapModule);
const publicReview = import.meta.env.VITE_PUBLIC_REVIEW === 'true';

const HOF_SESSION_CACHE_KEY = "hamsterhub:hof-sheets:v1";

function readCachedSheetData(): { kids: Kid[]; groups: AwardGroup[] } | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(HOF_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { kids?: unknown; groups?: unknown } | null;
    if (Array.isArray(parsed?.kids) && Array.isArray(parsed?.groups) && parsed.groups.length > 0) {
      return { kids: parsed.kids as Kid[], groups: parsed.groups as AwardGroup[] };
    }
  } catch {}
  return null;
}

function writeCachedSheetData(data: { kids: Kid[]; groups: AwardGroup[] }) {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(HOF_SESSION_CACHE_KEY, JSON.stringify(data));
  } catch {}
}

function MapLoading({ message = "Loading..." }: { message?: string }) {
  return (
    <p className="map-loading-text preview-message" role="status" aria-live="polite">
      {message}
    </p>
  );
}

export function MapPreview() {
  const [features, setFeatures] = useState<ProvinceFeature[]>([]);
  const [failed, setFailed] = useState<MapFailure | null>(null);
  const [mapAttempt, setMapAttempt] = useState(0);
  // direct: a profile opened without the map camera (Guide result button, or the map failed); there are no bubbles to return to.
  const [direct, setDirect] = useState(false);
  const groupFixture = new URLSearchParams(location.search).get("fixture") === "group";
  const localFixture = publicReview || new URLSearchParams(location.search).get("fixture") === "local";
  const guideDataset: GuideDataset = localFixture ? 'review' : groupFixture ? 'group' : 'default';
  const [localData, setLocalData] = useState<ReturnType<typeof parseLocalPreview> | null>(null);
  const [localError, setLocalError] = useState(false);
  const initialSheetData = useMemo(
    () => (localFixture || groupFixture ? null : readCachedSheetData()),
    [localFixture, groupFixture],
  );
  const [sheetData, setSheetData] = useState<{ kids: Kid[]; groups: AwardGroup[] } | null>(initialSheetData);
  const [sheetPending, setSheetPending] = useState(!localFixture && !groupFixture && !initialSheetData);
  const demo = useMemo(() => createDiscoveryDemo(groupFixture), [groupFixture]);
  const empty = useMemo(() => ({ kids: [], groups: [] }), []);
  const { kids, groups } = localFixture
    ? localData ?? empty
    : sheetData ?? (sheetPending ? empty : demo);
  const previewArtwork = useMemo(() => Object.fromEntries(groups.map((g) =>
    [g.leadKidId, g.awards.map((a) => a.style)])), [groups]);
  const previewRecipientCounts = useMemo(() => Object.fromEntries(groups.map((group) =>
    [group.leadKidId, provinceRecipients(group).length])), [groups]);
  const previewProjectCounts = useMemo(() => Object.fromEntries(groups.map((group) => {
    const recipients = provinceRecipients(group);
    const projectIds = new Set<string>();
    for (const row of recipients) {
      for (const entry of studentCompetitions(group, row.kid.id)) {
        if (entry.project?.id) projectIds.add(entry.project.id);
      }
    }
    return [group.leadKidId, projectIds.size || recipients.length];
  })), [groups]);
  const mapKids = useMemo(() => kids.filter((kid) => groups.some((g) => g.leadKidId === kid.id)), [kids, groups]);
  const [fireworkSignal, setFireworkSignal] = useState(0);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [competitionId, setCompetitionId] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<AwardSelection | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [previewClosing, setPreviewClosing] = useState(false);
  const [previewAnimate, setPreviewAnimate] = useState(false);
  const [groupClosing, setGroupClosing] = useState(false);
  const pendingGroupClose = useRef(false);
  const recipientInvoker = useRef<HTMLButtonElement | null>(null);
  const restoreRecipientFocus = useRef(false);
  const sound = useBubbleSound();
  const eventSound = useEventSound();
  const secrets = useSecretEvents();
  const [codexOpen, setCodexOpen] = useState(false);
  const [activeMapEventId, setActiveMapEventId] = useState<MapEventId | null>(null);
  const [summonMapEvent, setSummonMapEvent] = useState<{ id: MapEventId; request: number } | null>(null);
  const [spawnedMapEvent, setSpawnedMapEvent] = useState<{ id: MapEventId; seq: number } | null>(null);
  const activeMapEvent = useMemo(() => getMapEventById(activeMapEventId), [activeMapEventId]);
  const handleMapEventSpawn = useCallback((id: MapEventId) => {
    const descriptor = getMapEventById(id);
    if (!descriptor) return;
    eventSound.playSpawn(descriptor.soundKind);
    setSpawnedMapEvent((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
  }, [eventSound]);
  const dismissMapEvent = useCallback(() => setActiveMapEventId(null), []);
  const [dismissal, setDismissal] = useState({ request: 0, animate: false });
  const [awardFocus, setAwardFocus] = useState<{ request: number; kidId: string; animate: boolean } | null>(null);
  const [guidingTap, setGuidingTap] = useState(false);
  const guideWalkthroughTimers = useRef<number[]>([]);
  const walkthroughTarget = useRef<ReturnType<typeof guideNavigation>>(null);
  const walkthroughStage = useRef<"idle" | "bubble" | "list" | "student">("idle");
  const cancelGuideWalkthrough = useCallback(() => {
    guideWalkthroughTimers.current.forEach((id) => window.clearTimeout(id));
    guideWalkthroughTimers.current = [];
    walkthroughTarget.current = null;
    walkthroughStage.current = "idle";
    setGuidingTap(false);
  }, []);
  useEffect(() => cancelGuideWalkthrough, [cancelGuideWalkthrough]);
  const advanceFromBubbleDialogue = useCallback(() => {
    const destination = walkthroughTarget.current;
    if (!destination) return;
    guideWalkthroughTimers.current.forEach((id) => window.clearTimeout(id));
    guideWalkthroughTimers.current = [];
    if (!destination.kidId) {
      walkthroughStage.current = "idle";
      walkthroughTarget.current = null;
      return;
    }
    walkthroughStage.current = "list";
    const targetKidId = destination.kidId;
    guideWalkthroughTimers.current.push(window.setTimeout(() => {
      setGuidingTap(true);
    }, 800));
    guideWalkthroughTimers.current.push(window.setTimeout(() => {
      setGuidingTap(false);
      sound.play(false);
      setPreviewAnimate(true);
      setStudentId(targetKidId);
    }, 1040));
    if (!destination.competitionId) {
      walkthroughStage.current = "idle";
      walkthroughTarget.current = null;
    } else {
      walkthroughStage.current = "student";
    }
  }, [sound]);
  const handleDialogueDone = useCallback((stage: "province" | "student" | "presentation") => {
    if (stage === "province" && walkthroughStage.current === "list") {
      advanceFromBubbleDialogue();
    } else if (stage === "student" && walkthroughStage.current === "student") {
      const destination = walkthroughTarget.current;
      if (!destination?.competitionId) return;
      const targetCompetitionId = destination.competitionId;
      walkthroughStage.current = "idle";
      walkthroughTarget.current = null;
      guideWalkthroughTimers.current.push(window.setTimeout(() => {
        setCompetitionId(targetCompetitionId);
      }, 800));
    }
  }, [advanceFromBubbleDialogue]);
  const groupInvoker = useRef<HTMLElement | null>(null);
  const currentGroup = useRef<string | null>(null);
  const group = groups.find((item) => item.id === groupId);
  const previewMedia = studentId ? localData?.previews[studentId] : undefined;
  const legacyOwner = localData?.kids.length === 1 && localData.kids[0]?.id === studentId;
  const selectedRow = group && studentId ? provinceRecipients(group).find((row) => row.kid.id === studentId) : undefined;
  const activeProjectTitle = group && studentId && competitionId
    ? studentCompetitions(group, studentId).find((entry) => entry.award.id === competitionId)?.project?.title
    : undefined;
  const activeStudent = selectedRow ? {
    id: selectedRow.kid.id,
    name: selectedRow.kid.nickname || selectedRow.kid.displayName,
    portraitUrl: resolveStudentPortrait(
      selectedRow.kid,
      previewMedia?.portraitUrl ?? (legacyOwner ? "/__local-preview/portrait.png" : undefined),
    ),
    initials: initialsFor(selectedRow.kid.displayName),
    projectTitle: activeProjectTitle,
  } : null;
  useEffect(() => {
    if (localFixture || groupFixture) {
      setSheetPending(false);
      return;
    }
    if (!initialSheetData) setSheetPending(true);
    const controller = new AbortController();
    void fetch('/api/hall-of-fame', { signal: controller.signal, cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((value: { source?: string; kids?: unknown; groups?: unknown } | null) => {
        if (!controller.signal.aborted && value?.source === 'sheets' && Array.isArray(value.kids) && Array.isArray(value.groups)) {
          const next = { kids: value.kids as Kid[], groups: value.groups as AwardGroup[] };
          setSheetData(next);
          writeCachedSheetData(next);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setSheetPending(false);
      });
    return () => controller.abort();
  }, [localFixture, groupFixture, initialSheetData]);
  useEffect(() => {
    if (!localFixture) return;
    if (!import.meta.env.DEV && !publicReview) { setLocalError(true); return; }
    const controller = new AbortController();
    void fetch('/__local-preview/data.json', { signal: controller.signal, cache: 'no-store' })
      .then((response) => { if (!response.ok) throw new Error('Local preview unavailable'); return response.json(); })
      .then((value: unknown) => { if (!controller.signal.aborted) setLocalData(parseLocalPreview(value)); })
      .catch(() => { if (!controller.signal.aborted) setLocalError(true); });
    return () => controller.abort();
  }, [localFixture]);
  const clear = useCallback(() => {
    cancelGuideWalkthrough();
    currentGroup.current = null;
    setGroupId(null);
    setStudentId(null);
    setCompetitionId(null);
    setAnchor(null);
    setShowAll(false);
    setPreviewClosing(false);
    setGroupClosing(false);
    pendingGroupClose.current = false;
    restoreRecipientFocus.current = false;
  }, [cancelGuideWalkthrough]);
  const onSelection = useCallback((selection: AwardSelection | null) => {
    if (!selection) { clear(); return; }
    const next = groups.find((item) => item.leadKidId === selection.kidId);
    if (!next) { clear(); return; }
    if (currentGroup.current !== next.id) {
      setActiveMapEventId(null);
      groupInvoker.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      currentGroup.current = next.id;
      setGroupId(next.id);
      setStudentId(null);
      setCompetitionId(null);
      setShowAll(true);
      setPreviewClosing(false);
      setGroupClosing(false);
      pendingGroupClose.current = false;
    }
    setAnchor(selection);
  }, [groups, clear]);
  const fail = useCallback((reason: MapFailure) => {
    console.warn("[map] unavailable:", reason);
    setFailed(reason);
    setDirect(true);
    setAnchor(null);
    setShowAll(true);
  }, []);
  useEffect(() => {
    if (features.length || failed) return;
    const controller = new AbortController();
    void (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const data = await loadProvinces(controller.signal);
          if (!controller.signal.aborted) setFeatures(data);
          return;
        } catch {
          if (controller.signal.aborted) return;
          if (attempt === 1) fail("geometry");
        }
      }
    })();
    return () => controller.abort();
  }, [features.length, failed, mapAttempt, fail]);
  const retryMap = () => {
    // A failed lazy module can stay cached until navigation reloads its URL.
    if (failed === "scene") { location.reload(); return; }
    clear();
    setDismissal({ request: 0, animate: false });
    setFailed(null);
    setDirect(false);
    setMapAttempt((attempt) => attempt + 1);
  };
  const completeGroupClose = useCallback((animate: boolean) => {
    clear();
    setDirect(false);
    if (!direct && !failed) setDismissal((value) => ({ request: value.request + 1, animate }));
    else (groupInvoker.current?.isConnected ? groupInvoker.current
      : document.querySelector<HTMLElement>(".map-failure__province, .map-marker, .guide-launcher"))?.focus({ preventScroll: true });
  }, [clear, direct, failed]);
  const handleMapEventSelect = useCallback((id: MapEventId) => {
    const descriptor = getMapEventById(id);
    if (!descriptor) return;
    cancelGuideWalkthrough();
    setCodexOpen(false);
    if (currentGroup.current !== null) {
      completeGroupClose(true);
    }
    eventSound.play(descriptor.soundKind);
    const isNew = secrets.markDiscovered(id);
    if (isNew) {
      eventSound.playSecretFound(secrets.discoveredCount + 1 >= secrets.totalCount);
    }
    setActiveMapEventId(id);
  }, [cancelGuideWalkthrough, completeGroupClose, eventSound, secrets]);
  const handleSummonSecret = useCallback((id: MapEventId) => {
    const descriptor = getMapEventById(id);
    if (!descriptor) return;
    cancelGuideWalkthrough();
    setCodexOpen(false);
    if (currentGroup.current !== null) {
      completeGroupClose(true);
    }
    eventSound.play(descriptor.soundKind);
    secrets.markDiscovered(id);
    setSummonMapEvent((prev) => ({ id, request: (prev?.request ?? 0) + 1 }));
    setActiveMapEventId(id);
  }, [cancelGuideWalkthrough, completeGroupClose, eventSound, secrets]);
  useLayoutEffect(() => {
    // After a successful retry the Retry button is gone; keep keyboard focus on the page's persistent entry point.
    if (mapAttempt && !failed) document.querySelector<HTMLElement>(".guide-launcher")?.focus({ preventScroll: true });
  }, [mapAttempt, failed]);
  const finishGroup = useCallback(() => completeGroupClose(true), [completeGroupClose]);
  const beginGroupClose = useCallback(() => {
    (groupInvoker.current?.isConnected ? groupInvoker.current : document.querySelector<HTMLElement>(".map-failure__province, .map-marker, .guide-launcher"))?.focus({ preventScroll: true });
    completeGroupClose(true);
  }, [completeGroupClose]);
  const finishStudent = useCallback(() => {
    restoreRecipientFocus.current = !pendingGroupClose.current;
    setStudentId(null);
    setCompetitionId(null);
    setPreviewClosing(false);
    if (pendingGroupClose.current) { pendingGroupClose.current = false; beginGroupClose(); }
  }, [beginGroupClose]);
  useLayoutEffect(() => {
    if (!studentId && restoreRecipientFocus.current) {
      restoreRecipientFocus.current = false;
      const source = recipientInvoker.current;
      const visibleRow = [...document.querySelectorAll<HTMLButtonElement>(".province-recipient")]
        .find((button) => button.dataset.recipientId === source?.dataset.recipientId);
      const target = source?.isConnected && source.checkVisibility() && !source.closest("[inert]") ? source
        : visibleRow ?? document.querySelector<HTMLElement>(".province-recipients h2");
      target?.focus({ preventScroll: true });
    }
  }, [studentId]);
  const closeStudent = (animate = true) => {
    if (previewClosing) {
      if (!animate) setPreviewAnimate(false);
      return;
    }
    sound.play(true);
    setPreviewAnimate(animate);
    setPreviewClosing(true);
  };
  const closeGroup = (animate: boolean) => {
    cancelGuideWalkthrough();
    if (!animate || direct || failed) { completeGroupClose(false); return; }
    if (groupClosing || pendingGroupClose.current) return;
    if (studentId) { pendingGroupClose.current = true; closeStudent(animate); }
    else beginGroupClose();
  };
  return (
    <main className={`map-preview province-preview ${group ? "is-discovering" : ""}`}
      data-map-failure={failed ?? undefined}
      aria-label="Hall of Fame map preview" lang="th"
      onKeyDownCapture={(event) => {
        if (event.target instanceof Element && event.target.closest(".guide-panel")) return;
        if (event.key !== "Escape") return;
        if (codexOpen) {
          event.preventDefault();
          event.stopPropagation();
          setCodexOpen(false);
          return;
        }
        if (activeMapEventId && !group) {
          event.preventDefault();
          event.stopPropagation();
          setActiveMapEventId(null);
          return;
        }
        if (!group) return;
        event.preventDefault();
        event.stopPropagation();
        cancelGuideWalkthrough();
        if (competitionId) setCompetitionId(null);
        else if (studentId) closeStudent(false);
        else closeGroup(false);
      }}>
      <h1 className="visually-hidden">Hamsterhub Hall of Fame</h1>
      <a className="brand-mark" href="https://www.hamsterhub.co/" target="_blank" rel="noopener noreferrer" aria-label="Hamster Hub — Hall of Fame">
        <img src="/hamster-official.webp" alt="Hamster Hub" width="44" height="44"
          onError={(event) => { event.currentTarget.src = "/hamsterhub-logo.png"; }} />
        <span className="brand-mark__text">Hamster Hub</span>
        <span className="brand-mark__divider" aria-hidden="true">|</span>
        <span className="brand-mark__subtitle">Hall of Fame</span>
      </a>
      <SecretCodex
        discoveredSet={secrets.discoveredSet}
        discoveredCount={secrets.discoveredCount}
        totalCount={secrets.totalCount}
        allDiscovered={secrets.allDiscovered}
        recentDiscovery={secrets.recentDiscovery}
        open={codexOpen}
        hidden={Boolean(group)}
        onOpenChange={setCodexOpen}
        onSummonSecret={handleSummonSecret}
      />
      <a className="credits-link" href="/credits.txt" target="_blank" rel="noopener noreferrer"
        aria-label="ที่มาแผนที่ / Map credits" title="ที่มาแผนที่ / Map credits">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <circle cx="12" cy="6.5" r="1.6" />
          <rect x="10.75" y="10" width="2.5" height="9" rx="1.25" />
        </svg>
        <span className="visually-hidden">ที่มาแผนที่ / Map credits</span>
      </a>
      {localFixture && !localData ? (
        <MapLoading message={localError ? (publicReview ? "โหลดข้อมูลทดสอบไม่สำเร็จ กรุณาลองรีเฟรชหน้า" : "ข้อมูลทดสอบส่วนตัวไม่พร้อมใช้งาน")
          : "Loading..."} />
      ) : failed ? <div className="map-failure" role="alert">
        <p>แผนที่ไม่พร้อมใช้งาน เลือกจังหวัดเพื่อดูผู้ได้รับรางวัล หรือถามแฮมสเตอร์</p>
        <ul className="map-failure__provinces" aria-label="จังหวัดที่มีผู้ได้รับรางวัล">
          {groups.filter((item) => provinceRecipients(item).length).map((item) => <li key={item.id}>
            <button className="map-failure__province" onClick={(event) => {
              groupInvoker.current = event.currentTarget; currentGroup.current = item.id;
              setGroupId(item.id); setStudentId(null); setCompetitionId(null); setShowAll(true);
              setPreviewClosing(false); setGroupClosing(false); pendingGroupClose.current = false;
            }}>{provinceNames[item.province]}<span>{provinceRecipients(item).length} คน</span></button></li>)}
        </ul>
        <button onClick={retryMap}>ลองโหลดแผนที่อีกครั้ง</button>
      </div> : features.length && !sheetPending ? (
        <MapBoundary key={mapAttempt} onFailure={fail}>
          <Suspense fallback={<MapLoading message="Loading..." />}>
            <ThailandMap kids={mapKids} features={features} preview previewArtwork={previewArtwork}
              previewRecipientCounts={previewRecipientCounts}
              previewProjectCounts={previewProjectCounts}
              onFirework={() => setFireworkSignal((n) => n + 1)}
              onSelect={() => {}} onCluster={() => {}} onFailure={fail}
              onAwardSelection={onSelection} onAwardDismissRequest={closeGroup} awardDismissal={dismissal}
              awardFocus={awardFocus} onMapEventSelect={handleMapEventSelect}
              onMapEventSpawn={handleMapEventSpawn}
              onMapEventDismiss={dismissMapEvent}
              activeMapEventId={activeMapEventId}
              summonMapEvent={summonMapEvent} />
          </Suspense>
        </MapBoundary>
      ) : (
        <MapLoading message="Loading..." />
      )}
      {group && <AwardDiscovery key={group.id} group={group} studentId={studentId} competitionId={competitionId} onCompetition={setCompetitionId}
        onBubbleFeedback={sound.play} onTypeTick={sound.tick}
        showAll={showAll} anchor={anchor} closing={groupClosing} onClosed={finishGroup}
        previewSource={recipientInvoker.current} previewClosing={previewClosing}
        previewAnimate={previewAnimate} onPreviewClosed={finishStudent}
        onStudent={(id, button, animate) => {
          cancelGuideWalkthrough();
          sound.play(false);
          pendingGroupClose.current = false;
          recipientInvoker.current = button;
          setCompetitionId(null); setPreviewAnimate(animate); setPreviewClosing(false); setStudentId(id);
        }}
        onShowAll={() => {
          cancelGuideWalkthrough();
          closeGroup(!direct);
        }}
        onBack={competitionId ? () => setCompetitionId(null) : closeStudent} onClose={closeGroup}
        portraitUrl={previewMedia?.portraitUrl ?? (legacyOwner ? '/__local-preview/portrait.png' : undefined)}
        fictional={previewMedia?.fictional} />}
      <CharacterGuides dataset={guideDataset} onTarget={(target) => {
        const destination = guideNavigation(target, groups, guideDataset);
        if (!destination) return;
        cancelGuideWalkthrough();
        if (failed) {
          // Fallback when the map is unavailable: open the profile directly without camera zoom.
          clear(); setDirect(true);
          currentGroup.current = destination.group.id;
          groupInvoker.current = document.querySelector<HTMLElement>(".guide-launcher");
          recipientInvoker.current = null;
          setGroupId(destination.group.id); setShowAll(true);
          setPreviewAnimate(false); setStudentId(destination.kidId); setCompetitionId(destination.competitionId);
          return;
        }
        const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
        const sameGroup = currentGroup.current === destination.group.id;
        clear();
        setDirect(false);
        currentGroup.current = destination.group.id;
        groupInvoker.current = document.querySelector<HTMLElement>(".guide-launcher");
        recipientInvoker.current = null;
        if (reduced) {
          setGroupId(destination.group.id);
          setShowAll(true);
          setPreviewAnimate(false);
          setStudentId(destination.kidId);
          setCompetitionId(destination.competitionId);
          setAwardFocus((prev) => ({ request: (prev?.request ?? 0) + 1, kidId: destination.group.leadKidId, animate: false }));
          return;
        }
        // Step 1: Zoom the map into the province building and open the recipient list directly.
        setGroupId(destination.group.id);
        setShowAll(true);
        setStudentId(null);
        setCompetitionId(null);
        setAwardFocus((prev) => ({ request: (prev?.request ?? 0) + 1, kidId: destination.group.leadKidId, animate: true }));
        if (!ENABLE_EXPLAINER_SPEECH_BUBBLE) {
          if (destination.kidId) {
            const targetKidId = destination.kidId;
            const targetCompetitionId = destination.competitionId;
            const studentDelay = sameGroup ? 120 : 480;
            guideWalkthroughTimers.current.push(window.setTimeout(() => {
              sound.play(false);
              setPreviewAnimate(true);
              setStudentId(targetKidId);
            }, studentDelay));
            if (targetCompetitionId) {
              guideWalkthroughTimers.current.push(window.setTimeout(() => {
                setCompetitionId(targetCompetitionId);
              }, studentDelay + 220));
            }
          }
          return;
        }
        walkthroughTarget.current = destination;
        walkthroughStage.current = "list";
        if (sameGroup) {
          advanceFromBubbleDialogue();
        }
      }} groups={groups} group={group} studentId={studentId} competitionId={competitionId}
        student={activeStudent} showAll={showAll} anchor={anchor} exiting={groupClosing || previewClosing}
        guidingTap={guidingTap} onDialogueDone={handleDialogueDone} fireworkSignal={fireworkSignal}
        activeMapEvent={activeMapEvent} onDismissMapEvent={dismissMapEvent}
        spawnedMapEvent={spawnedMapEvent} onSelectMapEvent={handleMapEventSelect} />
    </main>
  );
}
