import { describe, expect, it } from "vitest";
import { legacyRedirects } from "./legacy";
import { footerNavigation, mainNavigation, principles } from "./site";

describe("site content", () => {
  it("keeps navigation targets unique", () => {
    const hrefs = mainNavigation.flatMap((item) => [
      item.href,
      ...item.children.map((child) => child.href),
    ]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("links Termine and Downloads from Kennenlernen in both navigation menus", () => {
    const introduction = mainNavigation.find((item) => item.href === "/kennenlernen/");
    const community = mainNavigation.find((item) => item.href === "/gemeinschaft/");
    expect(introduction?.children.map((child) => child.href)).toEqual(
      expect.arrayContaining(["/termine/", "/downloads/"]),
    );
    const introductionFooter = footerNavigation.find((group) => group.title === "Kennenlernen");
    const communityFooter = footerNavigation.find((group) => group.title === "Gemeinschaft");
    expect(introductionFooter?.links.map((link) => link.href)).toEqual(
      expect.arrayContaining(["/termine/", "/downloads/"]),
    );
    for (const href of ["/termine/", "/downloads/"]) {
      expect(community?.children.map((child) => child.href)).not.toContain(href);
      expect(communityFooter?.links.map((link) => link.href)).not.toContain(href);
    }
  });

  it("publishes all four approved principles", () => {
    expect(principles.map((principle) => principle.title)).toEqual([
      "Montessori leben",
      "Kind im Mittelpunkt",
      "Schwieriges ansprechen",
      "Wille zur Weiterentwicklung",
    ]);
  });

  it("keeps legacy paths unique", () => {
    expect(Object.keys(legacyRedirects).length).toBe(new Set(Object.keys(legacyRedirects)).size);
  });

  it("maps legacy paths directly to canonical internal pages", () => {
    expect(legacyRedirects).toMatchObject({
      "montessori/maria-montessori": "/montessori/",
      "wir/verwaltung": "/gemeinschaft/team/",
      "kontakt/lage-anfahrt": "/kontakt/",
      "stellen/klassenlehrer-in-sekundaria": "/arbeiten-bei-uns/stellen/",
      "galerie/lernen": "/kindergarten-schule/schule/",
      "2017/10/25/grosse-arbeit-der-9er": "/kindergarten-schule/schule/",
    });

    for (const [source, destination] of Object.entries(legacyRedirects)) {
      expect(source).not.toMatch(/^\//);
      expect(source).not.toMatch(/\/$/);
      expect(destination).toMatch(/^\/.+\/$|^\/$/);
      expect(destination).not.toBe(`/${source}/`);
    }
  });
});
