import { describe, expect, it } from "vitest";
import {
  NAV_SECTIONS,
  STARTER_NAV,
  activeCategory,
  appPath,
  itemActive,
  type NavItem,
} from "./nav";

const item = (label: string): NavItem => {
  const found = NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.label === label);
  if (!found) throw new Error(label);
  return found;
};
const at = (pathname: string) => ({ pathname, me: "1" });

describe("itemActive", () => {
  it("your own profile is My path, everyone else's is People", () => {
    expect(itemActive(item("My path"), at("/people/1"))).toBe(true);
    expect(itemActive(item("People"), at("/people/1"))).toBe(false);
    expect(itemActive(item("People"), at("/people/4"))).toBe(true);
    expect(itemActive(item("People"), at("/people"))).toBe(true);
    expect(itemActive(item("My path"), at("/people/12"))).toBe(false);
  });

  it("unified Pipelines highlights on /pipeline and omits legacy customer/your-list items", () => {
    expect(itemActive(item("Pipelines"), at("/pipeline"))).toBe(true);
    const allLabels = [...NAV_SECTIONS.flatMap((s) => s.items), ...STARTER_NAV].map((i) => i.label);
    expect(allLabels).not.toContain("Customers");
    expect(allLabels).not.toContain("Your list");
    expect(allLabels).not.toContain("Customer pipeline");
    expect(allLabels).not.toContain("Recruiting pipeline");
    expect(NAV_SECTIONS.map((s) => s.label)).not.toContain("Personal growth");
    expect(NAV_SECTIONS.find((s) => s.label === "Personal")?.items.map((i) => i.label)).toContain(
      "People",
    );
  });

  it("Home is exact; other items cover their sub-pages", () => {
    expect(itemActive(item("Home"), at("/"))).toBe(true);
    expect(itemActive(item("Home"), at("/events"))).toBe(false);
    expect(itemActive(item("Events"), at("/events/42"))).toBe(true);
    expect(itemActive(item("Library"), at("/library/item/7"))).toBe(true);
  });
});

describe("activeCategory", () => {
  it("maps pages to Personal, Team, and Events", () => {
    expect(activeCategory(at("/learning"))).toBe("growth");
    expect(activeCategory(at("/people"))).toBe("growth");
    expect(activeCategory(at("/people/1"))).toBe("growth");
    expect(activeCategory(at("/people/4"))).toBe("growth");
    expect(activeCategory(at("/pipeline"))).toBe("team");
    expect(activeCategory(at("/mindmap"))).toBe("team");
    expect(activeCategory(at("/wallet"))).toBe("events");
    expect(activeCategory(at("/events/42"))).toBe("events");
  });

  it("Home, Chats, the Inbox and More's pages are in none", () => {
    for (const p of ["/", "/chats", "/inbox", "/reports", "/settings/team", "/campaigns"])
      expect(activeCategory(at(p))).toBeNull();
  });
});

describe("appPath", () => {
  it("strips the deploy base", () => {
    expect(appPath("/crm/pipeline", "/crm/")).toBe("/pipeline");
    expect(appPath("/pipeline", "/")).toBe("/pipeline");
    expect(appPath("/crm-x/a", "/crm/")).toBe("/crm-x/a");
  });
});
