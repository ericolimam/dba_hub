import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DatabaseIcon, ServerIcon } from "lucide-react";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getBackendHealth } from "@/lib/server/backend-health";
import { getCurrentUser } from "@/lib/server/current-user";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("dashboard") };
}

// Dashboard provisório: os indicadores do catálogo chegam na Sprint 6.
export default async function DashboardPage() {
  const [t, user, health] = await Promise.all([getTranslations(), getCurrentUser(), getBackendHealth()]);
  const apiOk = health.reachable && health.status === "ok";
  const dbOk = health.database === "up";

  return (
    <>
      <PageHeader title={t("nav.dashboard")} subtitle={t("pages.dashboard.subtitle")} />
      <PageBody>
        <p className="text-lg font-medium">{t("pages.dashboard.welcome", { name: user.name })}</p>
        <h2 className="text-sm font-semibold text-muted-foreground">{t("pages.dashboard.systemStatus")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ServerIcon className="size-4" /> {t("pages.dashboard.api")}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-2">
              <StatusBadge ok={apiOk} label={t(apiOk ? "pages.dashboard.online" : "pages.dashboard.offline")} />
              {health.version && <span className="text-sm text-muted-foreground">v{health.version}</span>}
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DatabaseIcon className="size-4" /> {t("pages.dashboard.database")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <StatusBadge ok={dbOk} label={t(dbOk ? "pages.dashboard.up" : "pages.dashboard.down")} />
            </CardContent>
          </Card>
        </div>
      </PageBody>
    </>
  );
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge variant={ok ? "default" : "destructive"} className={ok ? "bg-success text-white" : undefined}>
      {label}
    </Badge>
  );
}
