import {
  AppWindowIcon,
  BoxesIcon,
  BracesIcon,
  BuildingIcon,
  CpuIcon,
  DatabaseIcon,
  FolderTreeIcon,
  HistoryIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  MonitorCogIcon,
  ServerIcon,
  ShieldCheckIcon,
  UsersIcon,
  WaypointsIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import type { ModuleKey } from "@/lib/session-user";
import type messages from "../../../messages/pt.json";

export type NavKey = keyof (typeof messages)["nav"];

export interface NavLink {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  /** Módulo cujo "ver" é necessário para o item aparecer. */
  module?: ModuleKey;
}

export interface NavGroup {
  key: NavKey;
  icon: LucideIcon;
  /** Página do próprio grupo (ex.: /admin), usada no breadcrumb. */
  href?: string;
  items: NavLink[];
}

export type NavEntry = NavLink | NavGroup;

export const NAV: NavEntry[] = [
  { key: "dashboard", href: "/", icon: LayoutDashboardIcon },
  {
    key: "catalog",
    icon: BoxesIcon,
    items: [
      { key: "databases", href: "/databases", icon: DatabaseIcon, module: "databases" },
      { key: "servers", href: "/servers", icon: ServerIcon, module: "servers" },
      { key: "infrastructure", href: "/infrastructure", icon: WaypointsIcon, module: "infrastructure" },
    ],
  },
  {
    key: "registry",
    icon: FolderTreeIcon,
    items: [
      { key: "environments", href: "/environments", icon: LayersIcon, module: "environments" },
      { key: "operatingSystems", href: "/operating-systems", icon: MonitorCogIcon, module: "operatingSystems" },
      { key: "dbms", href: "/dbms", icon: CpuIcon, module: "dbms" },
      { key: "vendors", href: "/vendors", icon: BuildingIcon, module: "vendors" },
      { key: "services", href: "/services", icon: WrenchIcon, module: "services" },
      { key: "applications", href: "/applications", icon: AppWindowIcon, module: "applications" },
    ],
  },
  {
    key: "admin",
    icon: ShieldCheckIcon,
    href: "/admin",
    items: [
      { key: "users", href: "/admin/users", icon: UsersIcon, module: "users" },
      { key: "profiles", href: "/admin/profiles", icon: ShieldCheckIcon, module: "profiles" },
      { key: "audit", href: "/admin/audit", icon: HistoryIcon, module: "audit" },
    ],
  },
];

export function isGroup(entry: NavEntry): entry is NavGroup {
  return "items" in entry;
}

/** Menu filtrado pelas permissões; grupos sem itens visíveis desaparecem. */
export function visibleNav(permissions: readonly string[]): NavEntry[] {
  const allowed = (link: NavLink) => !link.module || permissions.includes(`${link.module}.view`);
  return NAV.flatMap<NavEntry>((entry) => {
    if (!isGroup(entry)) return allowed(entry) ? [entry] : [];
    const items = entry.items.filter(allowed);
    return items.length ? [{ ...entry, items }] : [];
  });
}

/** Itens do grupo Administração visíveis para o utilizador. */
export function visibleAdminLinks(permissions: readonly string[]): NavLink[] {
  const admin = visibleNav(permissions).find((entry) => entry.key === "admin");
  return admin && isGroup(admin) ? admin.items : [];
}

export function isActive(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Documentação técnica (menu da roda dentada; fora do menu lateral). */
export const DOCS_LINKS: NavLink[] = [
  { key: "architecture", href: "/docs/architecture", icon: LibraryBigIcon },
  { key: "api", href: "/docs/api", icon: BracesIcon },
];

/** Caminho do breadcrumb para o pathname atual. */
export function breadcrumbFor(pathname: string): { key: NavKey; href?: string }[] {
  const doc = DOCS_LINKS.find((link) => isActive(link.href, pathname));
  if (doc) return [{ key: "docs" }, { key: doc.key }];
  for (const entry of NAV) {
    if (!isGroup(entry)) {
      if (isActive(entry.href, pathname)) return [{ key: entry.key }];
      continue;
    }
    const item = entry.items.find((link) => isActive(link.href, pathname));
    if (item) return [{ key: entry.key, href: entry.href }, { key: item.key }];
    if (entry.href && isActive(entry.href, pathname)) return [{ key: entry.key }];
  }
  return [];
}
