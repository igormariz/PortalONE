import type { ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CircleHelp,
  Lightbulb,
  ListChecks,
  MousePointerClick,
  Sparkles,
  Tags,
} from 'lucide-react';
import {
  getSectionAnchorId,
} from '@/data/university-manual';
import type {
  ManualAction,
  ManualField,
  ManualModule,
  ManualSection,
  ManualStatus,
  ManualTone,
} from '@/data/university-manual/types';
import { ManualImageFigure } from '@/components/university/manual-image';
import { cn } from '@/lib/utils';

const CALLOUT_TONE_CLASSES: Record<ManualTone, string> = {
  amber: 'border-amber-300/80 bg-amber-50/80 text-amber-950',
  emerald: 'border-emerald-300/80 bg-emerald-50/80 text-emerald-950',
  sky: 'border-sky-300/80 bg-sky-50/80 text-sky-950',
  violet: 'border-violet-300/80 bg-violet-50/80 text-violet-950',
  rose: 'border-rose-300/80 bg-rose-50/80 text-rose-950',
  zinc: 'border-zinc-300/80 bg-zinc-100/80 text-zinc-900',
  purple: 'border-purple-300/80 bg-purple-50/80 text-purple-950',
};

const STATUS_DOT_CLASSES: Record<ManualTone, string> = {
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  rose: 'bg-rose-500',
  zinc: 'bg-zinc-500',
  purple: 'bg-purple-500',
};

function TableHeading({
  icon,
  title,
  count,
}: {
  icon: ReactNode;
  title: string;
  count: number;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
        {icon}
      </span>
      <h3 className="min-w-0 text-sm font-bold tracking-tight text-zinc-900 sm:text-base">
        {title}
      </h3>
      <span className="sv-stencil shrink-0 rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
        {count}
      </span>
    </div>
  );
}

function FieldsBlock({ fields }: { fields: ManualField[] }) {
  return (
    <div
      data-manual-fields-list="true"
      className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xs"
    >
      <div className="border-b border-zinc-200/80 bg-[#faf9f6] px-3.5 py-3 sm:px-4">
        <TableHeading
          icon={<ListChecks className="size-3.5" />}
          title="Campos e regras de preenchimento"
          count={fields.length}
        />
      </div>
      <div className="space-y-2.5 p-3.5 md:hidden">
        {fields.map((field) => (
          <article
            key={field.name}
            data-manual-field={field.name}
            className="min-w-0 rounded-xl border border-zinc-200 bg-[#faf9f6]/70 p-3"
          >
            <p className="text-xs font-bold text-zinc-900">{field.name}</p>
            <dl className="mt-2 space-y-1.5 text-[11px] leading-4">
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                <dt className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Tipo / Formato
                </dt>
                <dd className="min-w-0 break-words text-zinc-700">{field.type}</dd>
              </div>
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                <dt className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Obrigatório?
                </dt>
                <dd className="min-w-0 break-words text-zinc-700">{field.required}</dd>
              </div>
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                <dt className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Regras
                </dt>
                <dd className="min-w-0 break-words text-zinc-700">{field.rules}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      <div className="hidden min-w-0 md:block">
        <table className="w-full table-fixed border-collapse text-left text-xs">
          <thead className="bg-[#faf9f6] text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            <tr>
              <th scope="col" className="w-[24%] border-b border-zinc-200 px-4 py-2.5">
                Nome exato do campo
              </th>
              <th scope="col" className="w-[17%] border-b border-zinc-200 px-3 py-2.5">
                Tipo / Formato
              </th>
              <th scope="col" className="w-[16%] border-b border-zinc-200 px-3 py-2.5">
                Obrigatório?
              </th>
              <th scope="col" className="w-[43%] border-b border-zinc-200 px-4 py-2.5">
                Regras de preenchimento, limites e efeito
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {fields.map((field) => (
              <tr key={field.name} data-manual-field={field.name} className="align-top">
                <td className="px-4 py-3 font-semibold break-words text-zinc-900">
                  {field.name}
                </td>
                <td className="px-3 py-3 break-words text-zinc-600">{field.type}</td>
                <td className="px-3 py-3 break-words text-zinc-600">{field.required}</td>
                <td className="px-4 py-3 break-words text-zinc-700">{field.rules}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ActionsBlock({ actions }: { actions: ManualAction[] }) {
  return (
    <div
      data-manual-actions-list="true"
      className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xs"
    >
      <div className="border-b border-zinc-200/80 bg-[#faf9f6] px-3.5 py-3 sm:px-4">
        <TableHeading
          icon={<MousePointerClick className="size-3.5" />}
          title="Botões e ações possíveis"
          count={actions.length}
        />
      </div>
      <div className="space-y-2.5 p-3.5 md:hidden">
        {actions.map((action) => (
          <article
            key={`${action.label}-${action.location}`}
            data-manual-action={action.label}
            className="min-w-0 rounded-xl border border-zinc-200 bg-[#faf9f6]/70 p-3"
          >
            <p className="text-xs font-bold text-zinc-900">{action.label}</p>
            <dl className="mt-2 space-y-1.5 text-[11px] leading-4">
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                <dt className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Localização
                </dt>
                <dd className="min-w-0 break-words text-zinc-700">{action.location}</dd>
              </div>
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                <dt className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Ao clicar
                </dt>
                <dd className="min-w-0 break-words text-zinc-700">{action.behavior}</dd>
              </div>
              {action.conditions ? (
                <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                  <dt className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Travas / SSE
                  </dt>
                  <dd className="min-w-0 break-words text-zinc-700">{action.conditions}</dd>
                </div>
              ) : null}
            </dl>
          </article>
        ))}
      </div>
      <div className="hidden min-w-0 md:block">
        <table className="w-full table-fixed border-collapse text-left text-xs">
          <thead className="bg-[#faf9f6] text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            <tr>
              <th scope="col" className="w-[21%] border-b border-zinc-200 px-4 py-2.5">
                Botão / Ação
              </th>
              <th scope="col" className="w-[18%] border-b border-zinc-200 px-3 py-2.5">
                Localização
              </th>
              <th scope="col" className="w-[31%] border-b border-zinc-200 px-3 py-2.5">
                O que acontece ao clicar
              </th>
              <th scope="col" className="w-[30%] border-b border-zinc-200 px-4 py-2.5">
                Condições, travas e reflexos
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {actions.map((action) => (
              <tr
                key={`${action.label}-${action.location}`}
                data-manual-action={action.label}
                className="align-top"
              >
                <td className="px-4 py-3 font-semibold break-words text-zinc-900">
                  {action.label}
                </td>
                <td className="px-3 py-3 break-words text-zinc-600">{action.location}</td>
                <td className="px-3 py-3 break-words text-zinc-700">{action.behavior}</td>
                <td className="px-4 py-3 break-words text-zinc-600">
                  {action.conditions ?? 'Sem trava adicional.'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusesBlock({ statuses }: { statuses: ManualStatus[] }) {
  return (
    <div
      data-manual-statuses-list="true"
      className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xs"
    >
      <div className="border-b border-zinc-200/80 bg-[#faf9f6] px-3.5 py-3 sm:px-4">
        <TableHeading
          icon={<Tags className="size-3.5" />}
          title="Status, badges, cores e alertas"
          count={statuses.length}
        />
      </div>
      <div className="grid min-w-0 gap-2.5 p-3.5 sm:grid-cols-2 sm:p-4">
        {statuses.map((status) => (
          <article
            key={`${status.label}-${status.kind}`}
            data-manual-status={status.label}
            className="min-w-0 rounded-xl border border-zinc-200 bg-[#faf9f6]/70 p-3"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  STATUS_DOT_CLASSES[status.tone ?? 'amber'],
                )}
              />
              <p className="min-w-0 text-xs font-bold break-words text-zinc-900">
                {status.label}
              </p>
              <span className="rounded-full border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-500 uppercase">
                {status.kind}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-4 break-words text-zinc-700">
              {status.meaning}
            </p>
            {status.when ? (
              <p className="mt-1 text-[11px] leading-4 break-words text-zinc-500">
                Quando entra/sai: {status.when}
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}

export function ManualSectionView({
  module,
  section,
}: {
  module: ManualModule;
  section: ManualSection;
}) {
  const anchorId = getSectionAnchorId(module.slug, section.id);
  return (
    <section
      id={anchorId}
      data-manual-section={section.id}
      className="min-w-0 scroll-mt-24 space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-xs target:border-amber-300 sm:p-5 lg:p-6"
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-5 w-1 shrink-0 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.55)]" />
          <h2 className="min-w-0 break-words text-base font-bold tracking-tight text-zinc-900 sm:text-lg">
            {section.title}
          </h2>
        </div>
        {section.lead ? (
          <p className="text-xs leading-5 text-zinc-600 sm:text-sm">{section.lead}</p>
        ) : null}
      </div>

      {section.callout ? (
        <div
          className={cn(
            'flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs leading-5',
            CALLOUT_TONE_CLASSES[section.callout.tone ?? 'amber'],
          )}
        >
          <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-bold">{section.callout.title}</p>
            <p className="mt-0.5 break-words">{section.callout.body}</p>
          </div>
        </div>
      ) : null}

      {section.paragraphs && section.paragraphs.length > 0 ? (
        <div className="space-y-2.5 text-xs leading-5 text-zinc-700 sm:text-sm sm:leading-6">
          {section.paragraphs.map((paragraph, index) => (
            <p key={`${section.id}-p-${index}`} className="break-words">
              {paragraph}
            </p>
          ))}
        </div>
      ) : null}

      {section.bullets && section.bullets.length > 0 ? (
        <ul className="space-y-1.5">
          {section.bullets.map((bullet, index) => (
            <li
              key={`${section.id}-b-${index}`}
              className="flex items-start gap-2 text-xs leading-5 break-words text-zinc-700 sm:text-sm"
            >
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
              <span className="min-w-0">{bullet}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {section.flow && section.flow.length > 0 ? (
        <div data-manual-flow="true" className="min-w-0">
          <ol className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {section.flow.map((step, index) => (
              <li
                key={`${section.id}-flow-${index}`}
                data-manual-flow-step={step.label}
                className={cn(
                  'relative flex min-w-0 flex-col gap-1 rounded-2xl border p-3 shadow-2xs',
                  CALLOUT_TONE_CLASSES[step.tone ?? 'amber'],
                )}
              >
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold tracking-wider uppercase opacity-70">
                    Etapa {String(index + 1).padStart(2, '0')}
                  </span>
                  {step.group ? (
                    <span className="rounded-full border border-current/20 bg-white/60 px-1.5 py-0.5 text-[9px] font-semibold uppercase">
                      {step.group}
                    </span>
                  ) : null}
                </div>
                <p className="min-w-0 text-xs font-bold break-words">{step.label}</p>
                {step.detail ? (
                  <p className="min-w-0 text-[11px] leading-4 break-words opacity-85">
                    {step.detail}
                  </p>
                ) : null}
                {index < (section.flow?.length ?? 0) - 1 ? (
                  <ArrowRight
                    className="absolute -right-2.5 top-1/2 z-10 hidden size-4 -translate-y-1/2 text-amber-600 lg:block"
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {section.images && section.images.length > 0 ? (
        <div
          data-manual-images="true"
          className={cn(
            'grid min-w-0 gap-4',
            section.images.length > 1 ? 'lg:grid-cols-2' : 'grid-cols-1',
          )}
        >
          {section.images.map((image) => (
            <ManualImageFigure key={image.id} image={image} />
          ))}
        </div>
      ) : null}

      {section.steps && section.steps.length > 0 ? (
        <div className="min-w-0 space-y-2.5">
          <TableHeading
            icon={<ListChecks className="size-3.5" />}
            title="Passo a passo operacional"
            count={section.steps.length}
          />
          <ol className="space-y-2">
            {section.steps.map((step, index) => (
              <li
                key={`${section.id}-step-${index}`}
                className="flex min-w-0 items-start gap-3 rounded-2xl border border-zinc-200 bg-[#faf9f6]/70 p-3"
              >
                <span className="sv-stencil flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-amber-400">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold break-words text-zinc-900">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 break-words text-zinc-600">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {section.fields && section.fields.length > 0 ? (
        <FieldsBlock fields={section.fields} />
      ) : null}

      {section.actions && section.actions.length > 0 ? (
        <ActionsBlock actions={section.actions} />
      ) : null}

      {section.statuses && section.statuses.length > 0 ? (
        <StatusesBlock statuses={section.statuses} />
      ) : null}

      {section.tips && section.tips.length > 0 ? (
        <div className="min-w-0 space-y-2">
          <TableHeading
            icon={<Lightbulb className="size-3.5" />}
            title="Dicas práticas"
            count={section.tips.length}
          />
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {section.tips.map((tip) => (
              <div
                key={tip.title}
                className="min-w-0 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/80 via-white to-white p-3.5"
              >
                <p className="flex items-start gap-2 text-xs font-bold break-words text-amber-950">
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  {tip.title}
                </p>
                <p className="mt-1.5 text-xs leading-5 break-words text-zinc-700">
                  {tip.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {section.commonErrors && section.commonErrors.length > 0 ? (
        <div className="min-w-0 space-y-2">
          <TableHeading
            icon={<CircleHelp className="size-3.5" />}
            title="Erros comuns e como resolver"
            count={section.commonErrors.length}
          />
          <div className="space-y-2">
            {section.commonErrors.map((item) => (
              <div
                key={item.question}
                className="min-w-0 rounded-2xl border border-rose-200/80 bg-rose-50/45 p-3.5"
              >
                <p className="flex items-start gap-2 text-xs font-bold break-words text-rose-950">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" />
                  {item.question}
                </p>
                <p className="mt-1.5 pl-5 text-xs leading-5 break-words text-zinc-700">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
