import { useEffect, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import QRCode from 'qrcode';
import { AlignCenter, AlignLeft, AlignRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type Align = 'left' | 'center' | 'right';

function ContractQrNodeView(props: NodeViewProps) {
  const { node, updateAttributes, selected, deleteNode } = props;
  const content = String(node.attrs.content ?? '');
  const caption = String(node.attrs.caption ?? '');
  const size = Number(node.attrs.size ?? 120);
  const align = (node.attrs.align ?? 'center') as Align;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (!content.trim()) {
      setPreviewUrl(null);
      return;
    }

    void QRCode.toDataURL(content, {
      width: Math.min(320, Math.max(64, size)),
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setPreviewUrl(url);
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      });

    return () => {
      active = false;
    };
  }, [content, size]);

  return (
    <NodeViewWrapper
      className={cn(
        'contract-qr-node my-3',
        selected && 'rounded-xl ring-2 ring-primary/40 ring-offset-4',
      )}
      style={{ textAlign: align }}
      data-drag-handle
    >
      <div contentEditable={false} className="inline-block max-w-full space-y-2 text-left">
        <div style={{ textAlign: align }}>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={caption || 'QR Code do contrato'}
              width={Math.min(320, Math.max(64, size))}
              height={Math.min(320, Math.max(64, size))}
              className="inline-block"
              draggable={false}
            />
          ) : (
            <div className="inline-flex size-24 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              QR Code
            </div>
          )}
          {caption ? (
            <p className="mt-1 text-center text-xs text-muted-foreground">{caption}</p>
          ) : null}
        </div>

        {selected ? (
          <div
            className="w-72 max-w-[75vw] space-y-3 rounded-lg border border-border/70 bg-background p-3 text-foreground shadow-lg"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="space-y-1.5">
              <Label htmlFor="qr-node-content" className="text-xs">
                Conteúdo do QR Code
              </Label>
              <Input
                id="qr-node-content"
                value={content}
                onChange={(event) => updateAttributes({ content: event.target.value })}
                className="h-8 text-xs"
                placeholder="URL, PIX, texto ou {{variavel}}"
              />
            </div>

            <div className="grid grid-cols-[1fr_100px] gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="qr-node-caption" className="text-xs">
                  Legenda
                </Label>
                <Input
                  id="qr-node-caption"
                  value={caption}
                  onChange={(event) => updateAttributes({ caption: event.target.value })}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qr-node-size" className="text-xs">
                  Tamanho (px)
                </Label>
                <Input
                  id="qr-node-size"
                  type="number"
                  min={64}
                  max={320}
                  value={size}
                  onChange={(event) =>
                    updateAttributes({
                      size: Math.min(320, Math.max(64, Number(event.target.value))),
                    })
                  }
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-1">
              {[
                { value: 'left' as const, icon: AlignLeft, label: 'Alinhar QR à esquerda' },
                { value: 'center' as const, icon: AlignCenter, label: 'Centralizar QR' },
                { value: 'right' as const, icon: AlignRight, label: 'Alinhar QR à direita' },
              ].map((option) => (
                <Button
                  key={option.value}
                  type="button"
                  variant={align === option.value ? 'default' : 'outline'}
                  size="icon-sm"
                  aria-label={option.label}
                  onClick={() => updateAttributes({ align: option.value })}
                >
                  <option.icon className="size-4" />
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="ml-auto text-muted-foreground hover:text-red-600"
                onClick={() => deleteNode()}
                aria-label="Remover QR Code"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </NodeViewWrapper>
  );
}

export const ContractQr = Node.create({
  name: 'contractQr',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      content: {
        default: 'https://',
        parseHTML: (element) => element.getAttribute('data-qr-content') ?? '',
        renderHTML: (attributes) => ({
          'data-qr-content': attributes.content ?? '',
        }),
      },
      caption: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-qr-caption') ?? '',
        renderHTML: (attributes) => ({
          'data-qr-caption': attributes.caption ?? '',
        }),
      },
      size: {
        default: 120,
        parseHTML: (element) => Number(element.getAttribute('data-qr-size') ?? 120),
        renderHTML: (attributes) => ({
          'data-qr-size': String(attributes.size ?? 120),
        }),
      },
      align: {
        default: 'center',
        parseHTML: (element) => element.getAttribute('data-qr-align') ?? 'center',
        renderHTML: (attributes) => ({
          'data-qr-align': attributes.align ?? 'center',
        }),
      },
      contractQr: {
        default: 'true',
        parseHTML: () => 'true',
        renderHTML: () => ({ 'data-contract-qr': 'true' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[data-contract-qr="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ContractQrNodeView);
  },
});
