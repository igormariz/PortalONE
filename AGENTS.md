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

### 2.1 Cadastros, localidades e pessoas

- A base oficial de estados e municípios é estática em
  `apps/api/src/db/data/brazil-locations.json`. Nunca consulte o IBGE em runtime nem no
  boot; atualize o arquivo de forma versionada e copie-o para `dist/db/data` no build.
- Endereços usam sempre FKs de estado/cidade. Nunca armazene cidade/estado como texto
  livre. O backend deve validar que `address_city_id` pertence a `address_state_id`.
- Pessoas podem ser PF, PJ ou as duas coisas no mesmo registro (`is_pf` e
  `is_pj`). Não existe um tipo combinado separado; a UI exibe badges PF e PJ
  independentes. A constraint `CHECK (is_pf = true OR is_pj = true)` é obrigatória.
  Regras:
  - PF exige `name`;
  - PJ exige `trade_name` ou `legal_name`;
  - quando ambos estão ativos, os dois conjuntos de dados coexistem no registro;
  - `displayName` é calculado na API, nunca persistido.
- **Toda conta em `users` deve ter vínculo 1:1 obrigatório com `people` via
  `person_id` (unique + `ON DELETE RESTRICT`)**. `users` guarda apenas dados de acesso
  (e-mail de login, senha, status, sessões, perfis). Nome, documentos, contatos e endereço
  vêm exclusivamente de `people`; nunca recrie `users.name` nem duplique dados pessoais.
- A API resolve o nome do usuário autenticado/ator de auditoria por `people.name`, com
  fallback para `trade_name`/`legal_name`. Listagens de usuários retornam o resumo da
  pessoa vinculada.
- Ao criar usuário, a pessoa deve existir e ainda não possuir conta. Use o filtro
  `withoutUser=true` de `/people` para o seletor. O e-mail de login pode diferir do e-mail
  de contato da pessoa.
- CPF/CNPJ são armazenados somente com dígitos, validados por dígitos verificadores e
  protegidos por índices únicos parciais (`WHERE cpf/cnpj IS NOT NULL`). O mesmo vale
  para CPF de representante legal quando aplicável.
- Seed idempotente deve manter catálogo de permissões, perfis, classificações de pessoas,
  tipos de locais e localidades sem duplicar registros. Perfis padrão podem receber novas
  permissões em boots futuros sem sobrescrever dados de negócio.
- Configurações padrão (`is_system`/itens de seed) não podem ser excluídas; configurações
  vinculadas a pessoas/locais também não.
- Criação, edição e alteração de status de Pessoas, Locais e Configurações devem gerar
  `audit_logs`.

### 2.2 CRM / Kanban

- O funil é configurável em `crm_stages`; cada etapa pode gerar uma `STAGE_TASK`
  automática (`crm_lead_activities`) com prazo em dias e instruções.
- Avançar etapa é protegido no backend (`409`): tarefa `STAGE_TASK` aberta, orçamento
  ausente ou orçamento aprovado ausente bloqueiam a movimentação conforme a configuração
  da etapa. Nunca confie apenas no bloqueio visual do Kanban.
- Ao entrar em uma etapa com tarefa automática, crie a tarefa somente se não houver outra
  aberta para a mesma etapa. Perder/reabrir e retroceder etapa precisam gerar histórico.
- Orçamentos/projetos são versionados por `(lead_id, kind, version_number)` e somente um
  documento aprovado por tipo/lead é permitido (índice único parcial). Aprovar orçamento
  atualiza `crm_leads.estimated_value_cents`.
- O checklist de contrato é calculado no backend (`contractReadiness`), nunca no cliente,
  e deve considerar PF/PJ combináveis, escolha explícita de tipo de contrato, dados do
  evento, orçamento aprovado e projeto anexado. Para PJ, Nome completo e CPF do
  Representante Legal são obrigatórios.
- O funil canônico possui etapas `TRIAGE`, `NORMAL`, `CLOSING`, `WON` e `LOST`. Avanços
  devem passar pelo motor central de `auto_advance_trigger`; não duplique regras nas
  rotas. Lead sem produtor fica em Triagem e só recebe tarefa após atribuição.
- `crm_lead_collaborators` concede edição total do lead, tarefas, documentos e contratos
  vinculados, mesmo sem `crm:manage`. `canEditLead` é a fonte de verdade e deve ser
  reaplicada em toda rota de escrita relacionada ao lead.
- CPF/CNPJ duplicado retorna `409 PERSON_DOCUMENT_DUPLICATE` com `field` e
  `existingPerson`; nunca revele o cadastro existente sem essa estrutura prevista no
  schema compartilhado.
- O contrato só vira `SIGNED` pelo upload do PDF assinado real após aprovação para
  assinatura. O upload conclui a tarefa do Fechamento, move o lead para `WON`, preenche
  `won_at` e grava o arquivo privado em `UPLOAD_DIR/contracts/<contractId>/signed`.

### 2.3 Contratos e modelos

- `contract_templates` guarda modelos públicos/privados. Toda leitura/escrita deve aplicar
  a regra de visibilidade: `PRIVATE` de terceiros é invisível para quem não tem
  `settings:manage`; acesso direto retorna `404` para não vazar existência.
- `body_html`, `header_html` e `footer_html` sempre passam pela allowlist de
  `sanitizeContractHtml`; nunca salve HTML bruto do editor.
- PDFs são renderizados no servidor com Chromium (`playwright-core`), margens A4,
  sanitização, substituição de variáveis e injeção de assets locais como `data:` URI.
  Intercepte e bloqueie qualquer requisição externa do navegador headless (proteção SSRF).
- Imagens do editor ficam em `contract_assets` e `UPLOAD_DIR/contracts/assets`, com
  validação de MIME + extensão + magic bytes e download exclusivamente autenticado.
- Contratos de lead são versionados: `contracts` possui no máximo um registro não cancelado
  por lead e `contract_versions` possui no máximo um `is_current = true` e um `DRAFT` por
  contrato (índices únicos parciais). Nunca remova essas constraints.
- `PATCH` de versão salva apenas rascunho e nunca altera `is_current`. Apenas
  `POST .../finalize` valida foto + ficha técnica, trava a versão (`FINALIZED`) e a torna o
  Contrato Atual. Versão finalizada retorna `409` em qualquer tentativa de edição.
- O número `ONE-AAAA-0001` é alocado pelo contador atômico `contract_number_sequences`.
  Não gere números com `MAX()` + insert fora de transação.
- O PDF de versão inclui o Anexo Técnico (fotos + ficha) quando `append_technical_annex`
  e adiciona o selo de rascunho enquanto a versão não for finalizada.
- Excluir modelo usado por versões de contrato deve retornar `409` para preservar o
  histórico; `source_template_id` usa `ON DELETE SET NULL` como defesa adicional.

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
- Access token JWT fica **somente em memória** no frontend. O refresh token é opaco,
  armazenado apenas como hash no banco e rotacionado a cada uso.
- Senhas usam `scrypt` nativo do Node (nunca bcrypt/argon2 nativos) com salt aleatório e
  comparação em tempo constante. Nunca adicione credenciais fixas ao repositório.
- Rotas privadas revalidam sessão, usuário ativo e permissões efetivas no banco em toda
  requisição; não use cache de autorização que atrase revogações.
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
- PDFs de orçamento/projeto do CRM ficam em
  `UPLOAD_DIR/crm/leads/<leadId>/{budgets,projects}/<uuid>.pdf`, com limite de 20 MB,
  validação de MIME + extensão + assinatura `%PDF-` e download somente pela rota privada
  `GET /api/private/crm/leads/:leadId/documents/:docId/file` com `crm:read`.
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
  - login inválido não revela existência de e-mail; refresh token é de uso único;
  - usuário desativado perde acesso imediatamente, mesmo com JWT ainda válido;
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
  app.ts                 # composição do Fastify (CORS, cookies, rate limit, erros)
  server.ts              # seed + listen + shutdown
  env.ts                 # validação das variáveis de ambiente
  auth/                  # scrypt, JWT, cookies, auth context e RBAC
  db/client.ts           # Pool pg + Drizzle
  db/migrate.ts          # runner de migrations (boot)
  db/seed.ts             # permissões, perfis, IBGE e configurações iniciais
  db/data/               # JSON estático do IBGE (copiado para dist)
  db/schema/             # tabelas Drizzle
  db/migrations/         # SQL versionado gerado pelo drizzle-kit
  modules/               # auth, usuários, perfis, pessoas, locais, settings, auditoria, crm, contracts
  routes/public/         # /api/public/* (health e auth público)
  routes/private/        # /api/private/* (auth, usuários, perfis, pessoas, locais, settings, crm, contracts, auditoria)

apps/web/src/
  auth/                  # AuthProvider, usePermission
  components/ui/         # componentes shadcn/ui
  components/locations/  # AddressFields e seletores IBGE
  components/people/     # PersonFormModal reutilizável
  components/venues/     # VenueFormModal reutilizável
  components/crm/        # Kanban, detalhe do lead, pickers e documentos versionados
  components/contracts/  # editor Word-like, assets autenticados, QR Code e painel A4
  components/layout/     # sidebar desktop, drawer mobile, troca de senha
  hooks/                 # dados/UI, localidades, debounce
  lib/                   # API client, env, format, máscaras, localidades
  pages/                 # login, dashboard, crm, modelos-contrato, pessoas, locais, usuários, perfis, settings, auditoria

packages/shared/src/     # schemas Zod + tipos compartilhados
```

- Use os aliases `@/` no web e importe contratos de `@portalone/shared`.
- Ao criar um endpoint, defina o schema de resposta em `packages/shared` e reutilize-o no
  backend e no frontend.
- Toda rota registrada em `routes/private` herda o hook global de autenticação. Use
  `requirePermission('<modulo:acao>')` em cada rota e adicione o código ao catálogo/seed
  antes de utilizá-lo.
- Roles/perfis e permissões efetivas são consultados no banco a cada requisição privada.
  O perfil `admin` deve manter todas as permissões do catálogo.
- O primeiro admin só é criado pelo seed quando não existe nenhum usuário e as variáveis
  `BOOTSTRAP_ADMIN_*` estão definidas. Nunca inclua senha de bootstrap no código.
- Ao adicionar permissões ao catálogo, atualize também os perfis padrão no seed de forma
  idempotente (`admin` sempre recebe todas) e restrinja as rotas com
  `requirePermission`/`requireAnyPermission`.
- UI é **mobile-first**: use drawer abaixo de `lg`, cards em vez de tabelas abaixo de `md`,
  alvos de toque mínimos de 44px, `overflow-x-hidden` e modais longos com cabeçalho/rodapé
  fixos e corpo rolável. Teste em 390x844 e 1440x900 antes de concluir.

## 7. Deploy (EasyPanel / Docker)

- Contexto de build dos dois serviços é a **raiz do repositório**:
  - API: Dockerfile `apps/api/Dockerfile`.
  - Web: Dockerfile `apps/web/Dockerfile`.
- A imagem da API roda migrations pendentes e inicia o servidor compilado no `CMD`.
  Não dependa de comandos interativos no boot. O seed idempotente roda no startup.
- Variáveis obrigatórias da API: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `PORT`,
  `UPLOAD_DIR`. Em produção use `COOKIE_SECURE=true` e configure `COOKIE_SAME_SITE`.
- Primeiro boot: defina `BOOTSTRAP_ADMIN_EMAIL` e `BOOTSTRAP_ADMIN_PASSWORD` fortes apenas
  enquanto não houver usuários; remova-as depois.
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
4. Regras de endereço/CPF/CNPJ/PF-PJ combináveis, vínculo users↔people e exclusão de
   configurações estão cobertas.
5. Testes críticos passam, incluindo 401/403, imediata revogação de sessão e conflito de
   reserva quando aplicáveis.
6. `pnpm typecheck` e `pnpm build` passam sem erros.
7. Layout validado em 390x844 e 1440x900 sem overflow horizontal.
8. Nenhum segredo, upload ou artefato de build foi commitado.

## 9. Universidade ONE — Atualização Obrigatória do Manual

A área **Universidade ONE** (`/universidade-one` e `/universidade-one/manual`) é a
documentação oficial do Portal ONE. Manter o manual sincronizado com o sistema é
**critério de aceite obrigatório** de qualquer entrega futura:

1. Sempre que uma entrega criar, alterar ou remover páginas, abas/sub-abas, campos,
   botões, popups, status, tags, atalhos ou permissões RBAC, atualize o(s) arquivo(s)
   correspondente(s) em `apps/web/src/data/university-manual/` (incluindo campos,
   botões, status e passo a passo) e atualize o metadado `lastUpdated` do módulo e
   `UNIVERSITY_MANUAL_LAST_UPDATED` em `apps/web/src/data/university-manual/index.ts`.
2. Sempre que a alteração modificar visualmente uma tela documentada, regerar o(s)
   print(s) afetado(s) em `apps/web/public/universidade-one/manual/` executando
   `scripts/generate-manual-screenshots.mjs` e validar no Playwright que todas as
   imagens do manual continuam carregando sem erro (`complete === true` e
   `naturalWidth > 0`, zero imagens quebradas).
3. Manter a proibição de termos vetados também nos textos do manual: nunca usar
   `Patrimônio`/`patrimonial`/`Conjunto(s)`, `Sou dono`/`Sou colab`,
   `Família`/`família` ou referências a `Acessórios`. Use sempre a terminologia
   oficial (`Lista de equipamentos`, `Kits de equipamentos`, `Cases`, `Equipamentos`,
   `Unidades`).
4. A rota `/universidade-one` é protegida apenas por autenticação de sessão e deve
   continuar acessível a qualquer usuário autenticado, sem exigir permissão
   administrativa. O botão `Universidade ONE` permanece no rodapé do menu lateral
   esquerdo nos modos expandido, retrátil e drawer mobile.
5. Todo texto do manual e da interface da Universidade ONE deve usar **linguagem
   simples voltada ao usuário final** (auxiliares, técnicos, coordenadores, logística,
   armazém, comercial e financeiro). É proibido citar nomes de tabelas/colunas do banco,
   códigos de enum em `SNAKE_CASE` (ex.: `IN_REVIEW`, `BLUE_BLOCKED`), nomes internos de
   campos em `camelCase` (ex.: `referenceYear`, `hasFile`, `autoCheckStatus`,
   `feeCents`), códigos ou rotas de API (`/api/...`), códigos HTTP (`400`, `401`, `403`,
   `404`, `409`, `413`, `500`), termos de infraestrutura (`SSE`, `RBAC`, `API`,
   `backend`, `frontend`, `JSON`, `UUID`, `slug`, `token`) e anglicismos técnicos de
   interface (`placeholder`, `DatePicker`, `checkbox`, `badge`, `pill`, `spinner`,
   `eyebrow`, `inline`, `desktop`, `mobile`, `modal`, `popup`, `drawer`, `tooltip`,
   `dropdown`, `toggle`, `switch`, `headline`, `reload`, `lightbox`, `mono`). Use sempre
   os nomes e textos exatos que aparecem na tela, em português do dia a dia, e troque
   “Rotas no sistema” por “Onde encontrar no menu” e “Permissões RBAC” por “Quem pode
   acessar”. Placeholders de código como `{n}`, `{código}`, `{motivo}` ou `{X}` também
   são proibidos: escreva exemplos concretos em português.
