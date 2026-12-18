import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

export default async function LoginPage(props: PageProps<"/login">) {
  const searchParams = await props.searchParams;
  const callbackUrl = typeof searchParams.callbackUrl === "string" ? searchParams.callbackUrl : "/";
  const expired = searchParams.expired === "1";
  const t = await getTranslations();

  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden bg-background">
      {/* Fundo: faixa em gradiente da marca com uma grelha subtil */}
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[45svh]" style={{ background: "var(--page-header-gradient)" }} />
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[45svh] opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          maskImage: "linear-gradient(to bottom, black, transparent)",
        }}
      />
      <header className="flex justify-end gap-1 p-3 text-white [&_button]:text-white [&_button:hover]:bg-white/15">
        <LanguageSwitcher />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex flex-col items-center gap-2 text-center text-white">
            <BrandLogo className="text-2xl [&>span:first-child]:size-12 [&_svg]:size-6" />
            <p className="text-sm text-white/85">{t("app.tagline")}</p>
          </div>
          <div className="rounded-xl border-t-4 border-t-brand bg-card p-6 shadow-2xl ring-1 shadow-black/25 ring-black/5 dark:shadow-black/70">
            <h1 className="text-lg font-semibold">{t("login.title")}</h1>
            <p className="mb-5 text-sm text-muted-foreground">{t("login.subtitle")}</p>
            <LoginForm callbackUrl={callbackUrl} expired={expired} />
          </div>
        </div>
      </main>
    </div>
  );
}
