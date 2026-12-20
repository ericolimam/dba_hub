# DBA Hub

Centralização das informações e recursos da equipa DBA: um catálogo de ambientes, servidores, sistemas operacionais, SGBDs e bancos de dados.

O plano de sprints e as decisões de arquitetura estão em [docs/SPRINTS.md](docs/SPRINTS.md).

## Estrutura

| App | Pasta | Tecnologias | Porta |
|---|---|---|---|
| Frontend | `/` | Next.js 16, React 19, Auth.js v5, shadcn/ui, TanStack Query, next-intl | 3000 |
| Backend | `backend/` | Fastify 5 (ESM), Prisma 6, PostgreSQL 16, Zod | 3333 |

## Requisitos

- Node.js 22 ou superior
- PostgreSQL 16 (o serviço local `postgresql-x64-16`)

## Configuração

1. Copiar `backend/.env.example` para `backend/.env` e preencher:
   - `DATABASE_URL`
   - `INTERNAL_TOKEN_SECRET`
   - `SEED_ADMIN_PASSWORD`
2. Copiar `.env.example` para `.env.local` e preencher:
   - `AUTH_SECRET`
   - `INTERNAL_TOKEN_SECRET`, com o **mesmo valor** que em `backend/.env`
3. Instalar as dependências e preparar a base de dados:

   ```bash
   npm run setup
   npm --prefix backend run db:migrate   # cria a base dba_hub, aplica as migrations e corre o seed
   ```

## Desenvolvimento

```bash
npm run dev          # arranca o frontend (3000) e o backend (3333)
npm run typecheck    # TypeScript nas duas apps
npm run lint
npm test             # Vitest nas duas apps (os testes de integração usam a base dba_hub)
npm run test:e2e     # Playwright (Edge): fluxos, acessibilidade e traduções
```

## Produção e cópias de segurança

A instalação em produção, o serviço do Windows, as cópias de segurança (`scripts/backup.ps1`) e o restauro (`scripts/restore.ps1`) estão descritos em [docs/INSTALL.md](docs/INSTALL.md).

Utilizador criado pelo seed: `admin@dbahub.local`, com a password definida em `SEED_ADMIN_PASSWORD`.
