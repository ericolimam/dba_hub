import type { ArchitectureFacts, PackageManifest } from "../types";

/**
 * Documento da arquitetura como dados: a página (architecture-view.tsx) e o PDF (export-pdf.ts)
 * desenham a mesma estrutura. Os textos vêm das traduções (docs.architecture) e os factos do código:
 * package.json, modelo do Prisma e módulos de permissões (GET /docs/architecture).
 * Nos textos, `código` marca nomes técnicos (a página mostra-os em letra monoespaçada).
 */
export type Block =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; columns: string[]; rows: string[][]; mono?: number[]; widths?: number[] }
  | { type: "code"; lines: string[] }
  | { type: "flow"; steps: { title: string; detail: string }[] };

export interface DocSection {
  id: string;
  title: string;
  blocks: Block[];
}

export interface ArchitectureDocument {
  title: string;
  subtitle: string;
  sections: DocSection[];
}

/** Tradutor a partir da raiz das mensagens (aceita chaves dinâmicas). */
export interface Translate {
  (key: string, values?: Record<string, string | number>): string;
  has(key: string): boolean;
}

const A = "docs.architecture";

/** "^16.5.1" → "16.5.1" */
export const cleanVersion = (range: string | undefined) => (range ?? "").replace(/^[\^~>=<\s]+/, "") || "—";

/** Tecnologias principais: [camada, pacote (ou nome), chave do texto "para que serve"]. */
const STACK: { layer: "frontend" | "backend" | "quality"; pkg: string; label?: string; purpose: string }[] = [
  { layer: "frontend", pkg: "next", label: "Next.js", purpose: "next" },
  { layer: "frontend", pkg: "react", label: "React", purpose: "react" },
  { layer: "frontend", pkg: "next-auth", label: "Auth.js (next-auth)", purpose: "nextAuth" },
  { layer: "frontend", pkg: "@base-ui/react", label: "Base UI + shadcn/ui", purpose: "baseUi" },
  { layer: "frontend", pkg: "tailwindcss", label: "Tailwind CSS", purpose: "tailwind" },
  { layer: "frontend", pkg: "@tanstack/react-query", label: "TanStack Query", purpose: "reactQuery" },
  { layer: "frontend", pkg: "react-hook-form", label: "React Hook Form", purpose: "reactHookForm" },
  { layer: "frontend", pkg: "next-intl", label: "next-intl", purpose: "nextIntl" },
  { layer: "frontend", pkg: "next-themes", label: "next-themes", purpose: "nextThemes" },
  { layer: "frontend", pkg: "lucide-react", label: "Lucide", purpose: "lucide" },
  { layer: "frontend", pkg: "jspdf", label: "jsPDF", purpose: "jspdf" },
  { layer: "frontend", pkg: "sonner", label: "Sonner", purpose: "sonner" },
  { layer: "frontend", pkg: "date-fns", label: "date-fns", purpose: "dateFns" },
  { layer: "backend", pkg: "fastify", label: "Fastify", purpose: "fastify" },
  { layer: "backend", pkg: "zod", label: "Zod", purpose: "zod" },
  { layer: "backend", pkg: "fastify-type-provider-zod", label: "fastify-type-provider-zod", purpose: "zodProvider" },
  { layer: "backend", pkg: "@prisma/client", label: "Prisma", purpose: "prisma" },
  { layer: "backend", pkg: "@fastify/helmet", label: "@fastify/helmet", purpose: "helmet" },
  { layer: "backend", pkg: "@fastify/rate-limit", label: "@fastify/rate-limit", purpose: "rateLimit" },
  { layer: "backend", pkg: "@fastify/multipart", label: "@fastify/multipart", purpose: "multipart" },
  { layer: "backend", pkg: "tsx", label: "tsx", purpose: "tsx" },
  { layer: "quality", pkg: "typescript", label: "TypeScript", purpose: "typescript" },
  { layer: "quality", pkg: "vitest", label: "Vitest", purpose: "vitest" },
  { layer: "quality", pkg: "@playwright/test", label: "Playwright", purpose: "playwright" },
  { layer: "quality", pkg: "@axe-core/playwright", label: "axe-core", purpose: "axe" },
  { layer: "quality", pkg: "@testing-library/react", label: "Testing Library", purpose: "testingLibrary" },
  { layer: "quality", pkg: "eslint", label: "ESLint", purpose: "eslint" },
  { layer: "quality", pkg: "prettier", label: "Prettier", purpose: "prettier" },
  { layer: "quality", pkg: "concurrently", label: "concurrently", purpose: "concurrently" },
];

/** Árvore do repositório: [caminho, chave do comentário]. */
const TREE: [string, string][] = [
  ["dba_hub/", ""],
  ["├─ src/", "src"],
  ["│  ├─ app/(app)/", "appPages"],
  ["│  ├─ app/api/", "appApi"],
  ["│  ├─ components/", "components"],
  ["│  ├─ lib/", "lib"],
  ["│  └─ i18n/", "i18n"],
  ["├─ messages/", "messages"],
  ["├─ e2e/", "e2e"],
  ["├─ backend/", "backend"],
  ["│  ├─ src/modules/<module>/", "modules"],
  ["│  ├─ src/plugins/", "plugins"],
  ["│  ├─ src/shared/", "shared"],
  ["│  └─ prisma/", "prisma"],
  ["├─ scripts/", "scripts"],
  ["└─ docs/", "docs"],
];

const ENV: [string, string, string][] = [
  [".env.local", "AUTH_SECRET", "authSecret"],
  [".env.local", "AUTH_URL", "authUrl"],
  [".env.local", "INTERNAL_TOKEN_SECRET", "internalTokenSecret"],
  [".env.local", "BACKEND_URL", "backendUrl"],
  [".env.local", "APP_LOCALES", "appLocales"],
  ["backend/.env", "DATABASE_URL", "databaseUrl"],
  ["backend/.env", "HOST / PORT", "hostPort"],
  ["backend/.env", "INTERNAL_TOKEN_SECRET", "internalTokenSecret"],
  ["backend/.env", "LOGIN_RATE_LIMIT_MAX", "loginRateLimit"],
  ["backend/.env", "SEED_ADMIN_PASSWORD", "seedAdminPassword"],
];

const list = (t: Translate, key: string, count: number) =>
  Array.from({ length: count }, (_, index) => t(`${A}.${key}.${index + 1}`));

export function buildArchitectureDocument(
  t: Translate,
  facts: ArchitectureFacts,
  frontend: PackageManifest,
): ArchitectureDocument {
  const frontendVersions = { ...frontend.devDependencies, ...frontend.dependencies };
  const backendVersions = { ...facts.backend.devDependencies, ...facts.backend.dependencies };
  const versionOf = (pkg: string, layer: string) =>
    cleanVersion(layer === "backend" ? (backendVersions[pkg] ?? frontendVersions[pkg]) : (frontendVersions[pkg] ?? backendVersions[pkg]));

  const dependencyRows = (manifest: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }) => [
    ...Object.entries(manifest.dependencies ?? {}).map(([name, version]) => [name, cleanVersion(version), t(`${A}.dependencies.runtime`)]),
    ...Object.entries(manifest.devDependencies ?? {}).map(([name, version]) => [name, cleanVersion(version), t(`${A}.dependencies.dev`)]),
  ];

  const pad = Math.max(...TREE.map(([path]) => path.length)) + 2;

  return {
    title: t(`${A}.title`),
    subtitle: t(`${A}.subtitle`),
    sections: [
      {
        id: "overview",
        title: t(`${A}.overview.title`),
        blocks: [
          { type: "paragraph", text: t(`${A}.overview.p1`) },
          { type: "paragraph", text: t(`${A}.overview.p2`) },
          {
            type: "flow",
            steps: [
              { title: t(`${A}.overview.flow.browser`), detail: t(`${A}.overview.flow.browserDetail`) },
              {
                title: `Next.js ${versionOf("next", "frontend")}`,
                detail: t(`${A}.overview.flow.nextDetail`),
              },
              {
                title: `Fastify ${versionOf("fastify", "backend")}`,
                detail: t(`${A}.overview.flow.apiDetail`),
              },
              { title: "PostgreSQL 16", detail: t(`${A}.overview.flow.databaseDetail`, { prisma: versionOf("@prisma/client", "backend") }) },
            ],
          },
        ],
      },
      {
        id: "stack",
        title: t(`${A}.stack.title`),
        blocks: [
          { type: "paragraph", text: t(`${A}.stack.intro`, { node: facts.backend.node }) },
          {
            type: "table",
            columns: [t(`${A}.stack.layer`), t(`${A}.stack.technology`), t(`${A}.stack.version`), t(`${A}.stack.purpose`)],
            rows: STACK.map((item) => [
              t(`${A}.stack.layers.${item.layer}`),
              item.label ?? item.pkg,
              versionOf(item.pkg, item.layer),
              t(`${A}.stack.purposes.${item.purpose}`),
            ]),
            mono: [2],
            widths: [0.12, 0.22, 0.14, 0.52],
          },
        ],
      },
      {
        id: "structure",
        title: t(`${A}.structure.title`),
        blocks: [
          { type: "paragraph", text: t(`${A}.structure.intro`) },
          {
            type: "code",
            lines: TREE.map(([path, key]) => (key ? `${path.padEnd(pad)}${t(`${A}.structure.tree.${key}`)}` : path)),
          },
        ],
      },
      {
        id: "frontend",
        title: t(`${A}.frontend.title`),
        blocks: [{ type: "list", items: list(t, "frontend.items", 6) }],
      },
      {
        id: "backend",
        title: t(`${A}.backend.title`),
        blocks: [
          { type: "list", items: list(t, "backend.items", 7) },
          { type: "paragraph", text: t(`${A}.backend.routes`, { count: facts.routes }) },
        ],
      },
      {
        id: "security",
        title: t(`${A}.security.title`),
        blocks: [
          { type: "list", items: list(t, "security.items", 6) },
          {
            type: "table",
            columns: [t("permissions.module"), t(`${A}.security.permissions`)],
            rows: facts.modules.map((module) => [
              t.has(`modules.${module.key}`) ? t(`modules.${module.key}`) : module.key,
              module.actions.map((action) => t(`permissions.${action}`)).join(", "),
            ]),
            widths: [0.35, 0.65],
          },
        ],
      },
      {
        id: "data",
        title: t(`${A}.data.title`),
        blocks: [
          { type: "paragraph", text: t(`${A}.data.intro`, { count: facts.models.length }) },
          {
            type: "table",
            columns: [t(`${A}.data.table`), t(`${A}.data.description`), t(`${A}.data.columns`)],
            rows: facts.models.map((model) => [
              model.table,
              t.has(`${A}.data.models.${model.name}`) ? t(`${A}.data.models.${model.name}`) : (model.documentation ?? model.name),
              model.fields
                .filter((field) => field.kind !== "object")
                .map((field) => field.column)
                .join(", "),
            ]),
            mono: [0, 2],
            widths: [0.2, 0.38, 0.42],
          },
          {
            type: "table",
            columns: [t(`${A}.data.enum`), t(`${A}.data.values`)],
            rows: facts.enums.map((item) => [item.name, item.values.join(", ")]),
            mono: [0, 1],
            widths: [0.3, 0.7],
          },
        ],
      },
      {
        id: "interface",
        title: t(`${A}.interface.title`),
        blocks: [{ type: "list", items: list(t, "interface.items", 5) }],
      },
      {
        id: "quality",
        title: t(`${A}.quality.title`),
        blocks: [
          { type: "list", items: list(t, "quality.items", 5) },
          {
            type: "code",
            lines: ["npm run typecheck", "npm run lint", "npm test", "npm run test:e2e"],
          },
        ],
      },
      {
        id: "operations",
        title: t(`${A}.operations.title`),
        blocks: [
          { type: "list", items: list(t, "operations.items", 5) },
          {
            type: "table",
            columns: [t(`${A}.operations.file`), t(`${A}.operations.variable`), t(`${A}.operations.meaning`)],
            rows: ENV.map(([file, name, key]) => [file, name, t(`${A}.operations.env.${key}`)]),
            mono: [0, 1],
            widths: [0.17, 0.28, 0.55],
          },
        ],
      },
      {
        id: "dependencies",
        title: t(`${A}.dependencies.title`),
        blocks: [
          { type: "paragraph", text: t(`${A}.dependencies.frontend`, { name: frontend.name, version: frontend.version }) },
          {
            type: "table",
            columns: [t(`${A}.dependencies.package`), t(`${A}.stack.version`), t(`${A}.dependencies.kind`)],
            rows: dependencyRows(frontend),
            mono: [0, 1],
            widths: [0.5, 0.2, 0.3],
          },
          {
            type: "paragraph",
            text: t(`${A}.dependencies.backend`, { name: facts.backend.name, version: facts.backend.version }),
          },
          {
            type: "table",
            columns: [t(`${A}.dependencies.package`), t(`${A}.stack.version`), t(`${A}.dependencies.kind`)],
            rows: dependencyRows(facts.backend),
            mono: [0, 1],
            widths: [0.5, 0.2, 0.3],
          },
        ],
      },
    ],
  };
}
