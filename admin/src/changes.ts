import type { Change, ContentRecord } from "../../src/admin/types";
import { recordKey } from "./overview";

export const statusLabels: Record<Change["status"], string> = {
  queued: "Gespeichert · Website wird aktualisiert",
  checking: "Gespeichert · Website wird aktualisiert",
  committed: "Gespeichert · Website wird aktualisiert",
  published: "Auf der Website sichtbar",
  failed: "Veröffentlichung fehlgeschlagen",
  conflict: "Gleichzeitig geändert",
};
export const ongoing = (change: Change | undefined) =>
  change && ["queued", "checking", "committed"].includes(change.status);
export const changeStatusLabel = (change: Change) =>
  change.deleted && change.status === "published"
    ? "Von der Website entfernt"
    : statusLabels[change.status];
export function pendingChange(record: { collection: string; id: string }, changes: Change[]) {
  return changes.find(
    (change) =>
      ongoing(change) &&
      change.saved?.mutations.some((mutation) => recordKey(mutation) === recordKey(record)),
  );
}
export function editorialRecords(records: ContentRecord[], changes: Change[]): ContentRecord[] {
  const result = new Map(records.map((record) => [recordKey(record), record]));
  // The API orders newest first. Apply older pending changes first.
  for (const change of [...changes].reverse()) {
    if (!ongoing(change)) continue;
    for (const mutation of change.saved?.mutations ?? []) {
      if (mutation.delete) result.delete(recordKey(mutation));
      else result.set(recordKey(mutation), { ...mutation, version: mutation.baseVersion ?? "" });
    }
  }
  return [...result.values()];
}
