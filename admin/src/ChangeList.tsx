import type { Change, ContentMutation } from "../../src/admin/types";
import { getContentDefinition } from "../../src/admin/content-model";
import { recordKey, titleOf } from "./overview";
import { changeStatusLabel } from "./changes";

export function RunLink({ change }: { change: Change }) {
  if (
    !change.runUrl ||
    !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(change.runUrl)
  )
    return null;
  return (
    <p>
      <a href={change.runUrl} target="_blank" rel="noreferrer">
        Prüflauf auf GitHub ansehen ↗
      </a>
    </p>
  );
}

export function ChangeList({
  changes,
  onRetry,
  onOpen,
}: {
  changes: Change[];
  onOpen: (change: Change, mutation: ContentMutation) => void;
  onRetry: (change: Change) => void;
}) {
  return (
    <div className="plain-list change-list">
      {changes.length ? (
        changes.map((change) => (
          <article className="change-row" key={change.id}>
            <span className={`status-dot ${change.status}`} aria-hidden="true" />
            <div>
              <strong>{change.summary || "Website aktualisieren"}</strong>
              <p className={`change-state ${change.status}`}>{changeStatusLabel(change)}</p>
              {change.error && <p className="error-detail">{change.error}</p>}
              <RunLink change={change} />
              {change.retry?.reason === "uploads_expired" && (
                <p className="error-detail">
                  Die Datei ist abgelaufen. Öffne die gespeicherten Eingaben und wähle die Datei
                  erneut aus.
                </p>
              )}
              {change.saved && (change.status === "failed" || change.status === "conflict") && (
                <div className="row-actions">
                  {change.saved.mutations.map((mutation) => (
                    <button
                      className="text-button"
                      key={recordKey(mutation)}
                      onClick={() => onOpen(change, mutation)}
                    >
                      {titleOf(mutation.data, getContentDefinition(mutation.collection).label)}{" "}
                      ansehen
                    </button>
                  ))}
                </div>
              )}
              <small>{new Date(change.updatedAt).toLocaleString("de-DE")}</small>
            </div>
            {change.status === "failed" && (
              <button
                className="text-button"
                disabled={change.retry?.available === false}
                onClick={() => onRetry(change)}
              >
                Erneut versuchen
              </button>
            )}
          </article>
        ))
      ) : (
        <p className="empty-state">
          Hier erscheinen die gespeicherten Änderungen und ihr Veröffentlichungsstand.
        </p>
      )}
    </div>
  );
}
