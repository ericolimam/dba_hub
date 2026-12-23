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
import type { InfrastructureKind, InfrastructureMap } from "./types";

/**
 * Escolha de um serviço ou de uma aplicação (guardada no URL: ?service=<id> ou ?application=<id>; escolher
 * um limpa o outro) e diagrama dos servidores onde estão. Na aplicação, só as bases associadas a ela.
 */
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
  const applicationId = searchParams.get("application") ?? "";
  // Só um dos dois: com uma aplicação escolhida, o serviço é ignorado
  const serviceId = applicationId ? "" : (searchParams.get("service") ?? "");
  const kind: InfrastructureKind = applicationId ? "application" : "service";
  const [exporting, setExporting] = useState(false);

  const services = useOptions("/services");
  const applications = useOptions("/applications");
  // Ativos, mais o escolhido se entretanto tiver sido inativado
  const serviceOptions = services.data?.filter((service) => service.active || service.id === serviceId);
  const applicationOptions = applications.data?.filter(
    (application) => application.active || application.id === applicationId,
  );

  const query = useQuery({
    queryKey: ["/infrastructure", kind, serviceId || applicationId],
    queryFn: () => api.get<InfrastructureMap>(`/infrastructure${buildQuery({ serviceId, applicationId })}`),
    enabled: Boolean(serviceId || applicationId),
  });
  const map = query.data;

  function select(param: "service" | "application", id: string) {
    const params = new URLSearchParams(searchParams);
    params.delete("service");
    params.delete("application");
    if (id) params.set(param, id);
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
        kind: map.kind === "application" ? t("application") : t("service"),
        summary: t("summary", {
          environments: totals.environments,
          servers: totals.servers,
          databases: totals.databases,
          hosted: totals.hostedDatabases,
          kind: map.kind,
        }),
        generated: t("pdf.generated", {
          date: format.dateTime(new Date(), { dateStyle: "long", timeStyle: "short" }),
          user: user.name,
        }),
        os: t("os"),
        dbms: t("dbms"),
        backup: tDatabases("backup"),
        hosted: (count) => t("hostedCount", { count, kind: map.kind }),
        serversCount: (count) => t("serversCount", { count }),
        empty: t("empty", { kind: map.kind }),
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
        <div className="flex w-full max-w-xs flex-col gap-1.5">
          <Label htmlFor="infrastructure-service">{t("service")}</Label>
          <SearchSelect
            id="infrastructure-service"
            value={serviceId}
            onChange={(id) => select("service", id)}
            options={serviceOptions}
            placeholder={t("servicePlaceholder")}
            emptyText={t("noServices")}
            clearLabel={t("clear")}
            openLabel={t("openList")}
          />
        </div>
        <div className="flex w-full max-w-xs flex-col gap-1.5">
          <Label htmlFor="infrastructure-application">{t("application")}</Label>
          <SearchSelect
            id="infrastructure-application"
            value={applicationId}
            onChange={(id) => select("application", id)}
            options={applicationOptions}
            placeholder={t("applicationPlaceholder")}
            emptyText={t("noApplications")}
            clearLabel={t("clearApplication")}
            openLabel={t("openApplications")}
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
        {!serviceId && !applicationId ? (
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
          <Placeholder>{t("empty", { kind: map.kind })}</Placeholder>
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
