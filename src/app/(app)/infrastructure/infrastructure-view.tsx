"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileDownIcon, LoaderCircleIcon, WaypointsIcon } from "lucide-react";
import { SearchSelect } from "@/components/forms/search-select";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useOptions } from "@/hooks/use-options";
import { api, buildQuery } from "@/lib/api-client";
import { InfrastructureDiagram } from "./infrastructure-diagram";
import type { InfrastructureMap } from "./types";

/** Escolha do serviço (guardada no URL: ?service=<id>) e diagrama dos servidores onde está instalado. */
export function InfrastructureView() {
  const t = useTranslations("pages.infrastructure");
  const tNav = useTranslations("nav");
  const tDatabases = useTranslations("pages.databases");
  const format = useFormatter();
  const errorMessage = useErrorMessage();
  const user = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const serviceId = searchParams.get("service") ?? "";
  const [exporting, setExporting] = useState(false);

  const services = useOptions("/services");
  // Serviços ativos, mais o escolhido se entretanto tiver sido inativado
  const options = services.data?.filter((service) => service.active || service.id === serviceId);

  const query = useQuery({
    queryKey: ["/infrastructure", serviceId],
    queryFn: () => api.get<InfrastructureMap>(`/infrastructure${buildQuery({ serviceId })}`),
    enabled: Boolean(serviceId),
  });
  const map = query.data;

  function selectService(id: string) {
    const params = new URLSearchParams(searchParams);
    if (id) params.set("service", id);
    else params.delete("service");
    const search = params.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  async function exportPdf() {
    if (!map) return;
    setExporting(true);
    try {
      const { exportInfrastructurePdf } = await import("./export-pdf");
      const { totals } = map;
      await exportInfrastructurePdf(map, {
        module: tNav("infrastructure"),
        summary: t("summary", {
          environments: totals.environments,
          servers: totals.servers,
          databases: totals.databases,
          hosted: totals.hostedDatabases,
        }),
        generated: t("pdf.generated", {
          date: format.dateTime(new Date(), { dateStyle: "long", timeStyle: "short" }),
          user: user.name,
        }),
        os: t("os"),
        dbms: t("dbms"),
        backup: tDatabases("backup"),
        hosted: (count) => t("hostedCount", { count }),
        serversCount: (count) => t("serversCount", { count }),
        empty: t("empty"),
        continued: t("pdf.continued"),
        page: (page, pages) => t("pdf.page", { page, pages }),
        more: (count) => t("pdf.more", { count }),
      });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3 shadow-xs">
        <div className="flex w-full max-w-sm flex-col gap-1.5">
          <Label htmlFor="infrastructure-service">{t("service")}</Label>
          <SearchSelect
            id="infrastructure-service"
            value={serviceId}
            onChange={selectService}
            options={options}
            placeholder={t("servicePlaceholder")}
            emptyText={t("noServices")}
            clearLabel={t("clear")}
            openLabel={t("openList")}
          />
        </div>
        <Button
          variant="outline"
          className="ml-auto"
          onClick={exportPdf}
          disabled={!map || map.totals.servers === 0 || exporting}
        >
          {exporting ? <LoaderCircleIcon className="animate-spin" /> : <FileDownIcon />}
          {exporting ? t("exporting") : t("exportPdf")}
        </Button>
      </div>

      <div className="rounded-lg border bg-card p-4 shadow-xs md:p-6">
        {!serviceId ? (
          <Placeholder>{t("chooseService")}</Placeholder>
        ) : query.isPending ? (
          <div className="flex flex-col gap-4" aria-busy>
            <Skeleton className="h-14 w-72" />
            <div className="flex gap-6">
              {[0, 1].map((index) => (
                <div key={index} className="flex flex-1 flex-col gap-3">
                  <Skeleton className="h-7 w-40" />
                  <Skeleton className="h-36 w-full" />
                  <Skeleton className="h-36 w-full" />
                </div>
              ))}
            </div>
          </div>
        ) : query.isError ? (
          <Placeholder tone="error">{errorMessage(query.error)}</Placeholder>
        ) : map && map.totals.servers === 0 ? (
          <Placeholder>{t("empty")}</Placeholder>
        ) : map ? (
          <InfrastructureDiagram map={map} />
        ) : null}
      </div>
    </div>
  );
}

function Placeholder({ children, tone }: { children: React.ReactNode; tone?: "error" }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <WaypointsIcon className="size-8 text-muted-foreground/60" aria-hidden />
      <p className={tone === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{children}</p>
    </div>
  );
}
