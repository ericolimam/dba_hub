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

### Sprint 3: Segurança e auditoria ✅
- [x] **Perfis de acesso** com matriz módulo × ver/incluir/editar/excluir ("todas" por linha e por coluna; incluir/editar/excluir marcam ver). O perfil de sistema (Administrador) tem sempre acesso total: só o nome e a descrição mudam. Ninguém retira ao próprio perfil a edição de perfis. Um perfil com utilizadores não é eliminado
- [x] **Utilizadores**: foto, perfil, e-mail, telefone, password (definida pelo administrador) e filtro por perfil. O próprio utilizador não se inativa, não muda de perfil nem se elimina; fica sempre pelo menos um Administrador ativo; um utilizador com atividade só é inativado
- [x] **O meu perfil** (`/profile`, menu do utilizador): nome, telefone, fotografia e alteração da própria password (pede a atual)
- [x] Guards no frontend: menu e botões conforme as permissões; `GET /profiles/options` para o select de perfis (basta `users.view`)
- [x] **Auditoria**: ecrã de consulta com filtros (período, módulo, ação, utilizador), pesquisa e detalhe com as diferenças antes/depois campo a campo; as permissões de um perfil aparecem por módulo e as passwords só como "alterada"

### Sprint 4: Cadastros base ✅
- [x] **Ambiente** (seletor de cor com amostras sugeridas, seletor nativo e código #rrggbb; pré-visualização da etiqueta colorida usada nas listas). Não elimina ambientes com servidores
- [x] **Sistema Operacional** (logótipo, fornecedor obrigatório, versão; nome + versão únicos). Filtro e ordenação pelo fornecedor. Não elimina SO usados por servidores ou históricos de bancos de dados
- [x] **SGBD** (logótipo, fornecedor opcional com a opção "(nenhum)"). Não elimina SGBD com bancos de dados
- [x] **Serviços**. Não elimina serviços associados a bancos de dados
- [x] Endpoints `GET /<recurso>/options` para os selects (fornecedores, ambientes, SO, SGBD, serviços), acessíveis também a quem só vê os módulos que os usam (ex.: `servers.view` vê ambientes e SO). Um fornecedor inativo não pode ser escolhido de novo, mas os registos antigos continuam editáveis

### Sprint 5: Infraestrutura ✅
- [x] **Servidor**: nome único, IP (IPv4/IPv6), ambiente, SO, CPUs, cores por soquete (total calculado), Cloud/On-premises e número de bancos de dados. Filtros por ambiente, SO e tipo; pesquisa também pelo IP. Não elimina servidores com bancos de dados
- [x] **Banco de Dados**: nome único por servidor, servidor, SGBD e descrição; o ambiente é herdado do servidor (filtro e ordenação incluídos). A lista mostra a versão atual do SGBD, o SO atual e os serviços. Filtros por ambiente, servidor, SGBD e serviço
- [x] Sublistas no painel do banco de dados (separadores), gravadas linha a linha com `databases.edit`:
  - histórico de versões do SGBD e do SO (data de aplicação, notas, versão atual). A primeira é sempre a atual; marcar outra desmarca a anterior (transação); ao eliminar a atual, a mais recente das restantes passa a atual
  - serviços associados (com notas, sem duplicados)
- [x] Separador **Bases de dados**: lista das bases de dados existentes em cada banco de dados (instância) do servidor, com nome (único na instância, sem distinguir maiúsculas) e notas. O editor fica aberto para adicionar várias seguidas; a lista principal mostra quantas há e a pesquisa encontra o banco de dados pelo nome de uma delas (tabela `hosted_databases`, migration `hosted_databases`)
- [x] Depois de criar um banco de dados, o painel reabre no separador Bases de dados
- [x] Ambientes, SO, SGBD, serviços e servidores inativos não podem ser escolhidos de novo (`*_INACTIVE`), mas os registos antigos continuam editáveis
- [x] Auditoria das sublistas no módulo Bancos de dados, com o nome do banco de dados no rótulo

### Sprint 6: Dashboard e entrega ✅
- [x] Dashboard: totais por ambiente, SGBD e SO, e versões em uso
  - `GET /dashboard` (databases.view ou servers.view): cada bloco só aparece com a permissão do módulo; conta apenas registos ativos
  - Indicadores (bancos, bases hospedadas, servidores, cores) e gráficos de barras horizontais acessíveis (tabela, tooltip com teclado, as categorias menores agrupadas em "Outros" quando há demasiadas linhas)
- [x] Testes E2E (Playwright), revisão das traduções e acessibilidade
  - `npm run test:e2e` (Edge instalado): login/logout, fluxo completo do catálogo, axe WCAG 2.1 AA em 12 páginas nos temas claro e escuro, PT/EN/ES sem chaves por traduzir
  - Correções: contraste do estado do sistema; ES usa "Entorno" em vez de "Ambiente"
  - `LOGIN_RATE_LIMIT_MAX` configurável (10 por omissão)
- [x] Build de produção, guia de instalação e backup
  - `npm run build` e `npm start` verificados (E2E completo contra a build de produção)
  - Guia em [INSTALL.md](INSTALL.md); `scripts/backup.ps1` (pg_dump com retenção) e `scripts/restore.ps1`, testados com restauro para uma base temporária

### Melhorias depois da Sprint 6
- [x] Lista de servidores: ícone da infraestrutura com cor própria (Cloud azul, On-premises violeta)
- [x] Todas as listas: largura das colunas ajustável (arrastar ou setas do teclado), com "Repor larguras das colunas"
- [x] Todas as listas: as colunas escolhidas e as larguras ficam guardadas **por utilizador** no backend e voltam a aparecer sempre que entra, em qualquer computador
  - Tabela `user_preferences` (migration `user_preferences`): utilizador + chave (`table:<recurso>`) + valor JSON; apagada com o utilizador
  - `GET /preferences` e `PUT /preferences` (`{ key, value }`, `null` apaga): só as do próprio utilizador, sem permissão de módulo nem auditoria (são preferências da interface); até 200 por utilizador (`PREFERENCE_LIMIT_REACHED`)
  - O frontend pede-as uma vez por sessão e grava com um pequeno atraso; as larguras que estavam no browser passam para o utilizador na primeira visita
- [x] Módulo **Infraestrutura** (menu Catálogo):
  - Serviço escolhido numa lista pesquisável (guardado no URL, `?service=`); diagrama com os servidores onde o serviço tem bancos de dados ativos, agrupados por ambiente (uma linha por ambiente, na sua cor)
  - Cada servidor mostra nome, IP, tipo de infraestrutura, SO e SGBD instalados (versão atual e banco de dados); ao passar o rato ou focar, um pop-up lista as bases hospedadas
  - Exportação para PDF (A4 horizontal, vetorial, gerado no browser com jsPDF; inclui as bases hospedadas de cada servidor)
  - `GET /infrastructure?serviceId=` com `infrastructure.view`, sem auditoria (só consulta). Módulo só de consulta (`VIEW_ONLY_MODULES`): na matriz de perfis só tem "Ver" e não aparece no filtro da auditoria. `infrastructure.view` também dá acesso a `GET /services/options`
- [x] Dashboard: "Bancos de dados por ambiente" em gráfico de pizza, com a cor de cada ambiente; a legenda (nome, número e percentagem) serve também de tabela acessível e destaca a fatia ao passar o rato ou com o teclado
- [x] PDF da infraestrutura: ambientes pequenos partilham a mesma linha (até 3 servidores lado a lado); ambientes maiores ocupam a largura toda, 3 servidores por fila
- [x] Bancos de dados: caixa **Backup** no separador Dados (campo `isBackup`, falso por omissão, auditado), coluna ordenável e filtro "Backup" na lista (`?backup=true|false`)
- [x] Bancos de dados: caixa **Réplica** ao lado de Backup no separador Dados (campo `isReplica`, falso por omissão, independente do Backup, auditado), coluna ordenável e filtro "Réplica" na lista (`?replica=true|false`)
- [x] Bancos de dados: separador **Notas** em linha do tempo vertical (`/databases/:id/notes`, tabela `database_notes`):
  - Quem tem `databases.view` lê e adiciona notas; editar ou eliminar só o dono da nota ou um utilizador com o perfil de sistema Administrador (`NOTE_NOT_OWNER`). Tudo auditado
  - **Sino** na barra superior (antes do idioma) com as notas novas de qualquer banco de dados, incluindo as do próprio. `GET /notifications` devolve as criadas depois de `users.notes_seen_at`; ao abrir o sino, `POST /notifications/seen` limpa-as só para esse utilizador. Atualiza a cada 30 segundos
- [x] Módulo **Aplicações** (menu Cadastros, `/applications`, tabela `applications`): nome único (`APPLICATION_NAME_TAKEN`), descrição opcional e estado. Permissões ver, incluir, editar e excluir (módulo `applications` na matriz de perfis) e auditoria de todas as escritas. Eliminar não tem restrições (ainda nada depende das aplicações)
- [x] Bases de dados de cada banco de dados (separador "Bases de dados"): campo **Aplicações** com escolha múltipla e pesquisa (tabela `hosted_database_applications`, muitos para muitos). Só aplicações ativas (as já associadas mantêm-se se forem inativadas; `APPLICATION_INACTIVE`); `applicationIds` substitui a lista; a alteração fica na auditoria do banco de dados. Uma aplicação associada não pode ser eliminada (`APPLICATION_IN_USE`). `GET /applications/options` também com `databases.view` ou `infrastructure.view`
- [x] Infraestrutura: campo **Aplicação** ao lado de Serviço, com o mesmo funcionamento (lista pesquisável, URL `?application=`, PDF). Escolher um limpa o outro. `GET /infrastructure?applicationId=` (ou `serviceId=`, só um dos dois) devolve `kind` e `subject`; com a aplicação, só os bancos de dados ativos com bases associadas a ela e, em cada servidor, os nomes dessas bases (no cartão, no pop-up e no PDF)
- [x] Bancos de dados: botão **Exportar para Excel** na barra da lista, com duas listas: **bancos de dados** (uma linha por banco) e **bases de dados** (uma linha por base de cada servidor, com as aplicações; bancos sem bases ficam de fora). Exporta tudo o que corresponde à pesquisa, aos filtros e à ordenação em vigor, não só a página visível. `GET /databases/export` (mesmos filtros da lista, sem paginação, `databases.view`) devolve os bancos com as bases; o `.xlsx` é gerado no browser (exceljs, carregado só ao exportar). O `DataTable` aceita `toolbarActions` para botões extra que recebem os filtros em vigor
- [x] Interface em **Português de Portugal** (`messages/pt.json` revisto): "Bancos de dados" passa a **Instâncias** (as bases dentro delas continuam "Bases de dados", agora "alojadas"); o módulo Infraestrutura passa a **Arquitetura** (PT/EN/ES) e a página técnica da roda dentada a **Arquitetura técnica**; Cadastros → **Registos**; sistema operacional → **sistema operativo**; password → **palavra-passe**; cores por soquete → **núcleos por socket**; Incluir/Excluir → **Criar/Eliminar**; Data/Utilizador de cadastro → **Data de registo/Registado por**; login → **início de sessão**; Linha do tempo → **Cronologia**. Os caminhos (`/databases`, `/infrastructure`) e o código não mudam
- [x] **Só inglês** por omissão, com o seletor de idioma oculto (barra superior e login). Reversível: `APP_LOCALES` em `.env.local` define os idiomas ativos (ex.: `pt,en,es`; o primeiro é o de omissão) e basta reiniciar. As traduções PT e ES continuam mantidas e testadas. Um cookie de um idioma desativado é ignorado. Os testes E2E (em português) precisam de um servidor com `APP_LOCALES=pt,en,es` (o `playwright.config.ts` define-o quando arranca o servidor; o login avisa se faltar)
- [x] Listas: **Filtrar** abre um painel lateral (`filter-drawer.tsx`, em todas as listas) com uma linha por filtro e o valor escolhido; cada linha abre as opções (com pesquisa quando são mais de 8). Inclui "Ordenar por", "Limpar" e um botão com o número de registos. As escolhas aplicam-se logo à lista
- [x] Infraestrutura: etiqueta **Backup** por baixo da imagem do servidor quando algum banco de dados do serviço nesse servidor é de backup (também no PDF); o mapa (`GET /infrastructure`) devolve `isBackup` em cada banco de dados
- [x] Documentação técnica no menu da roda dentada (todos os utilizadores autenticados; a Administração continua no menu lateral):
  - **Arquitetura** (`/docs/architecture`): tecnologias, estrutura, frontend, API, segurança, modelo de dados, interface, testes, instalação e dependências. Versões lidas dos `package.json`, tabelas e colunas do modelo do Prisma (`GET /docs/architecture`). Exportação para PDF (A4 vertical, jsPDF)
  - **API** (`/docs/api`): gerada das próprias rotas (`GET /docs/openapi`, OpenAPI 3.1): esquemas zod, permissões de cada rota (os guardas `requirePermission`/`requireAnyPermission` expõem-nas), pesquisa, códigos de erro traduzidos e download do JSON. Um teste garante que todas as operações têm resumo em PT/EN/ES
