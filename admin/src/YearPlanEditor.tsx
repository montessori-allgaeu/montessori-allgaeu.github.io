import type { Change, ContentMutation, ContentRecord, Role } from "../../src/admin/types";
import { getContentDefinition } from "../../src/admin/content-model";
import { FieldInput } from "./Editor";
import { RunLink } from "./ChangeList";
import { ongoing, statusLabels } from "./changes";
import { makeId } from "./new-record";
import { titleOf } from "./overview";

export type YearPlan = {
  year: string;
  settings: ContentRecord;
  offers: ContentMutation[];
  requestId: string;
  operationId?: string;
};

export function createYearPlan(settings: ContentRecord, records: ContentRecord[]): YearPlan {
  const active = String(settings.data.activeSchoolYear ?? "");
  const start = Number(active.slice(0, 4)) + 1;
  const nextYear = /^\d{4}\/\d{2}$/.test(active)
    ? `${start}/${String(start + 1).slice(-2)}`
    : active;
  const offers = records
    .filter(
      (record) => record.collection === "afternoonOffers" && record.data.schoolYear === active,
    )
    .map((record) => {
      const data = { ...structuredClone(record.data), schoolYear: nextYear };
      return { collection: record.collection, id: makeId(data), baseVersion: null, data };
    });
  return { year: nextYear, settings, offers, requestId: crypto.randomUUID() };
}

export function YearPlanEditor({
  yearPlan,
  yearChange,
  busy,
  error,
  role,
  setYearPlan,
  onBack,
  onSave,
  onRefresh,
  onRetry,
}: {
  yearPlan: YearPlan;
  yearChange?: Change;
  busy: boolean;
  error: string;
  role: Role;
  setYearPlan: (plan: YearPlan) => void;
  onBack: () => void;
  onSave: () => void;
  onRefresh: () => void;
  onRetry: (change: Change) => void;
}) {
  const locked = busy || !!yearPlan.operationId;
  return (
    <section className="page-content editor-page">
      <button className="text-button back-link" disabled={busy} onClick={onBack}>
        ← Ganztag & Essen
      </button>
      <p className="eyebrow">Nachmittagsprogramm übernehmen</p>
      <div className="editor-heading">
        <h1>Neues Schuljahr</h1>
      </div>
      <div className="save-controls" role="region" aria-label="Änderungen speichern">
        <span className="save-hint" aria-live="polite">
          {yearPlan.operationId
            ? statusLabels[yearChange?.status ?? "checking"]
            : "Angebote prüfen und gemeinsam speichern"}
        </span>
        <button className="button" disabled={locked} onClick={onSave}>
          {busy
            ? "Wird gespeichert …"
            : yearPlan.operationId
              ? "Gespeichert ✓"
              : "Programm speichern"}
        </button>
      </div>
      <p className="page-intro">
        Prüfe die übernommenen Angebote. Beim Speichern wechseln alle Angebote und das aktive
        Schuljahr gemeinsam. Bisherige Schuljahre bleiben erhalten.
      </p>
      {yearChange && (
        <div className={`operation-banner ${yearChange.status}`} role="status">
          {statusLabels[yearChange.status]}
          {ongoing(yearChange) && (
            <>
              <p>
                Du kannst weiterarbeiten oder die Seite schließen. Das Programm wird im Hintergrund
                veröffentlicht.
              </p>
              <button className="text-button" onClick={onBack}>
                Zurück zu Ganztag & Essen →
              </button>
            </>
          )}
          {yearChange.error && <p>{yearChange.error}</p>}
          <RunLink change={yearChange} />
          {yearChange.status === "failed" && (
            <div className="row-actions">
              <button
                className="text-button"
                disabled={busy || yearChange.retry?.available === false}
                onClick={() => onRetry(yearChange)}
              >
                Erneut versuchen
              </button>
              <button
                className="text-button"
                disabled={busy}
                onClick={() =>
                  setYearPlan({
                    ...yearPlan,
                    operationId: undefined,
                    requestId: crypto.randomUUID(),
                  })
                }
              >
                Eingaben überarbeiten
              </button>
            </div>
          )}
          {yearChange.status === "conflict" && (
            <button className="text-button" disabled={busy} onClick={onRefresh}>
              Aktuelle Einstellungen laden und meine Angebote behalten
            </button>
          )}
        </div>
      )}
      {error && !yearPlan.operationId && (
        <button className="text-button" disabled={busy} onClick={onRefresh}>
          Aktuelle Einstellungen laden und meine Angebote behalten
        </button>
      )}
      <label className="year-input">
        Neues Schuljahr
        <input
          value={yearPlan.year}
          disabled={locked}
          onChange={(event) =>
            setYearPlan({
              ...yearPlan,
              year: event.currentTarget.value,
              requestId: crypto.randomUUID(),
            })
          }
        />
      </label>
      {yearPlan.offers.map((offer, index) => (
        <details className="year-offer" key={offer.id}>
          <summary>
            {titleOf(offer.data)} <span>{String(offer.data.weekday ?? "")}</span>
          </summary>
          <div className="year-offer-fields">
            {getContentDefinition("afternoonOffers")
              .fields.filter((field) => !["schoolYear", "position"].includes(field.key))
              .map((field) => (
                <div className="input-field" key={field.key}>
                  <div className="field-label">{field.label}</div>
                  <FieldInput
                    field={field}
                    value={offer.data[field.key]}
                    onChange={(value) => {
                      const data = { ...offer.data };
                      if (value === undefined) delete data[field.key];
                      else data[field.key] = value;
                      setYearPlan({
                        ...yearPlan,
                        offers: yearPlan.offers.map((item, position) =>
                          position === index ? { ...item, data } : item,
                        ),
                        requestId: crypto.randomUUID(),
                      });
                    }}
                    collection="afternoonOffers"
                    role={role}
                    onUpload={() => {}}
                    previews={{}}
                    disabled={locked}
                  />
                </div>
              ))}
            <button
              className="text-button danger-text"
              disabled={locked}
              onClick={() =>
                setYearPlan({
                  ...yearPlan,
                  offers: yearPlan.offers.filter((_, position) => position !== index),
                  requestId: crypto.randomUUID(),
                })
              }
            >
              Nicht übernehmen
            </button>
          </div>
        </details>
      ))}
      <button
        className="button secondary"
        disabled={locked}
        onClick={() => {
          const data = getContentDefinition("afternoonOffers").defaults({
            schoolYear: yearPlan.year,
            position: yearPlan.offers.length + 1,
          });
          setYearPlan({
            ...yearPlan,
            offers: [
              ...yearPlan.offers,
              { collection: "afternoonOffers", id: makeId(data), baseVersion: null, data },
            ],
            requestId: crypto.randomUUID(),
          });
        }}
      >
        + Angebot hinzufügen
      </button>
    </section>
  );
}
