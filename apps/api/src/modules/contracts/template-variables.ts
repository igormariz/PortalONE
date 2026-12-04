import type { ContractVariable } from '@portalone/shared';

export const CONTRACT_TEMPLATE_VARIABLES: ContractVariable[] = [
  {
    key: 'contrato.numero',
    label: 'Número do contrato',
    description: 'Número sequencial do contrato no PortalONE.',
    example: 'CTR-2026-0001',
    group: 'Contrato',
  },
  {
    key: 'contrato.versao',
    label: 'Versão do contrato',
    description: 'Versão atual do documento.',
    example: '1',
    group: 'Contrato',
  },
  {
    key: 'contrato.data_emissao',
    label: 'Data de emissão',
    description: 'Data de emissão por extenso.',
    example: '20 de janeiro de 2027',
    group: 'Contrato',
  },
  {
    key: 'contrato.valor',
    label: 'Valor do contrato',
    description: 'Valor total formatado em reais.',
    example: 'R$ 2.500,00',
    group: 'Contrato',
  },
  {
    key: 'contrato.valor_extenso',
    label: 'Valor por extenso',
    description: 'Valor total escrito por extenso em português.',
    example: 'dois mil e quinhentos reais',
    group: 'Contrato',
  },
  {
    key: 'contrato.ficha_tecnica',
    label: 'Ficha técnica',
    description: 'Resumo técnico dos equipamentos e serviços do evento.',
    example:
      'Painel de LED 3x2m, iluminação cênica, sonorização profissional e equipe técnica.',
    group: 'Contrato',
  },
  {
    key: 'cliente.tipo',
    label: 'Tipo do cliente',
    description: 'Pessoa Física ou Pessoa Jurídica.',
    example: 'Pessoa Jurídica',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.nome_ou_razao',
    label: 'Nome ou razão social',
    description: 'Nome completo da PF ou razão social da PJ.',
    example: 'Duplo Eventos LTDA',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.nome_fantasia',
    label: 'Nome fantasia',
    description: 'Nome fantasia da empresa, quando houver.',
    example: 'Duplo Eventos',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.documento_label',
    label: 'Rótulo do documento',
    description: 'Texto "CPF" ou "CNPJ" conforme o contratante.',
    example: 'CNPJ',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.documento',
    label: 'Documento',
    description: 'CPF ou CNPJ formatado do contratante.',
    example: '11.222.333/0001-81',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.endereco_completo',
    label: 'Endereço completo',
    description: 'Logradouro, número, complemento, bairro, cidade e UF.',
    example: 'Rua das Luzes, 100, Centro, São Paulo/SP',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.telefone',
    label: 'Telefone',
    description: 'Primeiro telefone cadastrado do cliente.',
    example: '(11) 99999-1111',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.email',
    label: 'E-mail',
    description: 'E-mail de contato do cliente.',
    example: 'cliente@duploeventos.com.br',
    group: 'Cliente / Contratante',
  },
  {
    key: 'cliente.qualificacao_completa',
    label: 'Qualificação completa',
    description: 'Qualificação jurídica completa do contratante.',
    example:
      'Duplo Eventos LTDA, inscrita no CNPJ sob nº 11.222.333/0001-81, com sede em Rua das Luzes, 100, Centro, São Paulo/SP',
    group: 'Cliente / Contratante',
  },
  {
    key: 'representante.nome',
    label: 'Nome do representante legal',
    description: 'Representante legal da pessoa jurídica.',
    example: 'Carlos Andrade',
    group: 'Representante Legal (PJ)',
  },
  {
    key: 'representante.cpf',
    label: 'CPF do representante',
    description: 'CPF do representante legal.',
    example: '529.982.247-25',
    group: 'Representante Legal (PJ)',
  },
  {
    key: 'representante.email',
    label: 'E-mail do representante',
    description: 'E-mail do representante legal.',
    example: 'carlos@duploeventos.com.br',
    group: 'Representante Legal (PJ)',
  },
  {
    key: 'representante.telefone',
    label: 'Telefone do representante',
    description: 'Telefone do representante legal.',
    example: '(11) 98888-2222',
    group: 'Representante Legal (PJ)',
  },
  {
    key: 'representante.vinculo',
    label: 'Vínculo do representante',
    description: 'Cargo ou vínculo do representante (sócio, diretor etc.).',
    example: 'Sócio-administrador',
    group: 'Representante Legal (PJ)',
  },
  {
    key: 'evento.nome',
    label: 'Nome do evento',
    description: 'Nome comercial do evento contratado.',
    example: 'Convenção Anual 2027',
    group: 'Evento e Local',
  },
  {
    key: 'evento.data',
    label: 'Data do evento',
    description: 'Data do evento por extenso.',
    example: '20 de janeiro de 2027',
    group: 'Evento e Local',
  },
  {
    key: 'evento.hora',
    label: 'Hora do evento',
    description: 'Horário previsto de início.',
    example: '20:00',
    group: 'Evento e Local',
  },
  {
    key: 'evento.data_hora',
    label: 'Data e hora do evento',
    description: 'Data e hora previstas do evento.',
    example: '20/01/2027 às 20:00',
    group: 'Evento e Local',
  },
  {
    key: 'evento.duracao',
    label: 'Duração do evento',
    description: 'Duração prevista em horas e minutos.',
    example: '4 horas',
    group: 'Evento e Local',
  },
  {
    key: 'evento.linhas',
    label: 'Linhas do evento',
    description: 'Linhas técnicas selecionadas para o evento.',
    example: 'Painel de LED, Iluminação, Sonorização',
    group: 'Evento e Local',
  },
  {
    key: 'evento.tipo',
    label: 'Tipo do evento',
    description: 'Categoria comercial do evento.',
    example: 'Corporativo',
    group: 'Evento e Local',
  },
  {
    key: 'local.nome',
    label: 'Nome do local',
    description: 'Nome do espaço onde o evento ocorrerá.',
    example: 'Centro de Convenções Aurora',
    group: 'Evento e Local',
  },
  {
    key: 'local.endereco_completo',
    label: 'Endereço do local',
    description: 'Endereço completo do espaço do evento.',
    example: 'Av. das Nações, 500, Bairro Novo, São Paulo/SP',
    group: 'Evento e Local',
  },
  {
    key: 'local.cidade_uf',
    label: 'Cidade/UF do local',
    description: 'Cidade e unidade federativa do local.',
    example: 'São Paulo/SP',
    group: 'Evento e Local',
  },
  {
    key: 'local.google_maps',
    label: 'Link do Google Maps',
    description: 'URL de localização do espaço, quando cadastrada.',
    example: 'https://maps.google.com/?q=Centro+de+Convencoes+Aurora',
    group: 'Evento e Local',
  },
  {
    key: 'assessoria.nome',
    label: 'Nome da assessoria',
    description: 'Assessoria responsável pelo lead, quando houver.',
    example: 'Assessoria Prisma',
    group: 'Evento e Local',
  },
  {
    key: 'produtor.nome',
    label: 'Nome do produtor',
    description: 'Produtor responsável pelo evento.',
    example: 'Admin Layout',
    group: 'Evento e Local',
  },
];

export const CONTRACT_VARIABLE_SAMPLES: Record<string, string> = Object.fromEntries(
  CONTRACT_TEMPLATE_VARIABLES.map((variable) => [variable.key, variable.example]),
);

const UNITS = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
];

function underOneThousand(value: number): string {
  if (value === 0) return '';
  if (value === 100) return 'cem';
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;
  const parts: string[] = [];

  if (hundreds > 0) parts.push(HUNDREDS[hundreds] ?? '');
  if (remainder > 0) {
    if (remainder < 20) {
      parts.push(UNITS[remainder] ?? '');
    } else {
      const tens = Math.floor(remainder / 10);
      const units = remainder % 10;
      parts.push(
        units > 0 ? `${TENS[tens]} e ${UNITS[units]}` : (TENS[tens] ?? ''),
      );
    }
  }

  return parts.filter(Boolean).join(' e ');
}

export function integerToPortuguese(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return 'zero';

  const groups: Array<{ divisor: number; singular: string; plural: string }> = [
    { divisor: 1_000_000_000, singular: 'bilhão', plural: 'bilhões' },
    { divisor: 1_000_000, singular: 'milhão', plural: 'milhões' },
    { divisor: 1_000, singular: 'mil', plural: 'mil' },
  ];

  let remaining = Math.trunc(Math.abs(value));
  const parts: string[] = [];

  for (const group of groups) {
    const amount = Math.floor(remaining / group.divisor);
    if (amount > 0) {
      if (group.divisor === 1_000) {
        parts.push(amount === 1 ? 'mil' : `${underOneThousand(amount)} mil`);
      } else {
        parts.push(
          `${underOneThousand(amount)} ${amount === 1 ? group.singular : group.plural}`,
        );
      }
      remaining %= group.divisor;
    }
  }

  if (remaining > 0) {
    parts.push(underOneThousand(remaining));
  }

  const result = parts.filter(Boolean).join(' e ');
  return value < 0 ? `menos ${result}` : result;
}

export function centsToPortugueseBRL(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return '';

  const negative = cents < 0;
  const absolute = Math.abs(Math.trunc(cents));
  const reais = Math.floor(absolute / 100);
  const centavos = absolute % 100;
  const parts: string[] = [];

  if (reais > 0) {
    parts.push(`${integerToPortuguese(reais)} ${reais === 1 ? 'real' : 'reais'}`);
  }

  if (centavos > 0) {
    parts.push(
      `${integerToPortuguese(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`,
    );
  }

  if (parts.length === 0) {
    parts.push('zero real');
  }

  const result = parts.join(' e ');
  return negative ? `menos ${result}` : result;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveContractVariables(
  html: string,
  values: Record<string, string | null | undefined>,
): string {
  return html.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (match, key: string) => {
    const value = values[key];
    if (value === null || value === undefined) {
      return match;
    }

    return escapeHtml(value).replace(/\r?\n/g, '<br />');
  });
}
