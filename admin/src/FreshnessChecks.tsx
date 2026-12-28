import { freshnessChecks } from "../../src/admin/freshness";
import type { ContentRecord } from "../../src/admin/types";
import { recordKey } from "./overview";

export function FreshnessChecks({
  records,
  day,
  onOpen,
}: {
  records: ContentRecord[];
  day: string;
  onOpen: (record: ContentRecord) => void;
}) {
  const checks = freshnessChecks(records, day);
  if (!checks.length) return null;
  const expired = checks.filter((check) => check.priority === "expired").length;
  return (
    <details className="freshness">
      <summary>
        Aktualität prüfen · {checks.length} {checks.length === 1 ? "Hinweis" : "Hinweise"}
        {expired > 0 && <span> · {expired} abgelaufen</span>}
      </summary>
      <div className="record-list">
        {checks.map(({ record, title, detail }) => (
          <button
            key={recordKey(record) + title}
            className="record-row"
            onClick={() => onOpen(record)}
          >
            <span className="record-description">
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
            <span className="record-arrow" aria-hidden="true">
              →
            </span>
          </button>
        ))}
      </div>
    </details>
  );
}
