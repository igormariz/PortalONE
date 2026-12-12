import { useEffect, useState } from 'react';
import type {
  ContractPageSettings,
  ContractPartyType,
  ContractTemplate,
  ContractTemplateMetaResponse,
  ContractVisibility,
} from '@portalone/shared';
import {
  ArrowLeft,
  Eye,
  Loader2,
  LockKeyhole,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { useFormValidation } from '@/hooks/use-form-validation';
import { PageHeader } from '@/components/page-header';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import {
  ContractDocumentEditor,
  type ContractDocumentValue,
} from '@/components/contracts/document-editor/contract-document-editor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage, formatDateTime } from '@/lib/format';
import { htmlHasContent } from '@/lib/form-validation';
import {
  createContractTemplate,
  deleteContractTemplate,
  fetchContractTemplatePreviewBlob,
  getContractTemplate,
  getContractTemplateMeta,
  updateContractTemplate,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const DEFAULT_PAGE_SETTINGS: ContractPageSettings = {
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

const EMPTY_DOCUMENT: ContractDocumentValue = {
  bodyHtml: '<p></p>',
  headerHtml: '',
  footerHtml: '',
  pageSettings: DEFAULT_PAGE_SETTINGS,
};

export function ContractTemplateEditorPage() {
  const params = useParams<{ id: string }>();
  const templateId = params.id;
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canManage =
    hasPermission('contracts:manage') || hasPermission('settings:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const validation = useFormValidation();

  const [meta, setMeta] = useState<ContractTemplateMetaResponse | null>(null);
  const [template, setTemplate] = useState<ContractTemplate | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<ContractVisibility>('PUBLIC');
  const [partyType, setPartyType] = useState<ContractPartyType>('PJ');
  const [isActive, setIsActive] = useState(true);
  const [eventLineIds, setEventLineIds] = useState<string[]>([]);
  const [eventTypeIds, setEventTypeIds] = useState<string[]>([]);
  const [document, setDocument] = useState<ContractDocumentValue>(EMPTY_DOCUMENT);
  const [editorKey, setEditorKey] = useState(0);
  const [loading, setLoading] = useState(Boolean(templateId));
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const readOnly = Boolean(template && !template.canEdit);

  useEffect(() => {
    void getContractTemplateMeta()
      .then(setMeta)
      .catch((caughtError) => setError(getErrorMessage(caughtError)));
  }, []);

  useEffect(() => {
    if (!templateId) {
      setLoading(false);
      setTemplate(null);
      setName('');
      setDescription('');
      setVisibility('PUBLIC');
      setPartyType('PJ');
      setIsActive(true);
      setEventLineIds([]);
      setEventTypeIds([]);
      setDocument(EMPTY_DOCUMENT);
      setEditorKey((current) => current + 1);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    void getContractTemplate(templateId)
      .then((loaded) => {
        if (!active) return;
        setTemplate(loaded);
        setName(loaded.name);
        setDescription(loaded.description ?? '');
        setVisibility(loaded.visibility);
        setPartyType(loaded.partyType);
        setIsActive(loaded.isActive);
        setEventLineIds(loaded.eventLines.map((line) => line.id));
        setEventTypeIds(loaded.eventTypes.map((type) => type.id));
        setDocument({
          bodyHtml: loaded.bodyHtml,
          headerHtml: loaded.headerHtml,
          footerHtml: loaded.footerHtml,
          pageSettings: loaded.pageSettings,
        });
        setEditorKey((current) => current + 1);
      })
      .catch((caughtError) => {
        if (active) setError(getErrorMessage(caughtError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [templateId]);

  function toggleId(ids: string[], id: string): string[] {
    return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
  }

  async function handleSave() {
    if (!canManage || readOnly) return;

    const marginEntries = [
      ['marginTopMm', 'Margem superior', document.pageSettings.marginTopMm],
      ['marginRightMm', 'Margem direita', document.pageSettings.marginRightMm],
      ['marginBottomMm', 'Margem inferior', document.pageSettings.marginBottomMm],
      ['marginLeftMm', 'Margem esquerda', document.pageSettings.marginLeftMm],
    ] as const;
    const issues = [
      ...(name.trim().length < 2
        ? [
            {
              fieldId: 'template-name',
              message: 'Preencha o campo obrigatório: Nome do modelo.',
            },
          ]
        : []),
      ...(!htmlHasContent(document.bodyHtml)
        ? [
            {
              message: 'O corpo do contrato é obrigatório.',
            },
          ]
        : []),
      ...marginEntries
        .filter(([, , value]) => value < 5 || value > 50)
        .map(([, label, value]) => ({
          fieldId: 'template-name',
          message: `${label} deve estar entre 5 e 50 mm (valor atual: ${value} mm).`,
        })),
    ];

    if (validation.showIssues(issues, { title: 'Revise o modelo de contrato' })) {
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        visibility,
        partyType,
        isDefault: template?.isDefault ?? false,
        isActive,
        bodyHtml: document.bodyHtml,
        headerHtml: document.headerHtml,
        footerHtml: document.footerHtml,
        pageSettings: document.pageSettings,
        eventLineIds,
        eventTypeIds,
      };

      if (templateId) {
        const updated = await updateContractTemplate(templateId, payload);
        setTemplate(updated);
        setNotice('Modelo atualizado com sucesso.');
      } else {
        const created = await createContractTemplate(payload);
        setNotice('Modelo criado com sucesso.');
        navigate(`/modelos-contrato/${created.id}`, { replace: true });
      }
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        fieldLabels: {
          name: 'Nome do modelo',
          partyType: 'Tipo de parte',
          bodyHtml: 'Corpo do contrato',
          pageSettings: 'Configurações da página',
        },
      });
      setError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  async function handlePreview() {
    if (!templateId) {
      setError('Salve o modelo antes de testar o PDF A4.');
      return;
    }

    setPreviewing(true);
    setError(null);
    const popup = window.open('', '_blank');

    try {
      const blob = await fetchContractTemplatePreviewBlob(templateId);
      const url = URL.createObjectURL(blob);

      if (popup) popup.location.href = url;
      else window.open(url, '_blank', 'noopener,noreferrer');

      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caughtError) {
      popup?.close();
      setError(getErrorMessage(caughtError));
    } finally {
      setPreviewing(false);
    }
  }

  if (loading || !meta) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Carregando editor de contrato...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="EDITOR DE MODELO"
        title={template ? template.name : 'Novo modelo de contrato'}
        description={
          template
            ? `Criado por ${template.owner?.name ?? 'Sistema'} em ${formatDateTime(template.createdAt)} · Última alteração ${formatDateTime(template.updatedAt)}`
            : 'Defina os dados do modelo e edite o documento como no Microsoft Word.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/adm-financeiro?tab=modelos')}
            >
              <ArrowLeft className="size-4" />
              Voltar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handlePreview()}
              disabled={previewing || !templateId}
            >
              {previewing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Eye className="size-4" />
              )}
              Testar PDF A4
            </Button>
            {canDeleteRecords && template?.canDelete ? (
              <Button
                type="button"
                variant="outline"
                data-delete-record-button="true"
                onClick={() => setConfirmDeleteOpen(true)}
                className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                <Trash2 className="size-4" />
                Excluir modelo
              </Button>
            ) : null}
            {canManage && !readOnly ? (
              <Button type="button" onClick={() => void handleSave()} disabled={saving}>
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {saving ? 'Salvando...' : 'Salvar modelo'}
              </Button>
            ) : null}
          </div>
        }
      />

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {template?.isOtherUsersPrivate ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <span>
            Modelo privado de <strong>{template.owner?.name ?? 'outro usuário'}</strong>.
            Você está editando como administrador.
          </span>
        </div>
      ) : null}

      {readOnly ? (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          <LockKeyhole className="mt-0.5 size-4 shrink-0" />
          Você pode visualizar e testar este modelo, mas apenas o proprietário ou um
          administrador pode editá-lo.
        </div>
      ) : null}

      <Card className="space-y-4 rounded-3xl p-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-2 xl:col-span-2">
            <Label htmlFor="template-name">Nome do modelo *</Label>
            <Input
              id="template-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={readOnly}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="template-visibility">Visibilidade</Label>
            <Select
              id="template-visibility"
              value={visibility}
              onChange={(event) =>
                setVisibility(event.target.value as ContractVisibility)
              }
              disabled={readOnly}
            >
              <option value="PUBLIC">Público</option>
              <option value="PRIVATE">Privado</option>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="template-party">Tipo de parte</Label>
            <Select
              id="template-party"
              value={partyType}
              onChange={(event) =>
                setPartyType(event.target.value as ContractPartyType)
              }
              disabled={readOnly}
            >
              <option value="PF">Pessoa Física (PF)</option>
              <option value="PJ">Pessoa Jurídica (PJ)</option>
            </Select>
          </div>

          <div className="space-y-2 md:col-span-2 xl:col-span-3">
            <Label htmlFor="template-description">Descrição</Label>
            <Textarea
              id="template-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={1000}
              disabled={readOnly}
              placeholder="Para que tipo de evento este modelo é indicado?"
            />
          </div>

          <div className="flex min-h-11 items-center justify-between rounded-lg border border-border/70 px-3">
            <div>
              <p className="text-sm font-medium">Modelo ativo</p>
              <p className="text-xs text-muted-foreground">Disponível na biblioteca</p>
            </div>
            <Switch
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={readOnly}
              aria-label="Modelo ativo"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Linhas do evento</Label>
          <div className="flex flex-wrap gap-2">
            {meta.eventLines.map((line) => {
              const active = eventLineIds.includes(line.id);
              return (
                <button
                  key={line.id}
                  type="button"
                  disabled={readOnly}
                  aria-pressed={active}
                  onClick={() => setEventLineIds((current) => toggleId(current, line.id))}
                  className={cn(
                    'min-h-10 rounded-full border px-3 text-sm transition-colors disabled:opacity-60',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted',
                  )}
                >
                  {line.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Tipos de evento</Label>
          <div className="flex flex-wrap gap-2">
            {meta.eventTypes.map((type) => {
              const active = eventTypeIds.includes(type.id);
              return (
                <button
                  key={type.id}
                  type="button"
                  disabled={readOnly}
                  aria-pressed={active}
                  onClick={() => setEventTypeIds((current) => toggleId(current, type.id))}
                  className={cn(
                    'min-h-10 rounded-full border px-3 text-sm transition-colors disabled:opacity-60',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted',
                  )}
                >
                  {type.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <Badge variant="outline">Variáveis: {meta.variables.length}</Badge>
          {template?.isDefault ? <Badge variant="success">Modelo padrão</Badge> : null}
          {template?.owner ? <Badge variant="muted">Dono: {template.owner.name}</Badge> : null}
          {template?.updatedByUser ? (
            <Badge variant="muted">Última edição: {template.updatedByUser.name}</Badge>
          ) : null}
        </div>
      </Card>

      <ContractDocumentEditor
        key={`${templateId ?? 'new'}-${editorKey}`}
        value={document}
        onChange={setDocument}
        variables={meta.variables}
        onPreview={() => void handlePreview()}
        readOnly={readOnly}
      />

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        entityLabel="modelo de contrato"
        itemName={template?.name ?? ''}
        itemDetails={template?.description}
        onConfirm={async () => {
          if (!template) return;
          await deleteContractTemplate(template.id);
          navigate('/adm-financeiro?tab=modelos', { replace: true });
        }}
      />
    </div>
  );
}
