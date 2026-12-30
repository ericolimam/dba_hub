import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { TransitLine } from "@/components/brand/transit-line";
import { LisbonBridge, TransitMap } from "@/components/brand/transit-map";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { enabledLocales } from "@/i18n/config";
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
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* Painel temático TML: rede de transportes, emblema DBA e a ponte sobre o Tejo */}
      <aside className="relative isolate hidden flex-col overflow-hidden bg-[var(--tml-black)] text-white lg:flex">
        <TransitMap className="absolute inset-0 -z-10 size-full" />
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{
            // Escurece o centro para o mapa não passar por baixo do emblema e do texto
            background:
              "radial-gradient(circle at 50% 40%, rgb(255 221 0 / 0.14), transparent 40%), radial-gradient(ellipse 48% 52% at 50% 48%, rgb(20 20 20 / 0.97) 55%, transparent 100%)",
          }}
        />
        <LisbonBridge className="absolute inset-x-0 bottom-0 -z-10 h-36 w-full" />

        <div className="flex flex-1 flex-col items-center justify-center gap-8 p-10">
          <Image
            src="/brand/dba-emblem.webp"
            alt={t("login.emblemAlt")}
            width={800}
            height={800}
            priority
            className="size-[min(26rem,52svh)] rounded-full shadow-[0_0_90px_-12px_rgb(255_221_0/0.55)]"
          />
          <div className="space-y-3 text-center">
            <p className="flex items-center justify-center gap-2 font-heading text-4xl font-semibold tracking-tight">
              DBA
              <span className="rounded-full bg-brand px-3 text-brand-foreground">Hub</span>
            </p>
            <p className="max-w-sm text-sm text-white/70">{t("app.tagline")}</p>
          </div>
        </div>
        <p className="relative p-6 text-xs text-white/50">{t("login.footer")}</p>
      </aside>

      {/* Painel do formulário */}
      <main className="relative flex flex-col bg-background">
        <header className="flex justify-end gap-1 p-3">
          <LanguageSwitcher locales={enabledLocales()} />
          <ThemeToggle />
        </header>
        <div className="flex flex-1 items-center justify-center px-6 pb-12">
          <div className="w-full max-w-sm space-y-8">
            <div className="flex flex-col items-center gap-6">
              {/* Emblema só em ecrãs pequenos, onde o painel temático não aparece */}
              <Image
                src="/brand/dba-emblem.webp"
                alt=""
                width={800}
                height={800}
                className="size-28 rounded-full shadow-lg lg:hidden"
              />
              <Image
                src="/brand/tml-logo.webp"
                alt={t("login.tmlAlt")}
                width={1200}
                height={341}
                priority
                className="h-auto w-64 dark:hidden"
              />
              <Image
                src="/brand/tml-logo-white.webp"
                alt={t("login.tmlAlt")}
                width={1200}
                height={341}
                priority
                className="hidden h-auto w-64 dark:block"
              />
            </div>

            <div className="space-y-5">
              <div className="space-y-2">
                <TransitLine className="w-16" />
                <h1 className="font-heading text-2xl font-semibold tracking-tight">{t("login.title")}</h1>
                <p className="text-sm text-muted-foreground">{t("login.subtitle")}</p>
              </div>
              <LoginForm callbackUrl={callbackUrl} expired={expired} />
            </div>
          </div>
        </div>
        <p className="p-6 text-center text-xs text-muted-foreground lg:hidden">{t("login.footer")}</p>
      </main>
    </div>
  );
}
