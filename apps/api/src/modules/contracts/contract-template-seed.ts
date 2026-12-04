import type { ContractPageSettingsJson } from '../../db/schema/contracts.js';

const BASE_PAGE_SETTINGS: ContractPageSettingsJson = {
  marginTopMm: 20,
  marginRightMm: 20,
  marginBottomMm: 20,
  marginLeftMm: 20,
  backgroundAssetId: null,
  backgroundOpacity: 0.35,
  backgroundFit: 'cover',
  showPageNumbers: true,
  defaultFontFamily: 'Arial',
  defaultFontSizePt: 11,
};

const HEADER_HTML = `
<p style="text-align: center;"><strong>PORTALONE</strong><br />Produção e Locação de Equipamentos para Eventos</p>
`.trim();

const FOOTER_HTML = `
<p style="text-align: center;">Contrato {{contrato.numero}} · Versão {{contrato.versao}} · {{contrato.data_emissao}}</p>
`.trim();

const SIGNATURE_BLOCK = `
<h2>ASSINATURAS</h2>
<p>E, por estarem de acordo, as partes assumem integralmente o presente contrato.</p>
<table>
  <tbody>
    <tr>
      <td style="width: 50%; border: none; padding-top: 36px;">
        <p style="text-align: center; border-top: 1px solid #64748b; padding-top: 8px;">CONTRATANTE<br />{{cliente.nome_ou_razao}}</p>
      </td>
      <td style="width: 50%; border: none; padding-top: 36px;">
        <p style="text-align: center; border-top: 1px solid #64748b; padding-top: 8px;">CONTRATADA<br />PortalONE Produções</p>
      </td>
    </tr>
  </tbody>
</table>
`.trim();

const TECHNICAL_ANNEX = `
<hr data-page-break="true" />
<h1>ANEXO I — FICHA TÉCNICA E LOCAL</h1>
<h2>Ficha técnica</h2>
<p>{{contrato.ficha_tecnica}}</p>
<h2>Local do evento</h2>
<p><strong>{{local.nome}}</strong><br />{{local.endereco_completo}}<br />{{local.cidade_uf}}</p>
<img data-contract-qr="true" data-qr-content="{{local.google_maps}}" data-qr-size="110" data-qr-align="center" data-qr-caption="Localização do evento" />
<p style="text-align: center; font-size: 9pt; color: #64748b;">Aponte a câmera para abrir a localização do evento.</p>
`.trim();

const EVENT_SUMMARY_TABLE = `
<table>
  <tbody>
    <tr><th style="width: 28%;">Evento</th><td>{{evento.nome}}</td></tr>
    <tr><th>Tipo</th><td>{{evento.tipo}}</td></tr>
    <tr><th>Data e hora</th><td>{{evento.data_hora}}</td></tr>
    <tr><th>Duração</th><td>{{evento.duracao}}</td></tr>
    <tr><th>Local</th><td>{{local.nome}} — {{local.cidade_uf}}</td></tr>
    <tr><th>Linhas contratadas</th><td>{{evento.linhas}}</td></tr>
    <tr><th>Valor total</th><td><strong>{{contrato.valor}}</strong></td></tr>
  </tbody>
</table>
`.trim();

const PJ_BODY = `
<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE PRODUÇÃO DE EVENTO</h1>
<p>Pelo presente instrumento particular, as partes abaixo qualificadas celebram o presente Contrato de Prestação de Serviços, que será regido pelas cláusulas e condições seguintes.</p>
<h2>1. DAS PARTES</h2>
<p><strong>CONTRATANTE:</strong> {{cliente.nome_ou_razao}}, nome fantasia {{cliente.nome_fantasia}}, inscrita no {{cliente.documento_label}} sob nº {{cliente.documento}}, com endereço em {{cliente.endereco_completo}}, neste ato representada por {{representante.nome}}, CPF {{representante.cpf}}, na qualidade de {{representante.vinculo}}, e-mail {{representante.email}}, telefone {{representante.telefone}}.</p>
<p><strong>CONTRATADA:</strong> PortalONE Produções e Eventos LTDA, inscrita no CNPJ sob nº 00.000.000/0001-00, com sede em endereço a ser informado, neste ato representada na forma de seu contrato social.</p>
<h2>2. DO OBJETO</h2>
<p>A CONTRATADA prestará serviços de produção, locação de equipamentos e operação técnica para o evento <strong>{{evento.nome}}</strong>, conforme condições, escopo e ficha técnica descritos neste instrumento e em seu Anexo I.</p>
${EVENT_SUMMARY_TABLE}
<h2>3. DO VALOR E FORMA DE PAGAMENTO</h2>
<p>Pela prestação dos serviços, a CONTRATANTE pagará à CONTRATADA o valor total de <strong>{{contrato.valor}}</strong> ({{contrato.valor_extenso}}), nas condições e prazos ajustados entre as partes.</p>
<h2>4. DA FICHA TÉCNICA E EQUIPAMENTOS</h2>
<p>Os equipamentos, equipes e serviços contratados estão descritos na ficha técnica abaixo, que integra este contrato para todos os fins:</p>
<p>{{contrato.ficha_tecnica}}</p>
<h2>5. DAS OBRIGAÇÕES DAS PARTES</h2>
<ul>
  <li>A CONTRATANTE deverá disponibilizar o acesso ao local, energia elétrica compatível e as condições necessárias para montagem, operação e desmontagem.</li>
  <li>A CONTRATADA deverá fornecer os equipamentos e a equipe técnica em pleno funcionamento, seguindo o escopo contratado e as normas de segurança aplicáveis.</li>
  <li>Alterações de escopo, data, local ou horário somente serão consideradas válidas mediante aprovação escrita das partes.</li>
</ul>
<h2>6. DO CANCELAMENTO E REMARCAÇÃO</h2>
<p>Em caso de cancelamento ou remarcação, serão aplicadas as condições comerciais previamente alinhadas entre as partes, incluindo eventuais custos de mobilização, diárias e fornecedores já contratados.</p>
<h2>7. DAS DISPOSIÇÕES GERAIS</h2>
<p>Este contrato representa o acordo integral entre as partes quanto ao objeto, substituindo entendimentos anteriores. A tolerância de qualquer descumprimento não constitui renúncia de direitos.</p>
<h2>8. DO FORO</h2>
<p>Fica eleito o foro da comarca do domicílio da CONTRATADA para dirimir eventuais controvérsias oriundas deste contrato.</p>
<p>{{contrato.data_emissao}}</p>
${SIGNATURE_BLOCK}
${TECHNICAL_ANNEX}
`.trim();

const PF_BODY = `
<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE PRODUÇÃO DE EVENTO</h1>
<p>Pelo presente instrumento particular, as partes abaixo qualificadas celebram o presente Contrato de Prestação de Serviços, que será regido pelas cláusulas e condições seguintes.</p>
<h2>1. DAS PARTES</h2>
<p><strong>CONTRATANTE:</strong> {{cliente.nome_ou_razao}}, {{cliente.tipo}}, inscrito(a) no {{cliente.documento_label}} sob nº {{cliente.documento}}, com endereço em {{cliente.endereco_completo}}, telefone {{cliente.telefone}} e e-mail {{cliente.email}}.</p>
<p><strong>CONTRATADA:</strong> PortalONE Produções e Eventos LTDA, inscrita no CNPJ sob nº 00.000.000/0001-00, com sede em endereço a ser informado, neste ato representada na forma de seu contrato social.</p>
<h2>2. DO OBJETO</h2>
<p>A CONTRATADA prestará serviços de produção, locação de equipamentos e operação técnica para o evento <strong>{{evento.nome}}</strong>, conforme condições, escopo e ficha técnica descritos neste instrumento e em seu Anexo I.</p>
${EVENT_SUMMARY_TABLE}
<h2>3. DO VALOR E FORMA DE PAGAMENTO</h2>
<p>Pela prestação dos serviços, a CONTRATANTE pagará à CONTRATADA o valor total de <strong>{{contrato.valor}}</strong> ({{contrato.valor_extenso}}), nas condições e prazos ajustados entre as partes.</p>
<h2>4. DA FICHA TÉCNICA E EQUIPAMENTOS</h2>
<p>Os equipamentos, equipes e serviços contratados estão descritos na ficha técnica abaixo, que integra este contrato para todos os fins:</p>
<p>{{contrato.ficha_tecnica}}</p>
<h2>5. DAS OBRIGAÇÕES DAS PARTES</h2>
<ul>
  <li>A CONTRATANTE deverá disponibilizar o acesso ao local, energia elétrica compatível e as condições necessárias para montagem, operação e desmontagem.</li>
  <li>A CONTRATADA deverá fornecer os equipamentos e a equipe técnica em pleno funcionamento, seguindo o escopo contratado e as normas de segurança aplicáveis.</li>
  <li>Alterações de escopo, data, local ou horário somente serão consideradas válidas mediante aprovação escrita das partes.</li>
</ul>
<h2>6. DO CANCELAMENTO E REMARCAÇÃO</h2>
<p>Em caso de cancelamento ou remarcação, serão aplicadas as condições comerciais previamente alinhadas entre as partes, incluindo eventuais custos de mobilização, diárias e fornecedores já contratados.</p>
<h2>7. DAS DISPOSIÇÕES GERAIS</h2>
<p>Este contrato representa o acordo integral entre as partes quanto ao objeto, substituindo entendimentos anteriores. A tolerância de qualquer descumprimento não constitui renúncia de direitos.</p>
<h2>8. DO FORO</h2>
<p>Fica eleito o foro da comarca do domicílio da CONTRATADA para dirimir eventuais controvérsias oriundas deste contrato.</p>
<p>{{contrato.data_emissao}}</p>
${SIGNATURE_BLOCK}
${TECHNICAL_ANNEX}
`.trim();

export const CONTRACT_TEMPLATE_SEED = [
  {
    name: 'Contrato Padrão — Pessoa Jurídica',
    slug: 'contrato-padrao-pessoa-juridica',
    description:
      'Modelo público completo para contratação de eventos por pessoa jurídica, com representante legal, ficha técnica e bloco de assinaturas.',
    visibility: 'PUBLIC',
    partyType: 'PJ',
    isDefault: true,
    bodyHtml: PJ_BODY,
    headerHtml: HEADER_HTML,
    footerHtml: FOOTER_HTML,
    pageSettings: BASE_PAGE_SETTINGS,
  },
  {
    name: 'Contrato Padrão — Pessoa Física',
    slug: 'contrato-padrao-pessoa-fisica',
    description:
      'Modelo público completo para contratação de eventos por pessoa física, com ficha técnica, condições comerciais e bloco de assinaturas.',
    visibility: 'PUBLIC',
    partyType: 'PF',
    isDefault: true,
    bodyHtml: PF_BODY,
    headerHtml: HEADER_HTML,
    footerHtml: FOOTER_HTML,
    pageSettings: BASE_PAGE_SETTINGS,
  },
] as const;
