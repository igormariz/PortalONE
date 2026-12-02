# PortalONE

Fundação de um sistema web de gestão empresarial em monorepo TypeScript, pronta para
evoluir e para deploy em containers (EasyPanel).

## Stack

- **API** — Node.js 22+, Fastify 5, Zod 4, Drizzle ORM + `pg`, PostgreSQL 18.
- **Web** — React 19, Vite 7, TypeScript, Tailwind CSS 4 e base para shadcn/ui.
- **Compartilhado** — schemas Zod e tipos em `packages/shared`.
- **Infra** — pnpm workspaces, Docker multi-stage e Nginx.

## Estrutura

```
.
├─ apps/
│  ├─ api/                 # Fastify + Drizzle; rotas /api/public e /api/private
│  │  ├─ src/db/           # client, schema e migrations versionadas
│  │  ├─ Dockerfile
│  │  └─ drizzle.config.ts
│  └─ web/                 # React + Vite + Tailwind (shadcn/ui ready)
│     ├─ src/
│     ├─ Dockerfile
│     └─ nginx.conf
├─ packages/
│  └─ shared/              # contratos Zod compartilhados
├─ docker-compose.yml      # PostgreSQL 18 para desenvolvimento local
├─ AGENTS.md               # regras permanentes de arquitetura e segurança
└─ .env.example
```

## Pré-requisitos

- Node.js **22.12+** (recomendado Node 22 LTS).
- pnpm **10** (`npm install -g pnpm@10` ou corepack).
- Docker + Docker Compose para o banco local (opcional se você já tiver PostgreSQL 18).

## Desenvolvimento local

```bash
# 1. Variáveis de ambiente (o .env fica na raiz e é compartilhado pelo monorepo)
cp .env.example .env

# 2. Banco local (postgres:18, banco onedev, usuário onedev_app)
docker compose up -d db

# 3. Dependências
pnpm install

# 4. Aplica as migrations pendentes
pnpm db:migrate

# 5. Sobe API + Web em modo watch
pnpm dev
```

- Web: http://localhost:5173
- API health: http://localhost:3000/api/public/health
- Rota privada placeholder (retorna 401 de propósito): http://localhost:3000/api/private/session

Resposta esperada do health com o banco disponível:

```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

Com a API de pé e o PostgreSQL indisponível, a rota responde **503** com
`{ "status": "error", "database": "disconnected", "timestamp": "..." }`. A tela inicial
do web diferencia API offline, banco desconectado e tudo operacional.

## Variáveis de ambiente

| Variável | Consumidor | Padrão | Observação |
| --- | --- | --- | --- |
| `NODE_ENV` | API | `development` | Use `production` em deploy |
| `PORT` | API | `3000` | A API escuta em `0.0.0.0` |
| `LOG_LEVEL` | API | `info` | Níveis do Pino |
| `DATABASE_URL` | API | — | **Obrigatória**; conexão PostgreSQL |
| `CORS_ORIGIN` | API | `http://localhost:5173` | Lista separada por vírgula; não aceita `*` |
| `UPLOAD_DIR` | API | `/data/uploads` | Volume local para fotos de equipamentos |
| `VITE_API_URL` | Web | — | **Obrigatória** no build; URL pública da API |
| `POSTGRES_DB` | Compose | `onedev` | Apenas desenvolvimento local |
| `POSTGRES_USER` | Compose | `onedev_app` | Apenas desenvolvimento local |
| `POSTGRES_PASSWORD` | Compose | `onedev_local_dev` | Apenas desenvolvimento local |

Nunca commite o `.env`. Em produção, injete os valores pelo EasyPanel.

O Vite lê apenas as variáveis `VITE_*` da raiz do monorepo. O `NODE_ENV` do arquivo é
ignorado pelo build web de propósito, para evitar que um bundle de desenvolvimento do
React seja gerado em `vite build`.

## Scripts

| Comando | Descrição |
| --- | --- |
| `pnpm dev` | Compila `shared` e sobe API + Web com watch |
| `pnpm build` | Build de shared, API e Web |
| `pnpm typecheck` | Checagem TypeScript em todos os workspaces |
| `pnpm db:generate` | Gera migration Drizzle a partir do schema |
| `pnpm db:migrate` | Aplica migrations no banco local (via `tsx`) |
| `pnpm db:studio` | Abre o Drizzle Studio |
| `pnpm build:api` / `pnpm build:web` | Build isolado de cada app |

## Deploy no EasyPanel

Crie dois serviços de aplicação e um PostgreSQL 18 (gerenciado ou container).

### API

- **Build context:** `.` (raiz do repositório).
- **Dockerfile:** `apps/api/Dockerfile`.
- **Porta:** `3000`.
- **Variáveis:** `DATABASE_URL`, `CORS_ORIGIN`, `PORT=3000`, `UPLOAD_DIR=/data/uploads`,
  `NODE_ENV=production`.
- **Volume persistente:** `/data/uploads` (garanta escrita para o usuário `node`, uid 1000).
- O container executa `node dist/db/migrate.js` e, em seguida, `node dist/server.js`.
  As migrations são versionadas e rodam automaticamente no boot, sem interação.
- Health check: `GET /api/public/health`.

### Web

- **Build context:** `.` (raiz do repositório).
- **Dockerfile:** `apps/web/Dockerfile`.
- **Build ARG:** `VITE_API_URL=https://api.seudominio.com` (sem barra no final).
- **Porta:** `80`.
- O Nginx serve a SPA com fallback para `index.html`, cache imutável para assets com hash
  e `no-store` para o HTML.

> `VITE_API_URL` é embutida no bundle durante o build. Ao alterá-la, refaça o build da
> imagem web.
>
> A migration inicial cria a extensão `btree_gist` (necessária para constraints
> `EXCLUDE USING GIST` com `tstzrange`). O usuário do banco precisa ter permissão para
> instalar extensões confiáveis.

## Segurança e convenções

As regras permanentes do projeto estão em [`AGENTS.md`](./AGENTS.md). Em resumo:

- deny by default; toda rota de negócio vive em `/api/private/*` com RBAC;
- o web nunca acessa o banco;
- respostas sempre validadas por Zod, sem `SELECT *`;
- cookies `HttpOnly`, `Secure`, `SameSite`;
- reservas protegidas por `tstzrange` + índice GiST + `EXCLUDE USING GIST`;
- toda mudança de banco vira migration versionada;
- branch de trabalho: **`develop`**.

## Verificação

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
```
