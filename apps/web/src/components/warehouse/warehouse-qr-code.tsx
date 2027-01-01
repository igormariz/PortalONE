import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function WarehouseQrImage({
  code,
  alt,
  className,
}: {
  code: string;
  alt: string;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    setDataUrl(null);
    void QRCode.toDataURL(code, {
      width: 256,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div
      className={className}
      data-quantity-model-qr={code}
      aria-label={`QR Code ${alt}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Code ${alt}`}
          data-quantity-model-qr-image="true"
          className="size-full object-contain"
        />
      ) : (
        <span className="flex size-full items-center justify-center text-center text-[8px] leading-tight text-zinc-400">
          {error ? 'Falha no QR' : 'QR...'}
        </span>
      )}
    </div>
  );
}

export function WarehouseQrCode({
  code,
  modelName,
}: {
  code: string;
  modelName: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    setDataUrl(null);
    void QRCode.toDataURL(code, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [code]);

  function download() {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${code}.png`;
    link.click();
  }

  function print() {
    if (!dataUrl) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const image = printWindow.document.createElement('img');
    image.src = dataUrl;
    image.style.width = '260px';
    image.style.height = '260px';

    const codeLine = printWindow.document.createElement('p');
    codeLine.textContent = code;
    codeLine.style.fontFamily = 'monospace';
    codeLine.style.fontSize = '22px';
    codeLine.style.fontWeight = '700';
    codeLine.style.margin = '8px 0 2px';

    const modelLine = printWindow.document.createElement('p');
    modelLine.textContent = modelName;
    modelLine.style.fontSize = '13px';
    modelLine.style.margin = '0';

    const wrapper = printWindow.document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.flexDirection = 'column';
    wrapper.style.alignItems = 'center';
    wrapper.style.fontFamily = 'Arial, sans-serif';
    wrapper.append(image, codeLine, modelLine);

    printWindow.document.body.style.margin = '24px';
    printWindow.document.body.append(wrapper);
    printWindow.document.title = code;
    printWindow.focus();
    printWindow.print();
  }

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-border/70 bg-muted/10 p-3">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">QR Code para conferência</p>
          <p className="text-[11px] text-muted-foreground">
            Use a câmera do celular ou o leitor do Armazém.
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-1.5 sm:shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={download}
            disabled={!dataUrl}
            className="min-w-0 text-xs sm:text-sm"
          >
            <Download className="size-4 shrink-0" />
            Baixar QR (PNG)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={print}
            disabled={!dataUrl}
            className="min-w-0 text-xs sm:text-sm"
          >
            <Printer className="size-4 shrink-0" />
            Imprimir etiqueta
          </Button>
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR Code ${code}`}
            className="size-28 shrink-0 rounded-lg bg-white p-1"
          />
        ) : (
          <div className="flex size-28 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-[10px] text-muted-foreground">
            {error ? 'Falha ao gerar QR' : 'Gerando QR...'}
          </div>
        )}
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold">{code}</p>
          <p className="truncate text-xs text-muted-foreground">{modelName}</p>
        </div>
      </div>
    </div>
  );
}
