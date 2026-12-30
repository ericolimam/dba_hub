import { describe, expect, it } from "vitest";
import { enabledLocales, resolveLocale } from "./config";

describe("idiomas ativos (APP_LOCALES)", () => {
  it("sem a variável, só inglês", () => {
    expect(enabledLocales(undefined)).toEqual(["en"]);
    expect(enabledLocales("")).toEqual(["en"]);
  });

  it("lê a lista pela ordem indicada, sem repetidos nem idiomas desconhecidos", () => {
    expect(enabledLocales("pt,en,es")).toEqual(["pt", "en", "es"]);
    expect(enabledLocales(" ES , en, xx, es ")).toEqual(["es", "en"]);
    expect(enabledLocales("xx")).toEqual(["en"]);
  });

  it("o cookie só conta se o idioma estiver ativo; senão usa o primeiro", () => {
    expect(resolveLocale("pt", ["en"])).toBe("en");
    expect(resolveLocale(undefined, ["en"])).toBe("en");
    expect(resolveLocale("es", ["pt", "en", "es"])).toBe("es");
    expect(resolveLocale("fr", ["pt", "en", "es"])).toBe("pt");
  });
});
