import type messages from "../../messages/pt.json";
import type { Locale } from "@/i18n/config";

// Chaves de tradução tipadas a partir do pt.json (o en/es são verificados por teste).
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
