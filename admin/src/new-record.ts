import type { ContentData, ContentRecord } from "../../src/admin/types";
import type { ContentDefinition } from "../../src/admin/content-model";
import { titleOf, today } from "./overview";

export const makeId = (data: ContentData) =>
  `${
    titleOf(data, "eintrag")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-/, "")
      .slice(0, 48)
      .replace(/-$/, "") || "eintrag"
  }-${crypto.randomUUID().slice(0, 8)}`;

export function newRecordData(
  definition: ContentDefinition,
  records: ContentRecord[],
  source?: ContentRecord,
): ContentData {
  const { collection } = definition;
  const position =
    Math.max(
      0,
      ...records
        .filter((record) => record.collection === collection)
        .map((record) => Number(record.data.position ?? 0)),
    ) + 1;
  if (!source)
    return definition.defaults({
      schoolYear:
        String(
          records.find((record) => record.collection === "afternoonProgramSettings")?.data
            .activeSchoolYear ?? "",
        ) || undefined,
      position,
    });

  const data = structuredClone(source.data);
  if ("position" in data) data.position = position;
  if (typeof data.title === "string" && collection !== "events") data.title += " (Kopie)";
  if (typeof data.name === "string") data.name += " (Kopie)";
  // A template never owns the original upload or the original deadline.
  if (collection === "downloads") data.file = "";
  if (collection === "team" || collection === "parentCouncil") delete data.image;
  if (collection === "events") {
    data.date = today();
    delete data.registrationDeadline;
  }
  if (collection === "jobs") {
    data.datePosted = today();
    delete data.validThrough;
  }
  return data;
}
