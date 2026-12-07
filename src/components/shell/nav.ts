import type { UnlockArea } from "@/data/unlocks";
import {
  Bell,
  BookOpen,
  CalendarDays,
  FileBarChart,
  Kanban,
  LayoutDashboard,
  Library,
  Megaphone,
  MessageCircle,
  Network,
  Route,
  Settings,
  Sprout,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavPath =
  | "/"
  | "/chats"
  | "/inbox"
  | "/library"
  | "/learning"
  | "/business"
  | "/pipeline"
  | "/people"
  | "/mindmap"
  | "/events"
  | "/wallet"
  | "/campaigns"
  | "/reports"
  | "/settings";

/** Which live count a nav item shows as an amber badge. */
export type NavBadge = "chats" | "inbox" | "events";

/** The sides of the business: the phone tabs and the grouped sidebar sections. */
export type NavCategory = "growth" | "team" | "events";

export interface NavItem {
  to: NavPath;
  label: string;
  /** Shorter label for the phone section links. */
  short?: string;
  icon: LucideIcon;
  /** Only active on an exact match (Home). */
  exact?: boolean;
  /** Your own profile (`/people/<you>`, your growth path) instead of `to`. */
  profile?: boolean;
  badge?: NavBadge;
  /** Shown only when this area is unlocked for the person (src/data/unlocks.ts). */
  area: UnlockArea;
}

export interface NavSection {
  /** Small uppercase section label; the first section has none. */
  label?: string;
  /** The phone tab this section is (the top section and More are not tabs). */
  category?: NavCategory;
  items: NavItem[];
}

/**
 * The navigation, by the sides of the business: Personal, My team (Pipelines
 * and Team map) and Events, then More. The desktop sidebar shows every section;
 * on phones the category tabs sit around the Log button and Home, Chats and
 * the Inbox sit in the top bar.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { to: "/", label: "Home", icon: LayoutDashboard, exact: true, area: "home" },
      { to: "/chats", label: "Chats", icon: MessageCircle, badge: "chats", area: "chats" },
      { to: "/inbox", label: "Inbox", icon: Bell, badge: "inbox", area: "inbox" },
    ],
  },
  {
    label: "Personal",
    category: "growth",
    items: [
      { to: "/learning", label: "Learning", icon: BookOpen, area: "learning" },
      { to: "/library", label: "Library", icon: Library, area: "library" },
      { to: "/people", label: "People", icon: Users, area: "people" },
      { to: "/people", label: "My path", icon: Route, profile: true, area: "profile" },
    ],
  },
  {
    label: "My team",
    category: "team",
    items: [
      {
        to: "/pipeline",
        label: "Pipelines",
        short: "Pipelines",
        icon: Kanban,
        area: "pipeline",
      },
      { to: "/mindmap", label: "Team map", icon: Network, area: "team" },
    ],
  },
  {
    label: "Events",
    category: "events",
    items: [
      { to: "/events", label: "Events", icon: CalendarDays, badge: "events", area: "events" },
      { to: "/wallet", label: "Wallet", icon: Wallet, area: "wallet" },
    ],
  },
  {
    label: "More",
    items: [
      { to: "/reports", label: "Reports", icon: FileBarChart, area: "reports" },
      { to: "/campaigns", label: "Campaigns", icon: Megaphone, area: "campaigns" },
      { to: "/settings", label: "Settings", icon: Settings, area: "settings" },
    ],
  },
];

/** The phone tab for each category. */
export const CATEGORY_TAB: Record<NavCategory, { label: string; icon: LucideIcon }> = {
  growth: { label: "Personal", icon: Sprout },
  team: { label: "Pipelines", icon: Kanban },
  events: { label: "Events", icon: CalendarDays },
};

/** Categories whose pages get the phone section links above the content. */
export const SECTION_LINKS: readonly NavCategory[] = ["growth", "team", "events"];

/**
 * The new apprentice's sidebar (until First sponsor): flat unlocked items
 * (contacts-only People, unified Pipelines, Events, Inbox, Learning, Library, Wallet).
 */
export const STARTER_NAV: NavItem[] = [
  { to: "/", label: "Home", icon: LayoutDashboard, exact: true, area: "home" },
  { to: "/chats", label: "Chats", icon: MessageCircle, badge: "chats", area: "chats" },
  { to: "/inbox", label: "Inbox", icon: Bell, badge: "inbox", area: "inbox" },
  { to: "/people", label: "People", icon: Users, area: "people" },
  { to: "/pipeline", label: "Pipelines", icon: Kanban, area: "pipeline" },
  { to: "/events", label: "Events", icon: CalendarDays, badge: "events", area: "events" },
  { to: "/learning", label: "Learning", icon: BookOpen, area: "learning" },
  { to: "/library", label: "Library", icon: Library, area: "library" },
  { to: "/wallet", label: "Wallet", icon: Wallet, area: "wallet" },
];

/** The app path without the deployment's base path (GitHub Pages serves under /crm/). */
export function appPath(pathname: string, base: string = import.meta.env.BASE_URL): string {
  const b = base.replace(/\/+$/, "");
  return b && pathname.startsWith(`${b}/`) ? pathname.slice(b.length) : pathname;
}

/** True when `pathname` is `base` or below it ("/people" matches "/people/12"). */
export function underPath(pathname: string, base: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return p === base || p.startsWith(`${base}/`);
}

export const inAny = (pathname: string, bases: string[]) =>
  bases.some((b) => underPath(pathname, b));

/** Where the app is: the path and whose profile is yours. */
export interface NavLocation {
  /** The app path (without the deploy base). */
  pathname: string;
  /** The `tab` search param (unused legacy field kept optional for compatibility). */
  tab?: string;
  /** Your person id (your profile is "My path", other profiles are People). */
  me: string;
}

/** Pure: is this item the page you're on? */
export function itemActive(item: NavItem, loc: NavLocation): boolean {
  const mine = underPath(loc.pathname, `/people/${loc.me}`);
  if (item.profile) return mine;
  if (item.to === "/people") return underPath(loc.pathname, "/people") && !mine;
  if (item.exact) return loc.pathname === item.to;
  return underPath(loc.pathname, item.to);
}

/** Pure: the category you're in (none on Home, Chats, the Inbox or More's pages). */
export function activeCategory(
  loc: NavLocation,
  sections: NavSection[] = NAV_SECTIONS,
): NavCategory | null {
  for (const s of sections)
    if (s.category && s.items.some((i) => itemActive(i, loc))) return s.category;
  return null;
}
