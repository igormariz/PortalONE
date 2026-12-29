export type ManualTone = 'amber' | 'emerald' | 'sky' | 'violet' | 'rose' | 'zinc' | 'purple';

export type ManualImage = {
  id: string;
  /** Nome do arquivo em apps/web/public/universidade-one/manual/ */
  file: string;
  alt: string;
  caption: string;
  viewport?: 'computador' | 'celular' | 'janela';
};

export type ManualField = {
  name: string;
  type: string;
  required: string;
  rules: string;
};

export type ManualAction = {
  label: string;
  location: string;
  behavior: string;
  conditions?: string;
};

export type ManualStatus = {
  label: string;
  kind: string;
  meaning: string;
  when?: string;
  tone?: ManualTone;
};

export type ManualStep = {
  title: string;
  description: string;
};

export type ManualFlowStep = {
  label: string;
  detail?: string;
  tone?: ManualTone;
  group?: string;
};

export type ManualTip = {
  title: string;
  body: string;
};

export type ManualCommonError = {
  question: string;
  answer: string;
};

export type ManualCallout = {
  title: string;
  body: string;
  tone?: ManualTone;
};

export type ManualSection = {
  /** Âncora curta e única dentro do módulo (usada em #secao-slug-id) */
  id: string;
  title: string;
  lead?: string;
  paragraphs?: string[];
  bullets?: string[];
  callout?: ManualCallout;
  flow?: ManualFlowStep[];
  images?: ManualImage[];
  steps?: ManualStep[];
  fields?: ManualField[];
  actions?: ManualAction[];
  statuses?: ManualStatus[];
  tips?: ManualTip[];
  commonErrors?: ManualCommonError[];
};

export type ManualModule = {
  slug: string;
  order: number;
  group: string;
  title: string;
  shortTitle?: string;
  description: string;
  icon: string;
  accent?: ManualTone;
  estimatedMinutes: number;
  lastUpdated: string;
  whereToFind?: string[];
  whoCanAccess?: string[];
  audiences?: string[];
  overviewKeywords?: string[];
  sections: ManualSection[];
};

export type ManualSearchResultKind =
  | 'modulo'
  | 'secao'
  | 'campo'
  | 'botao'
  | 'status'
  | 'passo'
  | 'dica'
  | 'imagem';

export type ManualSearchResult = {
  id: string;
  moduleSlug: string;
  moduleTitle: string;
  chapterNumber: number;
  sectionId: string;
  sectionTitle: string;
  anchorId: string;
  kind: ManualSearchResultKind;
  kindLabel: string;
  title: string;
  snippet: string;
  href: string;
};

export type ManualStats = {
  moduleCount: number;
  sectionCount: number;
  fieldCount: number;
  actionCount: number;
  statusCount: number;
  imageCount: number;
  flowStepCount: number;
  lastUpdated: string;
};
