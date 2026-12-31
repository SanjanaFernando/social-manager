export type NavItem = { href: string; label: string; icon: "overview" | "compose" | "history" | "accounts" | "settings" };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Publishing",
    items: [
      { href: "/", label: "Overview", icon: "overview" },
      { href: "/compose", label: "New post", icon: "compose" },
      { href: "/history", label: "Post history", icon: "history" },
    ],
  },
  {
    label: "Workspace",
    items: [{ href: "/accounts", label: "Accounts", icon: "accounts" }],
  },
];

export const SETTINGS_ITEM: NavItem = { href: "/settings", label: "Settings", icon: "settings" };

export const ALL_NAV = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];

export function isActive(href: string, path: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

export function currentNav(path: string) {
  return ALL_NAV.find((n) => isActive(n.href, path));
}
