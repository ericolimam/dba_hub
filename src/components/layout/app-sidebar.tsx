"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRightIcon } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { isActive, isGroup, visibleNav, type NavGroup as NavGroupEntry } from "./nav-config";
import { useCurrentUser } from "./current-user-context";
import { UserMenu } from "./user-menu";

export function AppSidebar() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const user = useCurrentUser();
  const nav = visibleNav(user.permissions);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />}>
              <BrandLogo />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {nav.map((entry) =>
              isGroup(entry) ? (
                <NavGroup key={entry.key} group={entry} pathname={pathname} />
              ) : (
                <SidebarMenuItem key={entry.key}>
                  <SidebarMenuButton
                    isActive={isActive(entry.href, pathname)}
                    tooltip={t(entry.key)}
                    render={<Link href={entry.href} />}
                  >
                    <entry.icon />
                    <span>{t(entry.key)}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ),
            )}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/**
 * Grupo do menu com estado controlado: começa aberto e abre sozinho quando se navega para
 * uma das suas páginas, mas o utilizador pode abri-lo e fechá-lo à vontade.
 */
function NavGroup({ group, pathname }: { group: NavGroupEntry; pathname: string }) {
  const t = useTranslations("nav");
  const containsActive = group.items.some((item) => isActive(item.href, pathname));
  const [open, setOpen] = useState(true);
  const [wasActive, setWasActive] = useState(containsActive);
  if (containsActive !== wasActive) {
    setWasActive(containsActive);
    if (containsActive) setOpen(true);
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="group/collapsible" render={<SidebarMenuItem />}>
      <CollapsibleTrigger render={<SidebarMenuButton tooltip={t(group.key)} />}>
        <group.icon />
        <span>{t(group.key)}</span>
        <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-[open]/collapsible:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {group.items.map((item) => (
            <SidebarMenuSubItem key={item.key}>
              <SidebarMenuSubButton isActive={isActive(item.href, pathname)} render={<Link href={item.href} />}>
                <span>{t(item.key)}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}
