import { useEffect, useRef } from "react";
import { getMapEventById, MAP_EVENTS } from "../scene/events/eventRegistry";
import type { MapEventId } from "../scene/events/types";
import type { SecretDiscoveryToast } from "./useSecretEvents";
import "./secrets.css";

interface SecretCodexProps {
  discoveredSet: ReadonlySet<MapEventId>;
  discoveredCount: number;
  totalCount: number;
  allDiscovered: boolean;
  recentDiscovery: SecretDiscoveryToast | null;
  open: boolean;
  hidden?: boolean;
  onOpenChange: (open: boolean) => void;
  onSummonSecret: (id: MapEventId) => void;
}

export function SecretCodex({
  discoveredSet,
  discoveredCount,
  totalCount,
  allDiscovered,
  recentDiscovery,
  open,
  hidden = false,
  onOpenChange,
  onSummonSecret,
}: SecretCodexProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const recentEvent = recentDiscovery ? getMapEventById(recentDiscovery.id) : null;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onOpenChange(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, onOpenChange]);

  const progressPct = totalCount > 0 ? Math.round((discoveredCount / totalCount) * 100) : 0;

  return (
    <>
      {recentDiscovery && recentEvent && (
        <div
          key={recentDiscovery.seq}
          className={`secret-toast ${recentDiscovery.count >= recentDiscovery.total ? "is-complete" : ""}`}
          role="status"
          aria-live="polite"
          data-secret-toast={recentDiscovery.id}
        >
          <span className="secret-toast__icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z" />
            </svg>
          </span>
          <div className="secret-toast__body">
            <span className="secret-toast__eyebrow">
              {recentDiscovery.count >= recentDiscovery.total
                ? `ALL SECRETS FOUND · ${recentDiscovery.count}/${recentDiscovery.total}`
                : `SECRET FOUND · ${recentDiscovery.count}/${recentDiscovery.total}`}
            </span>
            <strong className="secret-toast__title">{recentEvent.title}</strong>
          </div>
        </div>
      )}

      {!hidden && (
        <div className="secret-hud-anchor" ref={containerRef}>
          <button
            type="button"
            className={`secret-hud-pill ${allDiscovered ? "is-complete" : ""} ${recentDiscovery ? "is-pulsing" : ""}`}
            data-secret-hud=""
            aria-expanded={open}
            aria-controls="secret-codex-panel"
            aria-label={`ของลับบนแผนที่ พบแล้ว ${discoveredCount} จาก ${totalCount}`}
            onClick={() => onOpenChange(!open)}
          >
            <svg className="secret-hud-pill__star" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z" />
            </svg>
            <span className="secret-hud-pill__label">Secrets</span>
            <span className="secret-hud-pill__count">
              {discoveredCount}/{totalCount}
            </span>
          </button>

          {open && (
            <aside
              id="secret-codex-panel"
              className="secret-codex"
              data-secret-codex=""
              aria-label="สมุดสะสมของลับบนแผนที่"
            >
              <header className="secret-codex__header">
                <div className="secret-codex__title-row">
                  <h2 className="secret-codex__title">Secret Codex</h2>
                  <span className="secret-codex__meta">
                    {discoveredCount}/{totalCount} พบแล้ว
                  </span>
                </div>
                <div className="secret-codex__bar" aria-hidden="true">
                  <div className="secret-codex__bar-fill" style={{ width: `${progressPct}%` }} />
                </div>
              </header>

              <ul className="secret-codex__list">
                {MAP_EVENTS.map((event) => {
                  const unlocked = discoveredSet.has(event.id);
                  return (
                    <li
                      key={event.id}
                      className="secret-codex__item"
                      data-secret-item={event.id}
                      data-discovered={unlocked ? "true" : "false"}
                    >
                      {unlocked ? (
                        <button
                          type="button"
                          className="secret-codex__row secret-codex__row--unlocked"
                          onClick={() => {
                            onOpenChange(false);
                            onSummonSecret(event.id);
                          }}
                        >
                          <span className="secret-codex__status secret-codex__status--unlocked" aria-hidden="true">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z" />
                            </svg>
                          </span>
                          <span className="secret-codex__copy">
                            <strong className="secret-codex__name">{event.title}</strong>
                            <span className="secret-codex__sub">{event.badge}</span>
                          </span>
                          <span className="secret-codex__action">
                            {event.cameraMode === "follow" ? "ติดตาม" : "โฟกัสดู"}
                          </span>
                        </button>
                      ) : (
                        <div className="secret-codex__row secret-codex__row--locked">
                          <span className="secret-codex__status secret-codex__status--locked" aria-hidden="true">
                            ?
                          </span>
                          <span className="secret-codex__copy">
                            <strong className="secret-codex__name secret-codex__name--locked">???</strong>
                            <span className="secret-codex__sub">{event.secretHint}</span>
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
