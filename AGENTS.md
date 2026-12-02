# AGENTS.md — Regras permanentes do PortalONE

Este arquivo é a fonte de verdade para qualquer agente ou pessoa que trabalhe neste
repositório. Leia-o antes de alterar código. As regras abaixo não são sugestões: são
requisitos de arquitetura, segurança e operação.

## 1. Arquitetura e stack

- Monorepo TypeScript com **pnpm workspaces**:
  - `apps/api` — backend Node.js 22+, **Fastify**, **Zod** e **Drizzle ORM** (`pg`).
  - `apps/web` — frontend **React + Vite + Tailwind CSS**, preparado para **shadcn/ui**.
  - `packages/shared` — schemas Zod e tipos compartilhados. É a única fonte de contratos
    entre API e Web.
- Banco de dados: **PostgreSQL 18**.
- TypeScript estrito em todos os pacotes. Evite `any`; quando inevitável, justifique em
  comentário e confine o valor à borda do sistema.
- A API escuta em `0.0.0.0` na porta de `PORT` (padrão `3000`). Nunca fixe `localhost`
  no listen.
- O frontend consome a API por `VITE_API_URL`. Não crie outra forma de acesso a dados.
- Código de negócio deve ficar em serviços/módulos testáveis, não em handlers de rota
  gigantes. Rotas cuidam de HTTP, validação e autorização; regras de negócio ficam em
  serviços.

## 2. Banco de dados, reservas e performance

- Reservas de equipamentos e eventos usam intervalos nativos **`tstzrange`**, nunca pares
  de colunas comparados manualmente para detectar conflito.
- Intervalos de reserva são semiabertos: `tstzrange(start_at, end_at, '[)')`.
- Para cada recurso serializado (equipamento, sala, veículo etc.) deve existir uma
  restrição de exclusão no banco:
  ```sql
  ALTER TABLE reservations
    ADD CONSTRAINT reservations_no_overlap
    EXCLUDE USING GIST (equipment_id WITH =, period WITH &&);
  ```
- A extensão `btree_gist` é pré-requisito para combinar igualdade + range em GiST. Ela já
  é criada pela migration de fundação.
- Índices GiST adicionais são obrigatórios para consultas por período quando a tabela
  crescer (`period WITH &&`, `period @>`).
- Conflitos de reserva devem ser detectados **no banco**. A aplicação pode validar antes
  para produzir mensagem amigável, mas precisa tratar a violação de exclusão
  (`SQLSTATE 23P01`) como conflito (HTTP `409`).
- Nunca implemente “verificar se está livre e depois inserir” sem a constraint de
  exclusão: isso é uma corrida e permite overbooking.
- Toda alteração de schema gera migration versionada pelo Drizzle em
  `apps/api/src/db/migrations`. Nunca altere tabelas manualmente em produção.
- Migrations devem ser idempotentes o suficiente para rodar no boot do container. O
  comando de produção executa `node dist/db/migrate.js` antes de subir a API.
- Use nomes de tabelas/colunas em `snake_case` (o cliente Drizzle já está configurado
  assim).

## 3. Segurança — deny by default

- **O frontend nunca acessa o banco diretamente.** Não coloque `DATABASE_URL`, credenciais
  ou ORM no bundle web.
- Separação estrita de rotas:
  - `/api/public/*` — somente endpoints realmente públicos (ex.: `GET /api/public/health`,
    login/refresh quando existirem). Nunca coloque dados de negócio aqui.
  - `/api/private/*` — todo o restante. Toda rota privada exige autenticação e autorização.
- **Nunca retorne `SELECT *` em resposta HTTP.** Selecione colunas explícitas e valide a
  saída com um schema Zod compartilhado antes de enviar. O parse do Zod deve descartar
  qualquer campo não declarado (senhas, hashes, tokens, dados internos).
- Toda entrada (params, query, body, headers relevantes) deve ser validada com Zod.
- Controle de acesso por **RBAC granular** com `roles` e `permissions`. A autorização é
  validada por middleware no backend, nunca apenas escondendo botões no frontend.
  Retorne `403` para permissão ausente e `401` para ausência/expiração de autenticação.
- Autenticação por cookies **`HttpOnly`**, **`Secure`** e **`SameSite`**. Não guarde tokens
  de sessão em `localStorage`/`sessionStorage`. Considere proteção CSRF para mutações.
- CORS deve usar allowlist explícita de `CORS_ORIGIN`; não use `*` com credenciais.
- Erros HTTP não podem vazar stack, SQL, detalhes de conexão ou nomes internos. Use o
  envelope `{ error: { code, message } }`.
- Segredos vivem apenas em variáveis de ambiente. `.env` nunca é commitado.
- Não crie endpoints de debug, seed administrativo ou bypass de auth em produção.

## 4. Arquivos e anexos

- Fotos de equipamentos ficam no volume local apontado por `UPLOAD_DIR` (padrão
  `/data/uploads`):
  - Converter para **WebP** e gerar miniatura usando **`sharp`**.
  - Nomear arquivos com **UUID** (nunca use o nome original como caminho).
  - Servir com cache imutável (`Cache-Control: public, max-age=31536000, immutable`).
  - Validar o conteúdo real (magic bytes), limitar tamanho/dimensões e descartar o
    original após conversão.
  - O diretório de uploads não deve ser servido diretamente pelo Nginx como árvore
    pública irrestrita.
- Anexos raros (PDFs e fotos anexas) ficam **privados no Google Drive**, sem link público,
  e são entregues por **streaming autenticado pela API**. Nunca exponha tokens do Drive,
  IDs públicos ou URLs diretas ao cliente antes da checagem de RBAC.
- Nunca confie em extensão/MIME declarado pelo cliente. Limite tamanho de upload e trate
  falhas sem deixar arquivos órfãos.

## 5. Git, migrations e testes

- A branch de trabalho é **`develop`**. Não trabalhe em `main` sem instrução explícita.
- Commits pequenos, intencionais e com mensagem clara. Não commite `.env`, uploads,
  `node_modules`, `dist` ou credenciais.
- Toda mudança de banco: atualize o schema Drizzle → gere a migration → revise o SQL →
  commite a migration e o snapshot. Nunca edite o banco de produção manualmente.
- Crie testes automatizados para regras críticas antes de considerar a tarefa concluída:
  - tentativa de acesso sem permissão retorna **403** (e sem autenticação retorna 401);
  - conflito de reserva é rejeitado pela constraint e mapeado para **409**;
  - fronteiras de intervalo (`[)`) e reservas adjacentes não conflitam.
- Testes de banco devem usar PostgreSQL real ou instância isolada com as migrations
  aplicadas; não simule a constraint de exclusão em memória.
- Antes de finalizar qualquer tarefa, rode:
  ```bash
  pnpm install --frozen-lockfile
  pnpm typecheck
  pnpm build
  ```
- Não deixe avisos de TypeScript, erros de build ou migrations pendentes.

## 6. Estrutura de código acordada

```
apps/api/src/
  app.ts                 # composição do Fastify (CORS, rotas, erros)
  server.ts              # listen + shutdown
  env.ts                 # validação das variáveis de ambiente
  db/client.ts           # Pool pg + Drizzle
  db/migrate.ts          # runner de migrations (boot)
  db/schema/             # tabelas Drizzle
  db/migrations/         # SQL versionado gerado pelo drizzle-kit
  routes/public/         # /api/public/*
  routes/private/        # /api/private/*

apps/web/src/
  components/ui/         # componentes shadcn/ui
  hooks/                 # hooks de dados/UI
  lib/                   # API client, env, utils

packages/shared/src/     # schemas Zod + tipos compartilhados
```

- Use os aliases `@/` no web e importe contratos de `@portalone/shared`.
- Ao criar um endpoint, defina o schema de resposta em `packages/shared` e reutilize-o no
  backend e no frontend.
- O placeholder `GET /api/private/session` retorna 401 de propósito até a implementação
  de autenticação/RBAC. Não transforme esse endpoint em bypass.

## 7. Deploy (EasyPanel / Docker)

- Contexto de build dos dois serviços é a **raiz do repositório**:
  - API: Dockerfile `apps/api/Dockerfile`.
  - Web: Dockerfile `apps/web/Dockerfile`.
- A imagem da API roda migrations pendentes e inicia o servidor compilado no `CMD`.
  Não dependa de comandos interativos no boot.
- Variáveis obrigatórias da API: `DATABASE_URL`, `CORS_ORIGIN`, `PORT`, `UPLOAD_DIR`.
- A imagem web recebe `VITE_API_URL` como **build ARG** (valor embutido no bundle).
- Monte um volume persistente em `/data/uploads` e garanta permissão de escrita para o
  usuário `node` (uid 1000). Sem volume, fotos são perdidas no redeploy.
- Serviço web serve SPA via Nginx com fallback `try_files $uri $uri/ /index.html`.
- Health check público: `GET /api/public/health`.

## 8. Definição de pronto

Uma tarefa só está concluída quando:

1. Os contratos compartilhados em Zod foram atualizados.
2. A migration (se houver) foi gerada, revisada e commitada.
3. Rotas privadas têm autenticação/autorização e validam entrada/saída.
4. Testes críticos passam, incluindo 403 e conflito de reserva quando aplicáveis.
5. `pnpm typecheck` e `pnpm build` passam sem erros.
6. Nenhum segredo, upload ou artefato de build foi commitado.
