"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** id do <form> dentro de children, ligado ao botão Guardar do rodapé. */
  formId: string;
  pending?: boolean;
  /** "wide" para formulários com muitos campos (ex.: utilizadores). */
  size?: "default" | "wide";
  /** Esconde o botão Guardar (ex.: num separador que grava cada linha). */
  hideSave?: boolean;
  /** Impede gravar (ex.: consulta sem permissão de edição). */
  readOnly?: boolean;
  children: React.ReactNode;
}

/** Painel lateral padrão para criar/editar registos dos cadastros. */
export function EntitySheet({
  open,
  onOpenChange,
  title,
  description,
  formId,
  pending,
  size = "default",
  hideSave = false,
  readOnly = false,
  children,
}: Props) {
  const t = useTranslations("common");
  return (
    <Sheet open={open} onOpenChange={(value) => onOpenChange(value)}>
      {/* Mesma variante do SheetContent, para o tailwind-merge substituir a largura base. */}
      <SheetContent
        className={cn(
          "flex w-full flex-col gap-0",
          size === "wide" ? "data-[side=right]:sm:max-w-2xl" : "data-[side=right]:sm:max-w-md",
        )}
      >
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        <SheetFooter className="flex-row justify-end border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {hideSave || readOnly ? t("close") : t("cancel")}
          </Button>
          {!hideSave && !readOnly && (
            <Button type="submit" form={formId} disabled={pending}>
              {t("save")}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
