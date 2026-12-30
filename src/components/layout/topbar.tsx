"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Locale } from "@/i18n/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { DocsMenu } from "./docs-menu";
import { breadcrumbFor } from "./nav-config";
import { NotificationsBell } from "./notifications-bell";

export function Topbar({ locales }: { locales: readonly Locale[] }) {
  const t = useTranslations();
  const pathname = usePathname();
  const crumbs = breadcrumbFor(pathname);

  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur">
      <SidebarTrigger aria-label={t("topbar.toggleSidebar")} />
      <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />
      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="flex-nowrap">
          {crumbs.map((crumb, index) => (
            <Fragment key={crumb.key}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem className="truncate">
                {index === crumbs.length - 1 ? (
                  <BreadcrumbPage>{t(`nav.${crumb.key}`)}</BreadcrumbPage>
                ) : crumb.href ? (
                  <BreadcrumbLink render={<Link href={crumb.href} />}>{t(`nav.${crumb.key}`)}</BreadcrumbLink>
                ) : (
                  <span>{t(`nav.${crumb.key}`)}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex items-center gap-0.5">
        <NotificationsBell />
        <LanguageSwitcher locales={locales} />
        <ThemeToggle />
        <DocsMenu />
      </div>
    </header>
  );
}
