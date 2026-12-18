# DBA Hub: convenções

- O plano e as decisões estão em `docs/SPRINTS.md`. Marcar os itens concluídos no fim de cada sprint.
- **Sem multi-tenancy.** Não introduzir `tenantId`.
- Backend (`backend/`, ESM): os imports usam a extensão `.js`. Cada módulo fica em `src/modules/<modulo>/` com `<modulo>.repository.ts` (interface + Prisma), `<modulo>.in-memory.ts` (testes), `<modulo>.service.ts` e `routes/index.ts`. Os erros são `AppError` com um `code` estável, que o frontend traduz.
- Imagens: guardadas na base de dados (tabela `images`, bytea). Não usar o sistema de ficheiros.
- Permissões por módulo (`backend/src/shared/modules.ts`): ver, incluir, editar e excluir. Todas as escritas registam auditoria.
- Listas: `{ data, total }` com `limit`, `offset`, `q`, `sort`, `order` e `active` (`lib/pagination.ts`).
- O código está em inglês; os comentários e as mensagens da interface em português (PT/EN/ES via next-intl).
- A versão do Next.js é recente: ler `node_modules/next/dist/docs/` antes de usar APIs que não conheças.
- Antes de dar uma sprint como concluída: `npm run typecheck`, `npm run lint` e `npm test`.
