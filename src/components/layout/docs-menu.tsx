"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SettingsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOCS_LINKS } from "./nav-config";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Roda dentada da barra superior: documentação técnica (arquitetura e API), para todos os utilizadores. */
export function DocsMenu() {
  const t = useTranslations();
  const router = useRouter();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("topbar.settings")} />}>
        <SettingsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("nav.docs")}</DropdownMenuLabel>
          {DOCS_LINKS.map((link) => (
            <DropdownMenuItem key={link.key} onClick={() => router.push(link.href)}>
              <link.icon />
              {t(`nav.${link.key}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
