import { addDays } from "../data/calendar";
import { formatGermanLongDate } from "../data/content-utils";
import type { ContentRecord, JsonValue } from "./types";

type Reminder = {
  record: ContentRecord;
  title: string;
  detail: string;
  priority: "expired" | "soon" | "review";
  date: string;
};

const priorityOrder = { expired: 0, soon: 1, review: 2 };

/** Advisory only. Never change content or infer an expiry date from an old document. */
export function freshnessChecks(records: ContentRecord[], day: string) {
  const reminders: Reminder[] = [];
  const horizon = addDays(day, 30);
  const year = Number(day.slice(0, 4));
  for (const record of records) {
    const { data } = record;
    function deadline(title: string, value: JsonValue, label: string) {
      if (typeof value !== "string" || !value || value > horizon) return;
      const expired = value < day;
      reminders.push({
        record,
        title,
        date: value,
        priority: expired ? "expired" : "soon",
        detail:
          label +
          " " +
          formatGermanLongDate(value) +
          (expired ? " · abgelaufen" : value === day ? " · heute" : " · demnächst"),
      });
    }
    function fees(title: string, value: JsonValue) {
      if (value && typeof value === "object" && !Array.isArray(value))
        deadline(title, value.validUntil, "Gültig bis");
    }
    switch (record.collection) {
      case "kindergartenAdmissionSettings":
      case "schoolAdmissionSettings": {
        const area = record.collection === "schoolAdmissionSettings" ? "Schule" : "Kindergarten";
        deadline(
          "Aufnahme " + area + " " + data.schoolYear,
          data.applicationDeadline,
          "Anmeldeschluss am",
        );
        break;
      }
      case "jobs":
        if (data.validThrough) deadline(String(data.title), data.validThrough, "Bewerbung bis");
        else if (
          typeof data.datePosted === "string" &&
          data.datePosted &&
          data.datePosted <= addDays(day, -90)
        )
          reminders.push({
            record,
            title: String(data.title),
            priority: "review",
            date: data.datePosted,
            detail:
              "Seit " +
              formatGermanLongDate(data.datePosted) +
              " ausgeschrieben. Ist die Stelle noch offen?",
          });
        break;
      case "afternoonProgramSettings": {
        const start = Number(String(data.activeSchoolYear).slice(0, 4));
        const end = start + 1 + "-07-31";
        if (start && end <= horizon)
          reminders.push({
            record,
            title: "Nachmittagsprogramm " + data.activeSchoolYear,
            priority: end < day ? "expired" : "soon",
            date: end,
            detail:
              "Zum Schuljahreswechsel im August " + (start + 1) + " das aktive Programm prüfen.",
          });
        break;
      }
      case "schoolFeeSettings":
        fees("Schulgeld", data);
        break;
      case "kindergartenFeeSettings":
        fees("Kindergartenbeiträge", data);
        deadline("Ermäßigung Kindergartenbeitrag", data.subsidyUntil, "Ermäßigung bis");
        break;
      case "communityContributionSettings":
        fees("Elterneinlage", data.deposit);
        fees("Vereinsbeiträge", data.membership);
        break;
      case "downloads": {
        // Free text may specify only a year. Use the end of that year, never an invented issue date.
        const documentYear = String(data.documentDate ?? "").match(/\b(\d{4})$/)?.[1];
        if (documentYear && Number(documentYear) < year - 2)
          reminders.push({
            record,
            title: String(data.title),
            priority: "review",
            date: documentYear,
            detail: "Stand " + data.documentDate + ". Gibt es eine neuere Fassung?",
          });
        break;
      }
    }
  }
  return reminders.sort(
    (a, b) =>
      priorityOrder[a.priority] - priorityOrder[b.priority] ||
      a.date.localeCompare(b.date) ||
      a.title.localeCompare(b.title, "de"),
  );
}
