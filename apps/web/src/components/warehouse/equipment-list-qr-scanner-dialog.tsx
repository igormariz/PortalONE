import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Loader2, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const QR_READER_ID = 'equipment-list-unit-qr-reader';

function describeCameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  const normalized = `${name} ${message}`;
  if (/NotAllowedError|PermissionDeniedError|Permission denied/i.test(normalized)) {
    return 'Permissão de câmera negada pelo navegador. Libere o acesso à câmera ou digite o ID do item.';
  }
  if (/NotFoundError|DevicesNotFoundError|No camera/i.test(normalized)) {
    return 'Nenhuma câmera foi encontrada neste dispositivo. Digite o ID do item.';
  }
  if (/NotReadableError|TrackStartError|in use/i.test(normalized)) {
    return 'A câmera está em uso por outro aplicativo. Feche o outro uso ou digite o ID do item.';
  }
  return 'Não foi possível acessar a câmera. Use um navegador atualizado ou digite o ID do item.';
}

export function EquipmentListQrScannerDialog({
  open,
  onOpenChange,
  onDecoded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDecoded: (code: string) => void;
}) {
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>(
    [],
  );
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [cameraRetry, setCameraRetry] = useState(0);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const sessionRef = useRef(0);
  const cooldownRef = useRef(0);
  const onDecodedRef = useRef(onDecoded);

  useEffect(() => {
    onDecodedRef.current = onDecoded;
  }, [onDecoded]);

  const disposeScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    const video = document.querySelector<HTMLVideoElement>(
      `#${QR_READER_ID} video`,
    );
    if (video) {
      try {
        video.pause();
      } catch {
        // video can already be detached
      }
    }
    if (!scanner) return;
    try {
      await scanner.stop();
    } catch {
      // scanner may not have reached started state
    }
    try {
      scanner.clear();
    } catch {
      // container can already be cleared
    }
  }, []);

  const closeCamera = useCallback(() => {
    setCameraStarting(false);
    setCameraRunning(false);
    setCameraError(null);
    setCameras([]);
    sessionRef.current += 1;
    void disposeScanner();
  }, [disposeScanner]);

  useEffect(() => {
    if (!open) {
      closeCamera();
      return;
    }

    let cancelled = false;
    const session = sessionRef.current + 1;
    sessionRef.current = session;
    setCameraStarting(true);
    setCameraRunning(false);
    setCameraError(null);

    const handleDecoded = (decodedText: string) => {
      const now = Date.now();
      if (now - cooldownRef.current < 1200) return;
      cooldownRef.current = now;
      onDecodedRef.current(decodedText.trim());
    };

    async function tryStart(source: MediaTrackConstraints): Promise<boolean> {
      if (cancelled || session !== sessionRef.current) return false;
      const container = document.getElementById(QR_READER_ID);
      if (!container) throw new Error('CONTAINER_MISSING');
      container.replaceChildren();
      const scanner = new Html5Qrcode(QR_READER_ID);
      scannerRef.current = scanner;
      try {
        await scanner.start(
          source,
          {
            fps: 10,
            qrbox: (width: number, height: number) => {
              const minEdge = Math.min(width, height);
              const size = Math.max(60, Math.min(240, Math.floor(minEdge * 0.78)));
              return { width: size, height: size };
            },
          },
          handleDecoded,
          () => undefined,
        );
        return true;
      } catch (error) {
        scannerRef.current = null;
        try {
          await scanner.stop();
        } catch {
          // not started
        }
        try {
          scanner.clear();
        } catch {
          // already cleared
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

        let started = false;
        let lastError: unknown = null;
        const sources: MediaTrackConstraints[] = selectedCameraId
          ? [{ deviceId: { exact: selectedCameraId } }]
          : [{ facingMode: 'environment' }, { facingMode: 'user' }];

        for (const source of sources) {
          try {
            started = await tryStart(source);
            if (started) break;
          } catch (error) {
            lastError = error;
          }
        }

        if (!started) {
          let available: Array<{ id: string; label: string }> = [];
          try {
            available = await Html5Qrcode.getCameras();
          } catch (error) {
            lastError ??= error;
          }
          if (available.length > 0) {
            setCameras(
              available.map((camera, index) => ({
                id: camera.id,
                label: camera.label || `Câmera ${index + 1}`,
              })),
            );
            const first = available[0];
            if (first) {
              try {
                started = await tryStart({ deviceId: { exact: first.id } });
              } catch (error) {
                lastError = error;
              }
            }
          }
        }

        if (!started) {
          throw lastError ?? new Error('NoCamera');
        }
        if (cancelled || session !== sessionRef.current) {
          await disposeScanner();
          return;
        }

        const video = document.querySelector<HTMLVideoElement>(
          `#${QR_READER_ID} video`,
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
        setCameraRunning(true);
        setCameraStarting(false);
      } catch (error) {
        if (cancelled || session !== sessionRef.current) return;
        setCameraStarting(false);
        setCameraRunning(false);
        if (error instanceof Error && error.message === 'INSECURE_CONTEXT') {
          setCameraError(
            'A câmera exige conexão segura (HTTPS). Acesse o PortalONE por HTTPS ou digite o ID do item.',
          );
        } else if (
          error instanceof Error &&
          error.message === 'MEDIA_DEVICES_UNAVAILABLE'
        ) {
          setCameraError(
            'Este navegador não oferece acesso à câmera. Digite o ID do item.',
          );
        } else {
          setCameraError(describeCameraError(error));
        }
      }
    }

    void run();

    return () => {
      cancelled = true;
      sessionRef.current += 1;
      void disposeScanner();
    };
  }, [open, selectedCameraId, cameraRetry, closeCamera, disposeScanner]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeCamera();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-lg" data-unit-qr-dialog="true">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-5 text-amber-600" />
            Ler QR Code
          </DialogTitle>
          <DialogDescription>
            Aponte a câmera para o QR Code do case ou equipamento. A leitura
            válida abre imediatamente a confirmação do item.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div
            data-unit-qr-reader-container="true"
            className="relative mx-auto min-h-56 w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-black"
          >
            <div
              id={QR_READER_ID}
              className="w-full [&_video]:h-auto [&_video]:w-full"
            />
            {cameraStarting ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 px-4 text-center text-xs text-white">
                <Loader2 className="size-6 animate-spin" />
                Iniciando câmera...
              </div>
            ) : null}
          </div>
          {cameraError ? (
            <div
              data-unit-qr-error="true"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"
            >
              {cameraError}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500">
              {cameraRunning ? (
                <Badge variant="success">Câmera ativa</Badge>
              ) : (
                <Badge variant="outline">Aguardando câmera</Badge>
              )}
              <span>{cameras.length > 1 ? 'Várias câmeras disponíveis' : 'Leitura automática'}</span>
            </div>
          )}
          {cameras.length > 1 ? (
            <div className="flex flex-wrap justify-center gap-1.5">
              {cameras.map((camera) => (
                <Button
                  key={camera.id}
                  type="button"
                  variant={
                    camera.id === selectedCameraId ? 'default' : 'outline'
                  }
                  size="sm"
                  className="rounded-full"
                  onClick={() => setSelectedCameraId(camera.id)}
                >
                  {camera.label}
                </Button>
              ))}
            </div>
          ) : null}
          {cameraError ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 w-full rounded-xl"
              onClick={() => {
                setCameraError(null);
                setCameraRetry((current) => current + 1);
              }}
            >
              <RefreshCw className="size-4" />
              Tentar novamente
            </Button>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full rounded-xl sm:w-auto"
            onClick={() => {
              closeCamera();
              onOpenChange(false);
            }}
            data-unit-qr-close="true"
          >
            <CameraOff className="size-4" />
            Fechar câmera
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
