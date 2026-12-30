import { cookies } from "next/headers";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CurrentUserProvider } from "@/components/layout/current-user-context";
import { Topbar } from "@/components/layout/topbar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { enabledLocales } from "@/i18n/config";
import { getCurrentUser } from "@/lib/server/current-user";

/** Layout das páginas autenticadas: sidebar + topbar. */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <CurrentUserProvider user={user}>
      <SidebarProvider defaultOpen={sidebarOpen}>
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-muted/40">
          <Topbar locales={enabledLocales()} />
          {children}
        </SidebarInset>
      </SidebarProvider>
    </CurrentUserProvider>
  );
}
