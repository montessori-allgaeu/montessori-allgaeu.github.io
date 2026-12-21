import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";
import { contentSchemas } from "../src/admin/content-schemas";

const contentDirectory = new URL("../src/content/", import.meta.url);
function entries(folder: string) {
  return readdirSync(new URL(folder + "/", contentDirectory)).filter((name) =>
    name.endsWith(".yml"),
  );
}
export const hasJobs = entries("jobs").length > 0;
export const events = entries("events")
  .map((name) =>
    contentSchemas.events.parse(
      parse(readFileSync(new URL("events/" + name, contentDirectory), "utf8")),
    ),
  )
  .sort((a, b) => a.date.localeCompare(b.date));
export const membership = contentSchemas.communityContributionSettings.parse(
  parse(readFileSync(new URL("settings/community-contributions.yml", contentDirectory), "utf8")),
).membership;
export const admissionDeadlines = {
  "aufnahme-kindergarten": contentSchemas.kindergartenAdmissionSettings.parse(
    parse(readFileSync(new URL("settings/kindergarten-admission.yml", contentDirectory), "utf8")),
  ).applicationDeadline,
  "aufnahme-schule": contentSchemas.schoolAdmissionSettings.parse(
    parse(readFileSync(new URL("settings/school-admission.yml", contentDirectory), "utf8")),
  ).applicationDeadline,
};

export const contactData = contentSchemas.contactSettings.parse(
  parse(readFileSync(new URL("../src/content/settings/contact.yml", import.meta.url), "utf8")),
);
export const donationData = contentSchemas.donations.parse(
  parse(readFileSync(new URL("../src/content/donations/page.yml", import.meta.url), "utf8")),
);
export const kindergartenFeeData = contentSchemas.kindergartenFeeSettings.parse(
  parse(
    readFileSync(new URL("../src/content/settings/kindergarten-fees.yml", import.meta.url), "utf8"),
  ),
);
