import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: { NODE_ENV: "test" },
    setupFiles: ["dotenv/config"],
    include: ["src/**/*.test.ts"],
    // A cache de módulos em disco (node_modules/.vitest-cache) ficava inconsistente e fazia falhar
    // todas as suites ("Cannot read properties of undefined (reading 'config')"). Os testes são rápidos sem ela.
    fsModuleCache: false,
  },
});
