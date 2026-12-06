import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_MASCOT_PROMOS,
  DEFAULT_MASCOT_SCRIPT,
  DEFAULT_PROMO_CTA_LABEL,
  MASCOT_EVENTS,
  MASCOT_PROMO_CATEGORY_MAX_LENGTH,
  MASCOT_PROMO_CATEGORY_PRESETS,
  MASCOT_PROMO_CTA_MAX_LENGTH,
  MASCOT_PROMO_NAME_MAX_LENGTH,
  MASCOT_TEXT_MAX_LENGTH,
  PROMO_DISPLAY_RANGE,
  PROMO_INTERVAL_RANGE,
  PROMO_START_DELAY_RANGE,
  createEmptyPromoItem,
  createEmptyPromoMessage,
  getMascotEventMeta,
  isPromoExpired,
  isValidPromoLinkUrl,
  normalizeMascotScript,
  renderMascotText,
  resolvePromoPose,
  splitEmphasis,
  stripEmphasis,
  type MascotEventKey,
  type MascotPoseChoice,
  type MascotPromoItem,
  type MascotPromoMessage,
  type MascotPromoOrder,
  type MascotScript,
} from "../mascot/mascotScript";
import { MASCOT_DRAFT_STORAGE_KEY } from "../mascot/useMascotScript";
import { MASCOT_POSES, mascotSpritePath, type MascotPose } from "../ui/mascotSprites";
import { useTypewriter } from "../ui/typewriter";
import "./studio.css";

const POSE_LABELS: Record<MascotPose, string> = {
  pet: "ยืนปกติ",
  walk1: "เดินก้าว 1",
  walk2: "เดินก้าว 2",
  talk: "พูด",
  back: "หันหลัง",
  jump: "กระโดด",
  argue: "เถียง / อธิบาย",
  cry: "ร้องไห้",
  roll: "กลิ้ง",
  curious: "สงสัย / ว้าว",
  point: "ชี้",
  startle: "ตกใจ",
};

const AUTO_POSE_BY_EVENT: Record<MascotEventKey, MascotPose> = {
  intro: "talk",
  hover: "curious",
  drag: "roll",
  province: "argue",
  provinceEmpty: "argue",
  viewAll: "point",
  student: "curious",
  studentCompetition: "curious",
  studentNoWork: "curious",
  presentation: "talk",
};

const SAMPLE_VARS: Record<string, string | number> = {
  province: "กรุงเทพมหานคร",
  count: 8,
  name: "มะลิ",
  project: "เขาวงกตแห่งความฝัน",
  competition: "Hamster Coding Cup",
};

type SidebarTab = "events" | "promos";

type StudioSelection =
  | { kind: "event"; key: MascotEventKey }
  | { kind: "promoSettings" }
  | { kind: "promo"; id: string };

function clonePromoItem(item: MascotPromoItem): MascotPromoItem {
  return {
    ...item,
    messages: item.messages.map((msg) => ({ ...msg })),
  };
}

function cloneScript(script: MascotScript): MascotScript {
  const events = {} as MascotScript["events"];
  for (const meta of MASCOT_EVENTS) {
    events[meta.key] = { ...script.events[meta.key] };
  }
  return {
    version: 1,
    events,
    promos: {
      ...script.promos,
      items: script.promos.items.map(clonePromoItem),
    },
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isoToDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function datetimeLocalToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (!Number.isFinite(d.getTime())) return null;
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMin);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00${sign}${pad2(Math.floor(absOffset / 60))}:${pad2(absOffset % 60)}`;
}

function presetExpiryIso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(23, 59, 0, 0);
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMin);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T23:59:00${sign}${pad2(Math.floor(absOffset / 60))}:${pad2(absOffset % 60)}`;
}

function promoStatus(item: MascotPromoItem): "expired" | "off" | "active" {
  if (isPromoExpired(item)) return "expired";
  if (!item.enabled) return "off";
  return "active";
}

function renderFormattedText(template: string) {
  const lines = template.split("\n");
  return lines.map((line, lineIdx) => (
    <Fragment key={lineIdx}>
      {lineIdx > 0 && <br />}
      {splitEmphasis(line).map((seg, segIdx) =>
        seg.strong ? (
          <span key={segIdx} className="studio__bubble-highlight">
            {seg.text}
          </span>
        ) : (
          <Fragment key={segIdx}>{seg.text}</Fragment>
        ),
      )}
    </Fragment>
  ));
}

function PreviewBubble({
  eventKey,
  text,
}: {
  eventKey: MascotEventKey;
  text: string;
}) {
  const rendered = renderMascotText(text, SAMPLE_VARS);
  const plainText = eventKey === "intro" ? stripEmphasis(rendered) : rendered;
  const typed = useTypewriter(plainText);

  if (eventKey === "drag") return null;

  if (eventKey === "hover" && text.trim() === "") {
    return (
      <div className="studio__bubble" aria-label="ตัวอย่างกล่องข้อความ">
        <span className="studio__dots" aria-hidden="true">
          <span className="studio__dot" />
          <span className="studio__dot" />
          <span className="studio__dot" />
        </span>
      </div>
    );
  }

  if (!plainText) {
    return (
      <div className="studio__bubble" aria-label="ตัวอย่างกล่องข้อความ">
        <span style={{ color: "#94a3b8" }}>(ไม่แสดงกล่องข้อความ)</span>
      </div>
    );
  }

  return (
    <div className="studio__bubble" aria-label="ตัวอย่างกล่องข้อความ">
      {eventKey === "intro" && typed.done ? renderFormattedText(rendered) : typed.text}
    </div>
  );
}

function PromoPreviewBoxes({
  promo,
  message,
}: {
  promo: MascotPromoItem;
  message: MascotPromoMessage | null;
}) {
  const rawText = message?.text ?? "";
  const plainText = stripEmphasis(rawText);
  const typed = useTypewriter(plainText);

  return (
    <div className="studio__promo-preview" aria-label="ตัวอย่างกล่องขายของ">
      {plainText && (
        <div className="studio__bubble studio__promo-preview-text">
          {typed.done ? renderFormattedText(rawText) : typed.text}
        </div>
      )}
      <div className="studio__promo-preview-card">
        <div className="studio__promo-preview-head">
          {promo.category ? (
            <span className="studio__promo-preview-cat">{promo.category}</span>
          ) : (
            <span />
          )}
          <span className="studio__promo-preview-x" aria-hidden="true">×</span>
        </div>
        <div className="studio__promo-preview-linkbox" data-clickable={promo.linkUrl ? "true" : undefined}>
          <span className="studio__promo-preview-title">{promo.name || "(ยังไม่มีชื่อ Event)"}</span>
          {promo.linkUrl ? (
            <span className="studio__promo-preview-cta">
              <span>{promo.ctaLabel || DEFAULT_PROMO_CTA_LABEL}</span>
              <span aria-hidden="true">↗</span>
            </span>
          ) : (
            promo.ctaLabel && (
              <span className="studio__promo-preview-cta studio__promo-preview-cta--muted">
                {promo.ctaLabel}
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
}

type FeedbackState = {
  tone: "info" | "success" | "error" | "warn";
  message: string;
} | null;

export default function MascotStudio() {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("events");
  const [selection, setSelection] = useState<StudioSelection>({ kind: "event", key: "intro" });
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [activeMsgIndex, setActiveMsgIndex] = useState<number>(0);
  const [script, setScript] = useState<MascotScript>(() => cloneScript(DEFAULT_MASCOT_SCRIPT));
  const [savedScript, setSavedScript] = useState<MascotScript>(() => cloneScript(DEFAULT_MASCOT_SCRIPT));
  const [sha, setSha] = useState<string | null>(null);
  const [serverConfigured, setServerConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [password, setPassword] = useState<string>("");
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isEventDirty = (key: MascotEventKey) =>
    script.events[key].text !== savedScript.events[key].text ||
    script.events[key].pose !== savedScript.events[key].pose;

  const isPromoSettingsDirty =
    script.promos.enabled !== savedScript.promos.enabled ||
    script.promos.startAfterIntroSeconds !== savedScript.promos.startAfterIntroSeconds ||
    script.promos.intervalSeconds !== savedScript.promos.intervalSeconds ||
    script.promos.displaySeconds !== savedScript.promos.displaySeconds ||
    script.promos.order !== savedScript.promos.order;

  const isPromoDirty = (id: string) => {
    const cur = script.promos.items.find((item) => item.id === id);
    const prev = savedScript.promos.items.find((item) => item.id === id);
    return JSON.stringify(cur) !== JSON.stringify(prev);
  };

  const hasAnyEventDirty = MASCOT_EVENTS.some((meta) => isEventDirty(meta.key));
  const hasAnyPromoDirty =
    isPromoSettingsDirty ||
    JSON.stringify(script.promos.items) !== JSON.stringify(savedScript.promos.items);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(script) !== JSON.stringify(savedScript),
    [script, savedScript],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of script.promos.items) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    return [...set];
  }, [script.promos.items]);

  const filteredPromos = useMemo(
    () =>
      categoryFilter === "all"
        ? script.promos.items
        : script.promos.items.filter((item) => item.category.trim() === categoryFilter),
    [script.promos.items, categoryFilter],
  );

  const expiredCount = useMemo(
    () => script.promos.items.filter((item) => isPromoExpired(item)).length,
    [script.promos.items],
  );

  useEffect(() => {
    if (categoryFilter !== "all" && !categories.includes(categoryFilter)) {
      setCategoryFilter("all");
    }
  }, [categories, categoryFilter]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch("/api/mascot-script?fresh=1", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as { script?: unknown; sha?: unknown };
          if (!active) return;
          const normalized = normalizeMascotScript(json.script).script;
          setScript(cloneScript(normalized));
          setSavedScript(cloneScript(normalized));
          setSha(typeof json.sha === "string" ? json.sha : null);
          setServerConfigured(true);
          setLoading(false);
          return;
        }
        if (res.status === 503) {
          if (!active) return;
          setServerConfigured(false);
          setFeedback({
            tone: "warn",
            message: "ยังไม่ได้ตั้งค่าการบันทึก — ใช้ปุ่มดาวน์โหลด JSON แทน",
          });
        } else {
          if (!active) return;
          setServerConfigured(false);
          setFeedback({
            tone: "error",
            message: `เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ${res.status}) — กรุณารีเฟรชหรือตรวจสอบการตั้งค่า Hamster API`,
          });
        }
      } catch {
        if (!active) return;
        setServerConfigured(false);
        setFeedback({
          tone: "warn",
          message: "ยังไม่ได้ตั้งค่าการบันทึก — ใช้ปุ่มดาวน์โหลด JSON แทน",
        });
      }

      try {
        const fallback = await fetch("/mascot-script.json", {
          cache: "no-cache",
          signal: controller.signal,
        });
        if (fallback.ok && active) {
          const json: unknown = await fallback.json();
          const normalized = normalizeMascotScript(json).script;
          setScript(cloneScript(normalized));
          setSavedScript(cloneScript(normalized));
        }
      } catch {
        // Keep DEFAULT_MASCOT_SCRIPT.
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleSwitchSidebarTab = (tab: SidebarTab) => {
    setSidebarTab(tab);
    if (tab === "events" && selection.kind !== "event") {
      setSelection({ kind: "event", key: "intro" });
      setReplayNonce((n) => n + 1);
    } else if (tab === "promos" && selection.kind === "event") {
      const first = script.promos.items[0];
      setSelection(first ? { kind: "promo", id: first.id } : { kind: "promoSettings" });
      setActiveMsgIndex(0);
      setReplayNonce((n) => n + 1);
    }
  };

  const selectedEventKey: MascotEventKey = selection.kind === "event" ? selection.key : "intro";
  const eventMeta = getMascotEventMeta(selectedEventKey) ?? MASCOT_EVENTS[0]!;
  const eventEntry = script.events[selectedEventKey];

  const selectedPromoIndex =
    selection.kind === "promo"
      ? script.promos.items.findIndex((item) => item.id === selection.id)
      : -1;
  const selectedPromo: MascotPromoItem | null =
    selectedPromoIndex >= 0 ? script.promos.items[selectedPromoIndex]! : null;

  const previewPromo: MascotPromoItem | null =
    selection.kind === "promo"
      ? selectedPromo
      : selection.kind === "promoSettings"
        ? (script.promos.items.find((item) => promoStatus(item) === "active") ?? script.promos.items[0] ?? null)
        : null;

  const safeMsgIndex =
    previewPromo && previewPromo.messages.length > 0
      ? Math.min(activeMsgIndex, previewPromo.messages.length - 1)
      : 0;
  const activePromoMessage =
    previewPromo && previewPromo.messages.length > 0
      ? previewPromo.messages[safeMsgIndex] ?? null
      : null;

  const previewPose: MascotPose =
    selection.kind === "event"
      ? (eventEntry.pose === "auto" ? AUTO_POSE_BY_EVENT[selectedEventKey] : eventEntry.pose)
      : previewPromo
        ? resolvePromoPose(previewPromo, activePromoMessage)
        : "point";

  const updateEventEntry = (patch: Partial<MascotScript["events"][MascotEventKey]>) => {
    if (selection.kind !== "event") return;
    const key = selection.key;
    setScript((prev) => ({
      ...prev,
      events: {
        ...prev.events,
        [key]: {
          ...prev.events[key],
          ...patch,
        },
      },
    }));
  };

  const updatePromoSettings = (patch: Partial<Omit<MascotScript["promos"], "items">>) => {
    setScript((prev) => ({
      ...prev,
      promos: {
        ...prev.promos,
        ...patch,
      },
    }));
  };

  const updateSelectedPromo = (updater: (item: MascotPromoItem) => MascotPromoItem) => {
    if (selection.kind !== "promo") return;
    const id = selection.id;
    setScript((prev) => ({
      ...prev,
      promos: {
        ...prev.promos,
        items: prev.promos.items.map((item) => (item.id === id ? updater(item) : item)),
      },
    }));
  };

  const handleAddPromo = () => {
    const defaultCategory = categoryFilter === "all" ? MASCOT_PROMO_CATEGORY_PRESETS[0] : categoryFilter;
    const created = createEmptyPromoItem(defaultCategory);
    setScript((prev) => ({
      ...prev,
      promos: {
        ...prev.promos,
        items: [...prev.promos.items, created],
      },
    }));
    setSidebarTab("promos");
    setSelection({ kind: "promo", id: created.id });
    setActiveMsgIndex(0);
    setReplayNonce((n) => n + 1);
  };

  const handleDeletePromo = (id: string) => {
    const idx = script.promos.items.findIndex((item) => item.id === id);
    const remaining = script.promos.items.filter((item) => item.id !== id);
    setScript((prev) => ({
      ...prev,
      promos: {
        ...prev.promos,
        items: remaining,
      },
    }));
    if (remaining.length > 0) {
      const nextItem = remaining[Math.min(Math.max(0, idx), remaining.length - 1)]!;
      setSelection({ kind: "promo", id: nextItem.id });
    } else {
      setSelection({ kind: "promoSettings" });
    }
    setActiveMsgIndex(0);
  };

  const handleMovePromo = (id: string, delta: -1 | 1) => {
    setScript((prev) => {
      const items = [...prev.promos.items];
      const idx = items.findIndex((item) => item.id === id);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= items.length) return prev;
      const [moved] = items.splice(idx, 1);
      items.splice(target, 0, moved!);
      return { ...prev, promos: { ...prev.promos, items } };
    });
  };

  const handleClearExpiredPromos = () => {
    const remaining = script.promos.items.filter((item) => !isPromoExpired(item));
    setScript((prev) => ({
      ...prev,
      promos: {
        ...prev.promos,
        items: remaining,
      },
    }));
    if (selection.kind === "promo" && !remaining.some((item) => item.id === selection.id)) {
      setSelection(remaining[0] ? { kind: "promo", id: remaining[0].id } : { kind: "promoSettings" });
    }
  };

  const handleAddPromoMessage = () => {
    const msg = createEmptyPromoMessage();
    updateSelectedPromo((item) => ({
      ...item,
      messages: [...item.messages, msg],
    }));
    if (selectedPromo) {
      setActiveMsgIndex(selectedPromo.messages.length);
    }
    setReplayNonce((n) => n + 1);
  };

  const handleUpdatePromoMessage = (msgId: string, patch: Partial<MascotPromoMessage>) => {
    updateSelectedPromo((item) => ({
      ...item,
      messages: item.messages.map((msg) => (msg.id === msgId ? { ...msg, ...patch } : msg)),
    }));
  };

  const handleDeletePromoMessage = (msgId: string) => {
    updateSelectedPromo((item) => ({
      ...item,
      messages: item.messages.filter((msg) => msg.id !== msgId),
    }));
    setActiveMsgIndex((idx) => Math.max(0, idx - 1));
    setReplayNonce((n) => n + 1);
  };

  const handleMovePromoMessage = (msgId: string, delta: -1 | 1) => {
    if (!selectedPromo) return;
    const idx = selectedPromo.messages.findIndex((msg) => msg.id === msgId);
    const target = idx + delta;
    if (idx === -1 || target < 0 || target >= selectedPromo.messages.length) return;
    updateSelectedPromo((item) => {
      const messages = [...item.messages];
      const [moved] = messages.splice(idx, 1);
      messages.splice(target, 0, moved!);
      return { ...item, messages };
    });
    setActiveMsgIndex(target);
  };

  const insertVariable = (varName: string) => {
    if (selection.kind !== "event" || !eventMeta.textAllowed) return;
    const token = `{${varName}}`;
    const el = textareaRef.current;
    if (!el) {
      updateEventEntry({ text: (eventEntry.text + token).slice(0, MASCOT_TEXT_MAX_LENGTH) });
      return;
    }
    const start = el.selectionStart ?? eventEntry.text.length;
    const end = el.selectionEnd ?? eventEntry.text.length;
    const next = (eventEntry.text.slice(0, start) + token + eventEntry.text.slice(end)).slice(0, MASCOT_TEXT_MAX_LENGTH);
    updateEventEntry({ text: next });
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(next.length, start + token.length);
      el.setSelectionRange(pos, pos);
    });
  };

  const resetCurrentEvent = () => {
    if (selection.kind !== "event") return;
    updateEventEntry({ ...DEFAULT_MASCOT_SCRIPT.events[selection.key] });
  };

  const resetPromoSettings = () => {
    updatePromoSettings({
      enabled: DEFAULT_MASCOT_PROMOS.enabled,
      startAfterIntroSeconds: DEFAULT_MASCOT_PROMOS.startAfterIntroSeconds,
      intervalSeconds: DEFAULT_MASCOT_PROMOS.intervalSeconds,
      displaySeconds: DEFAULT_MASCOT_PROMOS.displaySeconds,
      order: DEFAULT_MASCOT_PROMOS.order,
    });
  };

  const handlePreviewOnMap = () => {
    try {
      window.localStorage.setItem(MASCOT_DRAFT_STORAGE_KEY, JSON.stringify(script));
    } catch {
      // Ignore storage quota errors.
    }
    const targetUrl = selection.kind === "event" ? "/?mascotDraft=1" : "/?mascotDraft=1&promoNow=1";
    window.open(targetUrl, "_blank", "noopener");
  };

  const handleDownloadJson = () => {
    const content = JSON.stringify(script, null, 2) + "\n";
    const blob = new Blob([content], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mascot-script.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (!serverConfigured || !sha || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/mascot-script", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, script, sha }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        sha?: string;
        error?: { code?: string; details?: string[] };
      };
      if (res.ok && typeof json.sha === "string") {
        setSha(json.sha);
        setSavedScript(cloneScript(script));
        setFeedback({
          tone: "success",
          message: "บันทึกแล้ว! ข้อมูลอัปเดตเรียบร้อย",
        });
      } else if (res.status === 401) {
        setFeedback({ tone: "error", message: "รหัสผ่านไม่ถูกต้อง" });
      } else if (res.status === 409) {
        setFeedback({ tone: "warn", message: "มีคนแก้ไปก่อนหน้า — โหลดใหม่" });
      } else if (res.status === 400) {
        const details = json.error?.details?.join(", ");
        setFeedback({
          tone: "error",
          message: details ? `ข้อมูลไม่ถูกต้อง: ${details}` : "ข้อมูลไม่ถูกต้อง",
        });
      } else if (res.status === 503) {
        setServerConfigured(false);
        setFeedback({
          tone: "warn",
          message: "ยังไม่ได้ตั้งค่าการบันทึก — ใช้ปุ่มดาวน์โหลด JSON แทน",
        });
      } else {
        setFeedback({ tone: "error", message: "บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" });
      }
    } catch {
      setFeedback({ tone: "error", message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง" });
    } finally {
      setSaving(false);
    }
  };

  const selectedPromoLinkInvalid =
    Boolean(selectedPromo && selectedPromo.linkUrl.trim() !== "" && !isValidPromoLinkUrl(selectedPromo.linkUrl));

  return (
    <div className="studio-shell">
      <main className="studio">
        <header className="studio__header">
          <div className="studio__title-group">
            <h1 className="studio__title">Hamster Studio</h1>
            <p className="studio__status">
              {loading
                ? "กำลังโหลดข้อมูล..."
                : hasUnsavedChanges
                  ? "มีการแก้ไขที่ยังไม่ได้บันทึก"
                  : "ข้อมูลตรงกับเวอร์ชันล่าสุด"}
            </p>
          </div>
          <div className="studio__header-actions">
            <button type="button" className="studio__btn" onClick={handlePreviewOnMap}>
              ทดลองบนแผนที่จริง
            </button>
            <a className="studio__link-btn" href="/">
              เปิดเว็บจริง
            </a>
          </div>
        </header>

        <div className="studio__grid">
          <nav className="studio__panel studio__nav" aria-label="เมนู Studio">
            <div className="studio__mode-tabs" role="tablist" aria-label="หมวดการตั้งค่า">
              <button
                type="button"
                role="tab"
                aria-selected={sidebarTab === "events"}
                className="studio__mode-tab"
                onClick={() => handleSwitchSidebarTab("events")}
              >
                <span>เหตุการณ์</span>
                {hasAnyEventDirty && <span className="studio__dirty-dot" aria-hidden="true" />}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sidebarTab === "promos"}
                className="studio__mode-tab"
                onClick={() => handleSwitchSidebarTab("promos")}
              >
                <span>ช่วงขายของ ({script.promos.items.length})</span>
                {hasAnyPromoDirty && <span className="studio__dirty-dot" aria-hidden="true" />}
              </button>
            </div>

            {sidebarTab === "events" ? (
              <div className="studio__nav-list">
                {MASCOT_EVENTS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="studio__nav-item"
                    aria-current={selection.kind === "event" && selection.key === item.key ? "true" : undefined}
                    onClick={() => {
                      setSelection({ kind: "event", key: item.key });
                      setReplayNonce((n) => n + 1);
                    }}
                  >
                    <span>{item.label}</span>
                    {isEventDirty(item.key) && (
                      <span className="studio__dirty-dot" title="ยังไม่ได้บันทึก" aria-label="ยังไม่ได้บันทึก" />
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <div className="studio__nav-list">
                <button
                  type="button"
                  className="studio__btn studio__btn--primary studio__btn--full"
                  onClick={handleAddPromo}
                >
                  + เพิ่ม Event ใหม่
                </button>

                <button
                  type="button"
                  className="studio__nav-item"
                  aria-current={selection.kind === "promoSettings" ? "true" : undefined}
                  onClick={() => {
                    setSelection({ kind: "promoSettings" });
                    setReplayNonce((n) => n + 1);
                  }}
                >
                  <span>ตั้งค่าการแสดงผล</span>
                  <span className="studio__nav-meta">
                    <span className={`studio__badge studio__badge--${script.promos.enabled ? "active" : "off"}`}>
                      {script.promos.enabled ? "เปิด" : "ปิด"}
                    </span>
                    {isPromoSettingsDirty && (
                      <span className="studio__dirty-dot" title="ยังไม่ได้บันทึก" aria-label="ยังไม่ได้บันทึก" />
                    )}
                  </span>
                </button>

                {categories.length > 1 && (
                  <div className="studio__filter-chips" role="group" aria-label="กรองตามหมวดหมู่">
                    <button
                      type="button"
                      className="studio__filter-chip"
                      aria-pressed={categoryFilter === "all"}
                      onClick={() => setCategoryFilter("all")}
                    >
                      ทั้งหมด ({script.promos.items.length})
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className="studio__filter-chip"
                        aria-pressed={categoryFilter === cat}
                        onClick={() => setCategoryFilter(cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {expiredCount > 0 && (
                  <button
                    type="button"
                    className="studio__btn studio__btn--sm studio__btn--danger-ghost"
                    onClick={handleClearExpiredPromos}
                  >
                    ล้างที่หมดอายุ ({expiredCount})
                  </button>
                )}

                {filteredPromos.length === 0 ? (
                  <p className="studio__nav-empty">ยังไม่มี Event ในหมวดนี้</p>
                ) : (
                  filteredPromos.map((item) => {
                    const status = promoStatus(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="studio__nav-item studio__nav-item--promo"
                        aria-current={selection.kind === "promo" && selection.id === item.id ? "true" : undefined}
                        onClick={() => {
                          setSelection({ kind: "promo", id: item.id });
                          setActiveMsgIndex(0);
                          setReplayNonce((n) => n + 1);
                        }}
                      >
                        <span className="studio__nav-promo-info">
                          <span className="studio__nav-promo-title">{item.name}</span>
                          <span className="studio__nav-promo-sub">
                            {item.category && <span>{item.category}</span>}
                            <span>{item.messages.length} ข้อความ</span>
                          </span>
                        </span>
                        <span className="studio__nav-meta">
                          <span className={`studio__badge studio__badge--${status}`}>
                            {status === "expired" ? "หมดอายุแล้ว" : status === "off" ? "ปิด" : "กำลังแสดง"}
                          </span>
                          {isPromoDirty(item.id) && (
                            <span className="studio__dirty-dot" title="ยังไม่ได้บันทึก" aria-label="ยังไม่ได้บันทึก" />
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </nav>

          <section className="studio__panel studio__editor" aria-label="แก้ไขเหตุการณ์">
            {selection.kind === "event" && (
              <>
                <div className="studio__editor-head">
                  <div>
                    <h2 className="studio__editor-title">{eventMeta.label}</h2>
                    <p className="studio__editor-desc">{eventMeta.description}</p>
                  </div>
                  <button type="button" className="studio__btn studio__btn--sm" onClick={resetCurrentEvent}>
                    คืนค่าเริ่มต้น
                  </button>
                </div>

                {eventMeta.textAllowed && (
                  <div className="studio__field">
                    <div className="studio__label-row">
                      <label className="studio__label" htmlFor="studio-text">
                        ข้อความ
                      </label>
                      <span className="studio__counter">
                        {eventEntry.text.length}/{MASCOT_TEXT_MAX_LENGTH}
                      </span>
                    </div>
                    <textarea
                      ref={textareaRef}
                      id="studio-text"
                      className="studio__textarea"
                      maxLength={MASCOT_TEXT_MAX_LENGTH}
                      value={eventEntry.text}
                      onChange={(e) => updateEventEntry({ text: e.target.value })}
                    />
                    {selectedEventKey === "intro" && (
                      <p className="studio__hint">ใช้ **ข้อความ** เพื่อเน้น</p>
                    )}
                    {eventMeta.variables.length > 0 && (
                      <div className="studio__chips">
                        <span className="studio__chips-label">แทรกตัวแปร:</span>
                        {eventMeta.variables.map((v) => (
                          <button
                            key={v}
                            type="button"
                            className="studio__chip"
                            onClick={() => insertVariable(v)}
                          >
                            {`{${v}}`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <fieldset className="studio__fieldset">
                  <legend className="studio__legend">ท่าทาง</legend>
                  <div className="studio__pose-grid">
                    <label className="studio__pose-option">
                      <input
                        className="studio__pose-input"
                        type="radio"
                        name="mascot-pose"
                        value="auto"
                        checked={eventEntry.pose === "auto"}
                        onChange={() => updateEventEntry({ pose: "auto" })}
                      />
                      <span className="studio__pose-card">
                        <span className="studio__pose-auto-badge">Auto</span>
                        <span>อัตโนมัติ</span>
                      </span>
                    </label>

                    {MASCOT_POSES.map((pose) => (
                      <label key={pose} className="studio__pose-option">
                        <input
                          className="studio__pose-input"
                          type="radio"
                          name="mascot-pose"
                          value={pose}
                          checked={eventEntry.pose === pose}
                          onChange={() => updateEventEntry({ pose: pose as MascotPoseChoice })}
                        />
                        <span className="studio__pose-card">
                          <img
                            className="studio__pose-thumb"
                            src={mascotSpritePath("explainer", pose)}
                            alt=""
                            loading="lazy"
                          />
                          <span>{POSE_LABELS[pose]}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {selection.kind === "promoSettings" && (
              <>
                <div className="studio__editor-head">
                  <div>
                    <h2 className="studio__editor-title">ตั้งค่าช่วงขายของ</h2>
                    <p className="studio__editor-desc">
                      ควบคุมจังหวะที่น้องแฮมสเตอร์จะแนะนำค่าย/คอร์สต่อจากช่วงทักทาย
                    </p>
                  </div>
                  <button type="button" className="studio__btn studio__btn--sm" onClick={resetPromoSettings}>
                    คืนค่าเริ่มต้น
                  </button>
                </div>

                <label className="studio__toggle-row">
                  <input
                    type="checkbox"
                    checked={script.promos.enabled}
                    onChange={(e) => updatePromoSettings({ enabled: e.target.checked })}
                  />
                  <span>เปิดใช้งานช่วงขายของบนหน้าแผนที่</span>
                </label>

                <div className="studio__field-grid studio__field-grid--3">
                  <div className="studio__field">
                    <label className="studio__label" htmlFor="promo-start-delay">
                      หน่วงหลัง Welcome (วิ)
                    </label>
                    <input
                      id="promo-start-delay"
                      type="number"
                      className="studio__input"
                      min={PROMO_START_DELAY_RANGE.min}
                      max={PROMO_START_DELAY_RANGE.max}
                      value={script.promos.startAfterIntroSeconds}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n)) {
                          updatePromoSettings({
                            startAfterIntroSeconds: Math.min(
                              PROMO_START_DELAY_RANGE.max,
                              Math.max(PROMO_START_DELAY_RANGE.min, Math.round(n)),
                            ),
                          });
                        }
                      }}
                    />
                  </div>

                  <div className="studio__field">
                    <label className="studio__label" htmlFor="promo-interval">
                      ระยะห่างรอบ (วิ)
                    </label>
                    <input
                      id="promo-interval"
                      type="number"
                      className="studio__input"
                      min={PROMO_INTERVAL_RANGE.min}
                      max={PROMO_INTERVAL_RANGE.max}
                      value={script.promos.intervalSeconds}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n)) {
                          updatePromoSettings({
                            intervalSeconds: Math.min(
                              PROMO_INTERVAL_RANGE.max,
                              Math.max(PROMO_INTERVAL_RANGE.min, Math.round(n)),
                            ),
                          });
                        }
                      }}
                    />
                  </div>

                  <div className="studio__field">
                    <label className="studio__label" htmlFor="promo-display">
                      แสดงค้างไว้ (วิ)
                    </label>
                    <input
                      id="promo-display"
                      type="number"
                      className="studio__input"
                      min={PROMO_DISPLAY_RANGE.min}
                      max={PROMO_DISPLAY_RANGE.max}
                      value={script.promos.displaySeconds}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n)) {
                          updatePromoSettings({
                            displaySeconds: Math.min(
                              PROMO_DISPLAY_RANGE.max,
                              Math.max(PROMO_DISPLAY_RANGE.min, Math.round(n)),
                            ),
                          });
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="studio__field">
                  <span className="studio__label">ลำดับการแสดง Event</span>
                  <div className="studio__seg-group" role="radiogroup" aria-label="ลำดับการแสดง Event">
                    {(["sequential", "random"] as const).map((ord) => (
                      <button
                        key={ord}
                        type="button"
                        role="radio"
                        aria-checked={script.promos.order === ord}
                        className="studio__seg-btn"
                        onClick={() => updatePromoSettings({ order: ord })}
                      >
                        {ord === "sequential" ? "วนตามลำดับ" : "สุ่มสลับ"}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {selection.kind === "promo" && selectedPromo && (
              <>
                <div className="studio__editor-head">
                  <div className="studio__title-badge-row">
                    <h2 className="studio__editor-title">{selectedPromo.name}</h2>
                    <span className={`studio__badge studio__badge--${promoStatus(selectedPromo)}`}>
                      {promoStatus(selectedPromo) === "expired"
                        ? "หมดอายุแล้ว"
                        : promoStatus(selectedPromo) === "off"
                          ? "ปิดใช้งาน"
                          : "กำลังแสดง"}
                    </span>
                  </div>
                  <div className="studio__action-row">
                    <label className="studio__toggle-pill">
                      <input
                        type="checkbox"
                        checked={selectedPromo.enabled}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({ ...item, enabled: e.target.checked }))
                        }
                      />
                      <span>เปิดใช้งาน</span>
                    </label>
                    <button
                      type="button"
                      className="studio__btn studio__btn--xs"
                      disabled={selectedPromoIndex <= 0}
                      onClick={() => handleMovePromo(selectedPromo.id, -1)}
                      aria-label="เลื่อน Event ขึ้น"
                      title="เลื่อนขึ้น"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="studio__btn studio__btn--xs"
                      disabled={selectedPromoIndex >= script.promos.items.length - 1}
                      onClick={() => handleMovePromo(selectedPromo.id, 1)}
                      aria-label="เลื่อน Event ลง"
                      title="เลื่อนลง"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="studio__btn studio__btn--xs studio__btn--danger"
                      onClick={() => handleDeletePromo(selectedPromo.id)}
                    >
                      ลบ
                    </button>
                  </div>
                </div>

                {/* Section 1: Course & Link Card */}
                <div className="studio__section">
                  <div className="studio__field-grid studio__field-grid--2">
                    <div className="studio__field">
                      <div className="studio__label-row">
                        <label className="studio__label" htmlFor="promo-name">
                          ชื่อคอร์ส / Event
                        </label>
                        <span className="studio__counter">
                          {selectedPromo.name.length}/{MASCOT_PROMO_NAME_MAX_LENGTH}
                        </span>
                      </div>
                      <input
                        id="promo-name"
                        type="text"
                        className="studio__input"
                        maxLength={MASCOT_PROMO_NAME_MAX_LENGTH}
                        value={selectedPromo.name}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({ ...item, name: e.target.value }))
                        }
                      />
                    </div>

                    <div className="studio__field">
                      <div className="studio__label-row">
                        <label className="studio__label" htmlFor="promo-category">
                          หมวดหมู่ (Category)
                        </label>
                        <span className="studio__counter">
                          {selectedPromo.category.length}/{MASCOT_PROMO_CATEGORY_MAX_LENGTH}
                        </span>
                      </div>
                      <input
                        id="promo-category"
                        type="text"
                        className="studio__input"
                        maxLength={MASCOT_PROMO_CATEGORY_MAX_LENGTH}
                        placeholder="เช่น ค่าย, คอร์สเรียน"
                        value={selectedPromo.category}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({ ...item, category: e.target.value }))
                        }
                      />
                      <div className="studio__inline-presets">
                        {MASCOT_PROMO_CATEGORY_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className="studio__chip studio__chip--sm"
                            onClick={() =>
                              updateSelectedPromo((item) => ({ ...item, category: preset }))
                            }
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="studio__field">
                      <div className="studio__label-row">
                        <label className="studio__label" htmlFor="promo-cta">
                          ข้อความปุ่มบน Link Card
                        </label>
                        <span className="studio__counter">
                          {selectedPromo.ctaLabel.length}/{MASCOT_PROMO_CTA_MAX_LENGTH}
                        </span>
                      </div>
                      <input
                        id="promo-cta"
                        type="text"
                        className="studio__input"
                        maxLength={MASCOT_PROMO_CTA_MAX_LENGTH}
                        placeholder={DEFAULT_PROMO_CTA_LABEL}
                        value={selectedPromo.ctaLabel}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({ ...item, ctaLabel: e.target.value }))
                        }
                      />
                    </div>

                    <div className="studio__field">
                      <label className="studio__label" htmlFor="promo-link">
                        ลิงก์คอร์ส / ค่าย (https://...)
                      </label>
                      <input
                        id="promo-link"
                        type="url"
                        className="studio__input"
                        placeholder="https://www.hamsterhub.co/..."
                        value={selectedPromo.linkUrl}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({ ...item, linkUrl: e.target.value }))
                        }
                      />
                      {selectedPromoLinkInvalid && (
                        <p className="studio__field-error">กรุณาใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือเว้นว่างไว้</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section 2: Tabbed Message Variations (one focused editor at a time) */}
                <div className="studio__section">
                  <div className="studio__subhead">
                    <span className="studio__label">ข้อความพูดของน้อง</span>
                    <div className="studio__action-row">
                      <select
                        className="studio__select"
                        aria-label="ลำดับการสุ่มข้อความ"
                        value={selectedPromo.messageOrder}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({
                            ...item,
                            messageOrder: e.target.value as MascotPromoOrder,
                          }))
                        }
                      >
                        <option value="sequential">วนตามลำดับ</option>
                        <option value="random">สุ่มเปลี่ยนคำพูด</option>
                      </select>
                      <button
                        type="button"
                        className="studio__btn studio__btn--xs"
                        onClick={handleAddPromoMessage}
                      >
                        + เพิ่มข้อความ
                      </button>
                    </div>
                  </div>

                  <div className="studio__msg-tabs" role="tablist" aria-label="รายการข้อความ">
                    {selectedPromo.messages.map((msg, idx) => (
                      <button
                        key={msg.id}
                        type="button"
                        role="tab"
                        aria-selected={safeMsgIndex === idx}
                        className="studio__msg-tab"
                        onClick={() => {
                          setActiveMsgIndex(idx);
                          setReplayNonce((n) => n + 1);
                        }}
                      >
                        ข้อความ {idx + 1}
                      </button>
                    ))}
                  </div>

                  {activePromoMessage ? (
                    <div className="studio__msg-editor">
                      <textarea
                        className="studio__textarea studio__textarea--compact"
                        aria-label={`ข้อความพูดแบบที่ ${safeMsgIndex + 1}`}
                        maxLength={MASCOT_TEXT_MAX_LENGTH}
                        placeholder="พิมพ์คำพูดของน้องแฮมสเตอร์ (ใช้ **ข้อความ** เพื่อเน้น)"
                        value={activePromoMessage.text}
                        onChange={(e) =>
                          handleUpdatePromoMessage(activePromoMessage.id, { text: e.target.value })
                        }
                      />
                      <div className="studio__msg-foot">
                        <label className="studio__inline-field">
                          <span>ท่าทาง:</span>
                          <select
                            className="studio__select"
                            value={activePromoMessage.pose}
                            onChange={(e) =>
                              handleUpdatePromoMessage(activePromoMessage.id, {
                                pose: e.target.value as MascotPoseChoice,
                              })
                            }
                          >
                            <option value="auto">ใช้ท่าหลักของ Event</option>
                            {MASCOT_POSES.map((pose) => (
                              <option key={pose} value={pose}>
                                {POSE_LABELS[pose]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="studio__action-row">
                          <span className="studio__counter">
                            {activePromoMessage.text.length}/{MASCOT_TEXT_MAX_LENGTH}
                          </span>
                          <button
                            type="button"
                            className="studio__btn studio__btn--xs"
                            disabled={safeMsgIndex === 0}
                            onClick={() => handleMovePromoMessage(activePromoMessage.id, -1)}
                            aria-label="เลื่อนข้อความขึ้น"
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            className="studio__btn studio__btn--xs"
                            disabled={safeMsgIndex >= selectedPromo.messages.length - 1}
                            onClick={() => handleMovePromoMessage(activePromoMessage.id, 1)}
                            aria-label="เลื่อนข้อความลง"
                          >
                            →
                          </button>
                          <button
                            type="button"
                            className="studio__btn studio__btn--xs studio__btn--danger"
                            onClick={() => handleDeletePromoMessage(activePromoMessage.id)}
                          >
                            ลบข้อความ
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="studio__hint">ยังไม่มีข้อความพูด (จะแสดงเฉพาะ Link Card) — กด &ldquo;+ เพิ่มข้อความ&rdquo; เพื่อเพิ่มได้</p>
                  )}
                </div>

                {/* Section 3: Expiration & Default Pose */}
                <div className="studio__section">
                  <div className="studio__field-grid studio__field-grid--2">
                    <div className="studio__field">
                      <label className="studio__label" htmlFor="promo-expires">
                        วันเวลาหมดอายุ (Expired)
                      </label>
                      <input
                        id="promo-expires"
                        type="datetime-local"
                        className="studio__input studio__input--datetime"
                        value={isoToDatetimeLocal(selectedPromo.expiresAt)}
                        onChange={(e) =>
                          updateSelectedPromo((item) => ({
                            ...item,
                            expiresAt: datetimeLocalToIso(e.target.value),
                          }))
                        }
                      />
                      <div className="studio__chips">
                        <button
                          type="button"
                          className="studio__chip studio__chip--sm"
                          onClick={() =>
                            updateSelectedPromo((item) => ({ ...item, expiresAt: presetExpiryIso(7) }))
                          }
                        >
                          +7 วัน
                        </button>
                        <button
                          type="button"
                          className="studio__chip studio__chip--sm"
                          onClick={() =>
                            updateSelectedPromo((item) => ({ ...item, expiresAt: presetExpiryIso(14) }))
                          }
                        >
                          +14 วัน
                        </button>
                        <button
                          type="button"
                          className="studio__chip studio__chip--sm"
                          onClick={() =>
                            updateSelectedPromo((item) => ({ ...item, expiresAt: presetExpiryIso(30) }))
                          }
                        >
                          +30 วัน
                        </button>
                        <button
                          type="button"
                          className="studio__chip studio__chip--sm"
                          onClick={() =>
                            updateSelectedPromo((item) => ({ ...item, expiresAt: null }))
                          }
                        >
                          ไม่จำกัด
                        </button>
                      </div>
                    </div>

                    <div className="studio__field">
                      <label className="studio__label" htmlFor="promo-default-pose">
                        ท่าหลักของ Event
                      </label>
                      <div className="studio__pose-select-row">
                        <img
                          className="studio__pose-mini-thumb"
                          src={mascotSpritePath(
                            "explainer",
                            selectedPromo.pose === "auto" ? "point" : selectedPromo.pose,
                          )}
                          alt=""
                        />
                        <select
                          id="promo-default-pose"
                          className="studio__input"
                          value={selectedPromo.pose}
                          onChange={(e) =>
                            updateSelectedPromo((item) => ({
                              ...item,
                              pose: e.target.value as MascotPoseChoice,
                            }))
                          }
                        >
                          <option value="auto">อัตโนมัติ (ชี้)</option>
                          {MASCOT_POSES.map((pose) => (
                            <option key={pose} value={pose}>
                              {POSE_LABELS[pose]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="studio__hint">ใช้เมื่อข้อความไม่ได้กำหนดท่าทางเฉพาะ</p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="studio__panel studio__preview" aria-label="ตัวอย่าง">
            <div className="studio__preview-head">
              <h2 className="studio__preview-title">ตัวอย่าง</h2>
              <button
                type="button"
                className="studio__btn studio__btn--sm"
                onClick={() => setReplayNonce((n) => n + 1)}
              >
                เล่นอีกครั้ง
              </button>
            </div>

            <div className="studio__stage">
              {selection.kind === "event" ? (
                <PreviewBubble
                  key={`${selectedEventKey}:${replayNonce}`}
                  eventKey={selectedEventKey}
                  text={eventEntry.text}
                />
              ) : previewPromo ? (
                <PromoPreviewBoxes
                  key={`${previewPromo.id}:${activePromoMessage?.id ?? "card"}:${replayNonce}`}
                  promo={previewPromo}
                  message={activePromoMessage}
                />
              ) : (
                <div className="studio__bubble" aria-label="ตัวอย่างกล่องข้อความ">
                  <span style={{ color: "#94a3b8" }}>(ยังไม่มี Promo Event)</span>
                </div>
              )}

              <img
                className="studio__sprite"
                src={mascotSpritePath("explainer", previewPose)}
                alt={`ท่าทาง ${POSE_LABELS[previewPose]}`}
              />
            </div>

            {selection.kind !== "event" && previewPromo && previewPromo.messages.length > 1 && (
              <div className="studio__preview-pager">
                <button
                  type="button"
                  className="studio__btn studio__btn--xs"
                  onClick={() => {
                    setActiveMsgIndex((i) =>
                      (i - 1 + previewPromo.messages.length) % previewPromo.messages.length,
                    );
                    setReplayNonce((n) => n + 1);
                  }}
                >
                  ← ก่อนหน้า
                </button>
                <span className="studio__counter">
                  ข้อความ {safeMsgIndex + 1}/{previewPromo.messages.length}
                </span>
                <button
                  type="button"
                  className="studio__btn studio__btn--xs"
                  onClick={() => {
                    setActiveMsgIndex((i) => (i + 1) % previewPromo.messages.length);
                    setReplayNonce((n) => n + 1);
                  }}
                >
                  ถัดไป →
                </button>
              </div>
            )}

            <p className="studio__pose-caption">
              ท่าทางที่แสดง:{" "}
              {selection.kind === "event"
                ? (eventEntry.pose === "auto"
                    ? `อัตโนมัติ (${POSE_LABELS[previewPose]})`
                    : POSE_LABELS[previewPose])
                : POSE_LABELS[previewPose]}
            </p>
          </section>
        </div>

        <footer className="studio__footer">
          <div className="studio__footer-row">
            <div className="studio__footer-left">
              <button type="button" className="studio__btn" onClick={handleDownloadJson}>
                ดาวน์โหลด JSON
              </button>
            </div>
            <div className="studio__footer-right">
              <input
                type="password"
                className="studio__password"
                aria-label="รหัสผ่านสำหรับบันทึก"
                placeholder="รหัสผ่าน Studio"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!serverConfigured || saving}
              />
              <button
                type="button"
                className="studio__btn studio__btn--primary"
                disabled={!serverConfigured || !sha || saving || !password || selectedPromoLinkInvalid}
                onClick={() => void handleSave()}
              >
                {saving ? "กำลังบันทึก..." : "บันทึกขึ้นเว็บ"}
              </button>
            </div>
          </div>

          <div aria-live="polite">
            {feedback && (
              <p className={`studio__notice studio__notice--${feedback.tone}`}>
                {feedback.message}
              </p>
            )}
          </div>
        </footer>
      </main>
    </div>
  );
}
