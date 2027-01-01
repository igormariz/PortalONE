#!/usr/bin/env node
/**
 * Gera os prints reais do Manual Completo do Portal ONE (Universidade ONE).
 *
 * Fluxo:
 * 1. Sobe o PostgreSQL 18 local (se necessário) e cria um banco temporário limpo.
 * 2. Aplica as migrations e inicia a API compilada com seed/bootstrap de um admin de teste.
 * 3. Popula o banco temporário com dados realistas e determinísticos.
 * 4. Inicia o Vite dev server apontando para a API temporária.
 * 5. Captura as telas reais com Playwright (Chromium) em desktop/mobile.
 * 6. Encerra serviços, remove o banco temporário e os uploads temporários.
 *
 * Uso: node scripts/generate-manual-screenshots.mjs
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID, scryptSync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const tempRoot = 'C:\\Users\\igorm\\AppData\\Local\\Temp\\opencode';
const pgBin = process.env.PG_BIN || path.join(tempRoot, 'pg18', 'fresh', 'pgsql', 'bin');
const pgDataDir = process.env.PGDATA_DIR || path.join(tempRoot, 'pg18', 'pgdata-fresh');
const pgHost = '127.0.0.1';
const pgPort = '5432';
const pgUser = 'postgres';
const tempDbName = 'onedev_manual_shots';
const dbUrl = `postgresql://${pgUser}@${pgHost}:${pgPort}/${tempDbName}`;
const apiPort = 3107;
const webPort = 5174;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const webUrl = `http://127.0.0.1:${webPort}`;
const uploadDir = path.join(tempRoot, 'manual-shots-uploads');
const shotDir = path.join(repoRoot, 'apps', 'web', 'public', 'universidade-one', 'manual');
const chromePath =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const apiLogFile = path.join(tempRoot, 'manual-shots-api.log');
const webLogFile = path.join(tempRoot, 'manual-shots-web.log');
const adminEmail = 'manual.admin@portalone.local';
const adminPassword = 'Manual@2026';
const adminName = 'Marina Almeida';

const requireFromApi = createRequire(path.join(repoRoot, 'apps', 'api', 'package.json'));
const { Client } = requireFromApi('pg');
const { chromium } = requireFromApi('playwright-core');

function log(message) {
  console.log(`[manual-shots] ${message}`);
}

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
}

function pgEnv() {
  return { ...process.env, PGHOST: pgHost, PGPORT: pgPort, PGUSER: pgUser, PGPASSWORD: '' };
}

function apiEnv(extra = {}) {
  return {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(apiPort),
    DATABASE_URL: dbUrl,
    JWT_SECRET: 'manual-shots-jwt-secret-with-at-least-thirty-two-chars',
    CORS_ORIGIN: webUrl,
    UPLOAD_DIR: uploadDir,
    COOKIE_SECURE: 'false',
    COOKIE_SAME_SITE: 'lax',
    CHROMIUM_EXECUTABLE_PATH: chromePath,
    BOOTSTRAP_ADMIN_NAME: adminName,
    BOOTSTRAP_ADMIN_EMAIL: adminEmail,
    BOOTSTRAP_ADMIN_PASSWORD: adminPassword,
    LOG_LEVEL: 'warn',
    ...extra,
  };
}

async function waitForHttp(url, timeoutMs = 60000) {
  const start = Date.now();
  let lastError = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (response.ok) return response;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Timeout aguardando ${url}: ${lastError?.message ?? 'sem resposta'}`);
}

function assertPgRunning() {
  try {
    run(path.join(pgBin, 'pg_isready.exe'), ['-h', pgHost, '-p', pgPort, '-U', pgUser], {
      env: pgEnv(),
    });
    return true;
  } catch {
    return false;
  }
}

let startedPg = false;
const children = [];
let pgClient = null;

async function startServices() {
  if (!assertPgRunning()) {
    log('Iniciando PostgreSQL 18 local...');
    const pgLog = path.join(tempRoot, 'manual-shots-pg.log');
    run(
      path.join(pgBin, 'pg_ctl.exe'),
      ['-D', pgDataDir, '-l', pgLog, '-o', '-p 5432', 'start'],
      { stdio: 'ignore' },
    );
    startedPg = true;
    for (let i = 0; i < 30; i += 1) {
      if (assertPgRunning()) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    if (!assertPgRunning()) throw new Error('PostgreSQL não respondeu após iniciar.');
  }

  const adminClient = new Client({
    connectionString: `postgresql://${pgUser}@${pgHost}:${pgPort}/postgres`,
  });
  await adminClient.connect();
  await adminClient.query(`DROP DATABASE IF EXISTS ${tempDbName} WITH (FORCE)`);
  await adminClient.query(`CREATE DATABASE ${tempDbName}`);
  await adminClient.end();
  log(`Banco temporário ${tempDbName} criado.`);

  fs.rmSync(uploadDir, { recursive: true, force: true });
  fs.mkdirSync(uploadDir, { recursive: true });

  log('Aplicando migrations...');
  run(
    process.execPath,
    [path.join(repoRoot, 'apps', 'api', 'dist', 'db', 'migrate.js')],
    { cwd: repoRoot, env: apiEnv(), stdio: ['ignore', 'pipe', 'pipe'] },
  );

  fs.writeFileSync(apiLogFile, '');
  const apiOut = fs.openSync(apiLogFile, 'a');
  const api = spawn(process.execPath, [path.join(repoRoot, 'apps', 'api', 'dist', 'server.js')], {
    cwd: repoRoot,
    env: apiEnv(),
    stdio: ['ignore', apiOut, apiOut],
  });
  children.push({ name: 'api', child: api });
  await waitForHttp(`${apiUrl}/api/public/health`, 60000);
  log('API temporária online.');

  fs.writeFileSync(webLogFile, '');
  const webOut = fs.openSync(webLogFile, 'a');
  const web = spawn(
    process.execPath,
    [
      path.join(repoRoot, 'apps', 'web', 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      String(webPort),
      '--strictPort',
    ],
    {
      cwd: path.join(repoRoot, 'apps', 'web'),
      env: { ...process.env, VITE_API_URL: apiUrl },
      stdio: ['ignore', webOut, webOut],
    },
  );
  children.push({ name: 'web', child: web });
  await waitForHttp(webUrl, 60000);
  log('Web temporária online.');
}

function makeCpf(base9) {
  const digits = base9.split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += digits[i] * (10 - i);
  let d1 = (sum * 10) % 11;
  if (d1 === 10) d1 = 0;
  digits.push(d1);
  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += digits[i] * (11 - i);
  let d2 = (sum * 10) % 11;
  if (d2 === 10) d2 = 0;
  digits.push(d2);
  return digits.join('');
}

function makeCnpj(base12) {
  const digits = base12.split('').map(Number);
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += digits[i] * w1[i];
  let r = sum % 11;
  digits.push(r < 2 ? 0 : 11 - r);
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  sum = 0;
  for (let i = 0; i < 13; i += 1) sum += digits[i] * w2[i];
  r = sum % 11;
  digits.push(r < 2 ? 0 : 11 - r);
  return digits.join('');
}

function hashPassword(password) {
  const salt = Buffer.from('1234567890123456');
  const derived = scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

function minimalPdf(title) {
  const body = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 70>>stream\nBT /F1 18 Tf 72 760 Td (${title.replace(/[()\\]/g, '')}) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`;
  return Buffer.from(body, 'latin1');
}

async function seedDatabase() {
  log('Populando dados realistas no banco temporário...');
  const db = new Client({ connectionString: dbUrl });
  await db.connect();
  pgClient = db;
  const q = (text, params = []) => db.query(text, params);
  const insert = async (table, data) => {
    const keys = Object.keys(data);
    const cols = keys.map((key) => `"${key}"`).join(', ');
    const values = keys.map((_, index) => `$${index + 1}`).join(', ');
    const result = await q(
      `INSERT INTO "${table}" (${cols}) VALUES (${values}) RETURNING *`,
      keys.map((key) => data[key]),
    );
    return result.rows[0];
  };

  await q('BEGIN');
  try {
    // ------------------------------------------------------------------
    // Base: admin do bootstrap e catálogos do seed
    // ------------------------------------------------------------------
    const adminRow = (
      await q(
        `SELECT u.id AS user_id, u.person_id, p.name
           FROM users u JOIN people p ON p.id = u.person_id
          ORDER BY u.created_at ASC LIMIT 1`,
      )
    ).rows[0];
    if (!adminRow) throw new Error('Admin do bootstrap não foi criado pelo seed.');
    const adminUserId = adminRow.user_id;
    const adminPersonId = adminRow.person_id;
    await q(
      `UPDATE people
          SET name = $2, cpf = $3, email = $4, phones = $5::jsonb,
              profession_role = 'Diretora de Operações', updated_at = now()
        WHERE id = $1`,
      [
        adminPersonId,
        adminName,
        makeCpf('123456789'),
        'marina@portalone.com.br',
        JSON.stringify([{ number: '11987654321', label: 'Celular' }]),
      ],
    );

    const roleRows = (await q('SELECT id, slug FROM roles')).rows;
    const roleBySlug = Object.fromEntries(roleRows.map((row) => [row.slug, row.id]));
    const categoryRows = (await q('SELECT id, slug FROM person_categories')).rows;
    const categoryBySlug = Object.fromEntries(categoryRows.map((row) => [row.slug, row.id]));
    const venueTypeRows = (await q('SELECT id, slug FROM venue_types')).rows;
    const venueTypeBySlug = Object.fromEntries(venueTypeRows.map((row) => [row.slug, row.id]));
    const stageRows = (await q('SELECT id, slug, name, auto_task_title, auto_task_instructions, auto_task_deadline_days, require_observation_to_complete, auto_task_enabled FROM crm_stages')).rows;
    const stageBySlug = Object.fromEntries(stageRows.map((row) => [row.slug, row]));
    const eventTypeRows = (await q('SELECT id, slug, name FROM crm_event_types')).rows;
    const eventTypeBySlug = Object.fromEntries(eventTypeRows.map((row) => [row.slug, row.id]));
    const sourceRows = (await q('SELECT id, slug FROM crm_lead_sources')).rows;
    const sourceBySlug = Object.fromEntries(sourceRows.map((row) => [row.slug, row.id]));
    const lossReasonRows = (await q('SELECT id, slug FROM crm_loss_reasons')).rows;
    const lossReasonBySlug = Object.fromEntries(lossReasonRows.map((row) => [row.slug, row.id]));

    await q(
      `INSERT INTO crm_event_complexities (name, sort_order, is_active)
       VALUES ('Baixa', 10, true), ('Média', 20, true), ('Alta', 30, true), ('Extrema', 40, true)
       ON CONFLICT DO NOTHING`,
    );
    const complexityRows = (await q('SELECT id, name FROM crm_event_complexities')).rows;
    const complexityByName = Object.fromEntries(complexityRows.map((row) => [row.name, row.id]));

    await q(
      `INSERT INTO crm_event_lines (slug, name, is_active, sort_order)
       VALUES ('one-nice-experience', 'One Nice Experience', true, 70),
              ('pink', 'Pink', true, 80),
              ('cenica', 'Cênica', true, 90)
       ON CONFLICT (slug) DO NOTHING`,
    );
    const eventLineRows = (await q('SELECT id, slug FROM crm_event_lines')).rows;
    const eventLineBySlug = Object.fromEntries(eventLineRows.map((row) => [row.slug, row.id]));

    const stateRow = (await q(`SELECT id FROM states WHERE uf = 'SP' LIMIT 1`)).rows[0];
    const stateId = stateRow.id;
    const cityRow =
      (
        await q(
          `SELECT id FROM cities WHERE state_id = $1 AND name ILIKE 'São Paulo' ORDER BY name LIMIT 1`,
          [stateId],
        )
      ).rows[0] ??
      (await q('SELECT id FROM cities WHERE state_id = $1 ORDER BY name LIMIT 1', [stateId])).rows[0];
    const cityId = cityRow.id;

    // Job roles / funções
    const techRoleId = (
      await q(
        `INSERT INTO user_job_roles (name, slug, sort_order, is_system, is_active, is_technical_execution)
         VALUES ('Técnico de Execução', 'tecnico-execucao', 35, false, true, true)
         ON CONFLICT (slug) DO UPDATE SET is_technical_execution = true
         RETURNING id`,
      )
    ).rows[0].id;
    const jobRoleBySlug = Object.fromEntries(
      (await q('SELECT id, slug FROM user_job_roles')).rows.map((row) => [row.slug, row.id]),
    );

    const functionDefs = [
      { key: 'tech1', roleId: techRoleId, level: 1, fixed: 28000, travel: 6000, dates: 8 },
      { key: 'tech2', roleId: techRoleId, level: 2, fixed: 38000, travel: 8000, dates: 10 },
      { key: 'tech3', roleId: techRoleId, level: 3, fixed: 52000, travel: 10000, dates: 12 },
      { key: 'coord1', roleId: jobRoleBySlug.coordenador, level: 1, fixed: 90000, travel: 15000, dates: 6 },
      { key: 'coord2', roleId: jobRoleBySlug.coordenador, level: 2, fixed: 120000, travel: 20000, dates: 8 },
    ];
    const jobFunctionByKey = {};
    for (const def of functionDefs) {
      const existing = await q(
        `SELECT id FROM user_job_functions WHERE role_id = $1 AND level = $2`,
        [def.roleId, def.level],
      );
      let id = existing.rows[0]?.id;
      if (!id) {
        id = (
          await insert('user_job_functions', {
            id: randomUUID(),
            role_id: def.roleId,
            level: def.level,
            fixed_fee_cents: def.fixed,
            travel_extra_cents: def.travel,
            fixed_dates_per_month: def.dates,
            mission: 'Executar com excelência técnica as etapas de montagem, operação e desmontagem dos eventos.',
            technical_requirements: 'Conhecimento em sistemas de LED, áudio e iluminação; postura proativa e comunicação clara.',
            main_responsibilities: 'Montar, operar e desmontar equipamentos conforme projeto técnico e orientações do coordenador.',
            behavioral_competencies: 'Trabalho em equipe, pontualidade e cuidado com o equipamento.',
            is_active: true,
          })
        ).id;
      }
      jobFunctionByKey[def.key] = id;
    }

    // ------------------------------------------------------------------
    // Pessoas
    // ------------------------------------------------------------------
    const insertPerson = async (person, categorySlugs = []) => {
      const id = person.id ?? randomUUID();
      const data = {
        id,
        is_pf: person.isPf ?? true,
        is_pj: person.isPj ?? false,
        is_active: true,
        name: person.name ?? null,
        cpf: person.cpf ?? null,
        profession_role: person.professionRole ?? null,
        trade_name: person.tradeName ?? null,
        legal_name: person.legalName ?? null,
        cnpj: person.cnpj ?? null,
        is_simples_nacional: person.simplesNacional ?? null,
        legal_rep_name: person.legalRepName ?? null,
        legal_rep_cpf: person.legalRepCpf ?? null,
        legal_rep_email: person.legalRepEmail ?? null,
        legal_rep_phone: person.legalRepPhone ?? null,
        legal_rep_role: person.legalRepRole ?? null,
        email: person.email ?? null,
        phones: JSON.stringify(
          person.phone ? [{ number: person.phone.replace(/\D/g, ''), label: 'Celular' }] : [],
        ),
        website_social: person.websiteSocial ?? null,
        address_zip_code: person.zipCode ?? '01417000',
        address_street: person.street ?? 'Rua das Acácias',
        address_number: person.number ?? '120',
        address_complement: person.complement ?? null,
        address_neighborhood: person.neighborhood ?? 'Jardim Paulista',
        address_state_id: stateId,
        address_city_id: cityId,
        extra_contacts: JSON.stringify(person.extraContacts ?? []),
        notes: person.notes ?? null,
        created_at: person.createdAt ?? new Date().toISOString(),
        updated_at: person.updatedAt ?? new Date().toISOString(),
      };
      await insert('people', data);
      for (const slug of categorySlugs) {
        const categoryId = categoryBySlug[slug];
        if (categoryId) {
          await q(
            `INSERT INTO person_category_links (person_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, categoryId],
          );
        }
      }
      return id;
    };

    const people = {};
    people.helena = await insertPerson(
      {
        name: 'Helena Prado',
        cpf: makeCpf('529982247'),
        email: 'helena.prado@email.com',
        phone: '(11) 98877-1020',
        notes: 'Cliente recorrente da linha Cênica. Prefere contato por WhatsApp.',
      },
      ['cliente'],
    );
    people.mariana = await insertPerson(
      {
        name: 'Mariana Lopes',
        cpf: makeCpf('390533447'),
        email: 'mariana.lopes@email.com',
        phone: '(11) 97766-2040',
      },
      ['cliente'],
    );
    people.festival = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'Festival de Verão',
        legalName: 'Festival de Verão Produções Ltda',
        cnpj: makeCnpj('112223330001'),
        email: 'contato@festivaldeverao.com.br',
        phone: '(11) 3344-5566',
        legalRepName: 'Rafael Prado',
        legalRepCpf: makeCpf('111444777'),
        legalRepEmail: 'rafael@festivaldeverao.com.br',
        legalRepPhone: '(11) 99888-4455',
        legalRepRole: 'Sócio-diretor',
        street: 'Av. Brigadeiro Faria Lima',
        number: '2100',
        neighborhood: 'Itaim Bibi',
        zipCode: '04538133',
        simplesNacional: false,
        notes: 'Produtora responsável pelo Festival de Verão 2026 no Mirante Hall.',
      },
      ['cliente'],
    );
    people.techNova = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'TechNova',
        legalName: 'TechNova Sistemas S.A.',
        cnpj: makeCnpj('223334440001'),
        email: 'eventos@technovasistemas.com.br',
        phone: '(11) 3555-7788',
        legalRepName: 'Carlos Mendes',
        legalRepCpf: makeCpf('234567891'),
        legalRepEmail: 'carlos.mendes@technovasistemas.com.br',
        legalRepPhone: '(11) 99666-1122',
        legalRepRole: 'Diretor de Marketing',
        simplesNacional: false,
        notes: 'Cliente corporativo. Contratação via departamento de marketing.',
      },
      ['cliente'],
    );
    people.grupoSete = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'Grupo Sete',
        legalName: 'Grupo Sete Participações S.A.',
        cnpj: makeCnpj('334445550001'),
        email: 'compras@gruposete.com.br',
        phone: '(11) 3000-7070',
        legalRepName: 'Fernanda Lima',
        legalRepCpf: makeCpf('345678912'),
        legalRepEmail: 'fernanda.lima@gruposete.com.br',
        legalRepPhone: '(11) 99777-3311',
        legalRepRole: 'Gerente de Eventos',
      },
      ['cliente'],
    );
    people.institutoAurora = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'Instituto Aurora',
        legalName: 'Instituto Aurora Cultura e Educação',
        cnpj: makeCnpj('445556660001'),
        email: 'projetos@institutoaurora.org.br',
        phone: '(11) 3222-9090',
        legalRepName: 'Luciana Ferraz',
        legalRepCpf: makeCpf('456789123'),
        legalRepEmail: 'luciana@institutoaurora.org.br',
        legalRepPhone: '(11) 99888-1290',
        legalRepRole: 'Coordenadora de Projetos',
        simplesNacional: true,
      },
      ['cliente'],
    );
    people.bruno = await insertPerson(
      {
        name: 'Bruno Tavares',
        cpf: makeCpf('567891234'),
        email: 'bruno.tavares@email.com',
        phone: '(31) 98888-4455',
        notes: 'Formando responsável pela comissão de formatura.',
      },
      ['cliente'],
    );
    people.marcela = await insertPerson(
      {
        name: 'Marcela Duarte',
        cpf: makeCpf('678912345'),
        email: 'marcela.duarte@email.com',
        phone: '(11) 96666-7788',
      },
      ['cliente'],
    );
    people.patricia = await insertPerson(
      {
        name: 'Patrícia Nogueira',
        cpf: makeCpf('789123456'),
        email: 'patricia.nogueira@email.com',
        phone: '(11) 95555-3322',
      },
      ['cliente'],
    );
    people.lumiere = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'Agência Lumière',
        legalName: 'Agência Lumière Eventos Ltda',
        cnpj: makeCnpj('556667770001'),
        email: 'atendimento@agencialumiere.com.br',
        phone: '(11) 3444-8080',
        legalRepName: 'Isabela Fontes',
        legalRepCpf: makeCpf('891234567'),
        legalRepEmail: 'isabela@agencialumiere.com.br',
        legalRepPhone: '(11) 99444-5566',
        legalRepRole: 'Sócia-fundadora',
      },
      ['assessoria'],
    );
    people.camila = await insertPerson(
      {
        name: 'Camila Souza',
        cpf: makeCpf('901234567'),
        email: 'camila.souza@portalone.local',
        phone: '(11) 91234-1001',
        professionRole: 'Técnica de LED',
      },
      ['colaborador'],
    );
    people.lucas = await insertPerson(
      {
        name: 'Lucas Martins',
        cpf: makeCpf('912345678'),
        email: 'lucas.martins@portalone.local',
        phone: '(11) 91234-1002',
        professionRole: 'Auxiliar técnico',
      },
      ['colaborador'],
    );
    people.beatriz = await insertPerson(
      {
        name: 'Beatriz Nogueira',
        cpf: makeCpf('923456789'),
        email: 'beatriz.nogueira@portalone.local',
        phone: '(11) 91234-1003',
        professionRole: 'Técnica de iluminação',
      },
      ['colaborador'],
    );
    people.diego = await insertPerson(
      {
        name: 'Diego Ferreira',
        cpf: makeCpf('934567891'),
        email: 'diego.ferreira@portalone.local',
        phone: '(11) 91234-1004',
        professionRole: 'Técnico de áudio',
      },
      ['colaborador'],
    );
    people.juliana = await insertPerson(
      {
        name: 'Juliana Costa',
        cpf: makeCpf('945678912'),
        email: 'juliana.costa@portalone.local',
        phone: '(11) 91234-1005',
        professionRole: 'Coordenadora de campo',
      },
      ['colaborador'],
    );
    people.rosa = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'Rosa Produções Artísticas',
        legalName: 'Rosa Produções Artísticas Ltda',
        cnpj: makeCnpj('667778880001'),
        email: 'financeiro@rosaproducoes.com.br',
        phone: '(11) 3777-2020',
        legalRepName: 'Rosa Almeida',
        legalRepCpf: makeCpf('456123789'),
        legalRepEmail: 'rosa@rosaproducoes.com.br',
        legalRepPhone: '(11) 99111-2020',
        legalRepRole: 'Sócia-proprietária',
        simplesNacional: false,
      },
      ['colaborador', 'fornecedor'],
    );

    const passwordHash = hashPassword(adminPassword);
    const insertUser = async (personId, email, roleSlugs, jobFunction) => {
      const user = await insert('users', {
        id: randomUUID(),
        person_id: personId,
        email,
        password_hash: passwordHash,
        is_active: true,
        last_login_at: new Date().toISOString(),
      });
      for (const slug of roleSlugs) {
        const roleId = roleBySlug[slug];
        if (roleId) {
          await q(
            `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [user.id, roleId],
          );
        }
      }
      if (jobFunction) {
        await insert('user_job_function_assignments', {
          id: randomUUID(),
          user_id: user.id,
          job_function_id: jobFunction.id,
          role_id: jobFunction.roleId,
        });
      }
      return user.id;
    };

    const users = {};
    users.camila = await insertUser(people.camila, 'camila.souza@portalone.local', ['tecnico'], {
      id: jobFunctionByKey.tech2,
      roleId: techRoleId,
    });
    users.lucas = await insertUser(people.lucas, 'lucas.martins@portalone.local', ['tecnico'], {
      id: jobFunctionByKey.tech1,
      roleId: techRoleId,
    });
    users.beatriz = await insertUser(people.beatriz, 'beatriz.nogueira@portalone.local', ['tecnico'], {
      id: jobFunctionByKey.tech3,
      roleId: techRoleId,
    });
    users.diego = await insertUser(people.diego, 'diego.ferreira@portalone.local', ['tecnico'], {
      id: jobFunctionByKey.tech2,
      roleId: techRoleId,
    });
    users.juliana = await insertUser(people.juliana, 'juliana.costa@portalone.local', ['operacoes'], {
      id: jobFunctionByKey.coord1,
      roleId: jobRoleBySlug.coordenador,
    });
    users.rosa = await insertUser(people.rosa, 'financeiro@rosaproducoes.com.br', ['tecnico'], {
      id: jobFunctionByKey.tech2,
      roleId: techRoleId,
    });

    // ------------------------------------------------------------------
    // Configurações gerais
    // ------------------------------------------------------------------
    const companyCnpj = makeCnpj('778889990001');
    const companyLegalName = 'Portal ONE Produções Artísticas Ltda';
    await q(
      `UPDATE system_settings
          SET company_cnpj = $1, company_legal_name = $2,
              coordinator_allow_custom_datetime = true,
              updated_by_user_id = $3, updated_at = now()
        WHERE id = 1`,
      [companyCnpj, companyLegalName, adminUserId],
    );

    // ------------------------------------------------------------------
    // Locais
    // ------------------------------------------------------------------
    const venue1Id = randomUUID();
    const venue2Id = randomUUID();
    const venue3Id = randomUUID();
    await insert('venues', {
      id: venue1Id,
      name: 'Espaço Jardim das Flores',
      venue_type_id: venueTypeBySlug.cerimonial,
      is_active: true,
      is_travel: false,
      address_zip_code: '01417000',
      address_state_id: stateId,
      address_city_id: cityId,
      address_street: 'Rua das Acácias',
      address_number: '120',
      address_neighborhood: 'Jardim Paulista',
      address_complement: 'Portão B — Estacionamento com valet',
      google_maps_url: 'https://maps.google.com/?q=Espaco+Jardim+das+Flores+Sao+Paulo',
      created_by: adminUserId,
    });
    await insert('venues', {
      id: venue2Id,
      name: 'Mirante Hall Eventos',
      venue_type_id: venueTypeBySlug['centro-de-convencoes'],
      is_active: true,
      is_travel: false,
      address_zip_code: '04538133',
      address_state_id: stateId,
      address_city_id: cityId,
      address_street: 'Av. Brigadeiro Faria Lima',
      address_number: '2100',
      address_neighborhood: 'Itaim Bibi',
      address_complement: 'Acesso pela recepção do 3º andar',
      google_maps_url: 'https://maps.google.com/?q=Mirante+Hall+Eventos+Sao+Paulo',
      created_by: adminUserId,
    });
    await insert('venues', {
      id: venue3Id,
      name: 'Sítio Recanto Verde',
      venue_type_id: venueTypeBySlug['area-externa-sitio'],
      is_active: true,
      is_travel: true,
      address_zip_code: '06709000',
      address_state_id: stateId,
      address_city_id: cityId,
      address_street: 'Estrada do Sol',
      address_number: '450',
      address_neighborhood: 'Capela do Socorro',
      address_complement: null,
      google_maps_url: null,
      created_by: adminUserId,
    });

    // ------------------------------------------------------------------
    // Armazém: categorias, modelos, assets, cases, kits
    // ------------------------------------------------------------------
    const warehouseId = randomUUID();
    await insert('warehouses', {
      id: warehouseId,
      name: 'Galpão Central',
      unit_type: 'MATRIZ',
      has_warehouse: true,
      is_cost_center: true,
      cost_center_code: 'CC-MATRIZ',
      cnpj: '11222333000181',
      address_zip_code: '03047000',
      address_state_id: stateId,
      address_city_id: cityId,
      address_street: 'Rua do Parque',
      address_number: '350',
      address_neighborhood: 'Brás',
      address_complement: 'Galpão 2 — Doca 1',
      notes: 'Recebimento de 8h às 17h. Agendar carga e descarga com antecedência.',
      is_active: true,
      created_by: adminUserId,
    });
    const campinasId = randomUUID();
    await insert('warehouses', {
      id: campinasId,
      name: 'Filial Oeste',
      unit_type: 'FILIAL',
      has_warehouse: true,
      is_cost_center: false,
      cost_center_code: null,
      cnpj: null,
      address_zip_code: '13010000',
      address_state_id: stateId,
      address_city_id: cityId,
      address_street: 'Avenida das Nações',
      address_number: '1200',
      address_neighborhood: 'Centro',
      address_complement: 'Galpão 3',
      notes: 'Unidade de apoio para eventos no interior.',
      is_active: true,
      created_by: adminUserId,
    });
    await q(
      `INSERT INTO warehouse_contacts (warehouse_id, user_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING`,
      [warehouseId, adminUserId, users.camila],
    );
    await q(
      `INSERT INTO user_company_unit_permissions (user_id, unit_id, can_access_warehouse, module_permissions)
       VALUES ($1, $2, true, '{}'::jsonb), ($1, $3, true, '{}'::jsonb), ($4, $2, true, '{}'::jsonb)
       ON CONFLICT (user_id, unit_id) DO NOTHING`,
      [adminUserId, warehouseId, campinasId, users.camila],
    );

    const catLed = await insert('warehouse_categories', {
      id: randomUUID(),
      name: 'Painéis de LED',
      prefix: 'LED',
      color: '#F59E0B',
      description: 'Painéis, processadores e itens de vídeo.',
      is_active: true,
    });
    const catAudio = await insert('warehouse_categories', {
      id: randomUUID(),
      name: 'Áudio',
      prefix: 'AUD',
      color: '#3B82F6',
      description: 'Sistemas de som, caixas e cabos.',
      is_active: true,
    });
    const catIlum = await insert('warehouse_categories', {
      id: randomUUID(),
      name: 'Iluminação',
      prefix: 'ILU',
      color: '#8B5CF6',
      description: 'Moving heads, refletores e efeitos de palco.',
      is_active: true,
    });
    const catEstrutura = await insert('warehouse_categories', {
      id: randomUUID(),
      name: 'Estrutura',
      prefix: 'EST',
      color: '#10B981',
      description: 'Cases, estruturas e itens de apoio.',
      is_active: true,
    });

    const modelPainel = await insert('warehouse_item_models', {
      id: randomUUID(),
      category_id: catLed.id,
      warehouse_id: warehouseId,
      name: 'Painel LED P2.6 Indoor',
      brand: 'Absen',
      model_code: 'PL-P26',
      item_kind: 'EQUIPAMENTO',
      equipment_mode: 'EM_CASE',
      track_by_asset: true,
      bulk_stock_quantity: 0,
      description: 'Painel modular 500x500 mm com pitch 2.6 mm para montagem em case.',
      weight_kg: '6.500',
      height_cm: '60.00',
      length_cm: '60.00',
      width_cm: '9.00',
      power_watts: 45,
      is_active: true,
    });
    const modelProcessador = await insert('warehouse_item_models', {
      id: randomUUID(),
      category_id: catLed.id,
      warehouse_id: warehouseId,
      name: 'Processador NovaStar VX4S',
      brand: 'NovaStar',
      model_code: 'VX4S',
      item_kind: 'EQUIPAMENTO',
      equipment_mode: 'EM_CASE',
      track_by_asset: true,
      bulk_stock_quantity: 0,
      description: 'Processador de vídeo com escalonamento e controle de painéis LED.',
      weight_kg: '2.400',
      height_cm: '5.00',
      length_cm: '48.00',
      width_cm: '28.00',
      power_watts: 35,
      is_active: true,
    });
    const modelMoving = await insert('warehouse_item_models', {
      id: randomUUID(),
      category_id: catIlum.id,
      warehouse_id: warehouseId,
      name: 'Moving Beam 380W',
      brand: 'Moving Beam',
      model_code: 'MB-380',
      item_kind: 'EQUIPAMENTO',
      equipment_mode: 'INDIVIDUAL',
      track_by_asset: true,
      bulk_stock_quantity: 0,
      description: 'Moving head beam com lâmpada de 380W e gobo rotativo.',
      weight_kg: '18.000',
      height_cm: '42.00',
      length_cm: '38.00',
      width_cm: '30.00',
      power_watts: 380,
      is_active: true,
    });
    const modelSub = await insert('warehouse_item_models', {
      id: randomUUID(),
      category_id: catAudio.id,
      warehouse_id: warehouseId,
      name: 'Subwoofer Line Array 18"',
      brand: 'Line Array',
      model_code: 'SUB-18',
      item_kind: 'EQUIPAMENTO',
      equipment_mode: 'INDIVIDUAL',
      track_by_asset: true,
      bulk_stock_quantity: 0,
      description: 'Subwoofer ativo de 18 polegadas para reforço de graves.',
      weight_kg: '32.000',
      height_cm: '56.00',
      length_cm: '58.00',
      width_cm: '52.00',
      power_watts: 1200,
      is_active: true,
    });
    const modelCabo = await insert('warehouse_item_models', {
      id: randomUUID(),
      category_id: catAudio.id,
      warehouse_id: warehouseId,
      name: 'Cabo XLR 10m',
      brand: 'Santo Ângelo',
      model_code: 'XLR-10',
      item_kind: 'EQUIPAMENTO',
      equipment_mode: 'INDIVIDUAL',
      track_by_asset: false,
      bulk_code: '00412',
      bulk_stock_quantity: 120,
      description: 'Cabo balanceado XLR macho-fêmea de 10 metros.',
      weight_kg: '0.300',
      is_active: true,
    });

    const caseModelId = await insert('warehouse_case_models', {
      id: randomUUID(),
      category_id: catLed.id,
      warehouse_id: warehouseId,
      name: 'Case 6x Painel LED P2.6 + Processador',
      case_type: 'INDIVIDUAL',
      description: 'Case completo para 6 painéis LED P2.6 e 1 processador NovaStar VX4S.',
      tare_weight_kg: '34.500',
      height_cm: '80.00',
      length_cm: '60.00',
      width_cm: '60.00',
      is_active: true,
    });
    await insert('warehouse_case_model_items', {
      id: randomUUID(),
      case_model_id: caseModelId.id,
      item_model_id: modelPainel.id,
      expected_quantity: 6,
    });
    await insert('warehouse_case_model_items', {
      id: randomUUID(),
      case_model_id: caseModelId.id,
      item_model_id: modelProcessador.id,
      expected_quantity: 1,
    });

    const physicalCaseId = randomUUID();
    await insert('warehouse_cases', {
      id: physicalCaseId,
      case_code: '00025',
      case_model_id: caseModelId.id,
      warehouse_id: warehouseId,
      status: 'DISPONIVEL',
      integrity_status: 'COMPLETO',
      nickname: 'PA Principal Lado A',
      location_label: 'Corredor B / Doca 1',
      notes: 'Case principal do set de LED.',
      created_at: '2025-03-12T10:00:00-03:00',
      updated_at: '2025-03-12T10:00:00-03:00',
    });

    const maintenanceProviderId = await insertPerson(
      {
        isPf: false,
        isPj: true,
        tradeName: 'Assistência Técnica Alfa',
        legalName: 'Alfa Serviços Técnicos LTDA',
        cnpj: makeCnpj('909090900001'),
        email: 'contato@alfatecnica.com.br',
        phone: '(11) 98888-7777',
      },
      ['fornecedor'],
    );
    const maintenanceCaseExternalId = randomUUID();
    await insert('warehouse_cases', {
      id: maintenanceCaseExternalId,
      case_code: '00031',
      case_model_id: caseModelId.id,
      warehouse_id: warehouseId,
      status: 'MANUTENCAO',
      integrity_status: 'COMPLETO',
      nickname: 'PA Em Manutenção Externa',
      location_label: 'Expedição / Assistência externa',
      notes: 'Case enviado para assistência externa.',
      created_at: '2026-12-28T08:00:00-03:00',
      updated_at: '2026-12-28T09:00:00-03:00',
    });
    const maintenanceCaseInternalId = randomUUID();
    await insert('warehouse_cases', {
      id: maintenanceCaseInternalId,
      case_code: '00032',
      case_model_id: caseModelId.id,
      warehouse_id: warehouseId,
      status: 'MANUTENCAO',
      integrity_status: 'COMPLETO',
      nickname: 'PA Revisão Interna',
      location_label: 'Bancada de manutenção',
      notes: 'Case em manutenção interna.',
      created_at: '2026-12-29T08:00:00-03:00',
      updated_at: '2026-12-29T09:00:00-03:00',
    });
    const maintenanceOrderIds = {};

    const assetIds = {};
    const insertAsset = async (code, model, extra = {}) => {
      const asset = await insert('warehouse_assets', {
        id: randomUUID(),
        asset_code: code,
        item_model_id: model.id,
        case_id: extra.caseId ?? null,
        warehouse_id: warehouseId,
        status: extra.status ?? 'DISPONIVEL',
        serial_number: extra.serial ?? null,
        acquired_at: extra.acquiredAt ?? '2025-03-10',
        location_label: extra.location ?? 'Prateleira A1',
        notes: extra.notes ?? null,
      });
      assetIds[code] = asset.id;
      return asset.id;
    };
    for (let i = 1; i <= 12; i += 1) {
      const code = String(i).padStart(5, '0');
      await insertAsset(code, modelPainel, {
        caseId: i <= 6 ? physicalCaseId : null,
        serial: `PL26-${String(1000 + i)}`,
        location: i <= 6 ? 'Dentro do case 00025' : 'Prateleira A1',
      });
    }
    await insertAsset('00013', modelProcessador, {
      caseId: physicalCaseId,
      serial: 'VX4S-2201',
      location: 'Dentro do case 00025',
    });
    await insertAsset('00014', modelProcessador, { serial: 'VX4S-2202' });
    for (let i = 0; i < 6; i += 1) {
      const code = String(15 + i).padStart(5, '0');
      await insertAsset(code, modelMoving, {
        serial: `MB380-${300 + i}`,
        location: 'Prateleira C2',
      });
    }
    for (let i = 0; i < 4; i += 1) {
      const code = String(21 + i).padStart(5, '0');
      await insertAsset(code, modelSub, { serial: `SUB18-${100 + i}`, location: 'Prateleira D1' });
    }

    const bundle1 = await insert('warehouse_bundles', {
      id: randomUUID(),
      code: '00026',
      warehouse_id: warehouseId,
      category_id: catAudio.id,
      name: 'Kit PA Line Array Médio',
      description: '1 case de LED + 4 moving beams + 2 subwoofers para palcos de médio porte.',
      is_active: true,
    });
    await insert('warehouse_bundle_items', {
      id: randomUUID(),
      bundle_id: bundle1.id,
      case_model_id: caseModelId.id,
      quantity: 1,
    });
    await insert('warehouse_bundle_items', {
      id: randomUUID(),
      bundle_id: bundle1.id,
      item_model_id: modelMoving.id,
      quantity: 4,
    });
    await insert('warehouse_bundle_items', {
      id: randomUUID(),
      bundle_id: bundle1.id,
      item_model_id: modelSub.id,
      quantity: 2,
    });
    const bundle2 = await insert('warehouse_bundles', {
      id: randomUUID(),
      code: '00027',
      warehouse_id: warehouseId,
      category_id: catIlum.id,
      name: 'Kit Palco Compacto',
      description: 'Iluminação e reforço para eventos sociais e corporativos de pequeno porte.',
      is_active: true,
    });
    await insert('warehouse_bundle_items', {
      id: randomUUID(),
      bundle_id: bundle2.id,
      item_model_id: modelMoving.id,
      quantity: 2,
    });
    await insert('warehouse_bundle_items', {
      id: randomUUID(),
      bundle_id: bundle2.id,
      item_model_id: modelSub.id,
      quantity: 1,
    });
    await insert('warehouse_bundle_items', {
      id: randomUUID(),
      bundle_id: bundle2.id,
      item_model_id: modelCabo.id,
      quantity: 8,
    });
    await q(
      `INSERT INTO warehouse_code_counters (scope, last_number) VALUES ('WAREHOUSE', 27)
       ON CONFLICT (scope) DO UPDATE SET last_number = GREATEST(warehouse_code_counters.last_number, 27)`,
    );

    // ------------------------------------------------------------------
    // CRM: leads, atividades e documentos
    // ------------------------------------------------------------------
    const stage = (slug) => stageBySlug[slug];
    const insertLead = async (lead) => {
      const id = lead.id ?? randomUUID();
      const row = await insert('crm_leads', {
        id,
        stage_id: stage(lead.stageSlug).id,
        previous_stage_id: lead.previousStageSlug ? stage(lead.previousStageSlug).id : null,
        owner_user_id: lead.ownerUserId === null ? null : lead.ownerUserId ?? adminUserId,
        event_name: lead.eventName,
        lead_source_id: lead.sourceSlug ? sourceBySlug[lead.sourceSlug] : null,
        event_type_id: lead.eventTypeSlug ? eventTypeBySlug[lead.eventTypeSlug] : null,
        event_complexity_id: lead.complexity ? complexityByName[lead.complexity] : null,
        agency_person_id: lead.agencyPersonId ?? null,
        client_person_id: lead.clientPersonId ?? null,
        client_pending_via_agency: lead.clientPendingViaAgency ?? false,
        temp_client_name: lead.tempClientName ?? null,
        temp_client_phone: lead.tempClientPhone ?? null,
        temp_client_email: lead.tempClientEmail ?? null,
        client_budget_cents: lead.clientBudgetCents ?? null,
        contract_party_type: lead.contractPartyType ?? null,
        venue_id: lead.venueId ?? null,
        expected_event_at: lead.expectedEventAt ?? null,
        event_duration_minutes: lead.durationMinutes ?? null,
        estimated_value_cents: lead.estimatedValueCents ?? null,
        notes: lead.notes ?? null,
        video_notes: lead.video ?? '',
        piso_light_way: lead.pisoLightWay ?? '',
        pixel_line: lead.pixelLine ?? '',
        dj_name: lead.djName ?? '',
        vj_name: lead.vjName ?? '',
        band_name: lead.bandName ?? '',
        won_at: lead.wonAt ?? null,
        lost_at: lead.lostAt ?? null,
        loss_reason_id: lead.lossReasonSlug ? lossReasonBySlug[lead.lossReasonSlug] : null,
        loss_notes: lead.lossNotes ?? null,
        created_by: adminUserId,
        created_at: lead.createdAt ?? new Date().toISOString(),
        updated_at: lead.updatedAt ?? new Date().toISOString(),
      });
      if (lead.lineSlug) {
        await q(
          `INSERT INTO crm_lead_event_lines (lead_id, event_line_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, eventLineBySlug[lead.lineSlug]],
        );
      }
      return id;
    };

    const leads = {};
    leads.event1 = await insertLead({
      eventName: 'Aniversário da Mari',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'aniversario-15-anos',
      complexity: 'Média',
      sourceSlug: 'indicacao',
      clientPersonId: people.mariana,
      venueId: venue1Id,
      expectedEventAt: '2026-12-05T19:00:00-03:00',
      durationMinutes: 240,
      estimatedValueCents: 2400000,
      contractPartyType: 'PF',
      lineSlug: 'one-nice-experience',
      wonAt: '2026-11-18T16:20:00-03:00',
      notes: 'Festa de aniversário de 15 anos com pista de LED e iluminação cênica.',
      video: 'Painel de LED central 6x3 m + telão lateral.',
      pisoLightWay: 'Piso light way 4x2 m na entrada.',
      djName: 'DJ Vitor',
      createdAt: '2026-11-10T10:00:00-03:00',
      updatedAt: '2026-11-18T16:20:00-03:00',
    });
    leads.event2 = await insertLead({
      eventName: 'Festival de Verão',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'show-festival',
      complexity: 'Alta',
      sourceSlug: 'cliente-recorrente',
      clientPersonId: people.festival,
      agencyPersonId: people.lumiere,
      venueId: venue2Id,
      expectedEventAt: '2026-12-12T16:00:00-03:00',
      durationMinutes: 480,
      estimatedValueCents: 6800000,
      contractPartyType: 'PJ',
      lineSlug: 'pink',
      wonAt: '2026-11-20T11:00:00-03:00',
      notes: 'Festival com dois palcos, transmissão e ativações de patrocinadores.',
      video: 'Painel de LED 8x4 m no palco principal.',
      pisoLightWay: 'Piso light way na área VIP.',
      pixelLine: 'Pixel line contornando o palco principal.',
      djName: 'DJ Marina',
      vjName: 'VJ Léo',
      bandName: 'Banda Solar',
      createdAt: '2026-11-05T09:00:00-03:00',
      updatedAt: '2026-11-20T11:00:00-03:00',
    });
    leads.event3 = await insertLead({
      eventName: 'Casamento Helena & Rafael',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'casamento',
      complexity: 'Alta',
      sourceSlug: 'assessoria',
      clientPersonId: people.helena,
      agencyPersonId: people.lumiere,
      venueId: venue1Id,
      expectedEventAt: '2026-12-19T18:00:00-03:00',
      durationMinutes: 330,
      estimatedValueCents: 4850000,
      contractPartyType: 'PF',
      lineSlug: 'cenica',
      wonAt: '2026-11-25T17:45:00-03:00',
      notes: 'Cerimônia ao ar livre seguida de jantar e festa no salão principal.',
      video: 'Painel de LED 5x2,5 m ao fundo do palco.',
      pisoLightWay: 'Piso light way no corredor da cerimônia.',
      bandName: 'Trio Acústico Luz',
      createdAt: '2026-11-12T14:00:00-03:00',
      updatedAt: '2026-11-25T17:45:00-03:00',
    });
    leads.event4 = await insertLead({
      eventName: 'Convenção Anual TechNova',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'corporativo',
      complexity: 'Alta',
      sourceSlug: 'site',
      clientPersonId: people.techNova,
      venueId: venue2Id,
      expectedEventAt: '2027-01-15T09:00:00-03:00',
      durationMinutes: 540,
      estimatedValueCents: 5400000,
      contractPartyType: 'PJ',
      lineSlug: 'one-nice-experience',
      wonAt: '2026-12-08T10:30:00-03:00',
      notes: 'Convenção de vendas com painel principal, tradução simultânea e jantar de premiação.',
      video: 'Painel de LED 10x3 m + projeção lateral.',
      pixelLine: 'Pixel line no palco.',
      createdAt: '2026-11-28T09:00:00-03:00',
      updatedAt: '2026-12-08T10:30:00-03:00',
    });
    leads.event5 = await insertLead({
      eventName: 'Formatura Medicina UFMG',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'formatura',
      complexity: 'Média',
      sourceSlug: 'whatsapp',
      clientPersonId: people.bruno,
      venueId: venue2Id,
      expectedEventAt: '2026-12-27T20:00:00-03:00',
      durationMinutes: 240,
      estimatedValueCents: 3100000,
      contractPartyType: 'PF',
      lineSlug: 'cenica',
      wonAt: '2026-11-22T13:10:00-03:00',
      notes: 'Baile de formatura com palco principal, telão e iluminação cênica.',
      video: 'Telão central 6x3 m.',
      djName: 'DJ Pedro',
      createdAt: '2026-11-15T08:30:00-03:00',
      updatedAt: '2026-11-22T13:10:00-03:00',
    });
    leads.event6 = await insertLead({
      eventName: 'Show de Lançamento Aurora',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'show-festival',
      complexity: 'Alta',
      sourceSlug: 'indicacao',
      clientPersonId: people.institutoAurora,
      agencyPersonId: people.lumiere,
      venueId: venue2Id,
      expectedEventAt: '2027-01-22T20:00:00-03:00',
      durationMinutes: 240,
      estimatedValueCents: 3900000,
      contractPartyType: 'PJ',
      lineSlug: 'pink',
      wonAt: '2026-12-12T18:00:00-03:00',
      notes: 'Lançamento do edital cultural 2027 com apresentações musicais.',
      video: 'Painel de LED 7x3 m.',
      djName: 'DJ Clara',
      bandName: 'Banda Aurora',
      createdAt: '2026-12-01T09:00:00-03:00',
      updatedAt: '2026-12-12T18:00:00-03:00',
    });
    leads.event7 = await insertLead({
      eventName: 'Corporativo Fim de Ano',
      stageSlug: 'ganho',
      ownerUserId: adminUserId,
      eventTypeSlug: 'corporativo',
      complexity: 'Baixa',
      sourceSlug: 'cliente-recorrente',
      clientPersonId: people.grupoSete,
      venueId: venue2Id,
      expectedEventAt: '2026-12-22T19:00:00-03:00',
      durationMinutes: 180,
      estimatedValueCents: 1800000,
      contractPartyType: 'PJ',
      wonAt: '2026-11-28T15:00:00-03:00',
      notes: 'Confraternização corporativa de fim de ano.',
      createdAt: '2026-11-20T10:00:00-03:00',
      updatedAt: '2026-12-10T15:00:00-03:00',
    });

    leads.crmFollowup = await insertLead({
      eventName: 'Casamento Marcela & João',
      stageSlug: 'followup-orcamento',
      ownerUserId: adminUserId,
      eventTypeSlug: 'casamento',
      complexity: 'Alta',
      sourceSlug: 'assessoria',
      clientPersonId: people.marcela,
      agencyPersonId: people.lumiere,
      venueId: venue1Id,
      expectedEventAt: '2027-02-14T18:00:00-03:00',
      durationMinutes: 360,
      estimatedValueCents: 3800000,
      clientBudgetCents: 3500000,
      contractPartyType: 'PF',
      lineSlug: 'cenica',
      notes: 'Cliente pediu contraproposta para iluminação cênica e painel central.',
      video: 'Painel de LED 5x2,5 m.',
      djName: 'DJ Felipe',
      createdAt: '2026-12-02T10:00:00-03:00',
      updatedAt: '2026-12-18T16:00:00-03:00',
    });
    leads.crmNegociacao = await insertLead({
      eventName: 'Jantar de Premiação Grupo Sete',
      stageSlug: 'negociacao',
      ownerUserId: adminUserId,
      eventTypeSlug: 'corporativo',
      complexity: 'Alta',
      sourceSlug: 'indicacao',
      clientPersonId: people.grupoSete,
      agencyPersonId: people.lumiere,
      venueId: venue2Id,
      expectedEventAt: '2027-02-27T19:30:00-03:00',
      durationMinutes: 240,
      estimatedValueCents: 6200000,
      clientBudgetCents: 5800000,
      contractPartyType: 'PJ',
      lineSlug: 'one-nice-experience',
      notes: 'Jantar para 320 convidados com premiação e transmissão interna.',
      video: 'Painel de LED 8x2,5 m + telão lateral.',
      pixelLine: 'Pixel line no palco.',
      createdAt: '2026-11-30T11:00:00-03:00',
      updatedAt: '2026-12-20T09:30:00-03:00',
    });
    leads.crmOrcamento = await insertLead({
      eventName: 'Workshop de Inovação Horizonte',
      stageSlug: 'orcamento',
      ownerUserId: adminUserId,
      eventTypeSlug: 'corporativo',
      complexity: 'Média',
      sourceSlug: 'site',
      clientPersonId: people.patricia,
      venueId: venue2Id,
      expectedEventAt: '2027-03-05T08:30:00-03:00',
      durationMinutes: 480,
      estimatedValueCents: 2200000,
      clientBudgetCents: 2000000,
      contractPartyType: 'PF',
      notes: 'Workshop de dois dias com auditório e painel de abertura.',
      video: 'Painel de LED 4x2 m.',
      createdAt: '2026-12-10T09:00:00-03:00',
      updatedAt: '2026-12-21T14:00:00-03:00',
    });
    leads.crmRaioX = await insertLead({
      eventName: 'Lounge Corporativo Vila Madalena',
      stageSlug: 'raio-x',
      ownerUserId: adminUserId,
      eventTypeSlug: 'corporativo',
      complexity: 'Baixa',
      sourceSlug: 'instagram',
      clientPendingViaAgency: false,
      tempClientName: 'Grupo Vila Madalena',
      tempClientPhone: '(11) 95555-7788',
      tempClientEmail: 'contato@vilamadalena.com',
      expectedEventAt: '2027-03-18T19:00:00-03:00',
      durationMinutes: 180,
      estimatedValueCents: 1200000,
      notes: 'Cliente com cadastro temporário aguardando envio de CNPJ.',
      createdAt: '2026-12-15T10:00:00-03:00',
      updatedAt: '2026-12-22T10:00:00-03:00',
    });
    leads.crmTriagem = await insertLead({
      eventName: 'Ativação de Marca Verão',
      stageSlug: 'triagem',
      ownerUserId: null,
      eventTypeSlug: 'outro',
      complexity: 'Baixa',
      sourceSlug: 'instagram',
      tempClientName: 'Marca Verão',
      tempClientPhone: '(21) 98888-1122',
      tempClientEmail: 'marketing@marca-verao.com.br',
      expectedEventAt: '2027-01-30T10:00:00-03:00',
      durationMinutes: 240,
      estimatedValueCents: 900000,
      notes: 'Lead recebido pelo site sem produtor atribuído.',
      createdAt: '2026-12-26T09:00:00-03:00',
      updatedAt: '2026-12-26T09:00:00-03:00',
    });
    leads.crmPerdido = await insertLead({
      eventName: 'Seminário Regional de Vendas',
      stageSlug: 'perdido',
      previousStageSlug: 'negociacao',
      ownerUserId: adminUserId,
      eventTypeSlug: 'corporativo',
      complexity: 'Média',
      sourceSlug: 'indicacao',
      clientPersonId: people.techNova,
      venueId: venue2Id,
      expectedEventAt: '2027-02-05T08:00:00-03:00',
      durationMinutes: 360,
      estimatedValueCents: 1800000,
      notes: 'Perdido para concorrente com escopo menor.',
      lostAt: '2026-12-01T17:00:00-03:00',
      lossReasonSlug: 'fechou-concorrente',
      lossNotes: 'Cliente optou por proposta de concorrente com escopo menor.',
      createdAt: '2026-11-22T10:00:00-03:00',
      updatedAt: '2026-12-01T17:00:00-03:00',
    });

    const insertStageTask = async (leadId, stageSlug, dueAt, extra = {}) => {
      const stageInfo = stage(stageSlug);
      await insert('crm_lead_activities', {
        id: randomUUID(),
        lead_id: leadId,
        activity_type: 'STAGE_TASK',
        stage_id: stageInfo.id,
        title: stageInfo.auto_task_title,
        description: stageInfo.auto_task_instructions ?? 'Tarefa automática da etapa.',
        due_at: dueAt,
        require_observation: stageInfo.require_observation_to_complete ?? false,
        created_by: adminUserId,
        created_at: extra.createdAt ?? new Date().toISOString(),
        updated_at: extra.createdAt ?? new Date().toISOString(),
      });
    };
    await insertStageTask(leads.crmFollowup, 'followup-orcamento', '2026-12-27T12:00:00-03:00', {
      createdAt: '2026-12-18T16:05:00-03:00',
    });
    await insertStageTask(leads.crmNegociacao, 'negociacao', '2026-12-30T12:00:00-03:00', {
      createdAt: '2026-12-20T09:35:00-03:00',
    });
    await insertStageTask(leads.crmOrcamento, 'orcamento', '2026-12-31T12:00:00-03:00', {
      createdAt: '2026-12-21T14:05:00-03:00',
    });
    await insertStageTask(leads.crmRaioX, 'raio-x', '2026-12-29T18:00:00-03:00', {
      createdAt: '2026-12-22T10:05:00-03:00',
    });
    await insert('crm_lead_activities', {
      id: randomUUID(),
      lead_id: leads.crmFollowup,
      activity_type: 'NOTE',
      stage_id: stage('followup-orcamento').id,
      title: 'Retorno do cliente',
      description: 'Cliente solicitou ajuste no número de moving heads e pediu nova versão da proposta.',
      created_by: adminUserId,
      created_at: '2026-12-22T11:00:00-03:00',
      updated_at: '2026-12-22T11:00:00-03:00',
    });
    await insert('crm_lead_activities', {
      id: randomUUID(),
      lead_id: leads.crmNegociacao,
      activity_type: 'NOTE',
      stage_id: stage('negociacao').id,
      title: 'Reunião de alinhamento',
      description: 'Apresentação da contraproposta aprovada pelo cliente com ajuste no palco.',
      created_by: adminUserId,
      created_at: '2026-12-23T15:30:00-03:00',
      updated_at: '2026-12-23T15:30:00-03:00',
    });

    const insertLeadDoc = async (leadId, kind, versionNumber, amountCents, approved, filename, notes, createdAt) => {
      await insert('crm_lead_documents', {
        id: randomUUID(),
        lead_id: leadId,
        kind,
        version_number: versionNumber,
        amount_cents: amountCents,
        is_approved: approved,
        notes,
        original_filename: filename,
        storage_path: `crm/leads/${leadId}/${kind === 'BUDGET' ? 'budgets' : 'projects'}/demo-${versionNumber}.pdf`,
        mime_type: 'application/pdf',
        file_size_bytes: 184320 + versionNumber * 1024,
        uploaded_by: adminUserId,
        created_at: createdAt,
      });
    };
    await insertLeadDoc(
      leads.crmFollowup,
      'BUDGET',
      2,
      3800000,
      true,
      'proposta-comercial-marcela-joao-v2.pdf',
      'Proposta revisada com iluminação cênica e painel central.',
      '2026-12-16T10:00:00-03:00',
    );
    await insertLeadDoc(
      leads.crmFollowup,
      'PROJECT',
      1,
      null,
      true,
      'projeto-venda-casamento-marcela-joao.pdf',
      'Projeto de venda aprovado pelo cliente.',
      '2026-12-17T11:00:00-03:00',
    );
    await insertLeadDoc(
      leads.crmNegociacao,
      'BUDGET',
      1,
      6200000,
      true,
      'proposta-jantar-grupo-sete.pdf',
      'Proposta comercial aprovada.',
      '2026-12-15T09:00:00-03:00',
    );
    await insertLeadDoc(
      leads.crmNegociacao,
      'PROJECT',
      1,
      null,
      false,
      'projeto-venda-jantar-grupo-sete.pdf',
      'Aguardando validação final do layout do palco.',
      '2026-12-19T14:00:00-03:00',
    );

    // ------------------------------------------------------------------
    // Eventos
    // ------------------------------------------------------------------
    const insertEvent = async (event) => {
      const id = event.id ?? randomUUID();
      await insert('events', {
        id,
        lead_id: event.leadId,
        status: event.status ?? 'PLANEJAMENTO',
        equipment_status: event.equipmentStatus ?? 'AWAITING_DEFINITION',
        field_status: event.fieldStatus ?? null,
        name: event.name,
        event_type_id: eventTypeBySlug[event.eventTypeSlug],
        event_complexity_id: complexityByName[event.complexity],
        lead_source_id: event.sourceSlug ? sourceBySlug[event.sourceSlug] : null,
        client_budget_cents: event.clientBudgetCents ?? event.estimatedValueCents,
        estimated_value_cents: event.estimatedValueCents,
        contract_party_type: event.contractPartyType,
        event_duration_minutes: event.durationMinutes,
        client_person_id: event.clientPersonId,
        agency_person_id: event.agencyPersonId ?? null,
        venue_id: event.venueId,
        is_travel: event.isTravel ?? false,
        owner_user_id: adminUserId,
        coordinator_user_id: event.coordinatorUserId === null ? null : event.coordinatorUserId ?? adminUserId,
        coordinator_job_function_id: event.coordinatorUserId === null ? null : jobFunctionByKey.coord1,
        coordinator_fee_cents: event.coordinatorFeeCents ?? null,
        event_start_at: event.startAt,
        event_end_at: event.endAt,
        logistics_departure_at: event.departureAt ?? null,
        logistics_return_at: event.returnAt ?? null,
        logistics_window_updated_by: event.departureAt ? adminUserId : null,
        logistics_window_updated_at: event.departureAt ? '2026-12-01T09:00:00-03:00' : null,
        logistics_list_status: event.logisticsListStatus ?? 'RASCUNHO',
        logistics_list_sent_at: event.logisticsListSentAt ?? null,
        logistics_list_sent_by: event.logisticsListSentAt ? adminUserId : null,
        logistics_list_updated_at: event.logisticsListUpdatedAt ?? null,
        operational_notes: event.operationalNotes ?? null,
        video_notes: event.video ?? '',
        piso_light_way: event.pisoLightWay ?? '',
        pixel_line: event.pixelLine ?? '',
        dj_name: event.djName ?? '',
        vj_name: event.vjName ?? '',
        band_name: event.bandName ?? '',
        cancellation_reason: event.cancellationReason ?? null,
        canceled_at: event.canceledAt ?? null,
        canceled_by: event.canceledAt ? adminUserId : null,
        finished_at: event.finishedAt ?? null,
        finished_by: event.finishedAt ? adminUserId : null,
        created_by: adminUserId,
        created_at: event.createdAt ?? '2026-11-20T10:00:00-03:00',
        updated_at: event.updatedAt ?? new Date().toISOString(),
      });
      if (event.lineSlug) {
        await q(
          `INSERT INTO event_event_lines (event_id, event_line_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, eventLineBySlug[event.lineSlug]],
        );
      }
      return id;
    };

    const events = {};
    events.event1 = await insertEvent({
      leadId: leads.event1,
      name: 'Aniversário da Mari',
      eventTypeSlug: 'aniversario-15-anos',
      complexity: 'Média',
      sourceSlug: 'indicacao',
      clientPersonId: people.mariana,
      venueId: venue1Id,
      eventDuration: 240,
      estimatedValueCents: 2400000,
      contractPartyType: 'PF',
      lineSlug: 'one-nice-experience',
      status: 'FINALIZADO',
      equipmentStatus: 'SEPARATED',
      fieldStatus: 'FINISHED',
      startAt: '2026-12-05T19:00:00-03:00',
      endAt: '2026-12-05T23:00:00-03:00',
      departureAt: '2026-12-04T08:00:00-03:00',
      returnAt: '2026-12-06T14:00:00-03:00',
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: '2026-12-03T10:00:00-03:00',
      logisticsListUpdatedAt: '2026-12-03T10:00:00-03:00',
      coordinatorFeeCents: 80000,
      finishedAt: '2026-12-06T16:00:00-03:00',
      video: 'Painel de LED central 6x3 m + telão lateral.',
      pisoLightWay: 'Piso light way 4x2 m na entrada.',
      djName: 'DJ Vitor',
      operationalNotes: 'Montagem liberada a partir das 08h. Entrada de fornecedores pela doca dos fundos.',
      createdAt: '2026-11-18T16:30:00-03:00',
      updatedAt: '2026-12-06T16:00:00-03:00',
    });
    // durationMinutes foi passado como eventDuration no helper acima por engano; corrigir campo

    events.event2 = await insertEvent({
      leadId: leads.event2,
      name: 'Festival de Verão',
      eventTypeSlug: 'show-festival',
      complexity: 'Alta',
      sourceSlug: 'cliente-recorrente',
      clientPersonId: people.festival,
      agencyPersonId: people.lumiere,
      venueId: venue2Id,
      durationMinutes: 480,
      estimatedValueCents: 6800000,
      contractPartyType: 'PJ',
      lineSlug: 'pink',
      status: 'CONFIRMADO',
      equipmentStatus: 'SEPARATED',
      startAt: '2026-12-12T16:00:00-03:00',
      endAt: '2026-12-13T00:00:00-03:00',
      departureAt: '2026-12-11T09:00:00-03:00',
      returnAt: '2026-12-13T16:00:00-03:00',
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: '2026-12-09T10:30:00-03:00',
      logisticsListUpdatedAt: '2026-12-10T18:00:00-03:00',
      coordinatorFeeCents: 120000,
      video: 'Painel de LED 8x4 m no palco principal.',
      pisoLightWay: 'Piso light way na área VIP.',
      pixelLine: 'Pixel line contornando o palco principal.',
      djName: 'DJ Marina',
      vjName: 'VJ Léo',
      bandName: 'Banda Solar',
      operationalNotes: 'Dois palcos simultâneos. Priorizar a montagem do palco principal antes das 14h.',
      createdAt: '2026-11-20T11:30:00-03:00',
      updatedAt: '2026-12-10T18:00:00-03:00',
    });
    events.event3 = await insertEvent({
      leadId: leads.event3,
      name: 'Casamento Helena & Rafael',
      eventTypeSlug: 'casamento',
      complexity: 'Alta',
      sourceSlug: 'assessoria',
      clientPersonId: people.helena,
      agencyPersonId: people.lumiere,
      venueId: venue1Id,
      durationMinutes: 330,
      estimatedValueCents: 4850000,
      contractPartyType: 'PF',
      lineSlug: 'cenica',
      status: 'EM_EXECUCAO',
      equipmentStatus: 'SEPARATED',
      fieldStatus: 'ASSEMBLY_STARTED',
      startAt: '2026-12-19T18:00:00-03:00',
      endAt: '2026-12-19T23:30:00-03:00',
      departureAt: '2026-12-18T08:00:00-03:00',
      returnAt: '2026-12-20T18:00:00-03:00',
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: '2026-12-17T10:00:00-03:00',
      logisticsListUpdatedAt: '2026-12-17T10:00:00-03:00',
      coordinatorFeeCents: 90000,
      video: 'Painel de LED 5x2,5 m ao fundo do palco.',
      pisoLightWay: 'Piso light way no corredor da cerimônia.',
      bandName: 'Trio Acústico Luz',
      operationalNotes: 'Cerimônia no jardim às 18h; jantar e festa no salão principal a partir das 20h.',
      createdAt: '2026-11-25T18:00:00-03:00',
      updatedAt: '2026-12-18T17:50:00-03:00',
    });
    events.event4 = await insertEvent({
      leadId: leads.event4,
      name: 'Convenção Anual TechNova',
      eventTypeSlug: 'corporativo',
      complexity: 'Alta',
      sourceSlug: 'site',
      clientPersonId: people.techNova,
      venueId: venue2Id,
      durationMinutes: 540,
      estimatedValueCents: 5400000,
      contractPartyType: 'PJ',
      lineSlug: 'one-nice-experience',
      status: 'PLANEJAMENTO',
      equipmentStatus: 'PLANNING',
      startAt: '2027-01-15T09:00:00-03:00',
      endAt: '2027-01-15T18:00:00-03:00',
      departureAt: '2027-01-14T08:00:00-03:00',
      returnAt: '2027-01-16T12:00:00-03:00',
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: '2027-01-08T10:00:00-03:00',
      logisticsListUpdatedAt: '2027-01-09T09:10:00-03:00',
      coordinatorFeeCents: 150000,
      video: 'Painel de LED 10x3 m + projeção lateral.',
      pixelLine: 'Pixel line no palco.',
      operationalNotes: 'Credenciamento às 08h. Palco principal com painel de 10x3 m e tradução simultânea.',
      createdAt: '2026-12-08T11:00:00-03:00',
      updatedAt: '2027-01-09T09:10:00-03:00',
    });
    events.event5 = await insertEvent({
      leadId: leads.event5,
      name: 'Formatura Medicina UFMG',
      eventTypeSlug: 'formatura',
      complexity: 'Média',
      sourceSlug: 'whatsapp',
      clientPersonId: people.bruno,
      venueId: venue2Id,
      durationMinutes: 240,
      estimatedValueCents: 3100000,
      contractPartyType: 'PF',
      lineSlug: 'cenica',
      status: 'FINALIZADO',
      equipmentStatus: 'SEPARATED',
      fieldStatus: 'FINISHED',
      startAt: '2026-12-27T20:00:00-03:00',
      endAt: '2026-12-28T00:00:00-03:00',
      departureAt: '2026-12-26T08:00:00-03:00',
      returnAt: '2026-12-28T12:00:00-03:00',
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: '2026-12-23T10:00:00-03:00',
      logisticsListUpdatedAt: '2026-12-23T10:00:00-03:00',
      coordinatorUserId: null,
      video: 'Telão central 6x3 m.',
      djName: 'DJ Pedro',
      operationalNotes: 'Baile de formatura com entrada dos formandos às 20h30.',
      finishedAt: '2026-12-28T10:00:00-03:00',
      createdAt: '2026-11-22T13:30:00-03:00',
      updatedAt: '2026-12-28T10:00:00-03:00',
    });
    events.event6 = await insertEvent({
      leadId: leads.event6,
      name: 'Show de Lançamento Aurora',
      eventTypeSlug: 'show-festival',
      complexity: 'Alta',
      sourceSlug: 'indicacao',
      clientPersonId: people.institutoAurora,
      agencyPersonId: people.lumiere,
      venueId: venue2Id,
      durationMinutes: 240,
      estimatedValueCents: 3900000,
      contractPartyType: 'PJ',
      lineSlug: 'pink',
      status: 'CONFIRMADO',
      equipmentStatus: 'SENT_TO_WAREHOUSE',
      startAt: '2027-01-22T20:00:00-03:00',
      endAt: '2027-01-23T00:00:00-03:00',
      departureAt: '2027-01-21T09:00:00-03:00',
      returnAt: '2027-01-23T12:00:00-03:00',
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: '2027-01-18T10:00:00-03:00',
      logisticsListUpdatedAt: '2027-01-18T10:00:00-03:00',
      coordinatorFeeCents: 110000,
      video: 'Painel de LED 7x3 m.',
      djName: 'DJ Clara',
      bandName: 'Banda Aurora',
      operationalNotes: 'Lançamento do edital cultural 2027. Acesso de imprensa pela entrada lateral.',
      createdAt: '2026-12-12T18:30:00-03:00',
      updatedAt: '2027-01-18T10:00:00-03:00',
    });
    events.event7 = await insertEvent({
      leadId: leads.event7,
      name: 'Corporativo Fim de Ano',
      eventTypeSlug: 'corporativo',
      complexity: 'Baixa',
      sourceSlug: 'cliente-recorrente',
      clientPersonId: people.grupoSete,
      venueId: venue2Id,
      durationMinutes: 180,
      estimatedValueCents: 1800000,
      contractPartyType: 'PJ',
      status: 'CANCELADO',
      equipmentStatus: 'AWAITING_DEFINITION',
      startAt: '2026-12-22T19:00:00-03:00',
      endAt: '2026-12-22T22:00:00-03:00',
      departureAt: '2026-12-22T14:00:00-03:00',
      returnAt: '2026-12-22T23:30:00-03:00',
      coordinatorFeeCents: 60000,
      cancellationReason: 'Cliente cancelou o evento por conflito de agenda corporativa.',
      canceledAt: '2026-12-10T15:00:00-03:00',
      operationalNotes: 'Evento cancelado antes do envio da lista de equipamentos.',
      createdAt: '2026-11-28T15:30:00-03:00',
      updatedAt: '2026-12-10T15:00:00-03:00',
    });

    // Corrigir duração do event1 (inserido com chave trocada no helper)
    await q(`UPDATE events SET event_duration_minutes = 240 WHERE id = $1`, [events.event1]);

    // Colaboradores em eventos
    await q(
      `INSERT INTO event_collaborators (event_id, user_id) VALUES ($1, $2), ($3, $4), ($5, $6) ON CONFLICT DO NOTHING`,
      [
        events.event2,
        users.juliana,
        events.event3,
        users.juliana,
        events.event4,
        users.camila,
      ],
    );

    // ------------------------------------------------------------------
    // Contratos e versões
    // ------------------------------------------------------------------
    const templateRow = (await q('SELECT * FROM contract_templates ORDER BY is_default DESC, created_at ASC LIMIT 1')).rows[0];
    const pageSettings = {
      marginTopMm: 20,
      marginRightMm: 18,
      marginBottomMm: 20,
      marginLeftMm: 18,
      backgroundAssetId: null,
      backgroundOpacity: 1,
      backgroundFit: 'cover',
      showPageNumbers: true,
      defaultFontFamily: 'Arial',
      defaultFontSizePt: 11,
    };
    if (templateRow) {
      await insert('contract_templates', {
        id: randomUUID(),
        name: 'Contrato Corporativo PJ — Eventos',
        slug: `contrato-corporativo-pj-${Date.now()}`,
        description: 'Modelo privado para eventos corporativos com cláusulas de pagamento em duas parcelas.',
        visibility: 'PRIVATE',
        party_type: 'PJ',
        is_default: false,
        is_active: true,
        body_html: '<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS PARA EVENTO CORPORATIVO</h1><p>Contrato nº {{contrato.numero}} celebrado entre {{empresa.razao_social}} e {{cliente.nome}}.</p><h2>CLÁUSULA 1 — OBJETO</h2><p>Prestação de serviços técnicos para o evento {{evento.nome}}, em {{evento.data}}.</p>',
        header_html: '<p>{{empresa.razao_social}} · CNPJ {{empresa.cnpj}}</p>',
        footer_html: '<p>Página {{pagina}} de {{total_paginas}}</p>',
        page_settings: JSON.stringify(pageSettings),
        created_by: adminUserId,
        updated_by: adminUserId,
      });
    }

    const buildSnapshot = ({ contractNumber, versionNumber, partyType, clientName, tradeName, legalName, cpf, cnpj, email, eventName, expectedAt, eventTypeName, venueName, producerName, agencyName, approvedBudget }) => ({
      contractNumber,
      versionNumber,
      generatedAt: new Date().toISOString(),
      partyType,
      client: {
        id: randomUUID(),
        isPf: partyType === 'PF',
        isPj: partyType === 'PJ',
        name: clientName ?? null,
        tradeName: tradeName ?? null,
        legalName: legalName ?? null,
        cpf: cpf ?? null,
        cnpj: cnpj ?? null,
        email,
        phones: [],
        address: {
          zipCode: '01417000',
          street: 'Rua das Acácias',
          number: '120',
          complement: null,
          neighborhood: 'Jardim Paulista',
          cityName: 'São Paulo',
          stateUf: 'SP',
        },
        legalRepresentative: partyType === 'PJ'
          ? { name: 'Rafael Prado', cpf: makeCpf('111444777'), email: 'rafael@festivaldeverao.com.br', phone: '(11) 99888-4455', role: 'Sócio-diretor' }
          : null,
      },
      event: {
        name: eventName,
        expectedAt: expectedAt ? new Date(expectedAt).toISOString() : null,
        durationMinutes: 360,
        eventLineNames: [],
        eventTypeName,
      },
      venue: {
        id: venue1Id,
        name: venueName,
        address: {
          zipCode: '01417000',
          street: 'Rua das Acácias',
          number: '120',
          complement: null,
          neighborhood: 'Jardim Paulista',
          cityName: 'São Paulo',
          stateUf: 'SP',
        },
        googleMapsUrl: null,
      },
      approvedBudget: approvedBudget ? { id: randomUUID(), versionNumber: approvedBudget.version, amountCents: approvedBudget.amountCents, approvedAt: new Date().toISOString() } : null,
      producer: { id: adminUserId, name: adminName, email: adminEmail },
      agency: agencyName ? { id: people.lumiere, name: agencyName } : null,
    });

    const contractBody = `<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE PRODUÇÃO TÉCNICA</h1><p>Contrato nº <strong>{{contrato.numero}}</strong>, celebrado entre <strong>${companyLegalName}</strong>, inscrita no CNPJ ${companyCnpj}, e o contratante <strong>{{cliente.nome}}</strong>.</p><h2>CLÁUSULA 1 — DO OBJETO</h2><p>O presente contrato tem por objeto a prestação de serviços técnicos de montagem, operação e desmontagem de equipamentos para o evento <strong>{{evento.nome}}</strong>, a realizar-se em {{evento.data}} no <strong>{{evento.local}}</strong>.</p><h2>CLÁUSULA 2 — DO VALOR E PAGAMENTO</h2><p>Pelo serviço, o CONTRATANTE pagará o valor total de <strong>{{contrato.valor_total}}</strong>, em duas parcelas iguais, sendo a primeira na assinatura e a segunda em até 5 dias após a realização do evento.</p><h2>CLÁUSULA 3 — DO PRAZO E LOGÍSTICA</h2><p>A montagem terá início conforme cronograma aprovado pela produção e a desmontagem ocorrerá imediatamente após o término do evento.</p><h2>CLÁUSULA 4 — DAS RESPONSABILIDADES</h2><p>A CONTRATADA fornecerá equipamentos em perfeitas condições de uso e equipe técnica habilitada. O CONTRATANTE garantirá acesso ao local, energia elétrica adequada e segurança dos equipamentos durante o período de permanência.</p><h2>CLÁUSULA 5 — DO FORO</h2><p>Fica eleito o foro da Comarca de São Paulo/SP para dirimir quaisquer questões oriundas deste contrato.</p>`;

    const contracts = {};
    const insertContract = async ({ key, contractNumber, leadId, partyType, status, title, signedAt, approvedAt, canceledAt, valueCents, snapshot, versionNotes, draft = false }) => {
      const contractId = randomUUID();
      await insert('contracts', {
        id: contractId,
        contract_number: contractNumber,
        lead_id: leadId,
        party_type: partyType,
        status,
        title,
        current_version_id: null,
        signed_version_id: null,
        signed_at: signedAt ?? null,
        approved_for_signature_at: approvedAt ?? null,
        approved_for_signature_by: approvedAt ? adminUserId : null,
        signed_by: signedAt ? adminUserId : null,
        signed_pdf_original_filename: signedAt ? `${contractNumber}-assinado.pdf` : null,
        signed_pdf_storage_path: signedAt ? `contracts/${contractId}/signed/${contractNumber}.pdf` : null,
        signed_pdf_mime_type: signedAt ? 'application/pdf' : null,
        signed_pdf_size_bytes: signedAt ? 254000 : null,
        canceled_at: canceledAt ?? null,
        created_by: adminUserId,
        created_at: '2026-12-10T10:00:00-03:00',
        updated_at: '2026-12-20T10:00:00-03:00',
      });
      const versionId = randomUUID();
      await insert('contract_versions', {
        id: versionId,
        contract_id: contractId,
        version_number: 1,
        status: 'FINALIZED',
        is_current: true,
        source_template_id: templateRow?.id ?? null,
        total_value_cents: valueCents,
        body_html: contractBody,
        header_html: '<p><strong>Portal ONE Produções Artísticas</strong> · CNPJ 77.888.999/0001-00</p>',
        footer_html: '<p>Documento gerado eletronicamente · Página {{pagina}} de {{total_paginas}}</p>',
        page_settings: JSON.stringify(pageSettings),
        technical_specs: 'Sistema de som line array, painel de LED P2.6, 4 moving beams, cabeamento e equipe técnica.',
        append_technical_annex: true,
        version_notes: versionNotes,
        snapshot_data: JSON.stringify(snapshot),
        created_by: adminUserId,
        updated_by: adminUserId,
        finalized_by: adminUserId,
        finalized_at: '2026-12-15T16:00:00-03:00',
        created_at: '2026-12-10T10:00:00-03:00',
        updated_at: '2026-12-15T16:00:00-03:00',
      });
      let draftId = null;
      if (draft) {
        draftId = randomUUID();
        await insert('contract_versions', {
          id: draftId,
          contract_id: contractId,
          version_number: 2,
          status: 'DRAFT',
          is_current: false,
          source_template_id: templateRow?.id ?? null,
          source_version_id: versionId,
          total_value_cents: valueCents,
          body_html: `<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS — VERSÃO EM AJUSTE</h1><p>Contrato nº <strong>{{contrato.numero}}</strong> entre ${companyLegalName} e o contratante <strong>{{cliente.nome}}</strong>.</p><h2>CLÁUSULA 1 — DO OBJETO</h2><p>Prestação de serviços de produção técnica para o evento <strong>{{evento.nome}}</strong>, em {{evento.data}}, no <strong>{{evento.local}}</strong>.</p><h2>CLÁUSULA 2 — DO VALOR</h2><p>Valor total de <strong>{{contrato.valor_total}}</strong>, em duas parcelas: 50% na assinatura e 50% em até 5 dias após o evento.</p><h2>CLÁUSULA 3 — DA LOGÍSTICA</h2><p>A CONTRATADA realizará a montagem no dia anterior ao evento e a desmontagem imediatamente após o encerramento, conforme cronograma aprovado.</p><ul><li>Equipe técnica e coordenação inclusas.</li><li>Transporte e seguro dos equipamentos inclusos.</li><li>Alterações de escopo após a assinatura serão tratadas por aditivo contratual.</li></ul>`,
          header_html: '<p><strong>Portal ONE Produções Artísticas</strong> · CNPJ 77.888.999/0001-00</p>',
          footer_html: '<p>Documento gerado eletronicamente · Página {{pagina}} de {{total_paginas}}</p>',
          page_settings: JSON.stringify(pageSettings),
          technical_specs: 'Sistema de som line array, painel de LED P2.6 8x4 m, 4 moving beams, 2 subwoofers e equipe técnica.',
          append_technical_annex: true,
          version_notes: 'Ajuste da cláusula 2 e inclusão do escopo de transporte e seguro.',
          snapshot_data: JSON.stringify({ ...snapshot, versionNumber: 2 }),
          created_by: adminUserId,
          updated_by: adminUserId,
          finalized_by: null,
          finalized_at: null,
          created_at: '2026-12-19T10:00:00-03:00',
          updated_at: '2026-12-20T10:00:00-03:00',
        });
      }
      await q(
        `UPDATE contracts SET current_version_id = $2, signed_version_id = $3 WHERE id = $1`,
        [contractId, versionId, signedAt ? versionId : null],
      );
      contracts[key] = { id: contractId, currentVersionId: versionId, draftId, contractNumber };
      return contracts[key];
    };

    contracts.event1 = await insertContract({
      key: 'event1',
      contractNumber: 'ONE-2026-0001',
      leadId: leads.event1,
      partyType: 'PF',
      status: 'ASSINADO',
      title: 'Contrato de Prestação de Serviços — Aniversário da Mari',
      signedAt: '2026-11-22T10:00:00-03:00',
      approvedAt: '2026-11-21T15:00:00-03:00',
      valueCents: 2400000,
      versionNotes: 'Versão inicial assinada.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0001',
        versionNumber: 1,
        partyType: 'PF',
        clientName: 'Mariana Lopes',
        cpf: makeCpf('390533447'),
        email: 'mariana.lopes@email.com',
        eventName: 'Aniversário da Mari',
        expectedAt: '2026-12-05T19:00:00-03:00',
        eventTypeName: 'Aniversário / 15 Anos',
        venueName: 'Espaço Jardim das Flores',
        producerName: adminName,
        approvedBudget: { version: 1, amountCents: 2400000 },
      }),
    });
    contracts.event2 = await insertContract({
      key: 'event2',
      contractNumber: 'ONE-2026-0002',
      leadId: leads.event2,
      partyType: 'PJ',
      status: 'RASCUNHO',
      title: 'Contrato de Prestação de Serviços — Festival de Verão',
      valueCents: 6800000,
      versionNotes: 'Ajuste da cláusula de pagamento e escopo do palco principal.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0002',
        versionNumber: 1,
        partyType: 'PJ',
        tradeName: 'Festival de Verão',
        legalName: 'Festival de Verão Produções Ltda',
        cnpj: makeCnpj('112223330001'),
        email: 'contato@festivaldeverao.com.br',
        eventName: 'Festival de Verão',
        expectedAt: '2026-12-12T16:00:00-03:00',
        eventTypeName: 'Show / Festival',
        venueName: 'Mirante Hall Eventos',
        producerName: adminName,
        agencyName: 'Agência Lumière',
        approvedBudget: { version: 1, amountCents: 6800000 },
      }),
      draft: true,
    });
    contracts.event4 = await insertContract({
      key: 'event4',
      contractNumber: 'ONE-2026-0003',
      leadId: leads.event4,
      partyType: 'PJ',
      status: 'AGUARDANDO_APROVACAO',
      title: 'Contrato de Prestação de Serviços — Convenção Anual TechNova',
      valueCents: 5400000,
      versionNotes: 'Versão enviada para aprovação do jurídico.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0003',
        versionNumber: 1,
        partyType: 'PJ',
        tradeName: 'TechNova',
        legalName: 'TechNova Sistemas S.A.',
        cnpj: makeCnpj('223334440001'),
        email: 'eventos@technovasistemas.com.br',
        eventName: 'Convenção Anual TechNova',
        expectedAt: '2027-01-15T09:00:00-03:00',
        eventTypeName: 'Corporativo',
        venueName: 'Mirante Hall Eventos',
        producerName: adminName,
        approvedBudget: { version: 2, amountCents: 5400000 },
      }),
    });
    contracts.event5 = await insertContract({
      key: 'event5',
      contractNumber: 'ONE-2026-0004',
      leadId: leads.event5,
      partyType: 'PF',
      status: 'APROVADO_AGUARDANDO_ASSINATURA',
      title: 'Contrato de Prestação de Serviços — Formatura Medicina UFMG',
      approvedAt: '2026-12-18T11:00:00-03:00',
      valueCents: 3100000,
      versionNotes: 'Aprovado para assinatura.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0004',
        versionNumber: 1,
        partyType: 'PF',
        clientName: 'Bruno Tavares',
        cpf: makeCpf('567891234'),
        email: 'bruno.tavares@email.com',
        eventName: 'Formatura Medicina UFMG',
        expectedAt: '2026-12-27T20:00:00-03:00',
        eventTypeName: 'Formatura',
        venueName: 'Mirante Hall Eventos',
        producerName: adminName,
        approvedBudget: { version: 1, amountCents: 3100000 },
      }),
    });
    contracts.event7 = await insertContract({
      key: 'event7',
      contractNumber: 'ONE-2026-0005',
      leadId: leads.event7,
      partyType: 'PJ',
      status: 'CANCELADO',
      canceledAt: '2026-12-10T15:05:00-03:00',
      title: 'Contrato de Prestação de Serviços — Corporativo Fim de Ano',
      valueCents: 1800000,
      versionNotes: 'Contrato cancelado junto com o evento.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0005',
        versionNumber: 1,
        partyType: 'PJ',
        tradeName: 'Grupo Sete',
        legalName: 'Grupo Sete Participações S.A.',
        cnpj: makeCnpj('334445550001'),
        email: 'compras@gruposete.com.br',
        eventName: 'Corporativo Fim de Ano',
        expectedAt: '2026-12-22T19:00:00-03:00',
        eventTypeName: 'Corporativo',
        venueName: 'Mirante Hall Eventos',
        producerName: adminName,
        approvedBudget: { version: 1, amountCents: 1800000 },
      }),
    });
    contracts.event3 = await insertContract({
      key: 'event3',
      contractNumber: 'ONE-2026-0006',
      leadId: leads.event3,
      partyType: 'PF',
      status: 'ASSINADO',
      signedAt: '2026-12-02T17:00:00-03:00',
      approvedAt: '2026-12-01T10:00:00-03:00',
      title: 'Contrato de Prestação de Serviços — Casamento Helena & Rafael',
      valueCents: 4850000,
      versionNotes: 'Versão assinada pelas partes.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0006',
        versionNumber: 1,
        partyType: 'PF',
        clientName: 'Helena Prado',
        cpf: makeCpf('529982247'),
        email: 'helena.prado@email.com',
        eventName: 'Casamento Helena & Rafael',
        expectedAt: '2026-12-19T18:00:00-03:00',
        eventTypeName: 'Casamento',
        venueName: 'Espaço Jardim das Flores',
        producerName: adminName,
        agencyName: 'Agência Lumière',
        approvedBudget: { version: 2, amountCents: 4850000 },
      }),
    });
    contracts.event6 = await insertContract({
      key: 'event6',
      contractNumber: 'ONE-2026-0007',
      leadId: leads.event6,
      partyType: 'PJ',
      status: 'RASCUNHO',
      title: 'Contrato de Prestação de Serviços — Show de Lançamento Aurora',
      valueCents: 3900000,
      versionNotes: 'Rascunho inicial criado a partir do modelo corporativo.',
      snapshot: buildSnapshot({
        contractNumber: 'ONE-2026-0007',
        versionNumber: 1,
        partyType: 'PJ',
        tradeName: 'Instituto Aurora',
        legalName: 'Instituto Aurora Cultura e Educação',
        cnpj: makeCnpj('445556660001'),
        email: 'projetos@institutoaurora.org.br',
        eventName: 'Show de Lançamento Aurora',
        expectedAt: '2027-01-22T20:00:00-03:00',
        eventTypeName: 'Show / Festival',
        venueName: 'Mirante Hall Eventos',
        producerName: adminName,
        agencyName: 'Agência Lumière',
        approvedBudget: { version: 1, amountCents: 3900000 },
      }),
    });
    await q(
      `INSERT INTO contract_number_sequences (year, last_number) VALUES (2026, 7)
       ON CONFLICT (year) DO UPDATE SET last_number = GREATEST(contract_number_sequences.last_number, 7)`,
    );

    // ------------------------------------------------------------------
    // Equipes, etapas de campo e presença
    // ------------------------------------------------------------------
    const insertDay = async (eventId, stageType, dayNumber, workDate, startTime, endTime, extra = {}) => {
      return insert('event_team_days', {
        id: extra.id ?? randomUUID(),
        event_id: eventId,
        stage_type: stageType,
        day_number: dayNumber,
        work_date: workDate,
        start_time: startTime ?? null,
        end_time: endTime ?? null,
        added_by_coordinator: extra.addedByCoordinator ?? false,
        started_at: extra.startedAt ?? null,
        started_by_user_id: extra.startedAt ? adminUserId : null,
        started_is_manual: extra.startedIsManual ?? false,
        finished_at: extra.finishedAt ?? null,
        finished_by_user_id: extra.finishedAt ? adminUserId : null,
        finished_is_manual: extra.finishedIsManual ?? false,
        created_at: extra.createdAt ?? '2026-12-01T09:00:00-03:00',
        updated_at: extra.updatedAt ?? extra.finishedAt ?? extra.startedAt ?? '2026-12-01T09:00:00-03:00',
      });
    };

    const insertAssignment = async (day, eventId, assignment) => {
      return insert('event_team_assignments', {
        id: randomUUID(),
        event_id: eventId,
        event_team_day_id: day.id,
        user_id: assignment.userId,
        job_function_id: assignment.jobFunctionId ?? null,
        role_label_snapshot: assignment.roleLabel ?? '',
        fee_cents: assignment.feeCents ?? null,
        travel_extra_cents: assignment.travelExtraCents ?? 0,
        other_extra_cents: assignment.otherExtraCents ?? 0,
        notes: assignment.notes ?? '',
        attendance_status: assignment.attendanceStatus ?? 'PENDING',
        added_by_coordinator: assignment.addedByCoordinator ?? false,
        is_technical_execution: assignment.isTechnicalExecution ?? false,
        technical_job_role_id: assignment.isTechnicalExecution ? techRoleId : null,
        attendance_marked_at: assignment.attendanceMarkedAt ?? null,
        attendance_marked_by_user_id: assignment.attendanceMarkedAt ? adminUserId : null,
        attendance_notes: assignment.attendanceNotes ?? '',
        created_at: assignment.createdAt ?? day.createdAt ?? '2026-12-01T09:00:00-03:00',
        updated_at: assignment.attendanceMarkedAt ?? day.createdAt ?? '2026-12-01T09:00:00-03:00',
      });
    };

    // Event 1 — todas as etapas concluídas
    const e1Mont = await insertDay(events.event1, 'MONTAGEM', 1, '2026-12-04', '08:00', '18:00', {
      startedAt: '2026-12-04T08:00:00-03:00',
      finishedAt: '2026-12-04T17:30:00-03:00',
    });
    await insertAssignment(e1Mont, events.event1, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Auxiliar de montagem',
      feeCents: 40000,
      attendanceStatus: 'PRESENT',
      attendanceMarkedAt: '2026-12-04T08:02:00-03:00',
    });
    await insertAssignment(e1Mont, events.event1, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      travelExtraCents: 8000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-04T08:05:00-03:00',
    });
    await insertAssignment(e1Mont, events.event1, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-04T08:12:00-03:00',
    });
    const e1Exec = await insertDay(events.event1, 'EXECUCAO', 1, '2026-12-05', '14:00', '23:00', {
      startedAt: '2026-12-05T14:00:00-03:00',
      finishedAt: '2026-12-05T23:10:00-03:00',
    });
    await insertAssignment(e1Exec, events.event1, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Operação de vídeo',
      feeCents: 60000,
      attendanceStatus: 'PRESENT',
      attendanceMarkedAt: '2026-12-05T14:00:00-03:00',
    });
    await insertAssignment(e1Exec, events.event1, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 42000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-05T14:03:00-03:00',
    });
    await insertAssignment(e1Exec, events.event1, {
      userId: users.beatriz,
      jobFunctionId: jobFunctionByKey.tech3,
      roleLabel: 'Técnico de Execução Nível 3',
      feeCents: 52000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-05T14:06:00-03:00',
    });
    const e1Desm = await insertDay(events.event1, 'DESMONTAGEM', 1, '2026-12-06', '08:00', '14:00', {
      startedAt: '2026-12-06T08:00:00-03:00',
      finishedAt: '2026-12-06T13:35:00-03:00',
    });
    await insertAssignment(e1Desm, events.event1, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Auxiliar de desmontagem',
      feeCents: 40000,
      attendanceStatus: 'PRESENT',
      attendanceMarkedAt: '2026-12-06T08:01:00-03:00',
    });
    await insertAssignment(e1Desm, events.event1, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-06T08:04:00-03:00',
    });

    // Event 2 — equipe com falta parcial do admin e um dia sem escala (Equipe pendente)
    const e2Mont = await insertDay(events.event2, 'MONTAGEM', 1, '2026-12-11', '08:00', '20:00');
    await insertAssignment(e2Mont, events.event2, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Montagem de palco',
      feeCents: 45000,
      travelExtraCents: 8000,
      attendanceStatus: 'PRESENT',
      attendanceMarkedAt: '2026-12-11T08:03:00-03:00',
    });
    await insertAssignment(e2Mont, events.event2, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e2Mont, events.event2, {
      userId: users.diego,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    const e2Exec = await insertDay(events.event2, 'EXECUCAO', 1, '2026-12-12', '14:00', '23:59');
    await insertAssignment(e2Exec, events.event2, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Operação de vídeo',
      feeCents: 55000,
      attendanceStatus: 'ABSENT',
      attendanceMarkedAt: '2026-12-12T18:10:00-03:00',
      attendanceNotes: 'Ausente por motivo de saúde — atestado enviado à coordenação.',
    });
    await insertAssignment(e2Exec, events.event2, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 42000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e2Exec, events.event2, {
      userId: users.beatriz,
      jobFunctionId: jobFunctionByKey.tech3,
      roleLabel: 'Técnico de Execução Nível 3',
      feeCents: 52000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e2Exec, events.event2, {
      userId: users.rosa,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 45000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e2Exec, events.event2, {
      userId: users.juliana,
      jobFunctionId: jobFunctionByKey.coord1,
      roleLabel: 'Coordenação de palco',
      feeCents: 90000,
    });
    const e2Desm = await insertDay(events.event2, 'DESMONTAGEM', 1, '2026-12-13', '08:00', '16:00');

    // Event 3 — montagem em 2 dias, dia 1 concluído e dia 2 pendente (Montagem iniciada 1/2)
    const e3Mont1 = await insertDay(events.event3, 'MONTAGEM', 1, '2026-12-18', '08:00', '18:00', {
      startedAt: '2026-12-18T08:05:00-03:00',
      finishedAt: '2026-12-18T17:50:00-03:00',
    });
    await insertAssignment(e3Mont1, events.event3, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-18T08:22:00-03:00',
    });
    await insertAssignment(e3Mont1, events.event3, {
      userId: users.diego,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      attendanceStatus: 'PRESENT',
      isTechnicalExecution: true,
      attendanceMarkedAt: '2026-12-18T08:06:00-03:00',
    });
    await insertAssignment(e3Mont1, events.event3, {
      userId: users.beatriz,
      jobFunctionId: jobFunctionByKey.tech3,
      roleLabel: 'Técnico de Execução Nível 3',
      feeCents: 52000,
      isTechnicalExecution: true,
    });
    const e3Mont2 = await insertDay(events.event3, 'MONTAGEM', 2, '2026-12-19', '08:00', '12:00');
    await insertAssignment(e3Mont2, events.event3, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e3Mont2, events.event3, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      isTechnicalExecution: true,
    });
    const e3Exec = await insertDay(events.event3, 'EXECUCAO', 1, '2026-12-19', '14:00', '23:30');
    await insertAssignment(e3Exec, events.event3, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Operação de vídeo',
      feeCents: 50000,
      attendanceStatus: 'PRESENT',
      attendanceMarkedAt: '2026-12-19T14:04:00-03:00',
    });
    await insertAssignment(e3Exec, events.event3, {
      userId: users.rosa,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 45000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e3Exec, events.event3, {
      userId: users.juliana,
      jobFunctionId: jobFunctionByKey.coord1,
      roleLabel: 'Coordenação de campo',
      feeCents: 90000,
    });
    const e3Desm = await insertDay(events.event3, 'DESMONTAGEM', 1, '2026-12-20', '08:00', '14:00');
    await insertAssignment(e3Desm, events.event3, {
      userId: users.diego,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e3Desm, events.event3, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      isTechnicalExecution: true,
    });

    // Event 4 — futuro, equipe completa aguardando início
    const e4Mont = await insertDay(events.event4, 'MONTAGEM', 1, '2027-01-14', '08:00', '18:00');
    await insertAssignment(e4Mont, events.event4, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e4Mont, events.event4, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e4Mont, events.event4, {
      userId: users.diego,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    const e4Exec = await insertDay(events.event4, 'EXECUCAO', 1, '2027-01-15', '08:00', '18:00');
    await insertAssignment(e4Exec, events.event4, {
      userId: users.camila,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 42000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e4Exec, events.event4, {
      userId: users.beatriz,
      jobFunctionId: jobFunctionByKey.tech3,
      roleLabel: 'Técnico de Execução Nível 3',
      feeCents: 52000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e4Exec, events.event4, {
      userId: users.rosa,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 45000,
      isTechnicalExecution: true,
    });
    const e4Desm = await insertDay(events.event4, 'DESMONTAGEM', 1, '2027-01-16', '08:00', '14:00');
    await insertAssignment(e4Desm, events.event4, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      isTechnicalExecution: true,
    });
    await insertAssignment(e4Desm, events.event4, {
      userId: users.diego,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });

    // Event 5 — admin com falta em todas as etapas
    const e5Mont = await insertDay(events.event5, 'MONTAGEM', 1, '2026-12-26', '08:00', '18:00', {
      startedAt: '2026-12-26T08:00:00-03:00',
      finishedAt: '2026-12-26T18:00:00-03:00',
    });
    await insertAssignment(e5Mont, events.event5, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Auxiliar de montagem',
      feeCents: 35000,
      attendanceStatus: 'ABSENT',
      attendanceMarkedAt: '2026-12-26T09:00:00-03:00',
      attendanceNotes: 'Falta comunicada à coordenação.',
    });
    await insertAssignment(e5Mont, events.event5, {
      userId: users.rosa,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 38000,
      isTechnicalExecution: true,
    });
    const e5Exec = await insertDay(events.event5, 'EXECUCAO', 1, '2026-12-27', '14:00', '23:59', {
      startedAt: '2026-12-27T14:00:00-03:00',
      finishedAt: '2026-12-27T23:40:00-03:00',
    });
    await insertAssignment(e5Exec, events.event5, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Operação de vídeo',
      feeCents: 45000,
      attendanceStatus: 'ABSENT',
      attendanceMarkedAt: '2026-12-27T15:00:00-03:00',
    });
    await insertAssignment(e5Exec, events.event5, {
      userId: users.rosa,
      jobFunctionId: jobFunctionByKey.tech2,
      roleLabel: 'Técnico de Execução Nível 2',
      feeCents: 45000,
      isTechnicalExecution: true,
    });
    const e5Desm = await insertDay(events.event5, 'DESMONTAGEM', 1, '2026-12-28', '08:00', '12:00', {
      startedAt: '2026-12-28T08:00:00-03:00',
      finishedAt: '2026-12-28T11:30:00-03:00',
    });
    await insertAssignment(e5Desm, events.event5, {
      userId: adminUserId,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Auxiliar de desmontagem',
      feeCents: 35000,
      attendanceStatus: 'ABSENT',
      attendanceMarkedAt: '2026-12-28T08:30:00-03:00',
    });
    await insertAssignment(e5Desm, events.event5, {
      userId: users.lucas,
      jobFunctionId: jobFunctionByKey.tech1,
      roleLabel: 'Técnico de Execução Nível 1',
      feeCents: 28000,
      isTechnicalExecution: true,
    });

    // Bloqueios de agenda
    await insert('user_schedule_blocks', {
      id: randomUUID(),
      user_id: adminUserId,
      start_date: '2027-01-04',
      end_date: '2027-01-06',
      notes: 'Viagem de planejamento — Festival de Verão',
    });
    await insert('user_schedule_blocks', {
      id: randomUUID(),
      user_id: users.diego,
      start_date: '2027-01-14',
      end_date: '2027-01-16',
      notes: 'Compromisso pessoal já agendado',
    });
    await insert('user_schedule_blocks', {
      id: randomUUID(),
      user_id: users.camila,
      start_date: '2026-12-30',
      end_date: '2027-01-02',
      notes: 'Recesso de fim de ano',
    });

    // ------------------------------------------------------------------
    // Manutenção: ordens de serviço, custos e histórico
    // ------------------------------------------------------------------
    const maintenanceExternalOrderId = randomUUID();
    const maintenanceInternalOrderId = randomUUID();
    maintenanceOrderIds.external = maintenanceExternalOrderId;
    maintenanceOrderIds.internal = maintenanceInternalOrderId;
    await insert('warehouse_maintenance_orders', {
      id: maintenanceExternalOrderId,
      target_type: 'CASE',
      case_id: maintenanceCaseExternalId,
      asset_id: null,
      item_code: '00031',
      item_name: 'Case 6x Painel LED P2.6 + Processador - PA Em Manutenção Externa',
      order_number: 1,
      order_code: 'OS00001',
      origin: 'RETURN_CHECK',
      maintenance_type: 'EXTERNAL',
      unit_id: warehouseId,
      external_provider_person_id: maintenanceProviderId,
      cost_center_unit_id: warehouseId,
      assigned_technician_name: null,
      sent_to_external_at: '2026-12-28T09:30:00-03:00',
      expected_return_date: '2027-01-10',
      returned_from_external_at: null,
      diagnosis_notes: 'Troca da fonte de alimentação e revisão do processador.',
      total_cost_cents: 65000,
      source_event_id: events.event2,
      return_check_id: null,
      status: 'IN_PROGRESS',
      reported_notes: 'Painel com falha de alimentação após o evento.',
      reported_by_user_id: adminUserId,
      reported_by_name: 'Marina Almeida',
      reported_at: '2026-12-28T09:00:00-03:00',
      created_at: '2026-12-28T09:00:00-03:00',
      updated_at: '2026-12-29T14:00:00-03:00',
    });
    await insert('warehouse_maintenance_orders', {
      id: maintenanceInternalOrderId,
      target_type: 'CASE',
      case_id: maintenanceCaseInternalId,
      asset_id: null,
      item_code: '00032',
      item_name: 'Case 6x Painel LED P2.6 + Processador - PA Revisão Interna',
      order_number: 2,
      order_code: 'OS00002',
      origin: 'MANUAL',
      maintenance_type: 'INTERNAL',
      unit_id: warehouseId,
      external_provider_person_id: null,
      cost_center_unit_id: warehouseId,
      assigned_technician_name: 'Lucas Martins',
      sent_to_external_at: null,
      expected_return_date: null,
      returned_from_external_at: null,
      diagnosis_notes: null,
      total_cost_cents: 0,
      source_event_id: null,
      return_check_id: null,
      status: 'OPEN',
      reported_notes: 'Revisão preventiva de conectores e ventilação.',
      reported_by_user_id: adminUserId,
      reported_by_name: 'Marina Almeida',
      reported_at: '2026-12-29T10:30:00-03:00',
      created_at: '2026-12-29T10:30:00-03:00',
      updated_at: '2026-12-29T10:30:00-03:00',
    });
    await insert('warehouse_maintenance_costs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceExternalOrderId,
      category: 'PECA',
      description: 'Fonte de alimentação 24V',
      amount_cents: 45000,
      cost_date: '2026-12-29',
      supplier_person_id: maintenanceProviderId,
      cost_center_unit_id: warehouseId,
      invoice_number: 'NF 4521',
      notes: 'Peça original com garantia de 90 dias.',
      created_by_user_id: adminUserId,
      created_by_name: 'Marina Almeida',
      created_at: '2026-12-29T11:00:00-03:00',
      updated_at: '2026-12-29T11:00:00-03:00',
    });
    await insert('warehouse_maintenance_costs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceExternalOrderId,
      category: 'MAO_DE_OBRA',
      description: 'Mão de obra técnica especializada',
      amount_cents: 20000,
      cost_date: '2026-12-29',
      supplier_person_id: maintenanceProviderId,
      cost_center_unit_id: warehouseId,
      invoice_number: 'Recibo 118',
      notes: null,
      created_by_user_id: adminUserId,
      created_by_name: 'Marina Almeida',
      created_at: '2026-12-29T14:00:00-03:00',
      updated_at: '2026-12-29T14:00:00-03:00',
    });
    await insert('warehouse_maintenance_logs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceExternalOrderId,
      action: 'OPENED',
      summary: 'Ordem de serviço OS00001 aberta pela Conferência de retorno.',
      details: 'Painel com falha de alimentação após o evento.',
      actor_user_id: adminUserId,
      actor_name: 'Marina Almeida',
      created_at: '2026-12-28T09:00:00-03:00',
    });
    await insert('warehouse_maintenance_logs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceExternalOrderId,
      action: 'UPDATED',
      summary: 'Ordem de serviço OS00001: atendimento iniciado, dados do atendimento atualizados.',
      details: null,
      actor_user_id: adminUserId,
      actor_name: 'Marina Almeida',
      created_at: '2026-12-28T09:30:00-03:00',
    });
    await insert('warehouse_maintenance_logs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceExternalOrderId,
      action: 'COST_ADDED',
      summary: 'Custo adicionado: Peça — R$ 450,00.',
      details: 'Fonte de alimentação 24V',
      actor_user_id: adminUserId,
      actor_name: 'Marina Almeida',
      created_at: '2026-12-29T11:00:00-03:00',
    });
    await insert('warehouse_maintenance_logs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceExternalOrderId,
      action: 'COST_ADDED',
      summary: 'Custo adicionado: Mão de obra — R$ 200,00.',
      details: 'Mão de obra técnica especializada',
      actor_user_id: adminUserId,
      actor_name: 'Marina Almeida',
      created_at: '2026-12-29T14:00:00-03:00',
    });
    await insert('warehouse_maintenance_logs', {
      id: randomUUID(),
      maintenance_order_id: maintenanceInternalOrderId,
      action: 'OPENED',
      summary: 'Ordem de serviço OS00002 aberta manualmente.',
      details: 'Revisão preventiva de conectores e ventilação.',
      actor_user_id: adminUserId,
      actor_name: 'Marina Almeida',
      created_at: '2026-12-29T10:30:00-03:00',
    });

    // ------------------------------------------------------------------
    // Demandas, listas de equipamentos, alocações e retornos
    // ------------------------------------------------------------------
    const insertDemand = async (eventId, targetType, modelId, quantity, extra = {}) => {
      return insert('logistics_demands', {
        id: extra.id ?? randomUUID(),
        event_id: eventId,
        target_type: targetType,
        item_model_id: targetType === 'ITEM_MODEL' ? modelId : null,
        case_model_id: targetType === 'CASE_MODEL' ? modelId : null,
        quantity,
        bundle_group_id: extra.bundleGroupId ?? null,
        source_bundle_id: extra.sourceBundleId ?? null,
        source_bundle_name: extra.sourceBundleName ?? null,
        notes: extra.notes ?? null,
        created_by: adminUserId,
        created_at: extra.createdAt ?? '2026-12-01T09:00:00-03:00',
        updated_at: extra.updatedAt ?? extra.createdAt ?? '2026-12-01T09:00:00-03:00',
      });
    };
    const insertList = async (eventId, listNumber, status, extra = {}) => {
      return insert('event_equipment_lists', {
        id: extra.id ?? randomUUID(),
        event_id: eventId,
        list_number: listNumber,
        status,
        is_delta: extra.isDelta ?? false,
        added_total_qty: extra.addedTotalQty ?? 0,
        removed_total_qty: extra.removedTotalQty ?? 0,
        sent_at: extra.sentAt ?? null,
        sent_by: extra.sentAt ? adminUserId : null,
        editing_started_at: extra.editingStartedAt ?? null,
        editing_started_by: extra.editingStartedAt ? adminUserId : null,
        separation_started_at: extra.separationStartedAt ?? null,
        separation_started_by: extra.separationStartedAt ? adminUserId : null,
        separation_completed_at: extra.separationCompletedAt ?? null,
        separation_completed_by: extra.separationCompletedAt ? adminUserId : null,
        created_at: extra.createdAt ?? '2026-12-01T09:00:00-03:00',
        updated_at: extra.updatedAt ?? '2026-12-01T09:00:00-03:00',
      });
    };
    const insertListItem = async (listId, item) => {
      return insert('event_equipment_list_items', {
        id: item.id ?? randomUUID(),
        list_id: listId,
        target_type: item.targetType,
        equipment_id: item.targetType === 'ITEM_MODEL' ? item.modelId : null,
        case_model_id: item.targetType === 'CASE_MODEL' ? item.modelId : null,
        equipment_name: item.name,
        action_type: item.actionType ?? 'ADDED',
        quantity: item.quantity,
        processed_quantity: item.processedQuantity ?? 0,
        is_checked: item.isChecked ?? false,
        processed_at: item.processedAt ?? null,
        processed_by_user_id: item.processedAt ? adminUserId : null,
        created_at: item.createdAt ?? '2026-12-01T09:00:00-03:00',
      });
    };
    const insertListItemUnit = async (listItemId, eventId, unit) => {
      return insert('event_equipment_list_item_units', {
        id: randomUUID(),
        list_item_id: listItemId,
        event_id: eventId,
        unit_code: unit.code,
        physical_case_id: unit.caseId ?? null,
        equipment_unit_id: unit.assetId ?? null,
        unit_name_snapshot: unit.name ?? '',
        action_type: 'ADDED',
        processed_at: unit.processedAt ?? '2026-12-03T15:00:00-03:00',
        processed_by_user_id: adminUserId,
      });
    };

    // Event 1: planejado = Lista 01 concluída
    await insertDemand(events.event1, 'CASE_MODEL', caseModelId.id, 1);
    await insertDemand(events.event1, 'ITEM_MODEL', modelMoving.id, 4);
    await insertDemand(events.event1, 'ITEM_MODEL', modelSub.id, 2);
    await insertDemand(events.event1, 'ITEM_MODEL', modelCabo.id, 10);
    const listE1 = await insertList(events.event1, 1, 'COMPLETED', {
      sentAt: '2026-12-03T10:00:00-03:00',
      separationStartedAt: '2026-12-03T14:00:00-03:00',
      separationCompletedAt: '2026-12-03T16:20:00-03:00',
      createdAt: '2026-12-02T09:00:00-03:00',
      updatedAt: '2026-12-03T16:20:00-03:00',
    });
    const e1CaseItem = await insertListItem(listE1.id, {
      targetType: 'CASE_MODEL',
      modelId: caseModelId.id,
      name: caseModelId.name,
      quantity: 1,
      processedQuantity: 1,
      isChecked: true,
      processedAt: '2026-12-03T14:30:00-03:00',
    });
    await insertListItemUnit(e1CaseItem.id, events.event1, {
      code: '00025',
      caseId: physicalCaseId,
      name: 'Case 6x Painel LED P2.6 + Processador · PA Principal Lado A',
      processedAt: '2026-12-03T14:30:00-03:00',
    });
    const e1MovingItem = await insertListItem(listE1.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelMoving.id,
      name: modelMoving.name,
      quantity: 4,
      processedQuantity: 4,
      isChecked: true,
      processedAt: '2026-12-03T15:10:00-03:00',
    });
    for (const code of ['00015', '00016', '00017', '00018']) {
      await insertListItemUnit(e1MovingItem.id, events.event1, {
        code,
        assetId: assetIds[code],
        name: 'Moving Beam 380W',
        processedAt: '2026-12-03T15:10:00-03:00',
      });
    }
    const e1SubItem = await insertListItem(listE1.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelSub.id,
      name: modelSub.name,
      quantity: 2,
      processedQuantity: 2,
      isChecked: true,
      processedAt: '2026-12-03T15:40:00-03:00',
    });
    for (const code of ['00021', '00022']) {
      await insertListItemUnit(e1SubItem.id, events.event1, {
        code,
        assetId: assetIds[code],
        name: 'Subwoofer Line Array 18"',
        processedAt: '2026-12-03T15:40:00-03:00',
      });
    }
    await insertListItem(listE1.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelCabo.id,
      name: modelCabo.name,
      quantity: 10,
      processedQuantity: 10,
      isChecked: true,
      processedAt: '2026-12-03T16:00:00-03:00',
    });

    // Event 2: Lista 01 concluída + alocações com retorno/histórico
    await insertDemand(events.event2, 'CASE_MODEL', caseModelId.id, 1);
    const demandE2Moving = await insertDemand(events.event2, 'ITEM_MODEL', modelMoving.id, 4);
    await insertDemand(events.event2, 'ITEM_MODEL', modelSub.id, 2);
    const demandE2Cabo = await insertDemand(events.event2, 'ITEM_MODEL', modelCabo.id, 10);
    const listE2 = await insertList(events.event2, 1, 'COMPLETED', {
      sentAt: '2026-12-09T10:30:00-03:00',
      separationStartedAt: '2026-12-10T08:00:00-03:00',
      separationCompletedAt: '2026-12-10T17:30:00-03:00',
      createdAt: '2026-12-08T09:00:00-03:00',
      updatedAt: '2026-12-10T17:30:00-03:00',
    });
    const e2CaseItem = await insertListItem(listE2.id, {
      targetType: 'CASE_MODEL',
      modelId: caseModelId.id,
      name: caseModelId.name,
      quantity: 1,
      processedQuantity: 1,
      isChecked: true,
      processedAt: '2026-12-10T09:00:00-03:00',
    });
    await insertListItemUnit(e2CaseItem.id, events.event2, {
      code: '00025',
      caseId: physicalCaseId,
      name: 'Case 6x Painel LED P2.6 + Processador · PA Principal Lado A',
      processedAt: '2026-12-10T09:00:00-03:00',
    });
    const e2MovingItem = await insertListItem(listE2.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelMoving.id,
      name: modelMoving.name,
      quantity: 4,
      processedQuantity: 4,
      isChecked: true,
      processedAt: '2026-12-10T11:00:00-03:00',
    });
    for (const code of ['00015', '00016', '00017', '00018']) {
      await insertListItemUnit(e2MovingItem.id, events.event2, {
        code,
        assetId: assetIds[code],
        name: 'Moving Beam 380W',
        processedAt: '2026-12-10T11:00:00-03:00',
      });
    }
    const e2SubItem = await insertListItem(listE2.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelSub.id,
      name: modelSub.name,
      quantity: 2,
      processedQuantity: 2,
      isChecked: true,
      processedAt: '2026-12-10T14:00:00-03:00',
    });
    for (const code of ['00021', '00022']) {
      await insertListItemUnit(e2SubItem.id, events.event2, {
        code,
        assetId: assetIds[code],
        name: 'Subwoofer Line Array 18"',
        processedAt: '2026-12-10T14:00:00-03:00',
      });
    }
    await insertListItem(listE2.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelCabo.id,
      name: modelCabo.name,
      quantity: 10,
      processedQuantity: 10,
      isChecked: true,
      processedAt: '2026-12-10T15:00:00-03:00',
    });
    await insert('logistics_bulk_checkouts', {
      id: randomUUID(),
      event_id: events.event2,
      demand_id: demandE2Cabo.id,
      item_model_id: modelCabo.id,
      checked_out_quantity: 10,
      checked_in_quantity: 10,
      damaged_or_missing_quantity: 0,
      checked_out_at: '2026-12-11T10:30:00-03:00',
      checked_out_by: adminUserId,
      checked_in_at: '2026-12-13T15:30:00-03:00',
      checked_in_by: adminUserId,
      notes: null,
      created_at: '2026-12-11T10:30:00-03:00',
      updated_at: '2026-12-13T15:30:00-03:00',
    });
    // Alocações do Event 2
    const periodE2 = `['2026-12-11T09:00:00-03:00','2026-12-13T16:00:00-03:00')`;
    const allocE2Returned = await insert('logistics_allocations', {
      id: randomUUID(),
      event_id: events.event2,
      demand_id: demandE2Moving.id,
      entity_type: 'ASSET',
      asset_id: assetIds['00015'],
      status: 'DEVOLVIDO',
      reserved_period: periodE2,
      checked_out_at: '2026-12-11T10:15:00-03:00',
      checked_out_by: adminUserId,
      checked_in_at: '2026-12-13T15:00:00-03:00',
      checked_in_by: adminUserId,
      created_by: adminUserId,
    });
    const allocE2Damaged = await insert('logistics_allocations', {
      id: randomUUID(),
      event_id: events.event2,
      demand_id: demandE2Moving.id,
      entity_type: 'ASSET',
      asset_id: assetIds['00016'],
      status: 'AVARIADO',
      reserved_period: periodE2,
      checked_out_at: '2026-12-11T10:20:00-03:00',
      checked_out_by: adminUserId,
      checked_in_at: '2026-12-13T15:20:00-03:00',
      checked_in_by: adminUserId,
      damage_notes: 'Lente frontal com risco e braço com folga.',
      created_by: adminUserId,
    });
    await insert('logistics_allocations', {
      id: randomUUID(),
      event_id: events.event2,
      demand_id: demandE2Moving.id,
      entity_type: 'ASSET',
      asset_id: assetIds['00017'],
      status: 'RETIRADO',
      reserved_period: periodE2,
      checked_out_at: '2026-12-11T10:25:00-03:00',
      checked_out_by: adminUserId,
      created_by: adminUserId,
    });
    await q(`UPDATE warehouse_assets SET status = 'MANUTENCAO' WHERE id = $1`, [assetIds['00016']]);
    const checkE2Ok = await insert('warehouse_return_checks', {
      id: randomUUID(),
      event_id: events.event2,
      allocation_id: allocE2Returned.id,
      target_type: 'ASSET',
      asset_id: assetIds['00015'],
      item_code: '00015',
      item_name: 'Moving Beam 380W',
      mode: 'EVENT',
      outcome: 'OK',
      notes: null,
      checked_by_user_id: adminUserId,
      checked_by_name: adminName,
      checked_at: '2026-12-13T15:00:00-03:00',
    });
    const checkE2Maintenance = await insert('warehouse_return_checks', {
      id: randomUUID(),
      event_id: events.event2,
      allocation_id: allocE2Damaged.id,
      target_type: 'ASSET',
      asset_id: assetIds['00016'],
      item_code: '00016',
      item_name: 'Moving Beam 380W',
      mode: 'EVENT',
      outcome: 'MAINTENANCE',
      notes: 'Lente frontal com risco e braço com folga.',
      checked_by_user_id: adminUserId,
      checked_by_name: adminName,
      checked_at: '2026-12-13T15:20:00-03:00',
    });
    await insert('warehouse_return_checks', {
      id: randomUUID(),
      event_id: events.event2,
      allocation_id: null,
      target_type: 'MODEL_QUANTITY',
      equipment_model_id: modelCabo.id,
      quantity: 10,
      item_code: '00412',
      item_name: 'Cabo XLR 10m',
      mode: 'EVENT',
      outcome: 'OK',
      notes: null,
      checked_by_user_id: adminUserId,
      checked_by_name: adminName,
      checked_at: '2026-12-13T15:30:00-03:00',
    });
    await insert('warehouse_maintenance_orders', {
      id: randomUUID(),
      target_type: 'ASSET',
      asset_id: assetIds['00016'],
      item_code: '00016',
      item_name: 'Moving Beam 380W',
      order_number: 3,
      order_code: 'OS00003',
      origin: 'RETURN_CHECK',
      maintenance_type: 'INTERNAL',
      unit_id: warehouseId,
      source_event_id: events.event2,
      return_check_id: checkE2Maintenance.id,
      status: 'OPEN',
      reported_notes: 'Lente frontal com risco e braço com folga.',
      reported_by_user_id: adminUserId,
      reported_by_name: adminName,
      reported_at: '2026-12-13T15:20:00-03:00',
    });

    const maintenanceQuantityOrderId = randomUUID();
    await insert('warehouse_maintenance_orders', {
      id: maintenanceQuantityOrderId,
      target_type: 'MODEL_QUANTITY',
      case_id: null,
      asset_id: null,
      equipment_model_id: modelCabo.id,
      quantity: 3,
      item_code: '00412',
      item_name: 'Cabo XLR 10m',
      order_number: 4,
      order_code: 'OS00004',
      origin: 'MANUAL',
      maintenance_type: 'INTERNAL',
      unit_id: warehouseId,
      external_provider_person_id: null,
      cost_center_unit_id: warehouseId,
      assigned_technician_name: 'Lucas Martins',
      sent_to_external_at: null,
      expected_return_date: null,
      returned_from_external_at: null,
      diagnosis_notes: null,
      total_cost_cents: 0,
      source_event_id: null,
      return_check_id: null,
      status: 'OPEN',
      reported_notes: 'Revisão de conectores em 3 unidades do lote.',
      reported_by_user_id: adminUserId,
      reported_by_name: 'Marina Almeida',
      reported_at: '2026-12-29T11:30:00-03:00',
      created_at: '2026-12-29T11:30:00-03:00',
      updated_at: '2026-12-29T11:30:00-03:00',
    });

    // Event 3: Lista 01 em separação (parcial) + alocação em campo
    await insertDemand(events.event3, 'CASE_MODEL', caseModelId.id, 1);
    const demandE3Moving = await insertDemand(events.event3, 'ITEM_MODEL', modelMoving.id, 3);
    await insertDemand(events.event3, 'ITEM_MODEL', modelSub.id, 2);
    const listE3 = await insertList(events.event3, 1, 'IN_SEPARATION', {
      sentAt: '2026-12-17T10:00:00-03:00',
      separationStartedAt: '2026-12-18T08:30:00-03:00',
      createdAt: '2026-12-16T09:00:00-03:00',
      updatedAt: '2026-12-18T09:10:00-03:00',
    });
    const e3CaseItem = await insertListItem(listE3.id, {
      targetType: 'CASE_MODEL',
      modelId: caseModelId.id,
      name: caseModelId.name,
      quantity: 1,
      processedQuantity: 1,
      isChecked: true,
      processedAt: '2026-12-18T08:50:00-03:00',
    });
    await insertListItemUnit(e3CaseItem.id, events.event3, {
      code: '00025',
      caseId: physicalCaseId,
      name: 'Case 6x Painel LED P2.6 + Processador · PA Principal Lado A',
      processedAt: '2026-12-18T08:50:00-03:00',
    });
    const e3MovingItem = await insertListItem(listE3.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelMoving.id,
      name: modelMoving.name,
      quantity: 3,
      processedQuantity: 1,
      isChecked: false,
      processedAt: '2026-12-18T09:05:00-03:00',
    });
    await insertListItemUnit(e3MovingItem.id, events.event3, {
      code: '00015',
      assetId: assetIds['00015'],
      name: 'Moving Beam 380W',
      processedAt: '2026-12-18T09:05:00-03:00',
    });
    await insertListItem(listE3.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelSub.id,
      name: modelSub.name,
      quantity: 2,
      processedQuantity: 0,
      isChecked: false,
    });
    const periodE3 = `['2026-12-18T08:00:00-03:00','2026-12-20T18:00:00-03:00')`;
    await insert('logistics_allocations', {
      id: randomUUID(),
      event_id: events.event3,
      demand_id: demandE3Moving.id,
      entity_type: 'ASSET',
      asset_id: assetIds['00019'],
      status: 'RETIRADO',
      reserved_period: periodE3,
      checked_out_at: '2026-12-18T09:20:00-03:00',
      checked_out_by: adminUserId,
      created_by: adminUserId,
    });

    // Event 4: Lista 01 em edição pela Logística (Revisão de eqp.) + demanda com diferença (delta)
    await insertDemand(events.event4, 'CASE_MODEL', caseModelId.id, 1, {
      createdAt: '2027-01-06T09:00:00-03:00',
    });
    await insertDemand(events.event4, 'ITEM_MODEL', modelMoving.id, 4, {
      createdAt: '2027-01-06T09:05:00-03:00',
    });
    await insertDemand(events.event4, 'ITEM_MODEL', modelSub.id, 2, {
      createdAt: '2027-01-06T09:10:00-03:00',
    });
    await insertDemand(events.event4, 'ITEM_MODEL', modelCabo.id, 12, {
      createdAt: '2027-01-09T09:00:00-03:00',
    });
    const listE4 = await insertList(events.event4, 1, 'EDITING', {
      sentAt: '2027-01-08T10:00:00-03:00',
      editingStartedAt: '2027-01-09T09:00:00-03:00',
      createdAt: '2027-01-06T08:00:00-03:00',
      updatedAt: '2027-01-09T09:00:00-03:00',
    });
    await insertListItem(listE4.id, {
      targetType: 'CASE_MODEL',
      modelId: caseModelId.id,
      name: caseModelId.name,
      quantity: 1,
      processedQuantity: 0,
    });
    await insertListItem(listE4.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelMoving.id,
      name: modelMoving.name,
      quantity: 4,
      processedQuantity: 0,
    });
    await insertListItem(listE4.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelSub.id,
      name: modelSub.name,
      quantity: 2,
      processedQuantity: 0,
    });

    // Event 6: Lista 01 enviada, aguardando início no Armazém
    await insertDemand(events.event6, 'CASE_MODEL', caseModelId.id, 1, {
      createdAt: '2027-01-16T09:00:00-03:00',
    });
    await insertDemand(events.event6, 'ITEM_MODEL', modelMoving.id, 4, {
      createdAt: '2027-01-16T09:05:00-03:00',
    });
    const listE6 = await insertList(events.event6, 1, 'SENT', {
      sentAt: '2027-01-18T10:00:00-03:00',
      createdAt: '2027-01-16T08:00:00-03:00',
      updatedAt: '2027-01-18T10:00:00-03:00',
    });
    await insertListItem(listE6.id, {
      targetType: 'CASE_MODEL',
      modelId: caseModelId.id,
      name: caseModelId.name,
      quantity: 1,
      processedQuantity: 0,
    });
    await insertListItem(listE6.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelMoving.id,
      name: modelMoving.name,
      quantity: 4,
      processedQuantity: 0,
    });

    // Event 5: demandas e lista concluída (evento finalizado)
    await insertDemand(events.event5, 'CASE_MODEL', caseModelId.id, 1, {
      createdAt: '2026-12-20T09:00:00-03:00',
    });
    await insertDemand(events.event5, 'ITEM_MODEL', modelSub.id, 2, {
      createdAt: '2026-12-20T09:05:00-03:00',
    });
    const listE5 = await insertList(events.event5, 1, 'COMPLETED', {
      sentAt: '2026-12-23T10:00:00-03:00',
      separationStartedAt: '2026-12-23T14:00:00-03:00',
      separationCompletedAt: '2026-12-23T16:10:00-03:00',
      createdAt: '2026-12-22T08:00:00-03:00',
      updatedAt: '2026-12-23T16:10:00-03:00',
    });
    await insertListItem(listE5.id, {
      targetType: 'CASE_MODEL',
      modelId: caseModelId.id,
      name: caseModelId.name,
      quantity: 1,
      processedQuantity: 1,
      isChecked: true,
      processedAt: '2026-12-23T14:20:00-03:00',
    });
    await insertListItem(listE5.id, {
      targetType: 'ITEM_MODEL',
      modelId: modelSub.id,
      name: modelSub.name,
      quantity: 2,
      processedQuantity: 2,
      isChecked: true,
      processedAt: '2026-12-23T15:00:00-03:00',
    });

    // Projetos técnicos (PDFs em bytea)
    const insertTechProject = async (eventId, version, fileName, uploadedAt) => {
      await insert('event_technical_projects', {
        id: randomUUID(),
        event_id: eventId,
        version_number: version,
        original_filename: fileName,
        mime_type: 'application/pdf',
        size_bytes: 1500 + version * 120,
        file_data: minimalPdf(`${fileName}`),
        uploaded_by_user_id: adminUserId,
        uploaded_by_name: adminName,
        created_at: uploadedAt,
      });
    };
    await insertTechProject(events.event2, 1, 'projeto-tecnico-festival-verao-v1.pdf', '2026-12-08T15:00:00-03:00');
    await insertTechProject(events.event3, 1, 'projeto-tecnico-casamento-helena-rafael-v1.pdf', '2026-12-15T11:00:00-03:00');
    await insertTechProject(events.event4, 1, 'projeto-tecnico-convencao-technova-v1.pdf', '2027-01-05T14:00:00-03:00');
    await insertTechProject(events.event4, 2, 'projeto-tecnico-convencao-technova-v2.pdf', '2027-01-08T16:30:00-03:00');
    await insertTechProject(events.event6, 1, 'projeto-tecnico-lancamento-aurora-v1.pdf', '2027-01-15T10:00:00-03:00');

    // Histórico de status e timeline
    const statusLogs = [
      {
        eventId: events.event1,
        category: 'SYSTEM',
        statusCode: 'EVENT_COMPLETED',
        title: 'Evento concluído',
        description: 'Ciclo operacional encerrado após o retorno dos equipamentos ao Armazém.',
        occurredAt: '2026-12-06T14:30:00-03:00',
      },
      {
        eventId: events.event2,
        category: 'EQUIPMENT_LIST',
        statusCode: 'EQUIPMENT_LIST_COMPLETED',
        title: 'Lista 01 separada pelo Armazém',
        description: 'Todos os itens da Lista 01 foram conferidos e processados.',
        occurredAt: '2026-12-10T17:30:00-03:00',
        listId: listE2.id,
      },
      {
        eventId: events.event2,
        category: 'WAREHOUSE',
        statusCode: 'RETURN_COMPLETED',
        title: 'Conferência de retorno iniciada',
        description: 'Retorno do Moving Beam 00015 conferido em conformidade.',
        occurredAt: '2026-12-13T15:00:00-03:00',
      },
      {
        eventId: events.event3,
        category: 'EQUIPMENT_LIST',
        statusCode: 'EQUIPMENT_LIST_SENT',
        title: 'Lista 01 enviada ao Armazém',
        description: 'Lista 01 enviada pela Logística para separação física.',
        occurredAt: '2026-12-17T10:00:00-03:00',
        listId: listE3.id,
      },
      {
        eventId: events.event3,
        category: 'WAREHOUSE',
        statusCode: 'SEPARATION_STARTED',
        title: 'Separação da Lista 01 iniciada',
        description: 'Equipe do Armazém iniciou a separação da Lista 01.',
        occurredAt: '2026-12-18T08:30:00-03:00',
        listId: listE3.id,
      },
      {
        eventId: events.event3,
        category: 'FIELD_STATUS',
        statusCode: 'ASSEMBLY_STARTED',
        title: 'Montagem iniciada — Dia 1 de 2',
        description: 'Checkpoint de início registrado manualmente pelo coordenador.',
        occurredAt: '2026-12-18T08:05:00-03:00',
        teamDayId: e3Mont1.id,
        isManual: true,
      },
      {
        eventId: events.event3,
        category: 'FIELD_STATUS',
        statusCode: 'ASSEMBLY_DAY_FINISHED',
        title: 'Montagem — Dia 1 finalizada',
        description: 'Equipe concluiu a primeira diária de montagem.',
        occurredAt: '2026-12-18T17:50:00-03:00',
        teamDayId: e3Mont1.id,
        isManual: false,
      },
      {
        eventId: events.event4,
        category: 'SYSTEM',
        statusCode: 'EVENT_CREATED',
        title: 'Evento criado a partir do Ganho',
        description: 'Lead movido para Ganho e evento criado automaticamente.',
        occurredAt: '2026-12-08T10:30:00-03:00',
      },
      {
        eventId: events.event4,
        category: 'EQUIPMENT_LIST',
        statusCode: 'EQUIPMENT_LIST_SENT',
        title: 'Lista 01 enviada ao Armazém',
        description: 'Lista 01 enviada pela Logística ao Armazém.',
        occurredAt: '2027-01-08T10:00:00-03:00',
        listId: listE4.id,
      },
      {
        eventId: events.event4,
        category: 'EQUIPMENT_LIST',
        statusCode: 'EQUIPMENT_LIST_REOPENED',
        title: 'Lista 01 reaberta para ajustes',
        description: 'Logística reabriu a Lista 01 para incluir cabos e revisar quantidades.',
        occurredAt: '2027-01-09T09:00:00-03:00',
        listId: listE4.id,
      },
      {
        eventId: events.event5,
        category: 'FIELD_STATUS',
        statusCode: 'DISMANTLING_FINISHED',
        title: 'Desmontagem finalizada',
        description: 'Todas as etapas de campo foram concluídas.',
        occurredAt: '2026-12-28T11:30:00-03:00',
        teamDayId: e5Desm.id,
      },
      {
        eventId: events.event5,
        category: 'SYSTEM',
        statusCode: 'EVENT_COMPLETED',
        title: 'Evento concluído',
        description: 'Evento finalizado pela produção.',
        occurredAt: '2026-12-28T12:00:00-03:00',
      },
      {
        eventId: events.event6,
        category: 'EQUIPMENT_LIST',
        statusCode: 'EQUIPMENT_LIST_SENT',
        title: 'Lista 01 enviada ao Armazém',
        description: 'Lista aguardando início da separação no Armazém.',
        occurredAt: '2027-01-18T10:00:00-03:00',
        listId: listE6.id,
      },
      {
        eventId: events.event7,
        category: 'SYSTEM',
        statusCode: 'EVENT_CANCELED',
        title: 'Evento cancelado',
        description: 'Cliente cancelou o evento por conflito de agenda corporativa.',
        occurredAt: '2026-12-10T15:00:00-03:00',
      },
    ];
    for (const log of statusLogs) {
      await insert('event_status_logs', {
        id: randomUUID(),
        event_id: log.eventId,
        category: log.category,
        status_code: log.statusCode,
        title: log.title,
        description: log.description,
        list_id: log.listId ?? null,
        team_day_id: log.teamDayId ?? null,
        occurred_at: log.occurredAt,
        recorded_at: log.occurredAt,
        is_manual_datetime: Boolean(log.isManual),
        recorded_by_user_id: adminUserId,
      });
    }

    const activities = [
      {
        eventId: events.event2,
        kind: 'LOGISTICS_WINDOW',
        title: 'Janela logística definida',
        body: 'Saída do armazém em 11/12 às 09h e retorno em 13/12 às 16h.',
        createdAt: '2026-12-01T09:00:00-03:00',
      },
      {
        eventId: events.event2,
        kind: 'NOTE',
        title: 'Observação da produção',
        body: 'Confirmar com o cliente a liberação da área VIP para montagem do piso light way.',
        createdAt: '2026-12-09T18:00:00-03:00',
      },
      {
        eventId: events.event3,
        kind: 'NOTE',
        title: 'Alinhamento com a assessoria',
        body: 'Cerimônia começa pontualmente às 18h; equipe de vídeo deve estar posicionada às 16h.',
        createdAt: '2026-12-17T16:00:00-03:00',
      },
      {
        eventId: events.event4,
        kind: 'NOTE',
        title: 'Briefing técnico',
        body: 'Painel principal 10x3 m. Processadora reserva deve ficar no rack lateral.',
        createdAt: '2027-01-06T15:00:00-03:00',
      },
      {
        eventId: events.event4,
        kind: 'LOGISTICS_WINDOW',
        title: 'Lista 01 reaberta pela Logística',
        body: 'Inclusão de 12 cabos XLR e revisão da quantidade de subwoofers.',
        createdAt: '2027-01-09T09:05:00-03:00',
      },
    ];
    for (const activity of activities) {
      await insert('event_activities', {
        id: randomUUID(),
        event_id: activity.eventId,
        kind: activity.kind,
        title: activity.title,
        body: activity.body,
        created_by: adminUserId,
        created_at: activity.createdAt,
      });
    }

    // ------------------------------------------------------------------
    // NF-es (Meus Eventos / Adm/Financeiro)
    // ------------------------------------------------------------------
    const passedChecks = {
      issuerName: {
        passed: true,
        expected: 'Rosa Produções Artísticas Ltda',
        found: 'ROSA PRODUCOES ARTISTICAS LTDA',
        message: 'Nome do Emissor confere com seu cadastro.',
      },
      issuerCnpj: {
        passed: true,
        expected: makeCnpj('667778880001'),
        found: makeCnpj('667778880001'),
        message: 'CNPJ do Emissor confere com seu cadastro.',
      },
      takerCnpj: {
        passed: true,
        expected: companyCnpj,
        found: companyCnpj,
        message: 'CNPJ do Tomador confere com a empresa configurada.',
      },
      totalValue: {
        passed: true,
        expected: 'R$ 4.250,00',
        found: 'R$ 4.250,00',
        message: 'Valor Total confere com o esperado.',
      },
    };
    const divergentChecks = {
      issuerName: passedChecks.issuerName,
      issuerCnpj: passedChecks.issuerCnpj,
      takerCnpj: {
        passed: false,
        expected: companyCnpj,
        found: '11.222.333/0001-81',
        message:
          'CNPJ do Tomador divergente. Esperado: 77.888.999/0001-00 · Encontrado: 11.222.333/0001-81.',
      },
      totalValue: passedChecks.totalValue,
    };
    const adminDivergentChecks = {
      issuerName: {
        passed: true,
        expected: adminName,
        found: 'MARINA ALMEIDA',
        message: 'Nome do Emissor confere com seu cadastro.',
      },
      issuerCnpj: {
        passed: false,
        expected: null,
        found: null,
        message: 'Seu cadastro no PortalONE não possui CNPJ informado.',
      },
      takerCnpj: passedChecks.takerCnpj,
      totalValue: {
        passed: true,
        expected: 'R$ 2.100,00',
        found: 'R$ 2.100,00',
        message: 'Valor Total confere com o esperado.',
      },
    };
    const insertInvoice = async (invoice, items) => {
      const invoiceId = invoice.id ?? randomUUID();
      await insert('user_event_invoices', {
        id: invoiceId,
        user_id: invoice.userId,
        reference_year: invoice.referenceYear,
        reference_month: invoice.referenceMonth,
        expected_total_cents: invoice.expectedTotalCents,
        status: invoice.status,
        auto_check_status: invoice.autoCheckStatus,
        checks_json: JSON.stringify(invoice.checks),
        extracted_issuer_name: invoice.extractedIssuerName ?? null,
        extracted_issuer_cnpj: invoice.extractedIssuerCnpj ?? null,
        extracted_taker_cnpj: invoice.extractedTakerCnpj ?? null,
        extracted_total_cents: invoice.extractedTotalCents ?? null,
        file_name: invoice.fileName,
        file_size_bytes: invoice.fileSizeBytes,
        file_sha256: createHash('sha256').update(invoice.fileName).digest('hex'),
        submitted_at: invoice.submittedAt,
        reviewed_at: invoice.reviewedAt ?? null,
        reviewed_by_user_id: invoice.reviewedByUserId ?? null,
        review_notes: invoice.reviewNotes ?? '',
      });
      for (const item of items) {
        await insert('user_event_invoice_items', {
          id: randomUUID(),
          invoice_id: invoiceId,
          event_id: item.eventId,
          user_id: invoice.userId,
          event_earned_cents: item.eventEarnedCents,
        });
      }
      return invoiceId;
    };

    await insertInvoice(
      {
        userId: adminUserId,
        referenceYear: 2026,
        referenceMonth: 12,
        expectedTotalCents: 220000,
        status: 'APPROVED',
        autoCheckStatus: 'MATCHED',
        checks: {
          issuerName: {
            passed: true,
            expected: adminName,
            found: 'MARINA ALMEIDA',
            message: 'Nome do Emissor confere com seu cadastro.',
          },
          issuerCnpj: {
            passed: false,
            expected: null,
            found: null,
            message: 'Seu cadastro no PortalONE não possui CNPJ informado.',
          },
          takerCnpj: passedChecks.takerCnpj,
          totalValue: {
            passed: true,
            expected: 'R$ 2.200,00',
            found: 'R$ 2.200,00',
            message: 'Valor Total confere com o esperado.',
          },
        },
        extractedIssuerName: 'MARINA ALMEIDA',
        extractedTakerCnpj: companyCnpj,
        extractedTotalCents: 220000,
        fileName: 'nf-e-marina-almeida-220.pdf',
        fileSizeBytes: 151200,
        submittedAt: '2026-12-06T11:00:00-03:00',
        reviewedAt: '2026-12-07T09:30:00-03:00',
        reviewedByUserId: adminUserId,
        reviewNotes: 'Conferido e aprovado.',
      },
      [{ eventId: events.event1, eventEarnedCents: 220000 }],
    );
    await insertInvoice(
      {
        userId: adminUserId,
        referenceYear: 2026,
        referenceMonth: 12,
        expectedTotalCents: 210000,
        status: 'IN_REVIEW',
        autoCheckStatus: 'DIVERGENT',
        checks: adminDivergentChecks,
        extractedIssuerName: 'MARINA ALMEIDA',
        extractedTakerCnpj: companyCnpj,
        extractedTotalCents: 210000,
        fileName: 'nf-e-marina-almeida-festival.pdf',
        fileSizeBytes: 148900,
        submittedAt: '2026-12-13T09:00:00-03:00',
      },
      [{ eventId: events.event2, eventEarnedCents: 210000 }],
    );
    await insertInvoice(
      {
        userId: users.rosa,
        referenceYear: 2026,
        referenceMonth: 12,
        expectedTotalCents: 425000,
        status: 'IN_REVIEW',
        autoCheckStatus: 'DIVERGENT',
        checks: divergentChecks,
        extractedIssuerName: 'ROSA PRODUCOES ARTISTICAS LTDA',
        extractedIssuerCnpj: makeCnpj('667778880001'),
        extractedTakerCnpj: '11222333000181',
        extractedTotalCents: 425000,
        fileName: 'nf-e-rosa-producoes-dezembro.pdf',
        fileSizeBytes: 194560,
        submittedAt: '2026-12-28T14:35:00-03:00',
      },
      [
        { eventId: events.event2, eventEarnedCents: 180000 },
        { eventId: events.event3, eventEarnedCents: 245000 },
      ],
    );
    await insertInvoice(
      {
        userId: users.rosa,
        referenceYear: 2026,
        referenceMonth: 11,
        expectedTotalCents: 315000,
        status: 'APPROVED',
        autoCheckStatus: 'MATCHED',
        checks: passedChecks,
        extractedIssuerName: 'ROSA PRODUCOES ARTISTICAS LTDA',
        extractedIssuerCnpj: makeCnpj('667778880001'),
        extractedTakerCnpj: companyCnpj,
        extractedTotalCents: 315000,
        fileName: 'nf-e-rosa-producoes-novembro.pdf',
        fileSizeBytes: 182400,
        submittedAt: '2026-11-29T10:00:00-03:00',
        reviewedAt: '2026-11-30T09:00:00-03:00',
        reviewedByUserId: adminUserId,
        reviewNotes: 'Conferido e aprovado.',
      },
      [{ eventId: events.event1, eventEarnedCents: 315000 }],
    );
    await insertInvoice(
      {
        userId: users.rosa,
        referenceYear: 2026,
        referenceMonth: 10,
        expectedTotalCents: 198000,
        status: 'REJECTED',
        autoCheckStatus: 'UNREADABLE',
        checks: {
          issuerName: {
            passed: false,
            expected: 'Rosa Produções Artísticas Ltda',
            found: null,
            message: 'Nome do Emissor não identificado no PDF.',
          },
          issuerCnpj: {
            passed: false,
            expected: makeCnpj('667778880001'),
            found: null,
            message: 'CNPJ do Emissor não identificado no PDF.',
          },
          takerCnpj: {
            passed: false,
            expected: companyCnpj,
            found: null,
            message: 'CNPJ do Tomador não identificado no PDF.',
          },
          totalValue: {
            passed: false,
            expected: 'R$ 1.980,00',
            found: null,
            message: 'Valor Total não identificado no PDF.',
          },
        },
        fileName: 'nf-e-rosa-producoes-outubro.pdf',
        fileSizeBytes: 0,
        submittedAt: '2026-10-28T15:10:00-03:00',
        reviewedAt: '2026-10-29T10:00:00-03:00',
        reviewedByUserId: adminUserId,
        reviewNotes: 'PDF sem texto legível. Enviar nova NF-e com texto pesquisável.',
      },
      [{ eventId: events.event3, eventEarnedCents: 198000 }],
    );

    // ------------------------------------------------------------------
    // Auditoria
    // ------------------------------------------------------------------
    const auditSeeds = [
      ['auth.login', 'users', adminUserId, '2026-12-28T08:02:00-03:00', { email: adminEmail }],
      ['auth.login_failed', 'users', null, '2026-12-28T07:58:00-03:00', { email: 'teste@empresa.com', reason: 'invalid_credentials' }],
      ['person.update', 'people', people.helena, '2026-12-27T16:10:00-03:00', { fields: ['phone'] }],
      ['crm_lead.create', 'crm', leads.crmOrcamento, '2026-12-21T14:00:00-03:00', { eventName: 'Workshop de Inovação Horizonte' }],
      ['crm_document.approve', 'crm', leads.crmFollowup, '2026-12-16T10:15:00-03:00', { kind: 'BUDGET', versionNumber: 2 }],
      ['contract.finalize_version', 'contracts', contracts.event1.id, '2026-12-15T16:00:00-03:00', { versionNumber: 1 }],
      ['finance.event_invoice.review', 'finance', null, '2026-12-07T09:30:00-03:00', { decision: 'APPROVED', reviewNotes: 'Conferido e aprovado.' }],
      ['settings.general.update', 'settings', 'general', '2026-12-05T09:00:00-03:00', { companyCnpj, companyLegalName }],
      ['role.update', 'roles', roleBySlug.tecnico, '2026-12-04T11:00:00-03:00', { code: 'tecnico' }],
      ['user.create', 'users', users.camila, '2026-12-03T10:00:00-03:00', { email: 'camila.souza@portalone.local' }],
      ['DELETE', 'roles', null, '2026-12-02T09:00:00-03:00', { snapshot: { slug: 'perfil-temporario', name: 'Perfil temporário' } }],
    ];
    for (const [action, resource, resourceId, createdAt, metadata] of auditSeeds) {
      await insert('audit_logs', {
        id: randomUUID(),
        actor_user_id: adminUserId,
        action,
        resource,
        resource_id: resourceId,
        metadata: JSON.stringify(metadata),
        ip_address: '127.0.0.1',
        created_at: createdAt,
      });
    }

    await q('COMMIT');
    log('Seed concluído.');
    return {
      events,
      leads,
      contracts,
      users,
      adminUserId,
      venues: { venue1Id, venue2Id },
      people,
      warehouseIds: { warehouseId, campinasId },
      maintenanceOrderIds,
    };
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function captureScreenshots(ids) {
  log('Capturando telas com Playwright...');
  fs.mkdirSync(shotDir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage'],
  });

  const errors = [];
  const captured = [];

  const makeContext = async (viewport) => {
    const context = await browser.newContext({
      viewport,
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      reducedMotion: 'reduce',
    });
    context.on('page', (page) => {
      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    });
    return context;
  };

  const contextError = (page) => {
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('response', (response) => {
      if (response.status() >= 400) {
        errors.push(`HTTP ${response.status()} ${response.url()}`);
      }
    });
  };

  const login = async (context) => {
    const page = await context.newPage();
    contextError(page);
    await page.goto(`${webUrl}/login`, { waitUntil: 'domcontentloaded' });
    await page.locator('#email').fill(adminEmail);
    await page.locator('#password').fill(adminPassword);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(800);
    return page;
  };

  const shot = async (page, name) => {
    await page.waitForTimeout(500);
    const file = path.join(shotDir, name);
    await page.screenshot({ path: file, type: 'png' });
    captured.push(name);
    log(`  ✓ ${name}`);
  };

  const gotoAndWait = async (page, pathname, selector) => {
    await page.goto(`${webUrl}${pathname}`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('domcontentloaded');
    if (selector) {
      try {
        await page.locator(selector).first().waitFor({ state: 'visible', timeout: 30000 });
      } catch (error) {
        const bodyText = await page
          .locator('body')
          .innerText()
          .catch(() => '');
        console.error(`[manual-shots] Timeout em ${pathname} (${page.url()}) aguardando ${selector}`);
        console.error(bodyText.slice(0, 1500));
        console.error(errors.slice(-8).join('\n'));
        throw error;
      }
    }
    await page.waitForTimeout(900);
  };

  let desktopContext;
  let mobileContext;
  try {
    // 1. Login (contexto anônimo)
    const anonContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      reducedMotion: 'reduce',
    });
    const loginPage = await anonContext.newPage();
    contextError(loginPage);
    await loginPage.goto(`${webUrl}/login`, { waitUntil: 'domcontentloaded' });
    await loginPage.locator('#email').waitFor({ state: 'visible' });
    await loginPage.waitForTimeout(700);
    await shot(loginPage, 'login.png');
    await anonContext.close();

    desktopContext = await makeContext({ width: 1440, height: 900 });
    mobileContext = await makeContext({ width: 390, height: 844 });

    const desktop = await login(desktopContext);
    await shot(desktop, 'dashboard.png');

    // Meus Eventos
    await gotoAndWait(desktop, '/meus-eventos', '[data-my-event-row]');
    await shot(desktop, 'meus-eventos.png');
    await desktop.locator('[data-nfe-submit-panel]').scrollIntoViewIfNeeded();
    await desktop.waitForTimeout(500);
    await shot(desktop, 'meus-eventos-nfe.png');

    // CRM
    await gotoAndWait(desktop, '/crm', '[data-kanban-board="true"]');
    await desktop.locator('[data-kanban-board="true"]').waitFor({ state: 'visible' });
    await shot(desktop, 'crm-pipeline.png');
    await gotoAndWait(desktop, `/crm?leadId=${ids.leads.crmFollowup}`, '[data-crm-lead-detail-dialog]');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'crm-lead-detail.png');
    await desktop.keyboard.press('Escape');

    // Agenda
    await gotoAndWait(desktop, '/agenda-de-eventos', '[data-agenda-table]');
    await desktop.locator('[data-agenda-row]').first().waitFor({ state: 'visible' });
    await shot(desktop, 'agenda-eventos.png');

    // Eventos
    await gotoAndWait(desktop, '/eventos', 'text=OPERAÇÃO DE EVENTOS');
    await desktop
      .locator('table tbody tr')
      .first()
      .waitFor({ state: 'visible', timeout: 15000 })
      .catch(() => {});
    await desktop.waitForTimeout(900);
    await shot(desktop, 'eventos.png');
    await gotoAndWait(desktop, `/eventos/${ids.events.event2}`, 'text=Janela logística');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'evento-detalhe.png');

    // Armazém
    await gotoAndWait(desktop, '/armazem', 'text=Selecione o Armazém');
    await desktop.waitForTimeout(700);
    await shot(desktop, 'armazem-selecao.png');

    const armazemUnit = `unitId=${ids.warehouseIds.warehouseId}`;
    await gotoAndWait(desktop, `/armazem?${armazemUnit}&tab=expedicao`, '[data-list-status]');
    await shot(desktop, 'armazem-expedicao.png');

    await gotoAndWait(desktop, `/armazem?${armazemUnit}&tab=expedicao&subtab=return-check`, '[data-return-event-select]');
    await desktop.locator('[data-return-event-select]').selectOption({ label: 'Festival de Verão' }).catch(async () => {
      const options = await desktop.locator('[data-return-event-select] option').allTextContents();
      const target = options.find((text) => text.includes('Festival de Verão'));
      if (target) {
        await desktop.locator('[data-return-event-select]').selectOption({ label: target });
      }
    });
    await desktop.waitForTimeout(1200);
    await shot(desktop, 'armazem-retorno.png');

    await gotoAndWait(desktop, `/armazem/expedicao/listas/${ids.listIds.event3}?${armazemUnit}`, 'text=Progresso desta lista');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'armazem-lista.png');

    await gotoAndWait(desktop, `/armazem?${armazemUnit}&tab=equipamentos`, 'text=Painel LED P2.6 Indoor');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'armazem-equipamentos.png');

    // Manutenção
    await gotoAndWait(desktop, '/manutencao', '[data-maintenance-order-row]');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'manutencao.png');
    await gotoAndWait(
      desktop,
      `/manutencao/${ids.maintenanceOrderIds.external}`,
      '[data-maintenance-total-cost]',
    );
    await desktop.waitForTimeout(900);
    await shot(desktop, 'manutencao-detalhe.png');

    // Logística
    await gotoAndWait(desktop, '/logistica', '[data-logistics-event-card]');
    await shot(desktop, 'logistica.png');
    await gotoAndWait(desktop, '/logistica?tab=equipment-kits', '[data-kit-code]');
    await shot(desktop, 'logistica-kits.png');
    await gotoAndWait(desktop, '/logistica?tab=teams', '[data-teams-kanban-board="true"]');
    await desktop.waitForTimeout(1200);
    await shot(desktop, 'logistica-equipes.png');
    await gotoAndWait(desktop, `/logistica/eventos/${ids.events.event4}`, '[data-demands-panel]');
    await desktop.waitForTimeout(1200);
    const eventCatalog = desktop.locator('[data-logistics-catalog="true"]');
    if ((await eventCatalog.count()) > 0) {
      await eventCatalog.first().scrollIntoViewIfNeeded();
      await desktop.waitForTimeout(600);
    }
    await shot(desktop, 'logistica-evento.png');

    // Coordenador
    await gotoAndWait(desktop, '/coordenador', '[data-coordinator-event-row]');
    await shot(desktop, 'coordenador.png');
    await gotoAndWait(desktop, `/coordenador/eventos/${ids.events.event4}`, '[data-coordinator-day-card]');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'coordenador-evento.png');

    // Adm/Financeiro
    await gotoAndWait(desktop, '/adm-financeiro', 'text=GESTÃO CONTRATUAL');
    await desktop
      .locator('table tbody tr')
      .first()
      .waitFor({ state: 'visible', timeout: 15000 })
      .catch(() => {});
    await desktop.waitForTimeout(1300);
    await shot(desktop, 'adm-financeiro.png');
    await gotoAndWait(desktop, `/contratos/${ids.contracts.event2.id}`, 'text=Versões do contrato');
    await desktop.waitForTimeout(1200);
    await shot(desktop, 'adm-financeiro-contrato.png');
    await gotoAndWait(desktop, '/adm-financeiro?tab=modelos', 'text=Modelos de Contrato');
    await desktop.waitForTimeout(1200);
    await shot(desktop, 'modelos-contrato.png');
    await gotoAndWait(desktop, '/adm-financeiro?tab=nfs', '[data-finance-approve]');
    await desktop.waitForTimeout(1100);
    await shot(desktop, 'adm-financeiro-nfe.png');

    // Cadastros
    await gotoAndWait(desktop, '/pessoas', 'table tbody tr');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'pessoas.png');
    await gotoAndWait(desktop, '/usuarios', 'table tbody tr');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'usuarios.png');
    await gotoAndWait(desktop, '/configuracoes?tab=warehouse', 'text=Unidades, Matriz e Filiais');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'configuracoes-unidades.png');
    await gotoAndWait(desktop, '/configuracoes', '[data-general-settings-card]');
    await desktop.waitForTimeout(900);
    await shot(desktop, 'configuracoes.png');
    await gotoAndWait(desktop, '/auditoria', 'text=RASTREABILIDADE');
    await desktop
      .locator('table tbody tr')
      .first()
      .waitFor({ state: 'visible', timeout: 15000 })
      .catch(() => {});
    await desktop.waitForTimeout(900);
    await shot(desktop, 'auditoria.png');

    // Mobile
    const mobile = await login(mobileContext);
    await gotoAndWait(mobile, '/meus-eventos', '[data-my-event-card]');
    await shot(mobile, 'meus-eventos-mobile.png');
    await gotoAndWait(mobile, `/armazem?${armazemUnit}&tab=expedicao`, '[data-list-status]');
    await shot(mobile, 'armazem-mobile.png');
    await gotoAndWait(mobile, '/manutencao', '[data-maintenance-order-card]');
    await mobile.waitForTimeout(900);
    await shot(mobile, 'manutencao-mobile.png');
    await gotoAndWait(
      mobile,
      `/manutencao/${ids.maintenanceOrderIds.external}`,
      '[data-maintenance-total-cost]',
    );
    await mobile.waitForTimeout(900);
    await shot(mobile, 'manutencao-detalhe-mobile.png');
    await gotoAndWait(mobile, `/coordenador/eventos/${ids.events.event4}`, '[data-coordinator-day-card]');
    await shot(mobile, 'coordenador-mobile.png');
  } finally {
    await browser.close().catch(() => {});
  }

  if (errors.length > 0) {
    log('Avisos de console/erros durante a captura:');
    for (const error of [...new Set(errors)].slice(0, 30)) log(`  ! ${error}`);
  }
  log(`Prints capturados: ${captured.length}`);
}

async function cleanup() {
  for (const { name, child } of children.reverse()) {
    try {
      child.kill('SIGTERM');
      log(`Serviço ${name} encerrado.`);
    } catch {
      // ignore
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 1200));
  for (const { child } of children) {
    try {
      if (!child.killed) child.kill('SIGKILL');
    } catch {
      // ignore
    }
  }
  if (pgClient) {
    await pgClient.end().catch(() => {});
  }
  try {
    const admin = new Client({
      connectionString: `postgresql://${pgUser}@${pgHost}:${pgPort}/postgres`,
    });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${tempDbName} WITH (FORCE)`);
    await admin.end();
    log('Banco temporário removido.');
  } catch (error) {
    log(`Aviso ao remover banco temporário: ${error.message}`);
  }
  fs.rmSync(uploadDir, { recursive: true, force: true });
  if (startedPg) {
    try {
      run(path.join(pgBin, 'pg_ctl.exe'), ['-D', pgDataDir, '-m', 'fast', 'stop'], {
        stdio: 'ignore',
      });
      log('PostgreSQL local encerrado.');
    } catch (error) {
      log(`Aviso ao encerrar PostgreSQL: ${error.message}`);
    }
  }
}

async function main() {
  let ids;
  try {
    await startServices();
    ids = await seedDatabase();
    // Captura IDs de listas/logs necessários para navegação
    const db = new Client({ connectionString: dbUrl });
    await db.connect();
    const listRows = (
      await db.query(
        `SELECT e.event_number, l.id FROM event_equipment_lists l JOIN events e ON e.id = l.event_id ORDER BY e.event_number, l.list_number`,
      )
    ).rows;
    await db.end();
    ids.listIds = {
      event1: listRows.find((row) => row.event_number === 1)?.id,
      event3: listRows.find((row) => row.event_number === 3)?.id,
    };
    await captureScreenshots(ids);
  } finally {
    await cleanup();
  }
}

main().catch((error) => {
  console.error('[manual-shots] Falha:', error);
  try {
    if (fs.existsSync(apiLogFile)) {
      console.error('--- API log (tail) ---');
      console.error(fs.readFileSync(apiLogFile, 'utf8').slice(-4000));
    }
    if (fs.existsSync(webLogFile)) {
      console.error('--- Web log (tail) ---');
      console.error(fs.readFileSync(webLogFile, 'utf8').slice(-2000));
    }
  } catch {
    // ignore
  }
  process.exitCode = 1;
});
