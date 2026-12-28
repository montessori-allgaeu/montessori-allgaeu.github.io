import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  contactData,
  kindergartenFeeData,
  admissionDeadlines,
  events,
  membership,
} from "./content-data";
import { addDays, today } from "../src/data/calendar";
import {
  getNextIntroductionEvent,
  isFamilyIntroductionEvent,
} from "../src/data/introduction-events";

test("introduction shortcuts fit into the first mobile screen and lead to the intended pages", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/kennenlernen/");
  const navigation = page.getByRole("navigation", { name: "Aufnahme und Kosten" });
  for (const path of ["aufnahme-kindergarten", "aufnahme-schule", "kosten"]) {
    const link = navigation.locator(`a[href="/kennenlernen/${path}/"]`);
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.focus();
    await expect(link).toBeFocused();
    await link.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/kennenlernen/${path}/$`));
    await page.goto("/kennenlernen/");
  }
});

test("next event changes with the browser date without a new build", async ({ page }) => {
  await page.goto("/kennenlernen/");
  const dates = events
    .filter(isFamilyIntroductionEvent)
    .map((event) => event.registrationDeadline ?? event.date)
    .sort();
  if (dates.length === 0) {
    await expect(page.locator("[data-current-event]")).toBeEmpty();
    await expect(page.locator("[data-next-introduction-event] a")).toBeVisible();
    return;
  }
  const lastDate = dates[dates.length - 1];
  const lastOpenDay = new Date(`${lastDate}T12:00:00Z`);
  await page.clock.install({ time: lastOpenDay });
  await page.reload();
  await expect(page.locator("[data-current-event] time")).toHaveAttribute(
    "datetime",
    getNextIntroductionEvent(events, lastOpenDay)!.date,
  );

  await page.clock.fastForward("12:00:00");
  await expect(page.locator("[data-current-event]")).toBeEmpty();
  await expect(page.locator("[data-next-introduction-event] a")).toHaveAttribute(
    "href",
    "/termine/",
  );
});

test("introduction keeps a useful event link without JavaScript", async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    javaScriptEnabled: false,
  });
  try {
    const page = await context.newPage();
    await page.goto("/kennenlernen/");
    await expect(page.locator("[data-current-event]")).toBeEmpty();
    await expect(page.locator("[data-next-introduction-event] a")).toBeVisible();
    await page.locator("[data-next-introduction-event] a").click();
    await expect(page).toHaveURL(/\/termine\/$/);
  } finally {
    await context.close();
  }
});

test("kindergarten fees reflow without horizontal scrolling or duplicate accessible content", async ({
  page,
}) => {
  if (kindergartenFeeData.subsidyUntil)
    await page.clock.setFixedTime(new Date(kindergartenFeeData.subsidyUntil + "T12:00:00Z"));
  await page.goto("/kennenlernen/kosten/");
  const table = page.getByRole("table", { name: "Monatliche Kindergartenbeiträge" });
  const mobileFees = page.locator(".kindergarten-fees-mobile");

  for (const width of [320, 390, 640, 841, 850, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    if (width <= 640) {
      await expect(table).toHaveCount(0);
      await expect(mobileFees).toBeVisible();
      await expect(mobileFees.locator("dt")).toHaveCount(kindergartenFeeData.rows.length);
      await expect(mobileFees.locator("dd").first()).toContainText(
        kindergartenFeeData.rows[0].effectiveAmount,
      );
      const fits = await mobileFees.evaluate(
        (element) =>
          element.scrollWidth <= element.clientWidth &&
          element.getBoundingClientRect().right <= window.innerWidth,
      );
      expect(fits).toBe(true);
    } else {
      await expect(table).toBeVisible();
      await expect(mobileFees).toBeHidden();
      const wrapper = page.locator("[data-subsidy-state]");
      expect(await wrapper.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await expect(page.getByRole("main")).toHaveCSS("opacity", "1");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});

test("both admissions show the correct submission address beside the deadline", async ({
  page,
}) => {
  for (const [path, email, recipient] of [
    ["aufnahme-schule", contactData.email, "Schulbüro"],
    ["aufnahme-kindergarten", contactData.kindergartenEmail, "Kindergarten"],
  ] as const) {
    await page.goto(`/kennenlernen/${path}/`);
    const section = page
      .locator("main section")
      .filter({ has: page.locator(".admission-address") });
    await expect(section.locator(`time[datetime="${admissionDeadlines[path]}"]`)).toBeVisible();
    await section.locator(".admission-address [data-email-trigger]").click();
    await expect(section.getByRole("link", { name: email, exact: true })).toHaveAttribute(
      "href",
      `mailto:${email}`,
    );
    await expect(section.locator("address")).toContainText(`Montessori Allgäu – ${recipient}`);
    await expect(section.locator("address")).toContainText(contactData.address.street);
    await expect(section.locator("address")).toContainText(
      `${contactData.address.postalCode} ${contactData.address.locality}`,
    );
    await expect(page.getByRole("main")).toHaveCSS("opacity", "1");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});

for (const [path, deadline] of Object.entries(admissionDeadlines)) {
  test(`${path} switches from submission to contact after the last day in Berlin`, async ({
    page,
  }) => {
    await page.clock.install({ time: new Date(deadline + "T21:30:00Z") });
    await page.goto(`/kennenlernen/${path}/`);
    const section = page.locator("#aufnahmefristen");
    const download = section.getByRole("link", { name: /herunterladen/ });
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute("href", /^\/downloads\/.+\.pdf$/);
    const open = section.getByRole("heading", { name: "Jetzt anmelden." });
    const closed = section.getByRole("heading", { name: /Anmeldefrist ist abgelaufen/ });
    await expect(open).toBeVisible();
    await expect(closed).toHaveCount(0);
    await expect(section.locator(".notice")).toContainText(
      /(?:Absichtserklärung|Aufnahmebogen) bis zum .+ per E-Mail oder Post/,
      { useInnerText: true },
    );
    if (path === "aufnahme-schule") {
      const steps = await page.locator(".steps h3").allTextContents();
      expect(steps.slice(0, 3)).toEqual(["Tag der offenen Tür", "Absichtserklärung", "Infoabend"]);
    }

    await page.clock.fastForward("02:00:00");
    await expect(closed).toBeVisible();
    await expect(open).toHaveCount(0);
    await expect(page.getByRole("link", { name: /herunterladen/ })).toHaveCount(0);
    const message = await section.locator(".notice").innerText();
    expect(message).toMatch(/endete am \d+\. .+ \d{4}\. Bei Fragen/);
    expect(message).toContain(
      path === "aufnahme-schule" ? "an das Schulbüro" : "an den Kindergarten",
    );
    expect(await section.innerText()).not.toContain("per E-Mail oder Post");
    await expect(section.locator("[data-email-trigger]")).toBeVisible();
    await page.reload();
    await expect(closed).toBeVisible();
    await expect(download).toHaveCount(0);
  });
}

test("the public calendar switches audiences, shows registration deadlines and retires past events", async ({
  page,
}) => {
  const day = today();
  const upcoming = events.filter((event) => event.date >= day);
  await page.goto("/termine/");
  const visible = page.locator(".event:visible");
  const dates = () =>
    visible
      .locator(".event__meta time")
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("datetime")));
  expect(await dates()).toEqual(upcoming.map((event) => event.date));
  if (new Set(upcoming.map((event) => event.audience)).size > 1) {
    const filter = page.getByRole("combobox", { name: "Termine für" });
    await expect(filter).toBeVisible();
    for (const group of new Set(upcoming.map((event) => event.audience))) {
      await filter.selectOption(group);
      expect(await dates()).toEqual(
        upcoming
          .filter(
            (event) => group === "Alle" || event.audience === group || event.audience === "Alle",
          )
          .map((event) => event.date),
      );
    }
    await filter.selectOption("Alle");
  }
  const visit = upcoming.find(
    (event) => event.registrationDeadline && event.registrationDeadline < event.date,
  );
  if (visit?.registrationDeadline) {
    const card = page
      .locator(`.event[data-date="${visit.date}"]`)
      .filter({
        has: page.locator(`.event__registration time[datetime="${visit.registrationDeadline}"]`),
      })
      .first();
    await page.clock.setFixedTime(new Date(visit.registrationDeadline + "T12:00:00Z"));
    await page.reload();
    await expect(card).toContainText("Anmeldeschluss");
    await page.clock.setFixedTime(new Date(visit.date + "T12:00:00Z"));
    await page.reload();
    await expect(card).toContainText("Anmeldung geschlossen");
  }
  if (upcoming.length) {
    await page.clock.setFixedTime(new Date(addDays(upcoming.at(-1)!.date, 1) + "T12:00:00Z"));
    await page.reload();
  }
  await expect(visible).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Neue Termine folgen." })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Termine für" })).toHaveCount(0);
});

test("local kindergarten rates appear on the first eligible day and keep the base prices", async ({
  page,
}) => {
  const { subsidyFrom, subsidyResidence, rows } = kindergartenFeeData;
  if (!subsidyFrom) return;
  await page.clock.install({ time: new Date(addDays(subsidyFrom, -1) + "T12:00:00Z") });
  await page.goto("/kennenlernen/kosten/");
  const notice = page.locator(".kindergarten-subsidy");
  await expect(notice).toBeVisible();
  await expect(notice.locator("time").first()).toHaveAttribute("datetime", subsidyFrom);
  if (subsidyResidence) await expect(notice).toContainText("Wohnsitz in " + subsidyResidence);
  const rates = page.locator(
    'tbody [data-subsidy="rate"]:visible, dd [data-subsidy="rate"]:visible',
  );
  await expect(rates).toHaveCount(0);
  await page.clock.fastForward("12:00:00");
  await expect(rates).toHaveCount(rows.length);
  const list = page.locator(".kindergarten-fees-table:visible, .kindergarten-fees-mobile:visible");
  for (const [index, row] of rows.entries()) {
    await expect(rates.nth(index)).toContainText(row.effectiveAmount);
    await expect(list.locator("strong").nth(index)).toHaveText(row.amount);
  }
});

test("the subsidy expires without a new build, preserving base prices and membership fees", async ({
  page,
}) => {
  if (kindergartenFeeData.subsidyUntil)
    await page.clock.install({ time: new Date(kindergartenFeeData.subsidyUntil + "T12:00:00Z") });
  await page.goto("/kennenlernen/kosten/");
  if (kindergartenFeeData.subsidyUntil) {
    await expect(page.locator(".kindergarten-subsidy")).toBeVisible();
    await page.clock.fastForward("12:00:00");
    await expect(page.locator("[data-subsidy]:visible")).toHaveCount(0);
    const cost = page.locator(
      ".kindergarten-fees-table:visible, .kindergarten-fees-mobile:visible",
    );
    await expect(cost).toBeVisible();
    for (const row of kindergartenFeeData.rows)
      expect(await cost.innerText()).toContain(row.amount);
  }
  await expect(page.locator("main .editorial-list li")).toHaveText(membership.rows);
  await page.goto("/gemeinschaft/traeger-verein/");
  await expect(page.locator(".membership-list li")).toHaveText(membership.rows);
});
