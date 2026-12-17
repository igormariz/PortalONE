import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  LogisticsAllocation,
  WarehouseDispatchEventDetailResponse,
  WarehouseScanOption,
  WarehouseScanRequest,
  WarehouseScanResponse,
} from '@portalone/shared';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Keyboard,
  Loader2,
  Lock,
  RefreshCw,
  ScanLine,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { useFormValidation } from '@/hooks/use-form-validation';
import { ApiError } from '@/lib/api';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  getWarehouseDispatchEvent,
  listWarehouseScanOptions,
  scanWarehouseEvent,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { BulkQuantityPanel } from '@/components/warehouse/bulk-quantity-panel';
import { LogisticsDamageDialog } from '@/components/logistics/logistics-dialogs';
import {
  LogisticsAllocationStatusBadge,
  WarehouseDispatchStatusBadge,
} from '@/components/logistics/logistics-common';
import {
  WarehouseIntegrityBadge,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';

type ScanMode = 'CHECKOUT' | 'CHECKIN';

type LastReading =
  | {
      ok: true;
      response: WarehouseScanResponse;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target.closest(
      'input, textarea, select, button, [contenteditable="true"], [role="dialog"], [data-searchable-select-portal="true"]',
    )
  ) {
    return true;
  }
  return false;
}

function cameraErrorDetails(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  if (typeof error === 'object' && error !== null) {
    const name =
      'name' in error && typeof error.name === 'string' ? error.name : '';
    const message =
      'message' in error && typeof error.message === 'string'
        ? error.message
        : '';
    if (name || message) return { name, message };
  }
  const text = String(error);
  const match = text.match(
    /(NotAllowedError|PermissionDeniedError|NotFoundError|DevicesNotFoundError|NotReadableError|TrackStartError|OverconstrainedError|SecurityError)/,
  );
  return { name: match?.[1] ?? '', message: text };
}

function isCameraPermissionError(error: unknown): boolean {
  const { name, message } = cameraErrorDetails(error);
  return (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError' ||
    /NotAllowedError|PermissionDeniedError|Permission denied/i.test(message)
  );
}


function cameraErrorMessage(error: unknown): string {
  console.error('[warehouse-scanner] Falha ao acessar a câmera', error);

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'A câmera exige conexão segura (HTTPS). Acesse o PortalONE por HTTPS ou por localhost.';
  }

  if (
    typeof navigator !== 'undefined' &&
    !navigator.mediaDevices?.getUserMedia
  ) {
    return 'Este navegador não oferece acesso à câmera. Use um navegador atualizado ou outro método de leitura.';
  }

  const { name, message } = cameraErrorDetails(error);
  const normalized = `${name} ${message}`;

  if (/NotAllowedError|PermissionDeniedError|Permission denied/i.test(normalized)) {
    return 'Permissão de câmera negada pelo navegador. Libere o acesso à câmera no ícone ao lado do endereço do site e tente novamente.';
  }
  if (/NotFoundError|DevicesNotFoundError|device not found/i.test(normalized)) {
    return 'Nenhuma câmera foi encontrada neste dispositivo.';
  }
  if (/NotReadableError|TrackStartError|in use/i.test(normalized)) {
    return 'A câmera está em uso por outro aplicativo ou aba. Feche o outro uso e tente novamente.';
  }
  if (/OverconstrainedError|constraint/i.test(normalized)) {
    return 'A câmera selecionada não está disponível neste dispositivo. Escolha outra câmera ou feche e abra novamente.';
  }

  const detail = [name, message].filter(Boolean).join(': ');
  return detail
    ? `Não foi possível acessar a câmera (${detail}).`
    : 'Não foi possível acessar a câmera.';
}

function ScanAllocationCard({
  allocation,
  canManage,
  locked = false,
  lockTitle,
  expanded,
  onToggle,
  onDamage,
}: {
  allocation: LogisticsAllocation;
  canManage: boolean;
  locked?: boolean;
  lockTitle?: string;
  expanded: boolean;
  onToggle: () => void;
  onDamage: (allocation: LogisticsAllocation) => void;
}) {
  const isCase = allocation.entityType === 'CASE';
  return (
    <div className="min-w-0 rounded-lg border border-border/60 bg-muted/10 p-2.5">
      <div className="flex min-w-0 items-start gap-2">
        <WarehouseModelImage
          path={allocation.thumbPath}
          alt={allocation.modelName}
          className="size-9 rounded-md"
          icon={isCase ? 'case' : 'item'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold">
              {allocation.entityCode}
            </span>
            <LogisticsAllocationStatusBadge status={allocation.status} />
            {isCase && allocation.integrityStatus ? (
              <WarehouseIntegrityBadge status={allocation.integrityStatus} />
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {allocation.modelName}
          </p>
          {allocation.damageNotes ? (
            <p className="mt-0.5 text-[11px] text-red-700">
              Avaria: {allocation.damageNotes}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-1">
          {allocation.status === 'RETIRADO' && canManage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-8 px-2 text-red-700"
              onClick={() => onDamage(allocation)}
              disabled={locked}
              title={locked ? lockTitle : undefined}
            >
              <Wrench className="size-3.5" />
              Avaria
            </Button>
          ) : null}
          {isCase &&
          (allocation.children.length > 0 ||
            allocation.caseAccessories.length > 0) ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-8 px-2"
              onClick={onToggle}
              aria-expanded={expanded}
            >
              {expanded ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
              {expanded ? 'Recolher' : 'Conferir conteúdo'}
            </Button>
          ) : null}
        </div>
      </div>
      {isCase && expanded ? (
        <div className="mt-2 space-y-1.5 border-t border-border/60 pt-2">
          {allocation.children.length === 0 &&
          allocation.caseAccessories.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Sem equipamentos ou acessórios no snapshot deste case.
            </p>
          ) : (
            <>
              {allocation.children.map((child) => (
                <div
                  key={child.id}
                  className="flex flex-wrap items-center justify-between gap-1 rounded-md border border-border/60 bg-card px-2 py-1 text-[11px]"
                >
                  <span className="font-mono font-semibold">
                    {child.entityCode}
                  </span>
                  <span className="truncate text-muted-foreground">
                    {child.modelName}
                  </span>
                  <LogisticsAllocationStatusBadge status={child.status} />
                </div>
              ))}
              {allocation.caseAccessories.map((acc) => (
                <div
                  key={acc.itemModelId}
                  className="flex flex-wrap items-center justify-between gap-1 rounded-md border border-amber-200/80 bg-amber-50/40 px-2 py-1 text-[11px]"
                >
                  <span className="truncate font-medium text-amber-950">
                    {acc.itemModelName} (Acessório)
                  </span>
                  <Badge
                    variant={
                      acc.currentQuantity >= acc.expectedQuantity
                        ? 'success'
                        : 'warning'
                    }
                    className="font-mono text-[10px]"
                  >
                    {acc.currentQuantity}/{acc.expectedQuantity}
                  </Badge>
                </div>
              ))}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function WarehouseCheckoutScannerPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('equipment:manage');
  const validation = useFormValidation();
  const [detail, setDetail] =
    useState<WarehouseDispatchEventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<ScanMode>('CHECKOUT');
  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lastReading, setLastReading] = useState<LastReading | null>(null);
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);
  const [damageAllocation, setDamageAllocation] =
    useState<LogisticsAllocation | null>(null);
  const [pendingIncomplete, setPendingIncomplete] =
    useState<WarehouseScanRequest | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<WarehouseScanOption | null>(
    null,
  );
  const [continuous, setContinuous] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>(
    [],
  );
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [cameraRetry, setCameraRetry] = useState(0);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const cameraSessionRef = useRef(0);
  const modeRef = useRef<ScanMode>('CHECKOUT');
  const audioContextRef = useRef<AudioContext | null>(null);
  const cooldownRef = useRef(0);
  const keyboardBufferRef = useRef({ value: '', at: 0 });
  const scanRef = useRef<(input: WarehouseScanRequest) => Promise<void>>(
    async () => undefined,
  );

  const scannerEquipmentLists = detail?.equipmentLists ?? [];
  const scannerEditingList =
    scannerEquipmentLists.find((list) => list.status === 'EDITING') ?? null;
  const scannerLocked = Boolean(scannerEditingList);
  const scannerLockMessage = scannerEditingList
    ? `${scannerEditingList.listLabel} em edição pela Logística — separação bloqueada até o reenvio`
    : undefined;

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError(null);
    try {
      setDetail(await getWarehouseDispatchEvent(eventId));
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (
        event.reason instanceof DOMException &&
        (event.reason.name === 'AbortError' ||
          event.reason.name === 'NotAllowedError')
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () =>
      window.removeEventListener(
        'unhandledrejection',
        handleUnhandledRejection,
      );
  }, []);

  function playTone(kind: 'success' | 'error') {
    if (!soundEnabled) return;
    try {
      const AudioCtor = window.AudioContext;
      if (!AudioCtor) return;
      audioContextRef.current ??= new AudioCtor();
      const context = audioContextRef.current;
      const now = context.currentTime;
      const frequencies = kind === 'success' ? [880] : [220, 180];
      frequencies.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.08, now + index * 0.12);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + index * 0.12 + 0.1,
        );
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now + index * 0.12);
        oscillator.stop(now + index * 0.12 + 0.11);
      });
    } catch {
      // Audio is a best-effort confirmation only.
    }
  }

  const scan = useCallback(
    async (input: WarehouseScanRequest) => {
      if (!eventId || !canManage || scannerLocked) return;
      setScanning(true);
      setError(null);
      try {
        const response = await scanWarehouseEvent(eventId, input);
        setLastReading({ ok: true, response });
        setNotice(response.message);
        playTone('success');
        await load();
      } catch (caught) {
        const message = getErrorMessage(caught);
        const code = caught instanceof ApiError ? caught.code : '';
        setLastReading({
          ok: false,
          code: input.code ?? '',
          message,
        });
        playTone('error');
        if (code === 'CASE_INCOMPLETE_CONFIRMATION_REQUIRED') {
          setPendingIncomplete({ ...input, allowIncomplete: true });
        }
      } finally {
        setScanning(false);
        setSelectedUnitId(null);
        setSelectedUnit(null);
        setManualCode('');
        window.setTimeout(() => manualInputRef.current?.focus(), 0);
      }
    },
    [eventId, load, canManage, scannerLocked],
  );

  useEffect(() => {
    scanRef.current = scan;
  }, [scan]);

  useEffect(() => {
    if (!continuous || scannerLocked) return;
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      const now = Date.now();
      if (event.key === 'Enter') {
        const value = keyboardBufferRef.current.value.trim();
        keyboardBufferRef.current = { value: '', at: 0 };
        if (value.length >= 3) {
          event.preventDefault();
          void scanRef.current({ mode, code: value, allowIncomplete: false });
        }
        return;
      }
      if (event.key.length !== 1) return;
      const current = keyboardBufferRef.current;
      if (now - current.at > 120) {
        keyboardBufferRef.current = { value: event.key, at: now };
      } else {
        keyboardBufferRef.current = {
          value: current.value + event.key,
          at: now,
        };
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [continuous, mode, scannerLocked]);

  async function disposeScanner() {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    const video = document.querySelector<HTMLVideoElement>(
      '#warehouse-qr-reader video',
    );
    if (video) {
      try {
        video.pause();
      } catch {
        // The video may already have been detached.
      }
    }
    if (!scanner) return;
    try {
      await scanner.stop();
    } catch {
      // The scanner may not have reached the started state.
    }
    try {
      scanner.clear();
    } catch {
      // The container may already have been cleared.
    }
  }

  useEffect(() => {
    return () => {
      cameraSessionRef.current += 1;
      void disposeScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cameraOpen) return;

    let cancelled = false;
    const session = cameraSessionRef.current + 1;
    cameraSessionRef.current = session;
    setCameraStarting(true);
    setCameraRunning(false);
    setCameraError(null);

    const onDecoded = (decodedText: string) => {
      const now = Date.now();
      if (now - cooldownRef.current < 1500) return;
      cooldownRef.current = now;
      void scanRef.current({
        mode: modeRef.current,
        code: decodedText,
        allowIncomplete: false,
      });
    };

    async function tryStart(source: MediaTrackConstraints) {
      if (cancelled || session !== cameraSessionRef.current) return null;
      const container = document.getElementById('warehouse-qr-reader');
      if (!container) {
        throw new Error('O contêiner da câmera ainda não está montado.');
      }
      container.replaceChildren();
      const scanner = new Html5Qrcode('warehouse-qr-reader');
      scannerRef.current = scanner;
      try {
        await scanner.start(
          source,
          {
            fps: 10,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.max(
                60,
                Math.min(240, Math.floor(minEdge * 0.78)),
              );
              return { width: size, height: size };
            },
          },
          onDecoded,
          () => undefined,
        );
        return scanner;
      } catch (error) {
        scannerRef.current = null;
        try {
          await scanner.stop();
        } catch {
          // The scanner may not have reached the started state.
        }
        try {
          scanner.clear();
        } catch {
          // The container may already have been cleared.
        }
        throw error;
      }
    }

    async function run() {
      try {
        if (!window.isSecureContext) {
          throw new Error('INSECURE_CONTEXT');
        }
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('MEDIA_DEVICES_UNAVAILABLE');
        }

        let scanner: Html5Qrcode | null = null;
        let lastError: unknown = null;
        const sources: MediaTrackConstraints[] = selectedCameraId
          ? [{ deviceId: { exact: selectedCameraId } }]
          : [{ facingMode: 'environment' }, { facingMode: 'user' }];

        for (const source of sources) {
          try {
            scanner = await tryStart(source);
            if (scanner) break;
          } catch (error) {
            lastError = error;
            if (isCameraPermissionError(error)) break;
          }
        }

        if (!scanner && !isCameraPermissionError(lastError)) {
          let available: Array<{ id: string; label: string }> = [];
          try {
            available = await Html5Qrcode.getCameras();
          } catch (error) {
            lastError ??= error;
          }
          if (available.length > 0) {
            setCameras(available);
            const firstCamera = available[0];
            if (firstCamera) {
              try {
                scanner = await tryStart({
                  deviceId: { exact: firstCamera.id },
                });
              } catch (error) {
                lastError = error;
              }
            }
          }
        }

        if (!scanner) {
          throw lastError ?? new Error('Nenhuma câmera foi encontrada neste dispositivo.');
        }

        if (cancelled || session !== cameraSessionRef.current) {
          await scanner.stop().catch(() => undefined);
          scanner.clear();
          return;
        }

        scannerRef.current = scanner;
        setCameraRunning(true);
        setCameraStarting(false);

        const video = document.querySelector<HTMLVideoElement>(
          '#warehouse-qr-reader video',
        );
        if (video) {
          video.muted = true;
          video.playsInline = true;
          video.autoplay = true;
          video.setAttribute('playsinline', 'true');
          video.setAttribute('muted', '');
          video.style.width = '100%';
          video.style.height = 'auto';
          await video.play().catch(() => undefined);
        }

        try {
          const available = await Html5Qrcode.getCameras();
          if (!cancelled && session === cameraSessionRef.current) {
            setCameras(
              available.map((camera, index) => ({
                id: camera.id,
                label: camera.label || `Câmera ${index + 1}`,
              })),
            );
          }
        } catch {
          // Camera labels are optional after the stream is running.
        }
      } catch (error) {
        if (cancelled || session !== cameraSessionRef.current) return;
        setCameraStarting(false);
        setCameraRunning(false);
        scannerRef.current = null;
        setCameraError(
          error instanceof Error && error.message === 'INSECURE_CONTEXT'
            ? 'A câmera exige conexão segura (HTTPS). Acesse o PortalONE por HTTPS ou por localhost.'
            : error instanceof Error &&
                error.message === 'MEDIA_DEVICES_UNAVAILABLE'
              ? 'Este navegador não oferece acesso à câmera. Use um navegador atualizado ou outro método de leitura.'
              : cameraErrorMessage(error),
        );
      }
    }

    void run();

    return () => {
      cancelled = true;
      cameraSessionRef.current += 1;
      void disposeScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen, selectedCameraId, cameraRetry]);

  function openCamera() {
    if (scannerLocked) return;
    setCameraError(null);
    setCameraOpen(true);
    setCameraRetry((current) => current + 1);
  }

  function closeCamera() {
    setCameraOpen(false);
    setCameraStarting(false);
    setCameraRunning(false);
    setCameraError(null);
    cameraSessionRef.current += 1;
    void disposeScanner();
  }

  function retryCamera() {
    if (scannerLocked) return;
    setCameraError(null);
    setCameraStarting(true);
    setCameraRetry((current) => current + 1);
  }

  function cycleCamera() {
    if (cameras.length < 2) return;
    const currentIndex = cameras.findIndex(
      (camera) => camera.id === selectedCameraId,
    );
    const next = cameras[(currentIndex + 1) % cameras.length];
    if (next) setSelectedCameraId(next.id);
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || scannerLocked) return;
    const value = manualCode.trim();
    if (!value) {
      validation.showIssues(
        [
          {
            fieldId: 'warehouse-scan-manual',
            message: 'Digite ou bipe o código do equipamento ou case.',
          },
        ],
        { form: event.currentTarget, title: 'Código obrigatório' },
      );
      return;
    }
    void scan({ mode, code: value, allowIncomplete: false });
  }

  function selectScanOption(option: WarehouseScanOption) {
    if (!canManage || scannerLocked) return;
    setSelectedUnitId(option.id);
    setSelectedUnit(option);
    void scan({
      mode,
      code: undefined,
      assetId: option.entityType === 'ASSET' ? option.id : undefined,
      caseId: option.entityType === 'CASE' ? option.id : undefined,
      allowIncomplete: false,
    });
  }

  const event = detail?.event;
  const controlledAllocations = (detail?.allocations ?? []).filter(
    (allocation) =>
      allocation.status !== 'CANCELADO' &&
      (mode === 'CHECKIN'
        ? allocation.status === 'RETIRADO'
        : allocation.status === 'ALOCADO' || allocation.status === 'RETIRADO'),
  );
  const progressCurrent =
    mode === 'CHECKOUT'
      ? (event?.checkedOutUnits ?? 0)
      : (event?.returnedUnits ?? 0) + (event?.damagedUnits ?? 0);
  const progressTotal =
    mode === 'CHECKOUT'
      ? (event?.demandedUnits ?? 0)
      : (event?.allocatedUnits ?? 0);
  const progressPercent =
    progressTotal > 0
      ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100))
      : 0;
  const lastAllocation =
    lastReading?.ok && lastReading.response.allocationId
      ? detail?.allocations.find(
          (allocation) => allocation.id === lastReading.response.allocationId,
        )
      : undefined;

  if (loading && !detail) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <ScanLine className="mx-auto size-8 animate-pulse text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">
            Carregando conferência...
          </p>
        </div>
      </div>
    );
  }

  if (!detail || !event) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/armazem?tab=expedicao">
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
        </Button>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error ?? 'Evento não encontrado.'}
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-8">
      <Card className="sv-surface sv-spotlight-cone min-w-0 gap-0 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="mb-3 rounded-full"
            >
              <Link to={`/armazem/expedicao/${event.eventId}`}>
                <ArrowLeft className="size-4" />
                Voltar para expedição
              </Link>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <span className="sv-stencil rounded-full border border-amber-300/70 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                {event.eventCode}
              </span>
              <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
                {event.eventName}
              </h1>
              <WarehouseDispatchStatusBadge status={event.dispatchStatus} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {event.clientDisplayName} · {event.venueName} ·{' '}
              {event.venueCityUf}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Janela logística:{' '}
              {event.logisticsDepartureAt && event.logisticsReturnAt
                ? `${formatDateTime(event.logisticsDepartureAt)} → ${formatDateTime(event.logisticsReturnAt)}`
                : 'pendente'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={cameraOpen ? 'outline' : 'default'}
              size="sm"
              disabled={!canManage || scannerLocked}
              title={scannerLocked ? scannerLockMessage : undefined}
              onClick={() => (cameraOpen ? closeCamera() : openCamera())}
            >
              {cameraOpen ? (
                <CameraOff className="size-4" />
              ) : (
                <Camera className="size-4" />
              )}
              {cameraOpen ? 'Fechar Câmera' : 'Ler QR com Câmera'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSoundEnabled((current) => !current)}
              aria-pressed={soundEnabled}
            >
              {soundEnabled ? (
                <Volume2 className="size-4" />
              ) : (
                <VolumeX className="size-4" />
              )}
              {soundEnabled ? 'Som ligado' : 'Mudo'}
            </Button>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>
              {mode === 'CHECKOUT' ? 'Saída' : 'Retorno'} {progressCurrent}/
              {progressTotal}
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="mt-3 grid w-full grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/20 p-1 sm:w-fit">
          {[
            { id: 'CHECKOUT' as const, label: 'Saída (Check-out)' },
            { id: 'CHECKIN' as const, label: 'Retorno (Check-in)' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={scannerLocked}
              title={scannerLocked ? scannerLockMessage : undefined}
              onClick={() => {
                if (scannerLocked) return;
                setMode(item.id);
                setLastReading(null);
                setSelectedUnit(null);
                setSelectedUnitId(null);
              }}
              aria-pressed={mode === item.id}
              className={cn(
                'min-h-11 rounded-lg px-3 text-xs font-medium sm:text-sm',
                scannerLocked && 'cursor-not-allowed opacity-60',
                mode === item.id
                  ? item.id === 'CHECKIN'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500 text-slate-950'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </Card>

      {scannerLocked && scannerEditingList ? (
        <div
          data-scanner-lock-banner="true"
          className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-xs"
        >
          <Lock className="mt-0.5 size-5 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <p className="font-bold">
              {`${scannerEditingList.listLabel} em edição pela Logística — separação bloqueada até o reenvio`}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-amber-900/90">
              Leitura por câmera/QR, leitor USB, digitação, seleção na lista e
              conferência por quantidade estão desabilitadas até o reenvio da
              lista.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {!canManage ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Seu perfil permite apenas visualizar a conferência. As leituras,
          saídas e retornos exigem a permissão de gerenciamento do Armazém.
        </div>
      ) : null}

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="sv-surface min-w-0 gap-0 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <ScanLine className="size-4 text-amber-600" />
            <h2 className="text-sm font-bold text-zinc-900">
              Conferência de equipamentos e cases (Câmera QR · Leitor USB/BT ·
              Digitação · Lista)
            </h2>
          </div>

          <div className="mt-3 space-y-3">
            {cameraOpen ? (
              <div className="space-y-2">
                <div className="relative mx-auto min-h-56 w-full max-w-md overflow-hidden rounded-xl border border-border bg-black">
                  <div
                    id="warehouse-qr-reader"
                    className="w-full [&_video]:h-auto [&_video]:w-full"
                  />
                  {cameraStarting ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 px-4 text-center text-xs text-white">
                      <Loader2 className="size-6 animate-spin" />
                      Iniciando câmera...
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {cameraRunning ? (
                    <Badge variant="success">Câmera ativa</Badge>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10"
                    onClick={closeCamera}
                  >
                    <CameraOff className="size-4" />
                    Fechar câmera
                  </Button>
                  {cameras.length > 1 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-10"
                      onClick={cycleCamera}
                    >
                      <RefreshCw className="size-4" />
                      Trocar câmera
                    </Button>
                  ) : null}
                  {cameraError ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-10"
                      onClick={retryCamera}
                    >
                      <RefreshCw className="size-4" />
                      Tentar novamente
                    </Button>
                  ) : null}
                </div>
                {cameras.length > 1 ? (
                  <div className="space-y-1">
                    <Label htmlFor="warehouse-camera-select">Câmera</Label>
                    <Select
                      id="warehouse-camera-select"
                      value={selectedCameraId}
                      onChange={(event) =>
                        setSelectedCameraId(event.target.value)
                      }
                      aria-label="Selecionar câmera"
                    >
                      <option value="">Câmera padrão</option>
                      {cameras.map((camera) => (
                        <option key={camera.id} value={camera.id}>
                          {camera.label || 'Câmera'}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>
            ) : null}
            {cameraError ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {cameraError}
              </div>
            ) : null}

            <form
              noValidate
              onSubmit={submitManual}
              className="rounded-xl border border-border/70 bg-muted/10 p-3"
            >
              <Label htmlFor="warehouse-scan-manual">
                Código do equipamento ou case (bipe no leitor USB/Bluetooth ou
                digite)
              </Label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <Input
                  ref={manualInputRef}
                  id="warehouse-scan-manual"
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  placeholder="LED-0001 ou LED-C001"
                  autoComplete="off"
                  className="font-mono"
                  disabled={!canManage || scannerLocked}
                  title={scannerLocked ? scannerLockMessage : undefined}
                />
                <Button
                  type="submit"
                  className="min-h-11 shrink-0"
                  disabled={!canManage || scanning || scannerLocked}
                  title={scannerLocked ? scannerLockMessage : undefined}
                >
                  {scanning ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Keyboard className="size-4" />
                  )}
                  Confirmar
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Checkbox
                  id="warehouse-scan-continuous"
                  checked={continuous}
                  disabled={!canManage || scannerLocked}
                  title={scannerLocked ? scannerLockMessage : undefined}
                  onCheckedChange={(checked) => setContinuous(checked === true)}
                />
                <Label htmlFor="warehouse-scan-continuous">
                  Modo leitor contínuo (manter foco)
                </Label>
              </div>
            </form>

            <div className="rounded-xl border border-border/70 bg-muted/10 p-3">
              <Label htmlFor="warehouse-scan-select">
                Ou selecione na lista
              </Label>
              <div className="mt-1.5">
                <SearchableSelect
                  id="warehouse-scan-select"
                  value={selectedUnitId}
                  selectedOption={
                    selectedUnit
                      ? {
                          value: selectedUnit.id,
                          label: selectedUnit.code,
                          searchText: `${selectedUnit.code} ${selectedUnit.modelName}`,
                          meta: selectedUnit,
                        }
                      : null
                  }
                  onChange={(_, option) => {
                    const selected = option?.meta as
                      | WarehouseScanOption
                      | undefined;
                    if (selected) selectScanOption(selected);
                  }}
                  placeholder="Buscar por código, serial ou modelo..."
                  searchPlaceholder="Digite código, serial ou modelo..."
                  loadOptions={async (query) => {
                    const response = await listWarehouseScanOptions(eventId!, {
                      mode,
                      q: query || undefined,
                      limit: 30,
                    });
                    return {
                      options: response.items.map((item) => ({
                        value: item.id,
                        label: item.code,
                        searchText: `${item.code} ${item.modelName} ${item.serialNumber ?? ''} ${item.categoryName ?? ''} ${item.warehouse?.name ?? ''} ${item.warehouse?.city ?? ''}`,
                        meta: item,
                      })),
                      hasMore: response.items.length >= 30,
                    };
                  }}
                  renderOption={(option) => {
                    const item = option.meta as WarehouseScanOption;
                    return (
                      <span className="flex min-w-0 items-center gap-3">
                        <WarehouseModelImage
                          path={item.thumbPath}
                          alt={item.modelName}
                          className="size-9 rounded-md"
                          icon={item.entityType === 'CASE' ? 'case' : 'item'}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold">
                              {item.code}
                            </span>
                            <Badge
                              variant={
                                item.availabilityStatus === 'ALLOCATED'
                                  ? 'warning'
                                  : 'success'
                              }
                            >
                              {item.availabilityStatus === 'ALLOCATED'
                                ? 'Já separado'
                                : 'Disponível no armazém'}
                            </Badge>
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                            {item.modelName}
                            {item.serialNumber ? ` · ${item.serialNumber}` : ''}
                          </span>
                          {item.warehouse ? (
                            <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                              {item.warehouse.name} · {item.warehouse.city}/
                              {item.warehouse.state}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    );
                  }}
                  emptyMessage="Nenhum item compatível com a lista deste evento."
                  disabled={!canManage || scannerLocked}
                  aria-label="Selecionar equipamento ou case para conferência"
                />
              </div>
            </div>

            {lastReading ? (
              <div
                className={cn(
                  'rounded-xl border p-3',
                  lastReading.ok
                    ? 'border-emerald-200 bg-emerald-50'
                    : 'border-red-200 bg-red-50',
                )}
              >
                <div className="flex items-start gap-2">
                  {lastReading.ok ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-700" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        'text-sm font-semibold',
                        lastReading.ok ? 'text-emerald-900' : 'text-red-900',
                      )}
                    >
                      {lastReading.ok
                        ? 'Leitura concluída'
                        : 'Leitura não concluída'}
                    </p>
                    <p
                      className={cn(
                        'mt-1 text-xs',
                        lastReading.ok ? 'text-emerald-800' : 'text-red-800',
                      )}
                    >
                      {lastReading.ok
                        ? lastReading.response.message
                        : lastReading.message}
                    </p>
                    {lastReading.ok ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {lastReading.response.action === 'CHECKED_IN'
                            ? 'Check-in'
                            : lastReading.response.action ===
                                'ALLOCATED_AND_CHECKED_OUT'
                              ? 'Alocado + check-out'
                              : 'Check-out'}
                        </Badge>
                        <span className="font-mono text-xs">
                          {lastReading.response.code}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {lastReading.response.modelName}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
                {lastReading.ok &&
                lastReading.response.action !== 'CHECKED_IN' &&
                lastAllocation?.status === 'RETIRADO' &&
                canManage ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 min-h-10 border-red-200 bg-white/70 text-red-700"
                    onClick={() => setDamageAllocation(lastAllocation)}
                    disabled={scannerLocked}
                    title={scannerLocked ? scannerLockMessage : undefined}
                  >
                    <Wrench className="size-4" />
                    Registrar avaria
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card className="sv-surface min-w-0 gap-0 rounded-3xl p-4">
            <h2 className="text-sm font-bold text-zinc-900">
              Equipamentos e cases (código/QR)
            </h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Acompanhamento vivo por demanda.
            </p>
            <div className="mt-3 space-y-3">
              {detail.demands.filter((demand) => demand.trackByAsset).length ===
              0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Nenhum equipamento ou case com código individual.
                </p>
              ) : (
                detail.demands
                  .filter((demand) => demand.trackByAsset)
                  .map((demand) => {
                    const allocations = controlledAllocations.filter(
                      (allocation) => allocation.demandId === demand.id,
                    );
                    return (
                      <div
                        key={demand.id}
                        className="rounded-lg border border-border/60 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <p className="min-w-0 truncate text-xs font-medium">
                            {demand.itemModelName ?? demand.caseModelName}
                          </p>
                          <Badge variant="outline">
                            {allocations.length}/{demand.quantity}
                          </Badge>
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {allocations.length === 0 ? (
                            <p className="text-[11px] text-muted-foreground">
                              Nenhuma unidade conferida neste modo.
                            </p>
                          ) : (
                            allocations.map((allocation) => (
                              <ScanAllocationCard
                                key={allocation.id}
                                allocation={allocation}
                                canManage={canManage}
                                locked={scannerLocked}
                                lockTitle={scannerLockMessage}
                                expanded={expandedCaseId === allocation.id}
                                onToggle={() =>
                                  setExpandedCaseId((current) =>
                                    current === allocation.id
                                      ? null
                                      : allocation.id,
                                  )
                                }
                                onDamage={setDamageAllocation}
                              />
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </Card>

          <Card className="sv-surface min-w-0 gap-0 rounded-3xl p-4">
            <h2 className="text-sm font-bold text-zinc-900">
              Itens por quantidade
            </h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Nome × quantidade, sem código individual.
            </p>
            <div className="mt-3">
              <BulkQuantityPanel
                demands={detail.demands}
                mode={mode}
                canManage={canManage}
                locked={scannerLocked}
                lockMessage={scannerLockMessage}
                onSaved={(message) => {
                  setNotice(message);
                  void load();
                }}
              />
            </div>
          </Card>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-lg"
        >
          <span className="min-w-0">{notice}</span>
          <button
            type="button"
            className="shrink-0 text-xs underline"
            onClick={() => setNotice(null)}
          >
            Fechar
          </button>
        </div>
      ) : null}

      <Dialog
        open={Boolean(pendingIncomplete)}
        onOpenChange={(open) => {
          if (!open) setPendingIncomplete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar saída de case incompleto</DialogTitle>
          </DialogHeader>
          <DialogBody className="text-sm text-muted-foreground">
            O case está incompleto. Deseja confirmar a saída mesmo assim? A
            pendência ficará registrada no histórico do case.
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingIncomplete(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                const pending = pendingIncomplete;
                setPendingIncomplete(null);
                if (pending) void scan(pending);
              }}
            >
              Confirmar saída
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LogisticsDamageDialog
        open={Boolean(damageAllocation)}
        onOpenChange={(open) => {
          if (!open) setDamageAllocation(null);
        }}
        allocation={damageAllocation}
        onSaved={(message) => {
          setDamageAllocation(null);
          setNotice(message);
          void load();
        }}
      />
    </div>
  );
}
