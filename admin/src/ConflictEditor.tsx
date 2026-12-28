import { useState } from "react";
import { getContentDefinition } from "../../src/admin/content-model";
import type { ContentRecord, ContentData } from "../../src/admin/types";
import { humanValue } from "./Editor";
import type { EditState } from "./editor-machine";

export function ConflictEditor({
  latest,
  local,
  onResolve,
  onCancel,
}: {
  latest: ContentRecord;
  local: EditState;
  onResolve: (data: ContentData) => void;
  onCancel: () => void;
}) {
  const [selection, setSelection] = useState<Record<string, "latest" | "local">>({});
  const definition = getContentDefinition(local.collection);
  const changed = definition.fields.filter(
    (field) => JSON.stringify(local.data[field.key]) !== JSON.stringify(latest.data[field.key]),
  );
  const unresolved = changed.filter((field) => !selection[field.key]);
  return (
    <section className="conflict-panel">
      <h2>Gemeinsam auf den aktuellen Stand bringen</h2>
      <p>
        Deine Eingaben sind erhalten. Wähle für jede abweichende Angabe den gewünschten Stand.
        Anschließend kannst du speichern.
      </p>
      {changed.map((field) => (
        <fieldset key={field.key}>
          <legend>{field.label}</legend>
          <label>
            <input
              type="radio"
              name={`conflict-${field.key}`}
              checked={selection[field.key] === "latest"}
              onChange={() => setSelection({ ...selection, [field.key]: "latest" })}
            />
            <span>
              <strong>Aktueller Stand</strong>
              <span>{humanValue(latest.data[field.key])}</span>
            </span>
          </label>
          <label>
            <input
              type="radio"
              name={`conflict-${field.key}`}
              checked={selection[field.key] === "local"}
              onChange={() => setSelection({ ...selection, [field.key]: "local" })}
            />
            <span>
              <strong>Deine Eingabe</strong>
              <span>{humanValue(local.data[field.key])}</span>
            </span>
          </label>
        </fieldset>
      ))}
      <div className="row-actions">
        <button
          className="button"
          disabled={unresolved.length > 0}
          onClick={() => {
            const data = structuredClone(latest.data);
            for (const field of changed)
              if (selection[field.key] === "local") {
                if (local.data[field.key] === undefined) delete data[field.key];
                else data[field.key] = local.data[field.key];
              }
            onResolve(data);
          }}
        >
          Auswahl übernehmen
        </button>
        <button className="text-button" onClick={onCancel}>
          Später entscheiden
        </button>
      </div>
    </section>
  );
}
