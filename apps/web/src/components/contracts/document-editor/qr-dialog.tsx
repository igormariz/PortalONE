import { useEffect, useState, type FormEvent } from 'react';
import { AlignCenter, AlignLeft, AlignRight, QrCode } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { cn } from '@/lib/utils';

export type QrInsertOptions = {
  content: string;
  caption: string;
  size: number;
  align: 'left' | 'center' | 'right';
};

export function QrInsertDialog({
  open,
  onOpenChange,
  onInsert,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (options: QrInsertOptions) => void;
}) {
  const validation = useFormValidation();
  const [content, setContent] = useState('https://');
  const [caption, setCaption] = useState('');
  const [size, setSize] = useState('120');
  const [align, setAlign] = useState<'left' | 'center' | 'right'>('center');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setContent('https://');
    setCaption('');
    setSize('120');
    setAlign('center');
    setError(null);
  }, [open]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsedSize = Number(size);
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'contract-qr-content': 'Conteúdo do QR Code',
        'contract-qr-size': 'Tamanho do QR Code',
      },
      custom: [
        ...(!Number.isFinite(parsedSize) || parsedSize < 64 || parsedSize > 320
          ? [
              {
                fieldId: 'contract-qr-size',
                message: 'O tamanho deve estar entre 64 e 320 px.',
              },
            ]
          : []),
      ],
    });

    if (validation.showIssues(issues, { form })) {
      return;
    }

    setError(null);
    onInsert({
      content: content.trim(),
      caption: caption.trim(),
      size: parsedSize,
      align,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-4" />
            Inserir QR Code
          </DialogTitle>
          <DialogDescription>
            Use uma URL, chave PIX, texto ou uma variável dinâmica como{' '}
            <code>{'{{local.google_maps}}'}</code>.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="contract-qr-content">Conteúdo *</Label>
              <Input
                id="contract-qr-content"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="https://... ou {{variavel}}"
                required
              />
            </div>

            <div className="grid grid-cols-[1fr_110px] gap-3">
              <div className="space-y-2">
                <Label htmlFor="contract-qr-caption">Legenda</Label>
                <Input
                  id="contract-qr-caption"
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="Opcional"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contract-qr-size">Tamanho (px)</Label>
                <Input
                  id="contract-qr-size"
                  type="number"
                  min={64}
                  max={320}
                  value={size}
                  onChange={(event) => setSize(event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Alinhamento</Label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'left' as const, icon: AlignLeft, label: 'Esquerda' },
                  { value: 'center' as const, icon: AlignCenter, label: 'Centro' },
                  { value: 'right' as const, icon: AlignRight, label: 'Direita' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setAlign(option.value)}
                    className={cn(
                      'flex min-h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium',
                      align === option.value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    <option.icon className="size-4" />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">
              <QrCode className="size-4" />
              Inserir QR Code
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
