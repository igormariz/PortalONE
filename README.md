# PortalONE

Fundação de um sistema web de gestão empresarial em monorepo TypeScript, com autenticação
segura, RBAC granular e auditoria, pronta para evoluir e para deploy em containers
(EasyPanel).

## Stack

- **API** — Node.js 22+, Fastify 5, Zod 4, Drizzle ORM + `pg`, PostgreSQL 18, JWT
  (`jose`), scrypt nativo e rate limiting.
- **Web** — React 19, Vite 7, TypeScript, Tailwind CSS 4, shadcn/ui e React Router,
  com layout mobile-first.
- **Comercial/Cadastros** — base IBGE de estados/cidades, pessoas PF/PJ/híbridas, locais
  de eventos e configurações de cadastros.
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

# 5. (Primeiro boot) defina BOOTSTRAP_ADMIN_* no .env ou deixe o seed apenas
#    preparar o catálogo de permissões/perfis.

# 6. Sobe API + Web em modo watch. O seed idempotente roda no boot da API.
pnpm dev
```

- Web: http://localhost:5173
- API health: http://localhost:3000/api/public/health
- Login: http://localhost:5173/login

O catálogo de permissões e os perfis padrão são criados/atualizados automaticamente
sempre que a API sobe. Se a tabela `users` estiver vazia e `BOOTSTRAP_ADMIN_EMAIL` +
`BOOTSTRAP_ADMIN_PASSWORD` estiverem definidos, o primeiro administrador é criado. Depois
do primeiro boot, remova ou esvazie essas variáveis: o seed nunca sobrescreve usuários
existentes. Também é possível rodar o seed manualmente com `pnpm db:seed`.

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
| `JWT_SECRET` | API | — | **Obrigatória**; mínimo de 32 caracteres |
| `ACCESS_TOKEN_TTL_MINUTES` | API | `15` | Validade do JWT de acesso |
| `REFRESH_TOKEN_TTL_DAYS` | API | `7` | Validade da sessão/refresh token |
| `COOKIE_SECURE` | API | `true` em produção, `false` em dev | Use `true` com HTTPS |
| `COOKIE_SAME_SITE` | API | `lax` | `lax`, `none` ou `strict`; `none` exige `COOKIE_SECURE=true` |
| `BOOTSTRAP_ADMIN_NAME` | API | `Administrador` | Opcional; usado só no primeiro boot |
| `BOOTSTRAP_ADMIN_EMAIL` | API | — | Opcional; primeiro admin quando não há usuários |
| `BOOTSTRAP_ADMIN_PASSWORD` | API | — | Opcional; mínimo 8 caracteres, nunca commitar |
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
| `pnpm db:seed` | Executa o seed idempotente de permissões/perfis/admin |
| `pnpm db:studio` | Abre o Drizzle Studio |
| `pnpm build:api` / `pnpm build:web` | Build isolado de cada app |

## Autenticação, sessões e RBAC

- **Access token JWT HS256** (15 min) fica apenas em memória no React e é enviado em
  `Authorization: Bearer <token>`. Nunca é gravado em `localStorage`.
- **Refresh token opaco** (48 bytes) fica em cookie `HttpOnly`, com hash SHA-256 em
  `user_sessions`. Cada `/refresh` rotaciona o token; o anterior deixa de valer.
- Logout revoga a sessão no banco e limpa o cookie. Como todas as rotas privadas
  revalidam sessão, usuário ativo e permissões no PostgreSQL a cada requisição,
  desativações e mudanças de perfil têm efeito imediato.
- Senhas usam `scrypt` nativo (`N=16384, r=8, p=1`, keylen 64), sem dependências nativas.
- O perfil `admin` mantém todas as permissões; os perfis `operacoes`, `comercial` e
  `tecnico` são criados pelo seed. Perfis padrão não podem ser excluídos.
- Login tem rate limit de 10 tentativas por 15 minutos por IP e mensagem genérica de erro.
- Endpoints públicos: `POST /api/public/auth/login`, `/refresh`, `/logout` e
  `GET /api/public/health`. Todo o resto vive em `/api/private/*`.

Principais rotas privadas: `/auth/me`, `/auth/change-password`, `/users`, `/roles`,
`/permissions` e `/audit-logs`. Todas validam entrada e saída com Zod e exigem a
permissão granular correspondente.

Todo usuário do sistema possui vínculo **1:1 obrigatório** com uma Pessoa (`users.person_id`
único). `users` guarda apenas e-mail de login, senha, status, sessões e perfis; nome,
documentos, contatos e endereço são resolvidos pela Pessoa vinculada. O nome exibido no
login, cabeçalho, listagem de usuários e auditoria vem de `people`.

## Comercial / Cadastros — Fase 1

- **Localidades IBGE**: estados e municípios são seedados a partir de
  `apps/api/src/db/data/brazil-locations.json`, copiado para `dist/db/data/` no build.
  A API não consulta o IBGE em runtime. O snapshot atual tem 27 UFs e 5.571 municípios
  oficiais — a API do IBGE passou a incluir Boa Esperança do Norte/MT depois do total
  histórico de 5.570.
- **Pessoas**: cadastro unificado com PF e PJ selecionáveis de forma independente no
  mesmo registro (sem tipo combinado separado), com validação de dígitos de CPF/CNPJ,
  índices únicos parciais, representante legal, telefones, PIX, contatos adicionais e
  endereço por FK de estado/cidade.
- **Usuários**: vínculo obrigatório 1:1 com Pessoas. `users` guarda apenas dados de
  acesso, enquanto nome, documentos, contatos e endereço vêm de `people`. O nome exibido
  no cabeçalho, listagem de usuários e auditoria é resolvido pela Pessoa vinculada.
- **Locais de eventos**: tipo configurável, endereço por FK, link do Google Maps e status.
- **Configurações**: classificações de pessoas e tipos de locais, com bloqueio de exclusão
  de itens padrão ou já vinculados.
- **Mobile-first**: drawer de navegação abaixo de `lg`, cards em vez de tabelas abaixo de
  `md`, alvos de toque de 44px, formulários com cabeçalho/rodapé fixos e corpo rolável.
- **Endereço**: o frontend busca CEP no ViaCEP, mas estado e cidade são sempre escolhidos
  em comboboxes alimentados pela base local; o backend valida que a cidade pertence ao
  estado.
- Permissões desta fase: `people:*`, `venues:*`, `settings:*`, `crm:*` e `contracts:*`,
  já usadas pelo CRM, pelos modelos e pelos contratos versionados.

## Comercial / CRM — Fase 2

- **Kanban responsivo** em `/crm`: chips de etapa + lista no celular, colunas com
  rolagem vertical infinita de 10 em 10, barra horizontal sincronizada no topo e
  arraste com o mouse (*drag-to-pan*) no desktop. Filtros por produtor/origem/tipo,
  participação (`Meus Leads` / `Em colab`), `Mostrar perdidos`, `Mostrar ganhos`
  (inicialmente desabilitado) e `Tarefas atrasadas`.
- **Configuração administrativa** em `Configurações → CRM / Kanban`: etapas com cor,
  ordem, tarefa automática (título, instruções, prazo em dias) e travas de avanço
  (`exigir observação`, `exigir orçamento`, `exigir orçamento aprovado`), além de origens,
  linhas de evento, tipos de evento e motivos de perda.
- **Travas no backend**: toda etapa pode gerar uma `STAGE_TASK`; concluir exige observação
  quando configurado e anexo de orçamento quando a etapa exigir. Avançar de etapa retorna
  `409` se houver tarefa aberta, orçamento ausente ou orçamento aprovado ausente. Perder e
  reabrir o lead registram histórico e preservam a etapa anterior.
- **Documentos versionados**: orçamentos (`BUDGET`, com valor obrigatório) e projetos
  (`PROJECT`) são PDFs de até 20 MB validados por MIME, extensão e assinatura `%PDF-`,
  armazenados em `UPLOAD_DIR/crm/leads/<leadId>/{budgets,projects}/<uuid>.pdf`. O download
  é exclusivamente autenticado (`GET .../documents/:docId/file`, permissão `crm:read`) e
  usa `Content-Disposition: inline` ou `attachment`.
- **Versões e aprovação**: cada upload gera `Versão 01`, `Versão 02` etc. por lead/tipo;
  no máximo um documento aprovado por tipo é garantido por índice único parcial. Aprovar um
  orçamento atualiza `crm_leads.estimated_value_cents`.
- **Timeline**: follow-up automático da etapa (sistema), follow-up manual com prazo e
  anotação/registro sem prazo, com autor, conclusão e observações.
- **Checklist de contrato PF/PJ**: calculado no backend a partir dos dados da Pessoa
  vinculada, tipo de contrato escolhido quando o cliente é PF+PJ, dados do evento,
  orçamento aprovado e projeto anexado. O botão de contrato só habilita com `isReady`.
- **Seed idempotente**: funil inicial com 5 etapas (Orçamento, Follow-up, Negociação,
  Fechamento e Perdido), 6 origens, 6 linhas, 8 tipos e 6 motivos de perda. Nada é
  sobrescrito se o administrador já editou as configurações.
- **Migration**: `0004_crm_kanban.sql`, com índices em etapa, produtor, data prevista,
  cliente/assessoria, timeline e unicidade parcial de documento aprovado.
- Permissões: `crm:read` para consulta/download e `crm:manage` para mutações; as
  configurações usam `settings:read` / `settings:manage`.

## Contratos — Fase 3A

- **Biblioteca de modelos** em `/modelos-contrato`, com busca, filtros por visibilidade, PF/PJ/Ambos, linha do evento, tipo de evento e status.
- **Visibilidade e propriedade**: modelos `PUBLIC` e `PRIVATE`. Produtores gerenciam seus próprios modelos; `settings:manage` administra todos. Modelos privados de terceiros nunca aparecem para não-admins; admins os veem com destaque âmbar e o nome do proprietário antes do nome do contrato.
- **Editor de contrato** reutilizável com TipTap em `apps/web/src/components/contracts/document-editor`: toolbar estilo Word, variáveis `{{...}}`, tabelas, quebra de página, fotos redimensionáveis/alinháveis/flutuantes, QR Code, margens A4, papel timbrado de fundo, cabeçalho/rodapé e numeração de páginas.
- **Assets autenticados**: `contract_assets` guarda JPEG/PNG até 10 MB validados por MIME, extensão e assinatura mágica. Arquivos ficam em `UPLOAD_DIR/contracts/assets/<uuid>.<ext>` e são servidos apenas por rota privada. O editor usa `data-asset-id` no HTML e carrega blobs autenticados via `useAuthenticatedAssetUrl`.
- **Sanitização**: `body_html`, `header_html` e `footer_html` passam por allowlist de tags/estilos no backend; scripts, iframes, objetos, `javascript:` e atributos `on*` são removidos.
- **PDF A4 fiel**: `POST /api/private/contract-templates/:id/preview-pdf` renderiza via Chromium/Playwright com margens configuradas, fundo em todas as páginas, fotos, QR Code e variáveis de exemplo. O Chromium bloqueia qualquer requisição externa; imagens são injetadas como `data:` a partir do disco.
- **Migration**: `0005_contract_templates_and_editor.sql`. O seed cria os modelos padrão PF e PJ quando a biblioteca está vazia.
- **Docker**: o estágio `runner` instala Chromium e fontes (`ttf-dejavu`, `font-noto`) e define `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium-browser`. Em desenvolvimento, o caminho é detectado automaticamente ou pode ser definido por `CHROMIUM_EXECUTABLE_PATH`.

## Contratos versionados por lead — Fase 3B

- **Um contrato por lead, várias versões**: `contracts` guarda o número sequencial `ONE-AAAA-0001` (contador atômico em `contract_number_sequences`) e `contract_versions` numeradas em `v1`, `v2`, `v3...`. Um lead só pode ter um contrato não cancelado por vez (índice único parcial).
- **Dois salvamentos distintos**: `PATCH .../versions/:versionId` salva apenas o rascunho (`DRAFT`, `is_current = false`); `POST .../finalize` valida Ficha Técnica e ao menos 1 foto do projeto, grava `FINALIZED`, `finalized_at`, `finalized_by`, marca `is_current = true`, atualiza `contracts.current_version_id` e mantém o contrato em `RASCUNHO` para o envio à aprovação.
- **Imutabilidade**: versões `FINALIZED` retornam `409` para qualquer edição de texto, layout, fotos ou Ficha Técnica. O banco ainda garante no máximo 1 versão atual e 1 rascunho aberto por contrato.
- **Nova versão**: `CLONE_CURRENT` copia HTML, layout, ficha e vínculos de fotos; `FROM_TEMPLATE` re-renderiza um modelo visível da biblioteca com as variáveis reais do lead. A versão anterior continua como Contrato Atual até a nova ser finalizada.
- **Fotos e Anexo Técnico**: `contract_version_photos` vincula `contract_assets` com `kind = 'PROJECT_PHOTO'`. O PDF inclui automaticamente o “ANEXO TÉCNICO — IMAGENS DO PROJETO E FICHA TÉCNICA” quando `append_technical_annex = true`, com fotos ordenadas/legendas e a ficha preservando quebras de linha. Rascunhos recebem o selo `RASCUNHO — VERSÃO NÃO FINALIZADA`.
- **Variáveis reais**: `contract-context.service.ts` monta o snapshot do cliente, representante legal, evento, local, orçamento aprovado e produtor, resolve `{{cliente.*}}`, `{{representante.*}}`, `{{evento.*}}`, `{{local.*}}`, `{{contrato.*}}`, `{{assessoria.nome}}` e `{{produtor.nome}}`, inclusive `{{contrato.ficha_tecnica}}` e `{{local.google_maps}}`.
- **Ciclo de vida**: `GET/POST /api/private/contracts`, versões, fotos, finalização, envio para aprovação (`RASCUNHO` → `AGUARDANDO_APROVACAO`), aprovação (`APROVADO_AGUARDANDO_ASSINATURA`), assinatura (`ASSINADO`, bloqueia novas versões) e cancelamento (`CANCELADO` libera um novo contrato para o lead). Contratos assinados são exibidos como `ASSINADO_A_EXECUTAR` ou `CONCLUIDO_EVENTO_REALIZADO` conforme o evento vinculado. O CRM retorna `activeContract` no board e no detalhe do lead.
- **Frontend**: item **Contratos**, página `/contratos`, tela `/contratos/:id`, seletor de modelos com recomendados, abas de Texto/Layout, Fotos e Ficha Técnica, Histórico de Versões e o fluxo real no `LeadDetailModal` (substituindo o placeholder).
- **Migration**: `0006_lead_contracts_versioning.sql`. Modelos já usados por alguma versão não podem ser excluídos (`409 CONTRACT_TEMPLATE_IN_USE`) para preservar o histórico; `source_template_id` também usa `ON DELETE SET NULL` como defesa adicional.
- **Ciclo de status (migration `0021_contract_lifecycle_statuses.sql`)**: converte os estados legados (`DRAFT` → `RASCUNHO`, `ACTIVE` → `AGUARDANDO_APROVACAO`/`APROVADO_AGUARDANDO_ASSINATURA`, `SIGNED` → `ASSINADO`, `CANCELED` → `CANCELADO`) sem apagar contratos e mantém o filtro operacional com cinco estados na tela Adm/Financeiro.

## CRM Kanban — Fase 4

- **Funil canônico de 8 etapas**: Triagem, Raio-X, Orçamento e Viabilidade, Follow-up, Negociação, Fechamento, Ganho — Contrato Assinado e Perdido. A migration `0007_crm_pipeline_refinements.sql` limpa leads/contratos de teste e recria as etapas; `users`, `people`, `venues`, `contract_templates`, `contract_assets` e catálogos do CRM são preservados.
- **Avanço automático centralizado**: `auto_advance_on_complete` + `auto_advance_trigger` permitem avançar ao atribuir produtor, concluir tarefa, anexar orçamento, aprovar orçamento ou enviar o PDF assinado. Toda transição cria a tarefa da nova etapa e registra histórico.
- **Triagem sem produtor**: `crm_leads.owner_user_id` agora é nullable. Lead sem produtor entra na Etapa 0 sem tarefa; ao receber produtor, avança automaticamente para Raio-X.
- **Criação simplificada**: nome do evento, tipo do evento, produtor opcional, Colab, origem e cliente em três modos — cadastrado, dados temporários (nome + telefone/e-mail) ou assessoria sem cliente (assessoria obrigatória).
- **Colaboradores (Colab)**: `crm_lead_collaborators` concede acesso de edição ao lead, tarefas, documentos e contratos mesmo sem `crm:manage`; board/detalhe retornam `collaborators` e `canEdit`. O board ganhou os filtros “Meus Leads” e “Em colab”.
- **Histórico consolidado**: quando uma automação conclui uma `STAGE_TASK`, o desfecho (feedback, versão/valor de orçamento, transição de etapa ou evento gerado) é gravado em `completion_notes` da própria tarefa, sem criar uma `NOTE` paralela. Ações que não concluem tarefa continuam registrando anotações normalmente.
- **CPF/CNPJ duplicado**: `GET /api/private/people/lookup-document` faz alerta antecipado; `POST/PATCH /people` retorna `409 PERSON_DOCUMENT_DUPLICATE` com `field` e `existingPerson`. O CRM permite usar o cadastro encontrado diretamente no lead.
- **Checklist PJ**: exige razão social, CNPJ, endereço, telefone, e-mail, **Nome completo do Representante Legal**, **CPF do Representante Legal**, e-mail e telefone do representante, além dos dados do evento, orçamento aprovado e projeto.
- **Fechamento e assinatura**: o produtor envia o contrato para aprovação, o Adm/Financeiro aprova (`approve-for-signature`) e registra a assinatura com o PDF real (`signed-pdf`, até 20 MB, magic bytes `%PDF-`); o sistema marca `ASSINADO`, grava metadados em `UPLOAD_DIR/contracts/<contractId>/signed/<uuid>.pdf`, conclui a tarefa da Etapa 5 e move o lead para Ganho com `won_at`.
- **Configuração**: a tela de etapas do CRM permite editar tipo (`TRIAGE`, `NORMAL`, `CLOSING`, `WON`, `LOST`), gatilho e avanço automático.

## Deploy no EasyPanel

Crie dois serviços de aplicação e um PostgreSQL 18 (gerenciado ou container).

### API

- **Build context:** `.` (raiz do repositório).
- **Dockerfile:** `apps/api/Dockerfile`.
- **Porta:** `3000`.
- **Variáveis:** `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `PORT=3000`,
  `UPLOAD_DIR=/data/uploads`, `NODE_ENV=production`, `COOKIE_SECURE=true`,
  `COOKIE_SAME_SITE=lax` e, opcionalmente, `CHROMIUM_EXECUTABLE_PATH` (a imagem já
  define `/usr/bin/chromium-browser`).
- **Primeiro boot:** defina `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL` e
  `BOOTSTRAP_ADMIN_PASSWORD` (forte, mínimo 8 caracteres). Depois remova-as.
- **Volume persistente:** `/data/uploads` (garanta escrita para o usuário `node`, uid 1000).
- O container executa `node dist/db/migrate.js` e, em seguida, `node dist/server.js`.
  As migrations são versionadas e o seed idempotente roda antes do servidor escutar,
  incluindo o catálogo de permissões, configurações e a base IBGE.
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
> `COOKIE_SAME_SITE=lax` funciona para web e API em subdomínios do mesmo site. Se forem
> sites realmente distintos, use `none` **somente** com `COOKIE_SECURE=true` e HTTPS.
>
> A migration inicial cria a extensão `btree_gist` (necessária para constraints
> `EXCLUDE USING GIST` com `tstzrange`). O usuário do banco precisa ter permissão para
> instalar extensões confiáveis.

## Segurança e convenções

As regras permanentes do projeto estão em [`AGENTS.md`](./AGENTS.md). Em resumo:

- deny by default; toda rota de negócio vive em `/api/private/*` com RBAC;
- o web nunca acessa o banco;
- senhas com scrypt nativo e tokens de sessão sem armazenamento local no browser;
- respostas sempre validadas por Zod, sem `SELECT *`;
- cookies `HttpOnly`, `Secure`, `SameSite` e rotação de refresh token;
- endereços sempre por FK de estado/cidade, com validação no backend;
- CPF/CNPJ normalizados e validados por dígitos verificadores;
- reservas protegidas por `tstzrange` + índice GiST + `EXCLUDE USING GIST`;
- toda mudança de banco vira migration versionada;
- branch de trabalho: **`develop`**.

## Verificação

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
```
