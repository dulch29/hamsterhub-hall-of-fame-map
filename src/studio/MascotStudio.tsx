import { Fragment, useEffect, useRef, useState } from "react";
import {
  DEFAULT_MASCOT_SCRIPT,
  MASCOT_EVENTS,
  MASCOT_TEXT_MAX_LENGTH,
  getMascotEventMeta,
  normalizeMascotScript,
  renderMascotText,
  splitEmphasis,
  stripEmphasis,
  type MascotEventKey,
  type MascotPoseChoice,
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

function cloneScript(script: MascotScript): MascotScript {
  const events = {} as MascotScript["events"];
  for (const meta of MASCOT_EVENTS) {
    events[meta.key] = { ...script.events[meta.key] };
  }
  return { version: 1, events };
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

  if (eventKey === "drag") {
    return null;
  }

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

type FeedbackState = {
  tone: "info" | "success" | "error" | "warn";
  message: string;
} | null;

export default function MascotStudio() {
  const [selectedKey, setSelectedKey] = useState<MascotEventKey>("intro");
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

  const hasUnsavedChanges = MASCOT_EVENTS.some((meta) => isEventDirty(meta.key));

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
            message: `เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ${res.status}) — กรุณารีเฟรชหรือตรวจสอบการตั้งค่า MongoDB`,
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

  const meta = getMascotEventMeta(selectedKey) ?? MASCOT_EVENTS[0]!;
  const entry = script.events[selectedKey];
  const previewPose: MascotPose =
    entry.pose === "auto" ? AUTO_POSE_BY_EVENT[selectedKey] : entry.pose;

  const updateEntry = (patch: Partial<MascotScript["events"][MascotEventKey]>) => {
    setScript((prev) => ({
      ...prev,
      events: {
        ...prev.events,
        [selectedKey]: {
          ...prev.events[selectedKey],
          ...patch,
        },
      },
    }));
  };

  const insertVariable = (varName: string) => {
    if (!meta.textAllowed) return;
    const token = `{${varName}}`;
    const el = textareaRef.current;
    if (!el) {
      updateEntry({ text: (entry.text + token).slice(0, MASCOT_TEXT_MAX_LENGTH) });
      return;
    }
    const start = el.selectionStart ?? entry.text.length;
    const end = el.selectionEnd ?? entry.text.length;
    const next = (entry.text.slice(0, start) + token + entry.text.slice(end)).slice(0, MASCOT_TEXT_MAX_LENGTH);
    updateEntry({ text: next });
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(next.length, start + token.length);
      el.setSelectionRange(pos, pos);
    });
  };

  const resetCurrentEvent = () => {
    updateEntry({ ...DEFAULT_MASCOT_SCRIPT.events[selectedKey] });
  };

  const handlePreviewOnMap = () => {
    try {
      window.localStorage.setItem(MASCOT_DRAFT_STORAGE_KEY, JSON.stringify(script));
    } catch {
      // Ignore storage quota errors.
    }
    window.open("/?mascotDraft=1", "_blank", "noopener");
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
          message: "บันทึกแล้ว! ข้อมูลอัปเดตลง MongoDB เรียบร้อย",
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
            <a className="studio__link-btn" href="/">
              เปิดเว็บจริง
            </a>
          </div>
        </header>

        <div className="studio__grid">
          <nav className="studio__panel studio__nav" aria-label="เหตุการณ์">
            <p className="studio__nav-heading">เหตุการณ์ของ Hamster</p>
            {MASCOT_EVENTS.map((item) => (
              <button
                key={item.key}
                type="button"
                className="studio__nav-item"
                aria-current={selectedKey === item.key ? "true" : undefined}
                onClick={() => {
                  setSelectedKey(item.key);
                  setReplayNonce((n) => n + 1);
                }}
              >
                <span>{item.label}</span>
                {isEventDirty(item.key) && (
                  <span className="studio__dirty-dot" title="ยังไม่ได้บันทึก" aria-label="ยังไม่ได้บันทึก" />
                )}
              </button>
            ))}
          </nav>

          <section className="studio__panel studio__editor" aria-label="แก้ไขเหตุการณ์">
            <div className="studio__editor-head">
              <div>
                <h2 className="studio__editor-title">{meta.label}</h2>
                <p className="studio__editor-desc">{meta.description}</p>
              </div>
              <button type="button" className="studio__btn" onClick={resetCurrentEvent}>
                คืนค่าเริ่มต้น
              </button>
            </div>

            {meta.textAllowed && (
              <div className="studio__field">
                <div className="studio__label-row">
                  <label className="studio__label" htmlFor="studio-text">
                    ข้อความ
                  </label>
                  <span className="studio__counter">
                    {entry.text.length}/{MASCOT_TEXT_MAX_LENGTH}
                  </span>
                </div>
                <textarea
                  ref={textareaRef}
                  id="studio-text"
                  className="studio__textarea"
                  maxLength={MASCOT_TEXT_MAX_LENGTH}
                  value={entry.text}
                  onChange={(e) => updateEntry({ text: e.target.value })}
                />
                {selectedKey === "intro" && (
                  <p className="studio__hint">ใช้ **ข้อความ** เพื่อเน้น</p>
                )}
                {meta.variables.length > 0 && (
                  <div className="studio__chips">
                    <span className="studio__chips-label">แทรกตัวแปร:</span>
                    {meta.variables.map((v) => (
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
                    checked={entry.pose === "auto"}
                    onChange={() => updateEntry({ pose: "auto" })}
                  />
                  <span className="studio__pose-card">
                    <span className="studio__pose-auto-badge">Auto</span>
                    <span>อัตโนมัติ (ตามเดิม)</span>
                  </span>
                </label>

                {MASCOT_POSES.map((pose) => (
                  <label key={pose} className="studio__pose-option">
                    <input
                      className="studio__pose-input"
                      type="radio"
                      name="mascot-pose"
                      value={pose}
                      checked={entry.pose === pose}
                      onChange={() => updateEntry({ pose: pose as MascotPoseChoice })}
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
          </section>

          <section className="studio__panel studio__preview" aria-label="ตัวอย่าง">
            <div className="studio__preview-head">
              <h2 className="studio__preview-title">ตัวอย่าง</h2>
              <button
                type="button"
                className="studio__btn"
                onClick={() => setReplayNonce((n) => n + 1)}
              >
                เล่นอีกครั้ง
              </button>
            </div>

            <div className="studio__stage">
              <PreviewBubble
                key={`${selectedKey}:${replayNonce}`}
                eventKey={selectedKey}
                text={entry.text}
              />
              <img
                className="studio__sprite"
                src={mascotSpritePath("explainer", previewPose)}
                alt={`ท่าทาง ${POSE_LABELS[previewPose]}`}
              />
            </div>

            <p className="studio__pose-caption">
              ท่าทางที่แสดง: {entry.pose === "auto" ? `อัตโนมัติ (${POSE_LABELS[previewPose]})` : POSE_LABELS[previewPose]}
            </p>
          </section>
        </div>

        <footer className="studio__footer">
          <div className="studio__footer-row">
            <div className="studio__footer-left">
              <button type="button" className="studio__btn" onClick={handlePreviewOnMap}>
                ทดลองบนแผนที่จริง
              </button>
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
                disabled={!serverConfigured || !sha || saving || !password}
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
