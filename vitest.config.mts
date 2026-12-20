import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    // O backend tem a sua própria configuração e testes
    include: ["src/**/*.test.{ts,tsx}"],
    // Sem cache de módulos em disco: ficava inconsistente e fazia falhar suites (ver backend/vitest.config.ts).
    fsModuleCache: false,
  },
});
