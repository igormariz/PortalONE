import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ContractDetail,
  ContractPhoto,
  ContractTemplateMetaResponse,
  ContractVersion,
  ContractVersionSummary,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSignature,
  FileText,
  History,
  ImagePlus,
  Images,
  Loader2,
  LockKeyhole,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { useFormValidation } from '@/hooks/use-form-validation';
import { PageHeader } from '@/components/page-header';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import {
  CONTRACT_LIFECYCLE_LABELS,
  ContractLifecycleBadge,
  VersionStatusBadge,
  versionLabel,
} from '@/components/contracts/contract-status-badge';
import {
  ContractTemplatePickerDialog,
  type ContractTemplatePickerLead,
} from '@/components/contracts/contract-template-picker-dialog';
import {
  ContractDocumentEditor,
  type ContractDocumentValue,
} from '@/components/contracts/document-editor/contract-document-editor';
import { ProjectPhotoCard } from '@/components/contracts/project-photo-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { downloadBlob, openBlobInNewTab } from '@/lib/download';
import {
  formatCurrencyCents,
  formatDateShort,
  formatDateTime,
  getErrorMessage,
} from '@/lib/format';
import { compressImage } from '@/lib/images';
import {
  approveContractForSignature,
  cancelContract,
  createContractVersion,
  deleteContract,
  deleteContractPhoto,
  fetchContractVersionPdfBlob,
  fetchSignedContractPdfBlob,
  finalizeContractVersion,
  getContract,
  getContractTemplateMeta,
  submitContractForApproval,
  updateContractPhoto,
  updateContractVersion,
  uploadContractVersionPhotos,
  uploadSignedContractPdf,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type TabId = 'document' | 'photos' | 'history';
type NewVersionMode = 'CLONE_CURRENT' | 'FROM_TEMPLATE';

const TABS: Array<{
  id: TabId;
  label: string;
  icon: typeof FileText;
}> = [
  { id: 'document', label: 'Texto e Layout', icon: FileText },
  { id: 'photos', label: 'Fotos e Ficha Técnica', icon: Images },
  { id: 'history', label: 'Histórico de Versões', icon: History },
];

const LIFECYCLE_STEPS = [
  'RASCUNHO',
  'AGUARDANDO_APROVACAO',
  'APROVADO_AGUARDANDO_ASSINATURA',
  'ASSINADO_A_EXECUTAR',
  'CONCLUIDO_EVENTO_REALIZADO',
] as const;

function LifecycleProgress({ status }: { status: ContractDetail['lifecycleStatus'] }) {
  const activeIndex = LIFECYCLE_STEPS.findIndex((step) => step === status);
  const canceled = status === 'CANCELADO';

  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
      {LIFECYCLE_STEPS.map((step, index) => {
        const complete = !canceled && activeIndex >= index;
        const current = !canceled && activeIndex === index;

        return (
          <div
            key={step}
            className={cn(
              'flex min-w-0 items-start gap-2 rounded-xl border px-3 py-2',
              current
                ? 'border-amber-300 bg-amber-50/80 text-amber-950 shadow-sm'
                : complete
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                  : 'border-zinc-200/80 bg-white/60 text-zinc-500',
            )}
          >
            <span
              className={cn(
                'sv-stencil mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                current
                  ? 'bg-amber-500 text-white'
                  : complete
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 text-zinc-600',
              )}
            >
              {index + 1}
            </span>
            <span className="min-w-0 text-xs leading-4 font-semibold">
              {CONTRACT_LIFECYCLE_LABELS[step]}
            </span>
          </div>
        );
      })}
      {canceled ? (
        <div className="flex min-w-0 items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 sm:col-span-2 xl:col-span-5">
          <XCircle className="mt-0.5 size-4 shrink-0" />
          <span className="text-xs leading-4 font-semibold">
            Contrato cancelado — histórico preservado para consulta.
          </span>
        </div>
      ) : null}
    </div>
  );
}

function documentFromVersion(version: ContractVersion): ContractDocumentValue {
  return {
    bodyHtml: version.bodyHtml,
    headerHtml: version.headerHtml,
    footerHtml: version.footerHtml,
    pageSettings: version.pageSettings,
  };
}

function versionDateLabel(version: ContractVersionSummary) {
  return version.finalizedAt
    ? `Finalizada em ${formatDateTime(version.finalizedAt)}`
    : `Criada em ${formatDateTime(version.createdAt)}`;
}

function sourceTemplateLabel(version: ContractVersionSummary) {
  if (version.sourceTemplateName) return version.sourceTemplateName;
  if (version.sourceVersionNumber) {
    return `Clonada da ${versionLabel(version.sourceVersionNumber)}`;
  }
  return 'Modelo não informado';
}

export function ContractDetailPage() {
  const params = useParams<{ id: string }>();
  const contractId = params.id;
  const navigate = useNavigate();
  const canDeleteRecords = useCanDeleteRecords();
  const [confirmDeleteContractOpen, setConfirmDeleteContractOpen] = useState(false);
  const validation = useFormValidation();
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [variables, setVariables] = useState<ContractTemplateMetaResponse['variables']>(
    [],
  );
  const [document, setDocument] = useState<ContractDocumentValue | null>(null);
  const [technicalSpecs, setTechnicalSpecs] = useState('');
  const [appendTechnicalAnnex, setAppendTechnicalAnnex] = useState(true);
  const [versionNotes, setVersionNotes] = useState('');
  const [tab, setTab] = useState<TabId>('document');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [versionBusy, setVersionBusy] = useState(false);

  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [approveBusy, setApproveBusy] = useState(false);
  const [signedPdfBusy, setSignedPdfBusy] = useState(false);
  const [signedPdfError, setSignedPdfError] = useState<string | null>(null);
  const signedPdfInputRef = useRef<HTMLInputElement>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [deletePhoto, setDeletePhoto] = useState<ContractPhoto | null>(null);
  const [deletePhotoError, setDeletePhotoError] = useState<string | null>(null);

  const [newVersionOpen, setNewVersionOpen] = useState(false);
  const [newVersionMode, setNewVersionMode] =
    useState<NewVersionMode>('CLONE_CURRENT');
  const [newVersionNotes, setNewVersionNotes] = useState('');
  const [newVersionError, setNewVersionError] = useState<string | null>(null);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [pendingVersionNotes, setPendingVersionNotes] = useState<string | null>(null);

  const applyContract = useCallback((next: ContractDetail, syncForm = true) => {
    setContract(next);

    if (syncForm) {
      setDocument(documentFromVersion(next.selectedVersion));
      setTechnicalSpecs(next.selectedVersion.technicalSpecs);
      setAppendTechnicalAnnex(next.selectedVersion.appendTechnicalAnnex);
      setVersionNotes(next.selectedVersion.versionNotes ?? '');
    }
  }, []);

  const load = useCallback(
    async (versionId?: string) => {
      if (!contractId) return;
      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const loaded = await getContract(contractId, versionId);
        applyContract(loaded, true);
      } catch (caughtError) {
        setError(getErrorMessage(caughtError));
      } finally {
        setLoading(false);
      }
    },
    [contractId, applyContract],
  );

  useEffect(() => {
    void load();
    void getContractTemplateMeta()
      .then((meta) => setVariables(meta.variables))
      .catch(() => undefined);
  }, [load]);

  const selectedVersion = contract?.selectedVersion ?? null;
  const editable = Boolean(selectedVersion?.canEdit);
  const hasPhotos = (selectedVersion?.photos.length ?? 0) > 0;
  const hasSpecs = technicalSpecs.trim().length > 0;
  const readyToFinalize = hasPhotos && hasSpecs;

  const pickerLead: ContractTemplatePickerLead = useMemo(
    () => ({
      partyType: contract?.lead.partyType ?? contract?.partyType ?? null,
      eventLineIds: contract?.lead.eventLineIds ?? [],
      eventTypeId: contract?.lead.eventTypeId ?? null,
    }),
    [contract],
  );

  async function handleSave() {
    if (!contract || !selectedVersion || !document || !editable) return;

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const updated = await updateContractVersion(
        contract.id,
        selectedVersion.id,
        {
          bodyHtml: document.bodyHtml,
          headerHtml: document.headerHtml,
          footerHtml: document.footerHtml,
          pageSettings: document.pageSettings,
          technicalSpecs,
          appendTechnicalAnnex,
          versionNotes: versionNotes.trim() || null,
        },
      );
      applyContract(updated, true);
      setNotice(
        'Rascunho salvo. Esta versão continua como Rascunho e não substitui o Contrato Atual.',
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        fieldLabels: {
          bodyHtml: 'Corpo do contrato',
          technicalSpecs: 'Ficha Técnica',
          pageSettings: 'Configurações da página',
        },
      });
      setError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  async function handlePdf(download: boolean) {
    if (!contract || !selectedVersion) return;

    setPdfBusy(true);
    setError(null);

    try {
      const blob = await fetchContractVersionPdfBlob(
        contract.id,
        selectedVersion.id,
        download,
      );
      const filename = `${contract.contractNumber}-v${String(
        selectedVersion.versionNumber,
      ).padStart(2, '0')}.pdf`;

      if (download) {
        downloadBlob(blob, filename);
      } else {
        openBlobInNewTab(blob);
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setPdfBusy(false);
    }
  }

  function requestFinalize() {
    setFinalizeError(null);

    if (!hasPhotos || !hasSpecs) {
      setTab('photos');
      validation.showIssues(
        [
          ...(!hasPhotos
            ? [{ message: 'Anexe pelo menos uma foto do projeto antes de finalizar.' }]
            : []),
          ...(!hasSpecs
            ? [{ message: 'Preencha a Ficha Técnica antes de finalizar.' }]
            : []),
        ],
        { title: 'Pendências para finalizar a versão' },
      );
      return;
    }

    setFinalizeOpen(true);
  }

  async function handleFinalize() {
    if (!contract || !selectedVersion) return;

    setVersionBusy(true);
    setFinalizeError(null);

    try {
      if (document) {
        await updateContractVersion(contract.id, selectedVersion.id, {
          bodyHtml: document.bodyHtml,
          headerHtml: document.headerHtml,
          footerHtml: document.footerHtml,
          pageSettings: document.pageSettings,
          technicalSpecs,
          appendTechnicalAnnex,
          versionNotes: versionNotes.trim() || null,
        });
      }

      const updated = await finalizeContractVersion(contract.id, selectedVersion.id);
      applyContract(updated, true);
      setFinalizeOpen(false);
      setTab('document');
      setNotice(
        `${versionLabel(
          selectedVersion.versionNumber,
        )} finalizada e definida como Contrato Atual. A edição foi travada.`,
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setFinalizeError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setVersionBusy(false);
    }
  }

  async function handleSubmitForApproval() {
    if (!contract) return;

    setSubmitBusy(true);
    setError(null);

    try {
      const updated = await submitContractForApproval(contract.id);
      applyContract(updated, true);
      setNotice(
        'Contrato enviado para aprovação. Aguardando aprovação para assinatura.',
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSubmitBusy(false);
    }
  }

  async function handleApproveForSignature() {
    if (!contract) return;

    setApproveBusy(true);
    setError(null);

    try {
      const updated = await approveContractForSignature(contract.id);
      applyContract(updated, true);
      setNotice(
        'Contrato aprovado para assinatura. Aguardando o registro da assinatura com o PDF assinado.',
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setApproveBusy(false);
    }
  }

  async function handleSignedPdfSelected(files: FileList | null) {
    if (!contract || !files?.[0]) return;
    const selectedFile = files[0];

    if (
      selectedFile.type !== 'application/pdf' &&
      !selectedFile.name.toLowerCase().endsWith('.pdf')
    ) {
      validation.showIssues(
        [
          {
            message: 'Selecione um arquivo PDF válido do contrato assinado.',
          },
        ],
        { title: 'Arquivo inválido' },
      );
      if (signedPdfInputRef.current) signedPdfInputRef.current.value = '';
      return;
    }

    setSignedPdfBusy(true);
    setSignedPdfError(null);

    try {
      const updated = await uploadSignedContractPdf(contract.id, selectedFile);
      applyContract(updated, true);
      setNotice(
        'Assinatura registrada. O contrato foi marcado como Assinado e o lead foi movido para Ganho.',
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setSignedPdfError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSignedPdfBusy(false);
      if (signedPdfInputRef.current) signedPdfInputRef.current.value = '';
    }
  }

  async function handleDownloadSignedPdf() {
    if (!contract) return;

    setPdfBusy(true);
    setError(null);

    try {
      const blob = await fetchSignedContractPdfBlob(contract.id);
      downloadBlob(blob, `${contract.contractNumber}-assinado.pdf`);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setPdfBusy(false);
    }
  }

  async function handleCancel() {
    if (!contract) return;

    setVersionBusy(true);
    setCancelError(null);

    try {
      const updated = await cancelContract(contract.id);
      applyContract(updated, true);
      setCancelOpen(false);
      setNotice(
        'Contrato cancelado. Um novo contrato pode ser criado para este lead.',
      );
    } catch (caughtError) {
      setCancelError(getErrorMessage(caughtError));
    } finally {
      setVersionBusy(false);
    }
  }

  async function handleCreateVersion(nextMode: NewVersionMode) {
    if (!contract) return;

    setNewVersionError(null);

    if (nextMode === 'FROM_TEMPLATE') {
      setPendingVersionNotes(newVersionNotes.trim() || null);
      setNewVersionOpen(false);
      setTemplatePickerOpen(true);
      return;
    }

    setVersionBusy(true);

    try {
      const updated = await createContractVersion(contract.id, {
        mode: 'CLONE_CURRENT',
        versionNotes: newVersionNotes.trim() || null,
      });
      applyContract(updated, true);
      setNewVersionOpen(false);
      setNewVersionNotes('');
      setTab('document');
      setNotice(
        `${versionLabel(
          updated.selectedVersion.versionNumber,
        )} criada como rascunho. O Contrato Atual permanece inalterado até a finalização.`,
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setNewVersionError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setVersionBusy(false);
    }
  }

  async function handleCreateFromTemplate(templateId: string) {
    if (!contract) return;

    setVersionBusy(true);
    setNewVersionError(null);

    try {
      const updated = await createContractVersion(contract.id, {
        mode: 'FROM_TEMPLATE',
        templateId,
        versionNotes: pendingVersionNotes,
      });
      applyContract(updated, true);
      setTemplatePickerOpen(false);
      setPendingVersionNotes(null);
      setNewVersionNotes('');
      setTab('document');
      setNotice(
        `${versionLabel(
          updated.selectedVersion.versionNumber,
        )} criada a partir de um modelo, em rascunho.`,
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setNewVersionError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setVersionBusy(false);
    }
  }

  async function handlePhotoSelected(files: FileList | null) {
    if (!contract || !selectedVersion || !files || files.length === 0) return;

    setPhotoBusy(true);
    setError(null);
    setNotice(null);

    try {
      const compressed: File[] = [];

      for (const file of Array.from(files)) {
        compressed.push(await compressImage(file, 2_000));
      }

      const updated = await uploadContractVersionPhotos(
        contract.id,
        selectedVersion.id,
        compressed,
      );
      setContract(updated);
      setNotice(
        `${compressed.length} foto${compressed.length === 1 ? '' : 's'} anexada${
          compressed.length === 1 ? '' : 's'
        } ao projeto.`,
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setPhotoBusy(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  }

  async function handlePhotoCaption(photo: ContractPhoto, caption: string | null) {
    if (!contract || !selectedVersion) return;

    try {
      const updated = await updateContractPhoto(
        contract.id,
        selectedVersion.id,
        photo.id,
        { caption },
      );
      setContract(updated);
      setNotice('Legenda da foto atualizada.');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function handleMovePhoto(index: number, direction: -1 | 1) {
    if (!contract || !selectedVersion) return;

    const photos = [...selectedVersion.photos];
    const target = index + direction;

    if (target < 0 || target >= photos.length) return;

    const [moved] = photos.splice(index, 1);
    if (!moved) return;
    photos.splice(target, 0, moved);

    setPhotoBusy(true);
    setError(null);

    try {
      let latest: ContractDetail = contract;

      for (let position = 0; position < photos.length; position += 1) {
        const photo = photos[position];
        if (!photo || photo.sortOrder === position) continue;

        latest = await updateContractPhoto(
          contract.id,
          selectedVersion.id,
          photo.id,
          { sortOrder: position },
        );
      }

      setContract(latest);
      setNotice('Ordem das fotos atualizada.');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleDeletePhoto() {
    if (!contract || !selectedVersion || !deletePhoto) return;

    setPhotoBusy(true);
    setDeletePhotoError(null);

    try {
      const updated = await deleteContractPhoto(
        contract.id,
        selectedVersion.id,
        deletePhoto.id,
      );
      setContract(updated);
      setDeletePhoto(null);
      setNotice('Foto removida da versão.');
    } catch (caughtError) {
      setDeletePhotoError(getErrorMessage(caughtError));
    } finally {
      setPhotoBusy(false);
    }
  }

  if (loading && !contract) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Carregando contrato...
      </div>
    );
  }

  if (!contract || !selectedVersion || !document) {
    return (
      <div className="space-y-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate('/adm-financeiro?tab=contratos')}
        >
          <ArrowLeft className="size-4" />
          Voltar para contratos
        </Button>
        <Card className="items-center justify-center py-10 text-center">
          <AlertTriangle className="size-8 text-red-500" />
          <p className="mt-3 text-sm font-semibold">Contrato não encontrado</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {error ?? 'Não foi possível carregar este contrato.'}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </Card>
      </div>
    );
  }

  const draftMissing = editable && !readyToFinalize;
  const contractLocked =
    contract.status === 'ASSINADO' || contract.status === 'CANCELADO';

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="CONTRATO VERSIONADO"
        title={contract.contractNumber}
        description={`${contract.lead.leadCode} · ${contract.lead.eventName} · ${
          contract.lead.clientName ?? 'Cliente não vinculado'
        } · ${contract.partyType}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild type="button" variant="outline">
              <Link to="/adm-financeiro?tab=contratos">
                <ArrowLeft className="size-4" />
                Contratos
              </Link>
            </Button>
            <Button asChild type="button" variant="outline">
              <Link to="/crm">Voltar ao CRM</Link>
            </Button>
            {canDeleteRecords ? (
              <Button
                type="button"
                variant="outline"
                data-delete-record-button="true"
                onClick={() => setConfirmDeleteContractOpen(true)}
                className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                <Trash2 className="size-4" />
                Excluir contrato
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

      <Card className="sv-spotlight-cone space-y-3 rounded-3xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="font-mono text-[11px] tracking-tight"
              >
                {contract.lead.leadCode}
              </Badge>
              <h2 className="text-lg font-semibold">{contract.title}</h2>
              <ContractLifecycleBadge status={contract.lifecycleStatus} />
              <Badge variant="outline">{contract.partyType}</Badge>
              {contract.currentVersionId ? (
                <Badge variant="success">
                  {versionLabel(
                    contract.versions.find(
                      (version) => version.id === contract.currentVersionId,
                    )?.versionNumber ?? selectedVersion.versionNumber,
                  )}{' '}
                  atual
                </Badge>
              ) : (
                <Badge variant="muted">Sem versão finalizada</Badge>
              )}
            </div>
            <div className="mt-2 grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
              <span>
                <strong className="font-medium text-foreground">Cliente:</strong>{' '}
                {contract.lead.clientName ?? '—'}
              </span>
              <span>
                <strong className="font-medium text-foreground">Local:</strong>{' '}
                {contract.lead.venueName ?? '—'}
              </span>
              <span>
                <strong className="font-medium text-foreground">Evento:</strong>{' '}
                {formatDateShort(contract.lead.expectedEventAt)}
              </span>
              <span>
                <strong className="font-medium text-foreground">Valor:</strong>{' '}
                {formatCurrencyCents(selectedVersion.totalValueCents)}
              </span>
              <span>
                <strong className="font-medium text-foreground">Produtor:</strong>{' '}
                {contract.lead.owner.name}
              </span>
              <span>
                <strong className="font-medium text-foreground">Criado em:</strong>{' '}
                {formatDateTime(contract.createdAt)}
              </span>
            </div>
          </div>
        </div>

        {contract.status === 'ASSINADO' ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <p className="flex items-center gap-2 font-medium">
              <FileSignature className="size-4" />
              {contract.lifecycleStatus === 'CONCLUIDO_EVENTO_REALIZADO'
                ? 'Concluído — evento realizado'
                : 'Assinado — a ser executado'}
              {contract.signedAt ? ` · assinado em ${formatDateTime(contract.signedAt)}` : ''}.
            </p>
            <p className="mt-1 text-xs">
              {contract.lifecycleStatus === 'CONCLUIDO_EVENTO_REALIZADO'
                ? 'O evento vinculado já foi realizado ou finalizado.'
                : 'O contrato está assinado e o evento vinculado ainda não aconteceu.'}
            </p>
          </div>
        ) : null}

        {contract.status === 'CANCELADO' ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <p className="flex items-center gap-2 font-medium">
              <XCircle className="size-4" />
              Contrato cancelado
              {contract.canceledAt ? ` em ${formatDateTime(contract.canceledAt)}` : ''}.
            </p>
          </div>
        ) : null}

        {selectedVersion.status === 'DRAFT' ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-medium">
              <Clock className="size-4" />
              Rascunho em edição
            </p>
            <p className="mt-1 text-xs">
              Salvar alterações não define esta versão como Contrato Atual até você clicar
              em <strong>Finalizar versão</strong>.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
            <p className="flex items-center gap-2 font-medium text-foreground">
              <LockKeyhole className="size-4" />
              Versão finalizada e travada para edição
              {selectedVersion.finalizedAt
                ? ` em ${formatDateTime(selectedVersion.finalizedAt)}`
                : ''}
              {selectedVersion.finalizedBy
                ? ` por ${selectedVersion.finalizedBy.name}`
                : ''}.
            </p>
            <p className="mt-1 text-xs">
              Para alterar o contrato, crie uma nova versão.
            </p>
          </div>
        )}

        {draftMissing ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>Pendências para finalizar:</strong>{' '}
            {!hasPhotos ? 'anexe pelo menos 1 foto do projeto' : ''}
            {!hasPhotos && !hasSpecs ? ' e ' : ''}
            {!hasSpecs ? 'preencha a Ficha Técnica' : ''}.
          </div>
        ) : null}
      </Card>

      <Card className="space-y-3 rounded-3xl p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-semibold">Etapas do contrato</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Rascunho, aprovação, assinatura e execução do evento vinculado.
          </p>
        </div>
        <LifecycleProgress status={contract.lifecycleStatus} />
      </Card>

      <Card className="space-y-3 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handlePdf(false)}
            disabled={pdfBusy}
          >
            {pdfBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Eye className="size-4" />
            )}
            Visualizar PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handlePdf(true)}
            disabled={pdfBusy}
          >
            <Download className="size-4" />
            Baixar PDF
          </Button>
          {editable ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </Button>
          ) : null}
          {editable ? (
            <Button type="button" onClick={requestFinalize} disabled={versionBusy}>
              <LockKeyhole className="size-4" />
              Finalizar versão
            </Button>
          ) : null}
          {contract.canCreateVersion ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setNewVersionError(null);
                setNewVersionMode('CLONE_CURRENT');
                setNewVersionNotes('');
                setNewVersionOpen(true);
              }}
            >
              <Plus className="size-4" />
              Criar nova versão
            </Button>
          ) : null}
          {contract.canSubmitForApproval ? (
            <Button
              type="button"
              className="bg-sky-700 text-white hover:bg-sky-800"
              onClick={() => void handleSubmitForApproval()}
              disabled={submitBusy}
            >
              {submitBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileSignature className="size-4" />
              )}
              Enviar para aprovação
            </Button>
          ) : null}
          {contract.canApproveForSignature ? (
            <Button
              type="button"
              variant="outline"
              className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              onClick={() => void handleApproveForSignature()}
              disabled={approveBusy}
            >
              {approveBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileSignature className="size-4" />
              )}
              Aprovar contrato para assinatura
            </Button>
          ) : null}
          {contract.hasSignedPdf ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleDownloadSignedPdf()}
              disabled={pdfBusy}
            >
              <Download className="size-4" />
              Baixar PDF Assinado
            </Button>
          ) : null}
          {contract.canCancel ? (
            <Button
              type="button"
              variant="outline"
              className="ml-auto border-red-200 text-red-700 hover:bg-red-50"
              onClick={() => {
                setCancelError(null);
                setCancelOpen(true);
              }}
            >
              <XCircle className="size-4" />
              Cancelar contrato
            </Button>
          ) : null}
        </div>
        {contractLocked ? (
          <p className="text-xs text-muted-foreground">
            O contrato está {contract.status === 'ASSINADO' ? 'assinado' : 'cancelado'} e
            permanece somente para consulta e download.
          </p>
        ) : null}
      </Card>

      {contract.canUploadSignedPdf ? (
        <Card className="space-y-3 border-sky-200 bg-sky-50/60 p-4">
          <div>
            <h2 className="text-sm font-semibold text-sky-950">
              Registrar assinatura do contrato
            </h2>
            <p className="mt-1 text-xs text-sky-800">
              Contrato aprovado para assinatura
              {contract.approvedForSignatureAt
                ? ` em ${formatDateTime(contract.approvedForSignatureAt)}`
                : ''}
              . Envie o PDF assinado para registrar a assinatura, marcar o contrato como
              Assinado e mover o lead para Ganho.
            </p>
          </div>
          <input
            ref={signedPdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(event) => void handleSignedPdfSelected(event.target.files)}
          />
          <Button
            type="button"
            onClick={() => signedPdfInputRef.current?.click()}
            disabled={signedPdfBusy}
          >
            {signedPdfBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Upload className="size-4" />
            )}
            {signedPdfBusy ? 'Registrando...' : 'Registrar assinatura'}
          </Button>
          {signedPdfError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
              {signedPdfError}
            </p>
          ) : null}
        </Card>
      ) : null}

      {contract.hasSignedPdf ? (
        <Card className="space-y-2 border-emerald-200 bg-emerald-50/60 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="size-4" />
            Contrato assinado
          </p>
          <p className="text-xs text-emerald-800">
            PDF recebido
            {contract.signedAt ? ` em ${formatDateTime(contract.signedAt)}` : ''}
            {contract.signedBy ? ` por ${contract.signedBy.name}` : ''}.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-emerald-300 bg-white/70 text-emerald-800"
            onClick={() => void handleDownloadSignedPdf()}
            disabled={pdfBusy}
          >
            <Download className="size-4" />
            Baixar PDF Assinado
          </Button>
        </Card>
      ) : null}

      <section className="min-w-0 space-y-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Versões do contrato</h2>
          <Badge variant="muted">{contract.versions.length}</Badge>
        </div>
        <div className="min-w-0 overflow-x-auto pb-1">
          <div className="flex min-w-max gap-2">
            {contract.versions.map((version) => (
              <button
                key={version.id}
                type="button"
                onClick={() => void load(version.id)}
                className={cn(
                  'min-h-11 min-w-48 rounded-xl border bg-card p-3 text-left transition-colors',
                  version.id === selectedVersion.id
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-border/70 hover:bg-muted/30',
                  version.status === 'DRAFT' &&
                    version.id !== selectedVersion.id &&
                    'border-amber-200',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-sm font-semibold">
                    {versionLabel(version.versionNumber)}
                  </span>
                  <VersionStatusBadge
                    status={version.status}
                    isCurrent={version.isCurrent}
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {versionDateLabel(version)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {version.photoCount} foto{version.photoCount === 1 ? '' : 's'}
                  {version.finalizedBy ? ` · ${version.finalizedBy.name}` : ''}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="min-w-0 overflow-x-auto">
        <div className="flex min-w-max gap-1 rounded-xl border border-border/70 bg-card p-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
                tab === item.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              <item.icon className="size-4" />
              {item.label}
              {item.id === 'photos' ? (
                <Badge variant={tab === item.id ? 'secondary' : 'muted'}>
                  {selectedVersion.photos.length}
                </Badge>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {tab === 'document' ? (
        <div className="min-w-0 space-y-3">
          <Card className="space-y-2 p-4">
            <Label htmlFor="contract-version-notes">Notas desta versão</Label>
            <Textarea
              id="contract-version-notes"
              value={versionNotes}
              onChange={(event) => setVersionNotes(event.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Resumo opcional do que mudou nesta versão."
              disabled={!editable}
            />
            <p className="text-[11px] text-muted-foreground">
              As notas ficam visíveis no histórico de versões e não alteram o documento.
            </p>
          </Card>

          <ContractDocumentEditor
            key={`${contract.id}-${selectedVersion.id}`}
            value={document}
            onChange={setDocument}
            variables={variables}
            readOnly={!editable}
            onPreview={() => void handlePdf(false)}
          />
        </div>
      ) : null}

      {tab === 'photos' ? (
        <div className="min-w-0 space-y-4">
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Fotos do Projeto</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Envie fotos JPEG/PNG. Elas são comprimidas no navegador e podem ser
                  reordenadas e legendadas.
                </p>
              </div>
              {editable ? (
                <>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    multiple
                    className="sr-only"
                    onChange={(event) => void handlePhotoSelected(event.target.files)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={photoBusy}
                  >
                    {photoBusy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ImagePlus className="size-4" />
                    )}
                    {photoBusy ? 'Enviando...' : 'Anexar fotos'}
                  </Button>
                </>
              ) : null}
            </div>

            {selectedVersion.photos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/10 p-8 text-center">
                <Images className="mx-auto size-8 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">Nenhuma foto anexada</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pelo menos uma foto do projeto é obrigatória para finalizar a versão.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {selectedVersion.photos.map((photo, index) => (
                  <ProjectPhotoCard
                    key={photo.id}
                    photo={photo}
                    index={index}
                    total={selectedVersion.photos.length}
                    canEdit={editable}
                    busy={photoBusy}
                    onSaveCaption={(caption) => handlePhotoCaption(photo, caption)}
                    onMove={(direction) => handleMovePhoto(index, direction)}
                    onDelete={() => {
                      setDeletePhotoError(null);
                      setDeletePhoto(photo);
                    }}
                  />
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <div>
              <h2 className="text-sm font-semibold">Ficha Técnica</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Descreva equipamentos, serviços, equipe técnica e observações do projeto.
                Este texto preenche a variável{' '}
                <code className="rounded bg-muted px-1">{'{{contrato.ficha_tecnica}}'}</code>{' '}
                e aparece abaixo das fotos no Anexo Técnico do PDF.
              </p>
            </div>
            <Textarea
              value={technicalSpecs}
              onChange={(event) => setTechnicalSpecs(event.target.value)}
              rows={8}
              maxLength={20000}
              placeholder="Ex.: Painel de LED 6x3m, iluminação cênica, sonorização line array, 2 técnicos e 1 operador..."
              disabled={!editable}
            />
            <div className="flex flex-col gap-3 rounded-lg border border-border/70 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">
                  Anexar automaticamente Fotos do Projeto + Ficha Técnica ao final do PDF
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Desative quando todo o conteúdo já estiver inserido manualmente no corpo.
                </p>
              </div>
              <Switch
                checked={appendTechnicalAnnex}
                onCheckedChange={setAppendTechnicalAnnex}
                disabled={!editable}
                aria-label="Anexar fotos e ficha técnica ao final do PDF"
              />
            </div>
            {editable ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  {saving ? 'Salvando...' : 'Salvar fotos e ficha técnica'}
                </Button>
                {!readyToFinalize ? (
                  <span className="text-xs text-amber-700">
                    {!hasPhotos ? 'Anexe uma foto. ' : ''}
                    {!hasSpecs ? 'Preencha a Ficha Técnica.' : ''}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-emerald-700">
                    <CheckCircle2 className="size-3.5" />
                    Requisitos preenchidos para finalizar
                  </span>
                )}
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      {tab === 'history' ? (
        <Card className="space-y-4 p-4">
          <div>
            <h2 className="text-sm font-semibold">Histórico de Versões</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Linha do tempo das versões, com modelo de origem, notas, autoria e download
              do PDF de qualquer versão.
            </p>
          </div>

          <ol className="relative space-y-3 border-l border-border/70 pl-4">
            {contract.versions.map((version) => (
              <li key={version.id} className="relative">
                <span
                  className={cn(
                    'absolute top-2 -left-[1.32rem] size-2.5 rounded-full border-2 border-background',
                    version.status === 'DRAFT'
                      ? 'bg-amber-500'
                      : version.isCurrent
                        ? 'bg-emerald-500'
                        : 'bg-slate-400',
                  )}
                />
                <article
                  className={cn(
                    'rounded-xl border p-4',
                    version.id === selectedVersion.id
                      ? 'border-primary/50 bg-primary/[0.02]'
                      : 'border-border/70 bg-background',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {versionLabel(version.versionNumber)}
                        <VersionStatusBadge
                          status={version.status}
                          isCurrent={version.isCurrent}
                        />
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Modelo: {sourceTemplateLabel(version)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setTab('document');
                          void load(version.id);
                        }}
                      >
                        Abrir versão
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Baixar PDF da ${versionLabel(version.versionNumber)}`}
                        onClick={() => {
                          if (!contract) return;
                          setPdfBusy(true);
                          void fetchContractVersionPdfBlob(
                            contract.id,
                            version.id,
                            true,
                          )
                            .then((blob) =>
                              downloadBlob(
                                blob,
                                `${contract.contractNumber}-v${String(
                                  version.versionNumber,
                                ).padStart(2, '0')}.pdf`,
                              ),
                            )
                            .catch((caughtError) =>
                              setError(getErrorMessage(caughtError)),
                            )
                            .finally(() => setPdfBusy(false));
                        }}
                        disabled={pdfBusy}
                      >
                        <Download className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {version.versionNotes ? (
                    <p className="mt-2 whitespace-pre-line rounded-lg bg-muted/40 p-2 text-xs">
                      {version.versionNotes}
                    </p>
                  ) : null}

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span>
                      Criada por {version.createdBy?.name ?? '—'} em{' '}
                      {formatDateTime(version.createdAt)}
                    </span>
                    {version.finalizedAt ? (
                      <span>
                        Finalizada por {version.finalizedBy?.name ?? '—'} em{' '}
                        {formatDateTime(version.finalizedAt)}
                      </span>
                    ) : (
                      <span>Rascunho ainda não finalizado</span>
                    )}
                    <span>
                      {version.photoCount} foto{version.photoCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      <Dialog open={finalizeOpen} onOpenChange={setFinalizeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Finalizar versão e definir como Contrato Atual</DialogTitle>
            <DialogDescription>
              A {versionLabel(selectedVersion.versionNumber)} será travada para edição e
              passará a ser o Contrato Atual do lead. Para alterar depois, será necessário
              criar uma nova versão.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="flex items-center gap-2 font-medium">
                <LockKeyhole className="size-4" />
                Edição definitivamente bloqueada
              </p>
              <p className="mt-1 text-xs">
                Texto, layout, fotos e Ficha Técnica não poderão mais ser alterados nesta
                versão.
              </p>
            </div>
            {finalizeError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {finalizeError}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFinalizeOpen(false)}
              disabled={versionBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleFinalize()}
              disabled={versionBusy}
            >
              {versionBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Finalizar versão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar contrato</DialogTitle>
            <DialogDescription>
              O contrato será cancelado e deixará de bloquear a criação de um novo
              contrato para este lead. O histórico é preservado.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {cancelError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {cancelError}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelOpen(false)}
              disabled={versionBusy}
            >
              Voltar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleCancel()}
              disabled={versionBusy}
            >
              {versionBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <XCircle className="size-4" />
              )}
              Cancelar contrato
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deletePhoto)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletePhoto(null);
            setDeletePhotoError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir foto do projeto</DialogTitle>
            <DialogDescription>
              A foto será removida desta versão. O arquivo permanece preservado para o
              histórico de outras versões.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {deletePhotoError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {deletePhotoError}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletePhoto(null)}
              disabled={photoBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDeletePhoto()}
              disabled={photoBusy}
            >
              {photoBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Excluir foto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newVersionOpen} onOpenChange={setNewVersionOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar nova versão</DialogTitle>
            <DialogDescription>
              A versão atual permanece como Contrato Atual até a nova versão ser finalizada.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-2">
              <Label>Como iniciar a nova versão</Label>
              <Select
                value={newVersionMode}
                onChange={(event) =>
                  setNewVersionMode(event.target.value as NewVersionMode)
                }
                aria-label="Modo de criação da nova versão"
              >
                <option value="CLONE_CURRENT">Clonar a versão atual</option>
                <option value="FROM_TEMPLATE">Começar a partir de outro modelo</option>
              </Select>
              <p className="text-xs text-muted-foreground">
                {newVersionMode === 'CLONE_CURRENT'
                  ? 'Copia texto, layout, fotos do projeto, ficha técnica e configurações da versão atual.'
                  : 'Abre a biblioteca de modelos e preenche as variáveis com os dados atuais do lead.'}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-version-notes">Notas da nova versão</Label>
              <Textarea
                id="new-version-notes"
                value={newVersionNotes}
                onChange={(event) => setNewVersionNotes(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Ex.: Ajuste de valor e inclusão de iluminação cênica."
              />
            </div>
            {newVersionError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {newVersionError}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNewVersionOpen(false)}
              disabled={versionBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleCreateVersion(newVersionMode)}
              disabled={versionBusy}
            >
              {versionBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              {newVersionMode === 'FROM_TEMPLATE'
                ? 'Escolher modelo'
                : 'Criar versão clonada'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ContractTemplatePickerDialog
        open={templatePickerOpen}
        onOpenChange={(open) => {
          setTemplatePickerOpen(open);
          if (!open) setPendingVersionNotes(null);
        }}
        lead={pickerLead}
        title="Escolher modelo para a nova versão"
        description="As variáveis do modelo serão preenchidas com os dados atuais do lead."
        confirmLabel="Criar versão com este modelo"
        busy={versionBusy}
        externalError={newVersionError}
        onConfirm={handleCreateFromTemplate}
      />

      <ConfirmDeleteDialog
        open={confirmDeleteContractOpen}
        onOpenChange={setConfirmDeleteContractOpen}
        entityLabel="contrato"
        itemName={contract.title}
        itemCode={contract.contractNumber}
        itemDetails={contract.lead.eventName}
        onConfirm={async () => {
          await deleteContract(contract.id);
          navigate('/adm-financeiro?tab=contratos', { replace: true });
        }}
      />
    </div>
  );
}
