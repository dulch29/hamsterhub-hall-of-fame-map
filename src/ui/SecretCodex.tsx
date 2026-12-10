import { getMapEventById } from "../scene/events/eventRegistry";
import type { SecretDiscoveryToast } from "./useSecretEvents";
import "./secrets.css";

interface SecretCodexProps {
  recentDiscovery: SecretDiscoveryToast | null;
}

export function SecretCodex({ recentDiscovery }: SecretCodexProps) {
  const recentEvent = recentDiscovery ? getMapEventById(recentDiscovery.id) : null;
  if (!recentDiscovery || !recentEvent) return null;

  return (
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
  );
}
