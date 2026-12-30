# DBA Hub: instalação em produção

Este guia instala o DBA Hub num servidor Windows com PostgreSQL 16. O frontend (Next.js, porta 3000) é o único serviço exposto aos utilizadores. O backend (Fastify, porta 3333) só escuta em `127.0.0.1` e é chamado pelo frontend.

## 1. Requisitos

- Node.js 22 ou superior (`node -v`)
- PostgreSQL 16, com as ferramentas em `C:\Program Files\PostgreSQL\16\bin` (`pg_dump`, `pg_restore`, `psql`)
- Um utilizador PostgreSQL com permissão para criar a base `dba_hub`, ou a base já criada

## 2. Obter o código

```powershell
git clone https://github.com/ericolimam/dba_hub.git C:\Apps\dba_hub
cd C:\Apps\dba_hub
```

## 3. Configuração

Gere os segredos com:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### `backend/.env` (copiar de `backend/.env.example`)

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `3333` |
| `HOST` | `127.0.0.1`. Não exponha o backend na rede. |
| `DATABASE_URL` | `postgresql://<utilizador>:<password>@localhost:5432/dba_hub?schema=public` |
| `INTERNAL_TOKEN_SECRET` | Um segredo gerado. Tem de ser **igual** ao do frontend. |
| `LOGIN_RATE_LIMIT_MAX` | Opcional, 10 por omissão: tentativas de login por e-mail e IP em 15 minutos |
| `SEED_ADMIN_PASSWORD` | A password inicial de `admin@dbahub.local`, com 8 caracteres no mínimo. Só é usada quando o utilizador é criado pela primeira vez. |

### `.env.local` na raiz (copiar de `.env.example`)

| Variável | Valor |
|---|---|
| `AUTH_SECRET` | Um segredo gerado, diferente do anterior |
| `AUTH_URL` | O endereço público da aplicação, por exemplo `https://dbahub.tml.pt` |
| `INTERNAL_TOKEN_SECRET` | O mesmo valor que em `backend/.env` |
| `BACKEND_URL` | `http://127.0.0.1:3333` |
| `APP_LOCALES` | Opcional. Idiomas ativos separados por vírgulas; o primeiro é o idioma por omissão. Sem esta variável a aplicação só tem inglês e o seletor de idioma fica oculto. Para voltar aos três idiomas: `pt,en,es` (reiniciar a aplicação) |

Os ficheiros `.env` e `.env.local` estão no `.gitignore`. Não os copie para o repositório e restrinja o acesso a eles no servidor.

## 4. Instalar, criar a base e compilar

```powershell
npm run setup                          # dependências das duas apps e cliente Prisma
npm --prefix backend run db:deploy     # aplica as migrations (sem gerar novas)
npm --prefix backend run db:seed       # perfis, admin e listas iniciais (pode ser repetido)
npm run build                          # Next.js (.next) e backend (backend/dist)
```

Se a base `dba_hub` ainda não existir, crie-a antes do `db:deploy`:

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE dba_hub"
```

## 5. Arrancar

```powershell
npm start
```

Este comando arranca o frontend (`next start`, porta 3000) e o backend. Antes de arrancar, o backend aplica as migrations pendentes (`prisma migrate deploy`).

Verificação:

- `http://127.0.0.1:3333/health` devolve `{"status":"ok",...}`
- `http://localhost:3000` mostra a página de login. Entre como `admin@dbahub.local` e **mude a password** no perfil.

### Executar como serviço do Windows

Para a aplicação arrancar com o servidor, registe o `npm start` como serviço, por exemplo com o [NSSM](https://nssm.cc):

```powershell
nssm install DBAHub "C:\Program Files\nodejs\npm.cmd" start
nssm set DBAHub AppDirectory C:\Apps\dba_hub
nssm set DBAHub AppStdout C:\Apps\dba_hub\logs\dbahub.log
nssm set DBAHub AppStderr C:\Apps\dba_hub\logs\dbahub.log
nssm set DBAHub DependOnService postgresql-x64-16
nssm start DBAHub
```

Para servir em HTTPS, coloque um proxy reverso (IIS com ARR, nginx ou Caddy) à frente da porta 3000 e defina `AUTH_URL` com o endereço `https://`.

## 6. Atualizar para uma nova versão

```powershell
nssm stop DBAHub
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1     # cópia antes de atualizar
git pull
npm run setup
npm run build
nssm start DBAHub      # o backend aplica as migrations novas ao arrancar
```

## 7. Cópias de segurança

Todos os dados estão no PostgreSQL, incluindo as imagens, que ficam na tabela `images`. Uma cópia da base de dados cobre portanto toda a aplicação. Os ficheiros `.env` guardam-se à parte, num local seguro.

### Criar uma cópia

```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -Destination D:\Backups\dba_hub -RetentionDays 30
```

- O script lê o `DATABASE_URL` de `backend/.env` e cria `dba_hub_AAAAMMDD_HHmmss.dump` no formato custom do `pg_dump`.
- Apaga as cópias com mais de `-RetentionDays` dias (14 por omissão; `0` não apaga nenhuma).
- Por omissão, `-Destination` é a pasta `backups/`, que o git ignora.
- Use `-PgBin` se o PostgreSQL estiver noutra pasta e `-DatabaseUrl` para copiar outra base.

### Agendar a cópia diária (02:00)

```powershell
$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File C:\Apps\dba_hub\scripts\backup.ps1 -Destination D:\Backups\dba_hub -RetentionDays 30"
$trigger = New-ScheduledTaskTrigger -Daily -At 2am
Register-ScheduledTask -TaskName "DBA Hub backup" -Action $action -Trigger $trigger -User "SYSTEM" -RunLevel Highest
```

Copie a pasta de destino para outro servidor ou para um armazenamento externo.

### Restaurar

1. Pare a aplicação (`nssm stop DBAHub`).
2. Restaure. O script pede que escreva `SIM` antes de substituir os dados:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -File D:\Backups\dba_hub\dba_hub_20261218_020000.dump
   ```

   O restauro corre numa só transação: se falhar, a base fica como estava.
3. Arranque a aplicação (`nssm start DBAHub`).

Para testar uma cópia sem tocar na produção, restaure-a para uma base vazia:

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE dba_hub_teste"
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -File <ficheiro.dump> -DatabaseUrl "postgresql://postgres:<password>@localhost:5432/dba_hub_teste" -Force
```

## 8. Testes end-to-end (opcional)

Os testes E2E (Playwright, com o Microsoft Edge instalado) percorrem o catálogo e verificam a acessibilidade (axe, WCAG 2.1 AA, temas claro e escuro) e as traduções PT, EN e ES:

```powershell
npm run test:e2e
```

- Arrancam `npm run dev` se a aplicação ainda não estiver a correr. Para testar outro endereço, defina `E2E_BASE_URL`, por exemplo `http://localhost:3000`.
- Entram como `admin@dbahub.local` com `E2E_ADMIN_PASSWORD` ou, se não estiver definida, com `SEED_ADMIN_PASSWORD` de `backend/.env`. Cada execução faz 3 logins, que contam para o `LOGIN_RATE_LIMIT_MAX`.
- Criam registos com o prefixo `E2E` e apagam-nos no fim. Não os corra contra a base de produção: use uma base de teste.
