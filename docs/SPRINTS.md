# DBA Hub: plano de sprints

**DBA Hub**: centralização das informações e recursos da equipa DBA. É um catálogo das bases de dados da infraestrutura da empresa.

## 1. Decisões de arquitetura

A arquitetura segue a do documento *Kreato: Arquitetura do Sistema*, com os ajustes abaixo.

| Tema | Decisão |
|---|---|
| Monorepo | Frontend na raiz (Next.js 16 + Auth.js v5 + shadcn/ui + TanStack Query, porta 3000). Backend em `backend/` (Fastify 5 ESM + Prisma 6 + Zod, porta 3333). |
| React | 19. A especificação do Kreato fala em React 18, mas o Next.js 16 exige React 19. |
| Multi-tenancy | **Não existe.** É uma única empresa, por isso não há `tenantId` nem `requireTenantAccess`. |
| Autenticação | O Fastify valida a password com scrypt e o Auth.js emite o JWT no cookie HttpOnly. |
| Pedidos | O browser só chama `/api/proxy/*` no Next.js. O proxy assina um `X-Internal-Token` (HMAC-SHA256, válido 60 s) e o Fastify verifica-o. |
| Módulos do backend | Cada módulo tem `<modulo>.repository.ts` (interface, Prisma e InMemory), `<modulo>.service.ts` e `routes/index.ts`. |
| Paginação | `?limit=50&offset=0&q=&sort=&order=&active=` devolve `{ data, total }`, com `limit` máximo de 200. Implementada com `prisma.$transaction([count, findMany])`. |
| Base de dados | PostgreSQL 16 local (serviço `postgresql-x64-16`), base `dba_hub`. |
| Imagens | Logótipos e fotos ficam **na própria base de dados**, na tabela `images` (`bytea`), referenciada por `logoId`/`photoId`. |
| Campos comuns | `active`, `createdAt`, `createdById` (só de leitura) e `updatedAt`. |
| Exclusão | É lógica (`active = false`). A física só é permitida sem referências; caso contrário devolve `*_IN_USE`. |
| Permissões | Por perfil e módulo: ver, incluir, editar e excluir (`profile_permissions`). O perfil `isSystem` (Administrador) é protegido. |
| Auditoria | `audit_logs` guarda ação, módulo, utilizador (com o nome copiado), entidade e o estado antes/depois em JSON. |
| Ambiente do Banco de Dados | É herdado do servidor; não é guardado no banco de dados. |
| Sublistas do Banco de Dados | Histórico de versões do SGBD (texto), histórico de versões do SO (referência a `operating_systems`), com data, notas e indicação da versão atual; serviços associados (N:N). |
| Fornecedor | É um dropdown no SO (obrigatório) e no SGBD (opcional). |
| Idioma | O código está em inglês. A interface está em PT, EN e ES (next-intl), e os erros da API são traduzidos pelo `code`. |

## 2. Sprints

### Sprint 0: Fundação ✅
- [x] Monorepo: `package.json` na raiz e em `backend/`, com `npm run dev` a arrancar as duas apps (concurrently)
- [x] Backend: Fastify 5 + Zod type provider, helmet, formato único de erros, `GET /health` com verificação da base de dados
- [x] Bibliotecas base: `internal-token` (HMAC), `password` (scrypt), `pagination`, `validation` (cor, IP, uuid), `errors`
- [x] Prisma 6: **modelo de dados completo** e migration `init` na base `dba_hub` local
- [x] Seed idempotente: perfis Administrador e Consulta, utilizador `admin@dbahub.local`, ambientes, fornecedores, SO, SGBD e serviços
- [x] Frontend: Next.js 16 + Tailwind 4 + shadcn/ui (base-nova) + TanStack Query + next-themes, com a paleta DBA Hub (claro e escuro)
- [x] Página provisória com o estado da API e da base de dados
- [x] Qualidade: TypeScript strict, ESLint, Prettier, Vitest (testes unitários, HTTP e de integração com PostgreSQL)

### Sprint 1: Autenticação e layout ✅
- [x] Módulo `auth` no backend: `POST /auth/login` (token de serviço, limite de 10 tentativas por e-mail+IP em 15 min, regista `lastLoginAt`) e `GET /auth/me`
- [x] Plugin de autenticação: X-Internal-Token obrigatório em todas as rotas exceto `/health`, `request.actor` com as permissões e `requirePermission(module, action)`
- [x] Permissões na forma `módulo.ação`. Incluir, editar ou excluir implicam ver. O perfil de sistema tem sempre acesso total; um perfil inativo não tem nenhuma permissão
- [x] Auth.js v5 (Credentials para o Fastify, sessão JWT de 8 h), página de login e `/logout` para sessões expiradas
- [x] Proxy do Next (`src/proxy.ts`) a redirecionar para `/login`, proxy de API `/api/proxy/[...path]` e `backendFetch` para Server Components
- [x] Layout: sidebar recolhível (Catálogo, Cadastros, Administração) filtrada por permissões, breadcrumb, cabeçalho com gradiente, menu do utilizador, engrenagem para `/admin`
- [x] Tema claro/escuro/sistema e i18n PT/EN/ES (next-intl, idioma em cookie), com um teste que garante as mesmas chaves nos 3 idiomas e a tradução de todos os códigos de erro do backend
- [x] Páginas provisórias dos módulos (já verificam a permissão de ver) e dashboard provisório com o estado da API e da base de dados

### Sprint 2: Componentes base e primeiro CRUD ✅
- [x] DataTable genérico: botão "+", pesquisa, filtro, configuração de colunas, vistas em tabela, cartões e painel lateral, "Agrupar por", "Escolher coluna", ordenação, ações (editar e excluir), paginação com itens por página. Colunas comuns: estado, data e utilizador de cadastro
- [x] Formulário em painel (react-hook-form + Zod), campos comuns só de leitura e interruptor de estado. Sem permissão de editar, o formulário abre em modo "Ver" (só leitura)
- [x] Imagens: `POST /images` (multipart para bytea, tipo detetado pelos bytes: png/jpeg/webp/gif, máx. 2 MB) e `GET /images/:id` com cache imutável. A imagem antiga é apagada quando é substituída ou quando o registo é eliminado
- [x] Módulo **Fornecedor** de ponta a ponta, que serve de modelo para os restantes (nome único, não elimina se estiver em uso por SO ou SGBD)
- [x] Antecipado da Sprint 3: serviço de auditoria (CREATE, UPDATE só com os campos alterados, DELETE, LOGIN), já usado pelos fornecedores e pelo login

### Sprint 3: Segurança e auditoria
- [ ] **Perfis de acesso** com matriz módulo × ver/incluir/editar/excluir
- [ ] **Utilizadores**: foto, perfil, e-mail, telefone, password e alteração da própria password
- [ ] Guards no frontend: menu e botões conforme as permissões
- [ ] **Auditoria**: serviço chamado por todos os services e ecrã de consulta com filtros (módulo, utilizador, ação, período) e diferenças antes/depois

### Sprint 4: Cadastros base
- [ ] **Ambiente** (com seletor de cor)
- [ ] **Sistema Operacional** (logótipo, fornecedor, versão)
- [ ] **SGBD** (logótipo, fornecedor)
- [ ] **Serviços**

### Sprint 5: Infraestrutura
- [ ] **Servidor**: ambiente, SO, IP, CPU, cores por soquete, Cloud/OnPrem
- [ ] **Banco de Dados**: servidor, SGBD, descrição, e as sublistas de histórico de versões do SGBD, histórico de versões do SO e serviços associados

### Sprint 6: Dashboard e entrega
- [ ] Dashboard: totais por ambiente, SGBD e SO, e versões em uso
- [ ] Testes E2E (Playwright), revisão das traduções e acessibilidade
- [ ] Build de produção, guia de instalação e backup
