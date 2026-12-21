import type { ContentRecord, Change, ContentMutation } from "../../src/admin/types";
import { getContentDefinition } from "../../src/admin/content-model";
import { recentContent, nextEvents, eventDate, recordKey, titleOf } from "./overview";
import { pendingChange, changeStatusLabel } from "./changes";
import { FreshnessChecks } from "./FreshnessChecks";

export function Dashboard({
  records,
  changes,
  navigate,
  openRecord,
  onNewEvent,
  openSavedChange,
  day,
}: {
  day: string;
  records: ContentRecord[];
  changes: Change[];
  navigate: (area: string) => void;
  openRecord: (record: ContentRecord) => void;
  onNewEvent: () => void;
  openSavedChange: (change: Change, mutation: ContentMutation) => void;
}) {
  const recent = recentContent(records, changes);
  const upcoming = nextEvents(records);
  return (
    <section className="page-content dashboard">
      <p className="eyebrow">Monte-Verwaltung</p>
      <h1>Was steht heute an?</h1>
      <p className="page-intro">
        Inhalte ändern, speichern, fertig. Die Veröffentlichung läuft automatisch.
      </p>
      <div className="quick-actions">
        <button className="button" onClick={onNewEvent}>
          + Termin hinzufügen
        </button>
        <button className="button secondary" onClick={() => navigate("Downloads")}>
          PDF ersetzen
        </button>
        <button className="button secondary" onClick={() => navigate("Menschen")}>
          Team aktualisieren
        </button>
      </div>
      <FreshnessChecks records={records} day={day} onOpen={openRecord} />
      <div className="dashboard-columns">
        <section aria-labelledby="recent-heading">
          <div className="section-heading">
            <h2 id="recent-heading">Zuletzt bearbeitet</h2>
            <button className="text-button" onClick={() => navigate("Änderungen")}>
              Alle Änderungen →
            </button>
          </div>
          <div className="record-list">
            {recent.length ? (
              recent.map(({ record, change, mutation }) => (
                <button
                  className="record-row dashboard-row"
                  key={recordKey(record)}
                  onClick={() => {
                    if (mutation && (change.status === "failed" || change.status === "conflict"))
                      openSavedChange(change, mutation);
                    else openRecord(record);
                  }}
                >
                  <span className="record-description">
                    <strong>
                      {titleOf(
                        mutation?.data ?? record.data,
                        getContentDefinition(record.collection).label,
                      )}
                    </strong>
                    <small>
                      {getContentDefinition(record.collection).label} ·{" "}
                      {new Date(change.createdAt).toLocaleString("de-DE", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Europe/Berlin",
                      })}
                    </small>
                    {change.status !== "published" && (
                      <small className={`change-state ${change.status}`}>
                        {changeStatusLabel(change)}
                      </small>
                    )}
                  </span>
                  <span className="record-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))
            ) : (
              <p className="empty-state">
                Hier erscheinen Inhalte, sobald jemand aus dem Team speichert.
              </p>
            )}
          </div>
        </section>
        <section aria-labelledby="upcoming-heading">
          <div className="section-heading">
            <h2 id="upcoming-heading">Nächste Termine</h2>
            <button className="text-button" onClick={() => navigate("Termine")}>
              Alle Termine →
            </button>
          </div>
          <div className="record-list">
            {upcoming.length ? (
              upcoming.map((record) => (
                <button
                  className="record-row dashboard-row"
                  key={recordKey(record)}
                  onClick={() => openRecord(record)}
                >
                  <span className="record-description">
                    <small className="event-date">
                      <time dateTime={String(record.data.date)}>
                        {eventDate(String(record.data.date))}
                      </time>
                      {record.data.time ? ` · ${record.data.time}` : ""}
                    </small>
                    <strong>{titleOf(record.data)}</strong>
                    {record.data.location ? <small>{String(record.data.location)}</small> : null}
                    {pendingChange(record, changes) && (
                      <small>Gespeichert · Website wird aktualisiert</small>
                    )}
                  </span>
                  <span className="record-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))
            ) : (
              <p className="empty-state">
                Noch keine kommenden Termine. Über „Termin hinzufügen“ legst du den nächsten an.
              </p>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
