import { expect, test } from "vitest";
import { freshnessChecks } from "./freshness";
import type { ContentRecord } from "./types";
import { today } from "../data/calendar";

const record = (
  collection: ContentRecord["collection"],
  data: ContentRecord["data"],
): ContentRecord => ({ collection, id: collection, version: "fixture", data });

test("respects inclusive deadlines, Berlin midnight and the 30-day horizon across New Year", () => {
  const records = [
    record("schoolAdmissionSettings", { schoolYear: "2027/28", applicationDeadline: "2026-12-31" }),
    record("kindergartenAdmissionSettings", {
      schoolYear: "2027/2028",
      applicationDeadline: "2027-02-01",
    }),
    record("jobs", { title: "Stelle", validThrough: "2027-01-31", datePosted: "2026-01-01" }),
    record("schoolFeeSettings", { validUntil: "2027-01-30" }),
    record("kindergartenFeeSettings", { validUntil: "2027-01-05", subsidyUntil: "2026-12-31" }),
    record("communityContributionSettings", {
      membership: { validUntil: "2027-01-07" },
      deposit: { validUntil: "2027-01-10" },
    }),
  ];
  const before = freshnessChecks(records, today(new Date("2026-12-31T22:59:59Z")));
  expect(before.every((item) => item.priority === "soon")).toBe(true);
  expect(before.map((item) => item.date)).toEqual([
    "2026-12-31",
    "2026-12-31",
    "2027-01-05",
    "2027-01-07",
    "2027-01-10",
    "2027-01-30",
  ]);
  const after = freshnessChecks(records, today(new Date("2026-12-31T23:00:00Z")));
  expect(
    after.filter((item) => item.priority === "expired").map((item) => item.record.collection),
  ).toEqual(["schoolAdmissionSettings", "kindergartenFeeSettings"]);
  expect(after.at(-1)?.record.collection).toBe("jobs");
});

test("uses review reminders for old documents and undated vacancies without assuming expiry", () => {
  const items = [
    record("jobs", { title: "Offene Stelle", datePosted: "2026-10-03" }),
    record("jobs", { title: "Neue Stelle", datePosted: "2026-10-04" }),
    record("downloads", { title: "Alt", documentDate: "November 2020" }),
    record("downloads", { title: "Jahr", documentDate: "2024" }),
    record("downloads", { title: "Jünger", documentDate: "2025" }),
    record("downloads", { title: "Ohne Datum" }),
    record("schoolFeeSettings", { validFrom: "2024-01-01" }),
  ];
  const reminders = freshnessChecks(items, "2027-01-01");
  expect(reminders.map((item) => item.title)).toEqual(["Alt", "Jahr", "Offene Stelle"]);
  expect(reminders.every((item) => item.priority === "review")).toBe(true);
});

test("reminds editors before the August change and stops after switching programmes", () => {
  const current = [record("afternoonProgramSettings", { activeSchoolYear: "2026/27" })];
  expect(freshnessChecks(current, "2027-06-30")).toEqual([]);
  expect(freshnessChecks(current, "2027-07-01")[0].priority).toBe("soon");
  expect(freshnessChecks(current, "2027-08-01")[0].priority).toBe("expired");
  expect(
    freshnessChecks(
      [record("afternoonProgramSettings", { activeSchoolYear: "2027/28" })],
      "2027-08-01",
    ),
  ).toEqual([]);
});
