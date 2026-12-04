import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Trash2,
} from 'lucide-react';
import { AuthenticatedAssetImage } from './asset-image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Align = 'left' | 'center' | 'right';
type Float = 'none' | 'left' | 'right';

function moveNode(editor: NodeViewProps['editor'], pos: number, direction: -1 | 1) {
  const { state, view } = editor;
  const node = state.doc.nodeAt(pos);

  if (!node) return;

  const resolved = state.doc.resolve(pos);
  const parent = resolved.parent;
  const index = resolved.index();
  const targetIndex = index + direction;

  if (targetIndex < 0 || targetIndex >= parent.childCount) return;

  const children: ProseMirrorNode[] = [];
  parent.forEach((child) => children.push(child));
  children.splice(index, 1);
  children.splice(targetIndex, 0, node);

  const transaction = state.tr.replaceWith(
    resolved.start(),
    resolved.end(),
    Fragment.fromArray(children),
  );
  view.dispatch(transaction);
}

function ContractImageNodeView(props: NodeViewProps) {
  const { node, updateAttributes, selected, deleteNode, getPos, editor } = props;
  const assetId = node.attrs.assetId as string | null;
  const widthPercent = Number(node.attrs.widthPercent ?? 60);
  const align = (node.attrs.align ?? 'center') as Align;
  const float = (node.attrs.float ?? 'none') as Float;
  const caption = String(node.attrs.caption ?? '');

  const widthStyle = `${Math.min(100, Math.max(15, widthPercent))}%`;

  return (
    <NodeViewWrapper
      className={cn('contract-image-node my-3 flow-root')}
      data-drag-handle
    >
      <div
        contentEditable={false}
        className={cn(
          'relative space-y-2 rounded-xl',
          selected && 'ring-2 ring-primary/40 ring-offset-4',
        )}
        style={{
          width: widthStyle,
          float: float === 'none' ? undefined : float,
          marginLeft: float === 'none' && align !== 'left' ? 'auto' : undefined,
          marginRight: float === 'none' && align !== 'right' ? 'auto' : undefined,
          marginBottom: '0.75rem',
        }}
      >
        <AuthenticatedAssetImage
          assetId={assetId}
          alt={caption || 'Imagem do contrato'}
          className="max-w-full rounded-md"
          style={{ width: '100%', height: 'auto' }}
        />

        {caption ? (
          <p className="text-center text-xs text-muted-foreground">{caption}</p>
        ) : null}
      </div>

      {selected ? (
        <div
          className="clear-both w-full max-w-md space-y-2 rounded-lg border border-border/70 bg-background p-2 text-foreground shadow-lg"
          contentEditable={false}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="flex items-center gap-2">
            <span className="w-14 text-[11px] font-medium text-muted-foreground">
              Largura
            </span>
            <input
              type="range"
              min={15}
              max={100}
              value={widthPercent}
              onChange={(event) =>
                updateAttributes({ widthPercent: Number(event.target.value) })
              }
              className="min-w-0 flex-1 accent-foreground"
            />
            <Input
              type="number"
              min={15}
              max={100}
              value={widthPercent}
              onChange={(event) =>
                updateAttributes({
                  widthPercent: Math.min(100, Math.max(15, Number(event.target.value))),
                })
              }
              className="h-8 w-16 text-xs"
              aria-label="Largura da imagem em porcentagem"
            />
            <span className="text-xs text-muted-foreground">%</span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[
              { value: 'left' as const, icon: AlignLeft, label: 'Alinhar à esquerda' },
              { value: 'center' as const, icon: AlignCenter, label: 'Centralizar' },
              { value: 'right' as const, icon: AlignRight, label: 'Alinhar à direita' },
            ].map((option) => (
              <Button
                key={option.value}
                type="button"
                variant={align === option.value ? 'default' : 'outline'}
                size="icon-sm"
                aria-label={option.label}
                onClick={() =>
                  updateAttributes({ align: option.value, float: 'none' })
                }
              >
                <option.icon className="size-4" />
              </Button>
            ))}
            <span className="mx-1 h-6 w-px bg-border" />
            <Button
              type="button"
              variant={float === 'left' ? 'default' : 'outline'}
              size="sm"
              onClick={() => updateAttributes({ float: 'left' })}
            >
              Flutuar à esquerda
            </Button>
            <Button
              type="button"
              variant={float === 'right' ? 'default' : 'outline'}
              size="sm"
              onClick={() => updateAttributes({ float: 'right' })}
            >
              Flutuar à direita
            </Button>
            {float !== 'none' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updateAttributes({ float: 'none' })}
              >
                Sem flutuação
              </Button>
            ) : null}
            <span className="mx-1 h-6 w-px bg-border" />
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Mover imagem para cima"
              onClick={() => moveNode(editor, getPos() ?? -1, -1)}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Mover imagem para baixo"
              onClick={() => moveNode(editor, getPos() ?? -1, 1)}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Remover imagem"
              className="ml-auto text-muted-foreground hover:text-red-600"
              onClick={() => deleteNode()}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>

          <Input
            value={caption}
            onChange={(event) => updateAttributes({ caption: event.target.value })}
            placeholder="Legenda opcional"
            className="h-8 text-xs"
            aria-label="Legenda da imagem"
          />
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

export const ContractImage = Node.create({
  name: 'contractImage',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      assetId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-asset-id'),
        renderHTML: (attributes) =>
          attributes.assetId ? { 'data-asset-id': attributes.assetId } : {},
      },
      widthPercent: {
        default: 60,
        parseHTML: (element) => Number(element.getAttribute('data-asset-width') ?? 60),
        renderHTML: (attributes) => ({
          'data-asset-width': String(attributes.widthPercent ?? 60),
        }),
      },
      align: {
        default: 'center',
        parseHTML: (element) => element.getAttribute('data-asset-align') ?? 'center',
        renderHTML: (attributes) => ({
          'data-asset-align': attributes.align ?? 'center',
        }),
      },
      float: {
        default: 'none',
        parseHTML: (element) => element.getAttribute('data-asset-float') ?? 'none',
        renderHTML: (attributes) => ({
          'data-asset-float': attributes.float ?? 'none',
        }),
      },
      caption: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-asset-caption') ?? '',
        renderHTML: (attributes) => ({
          'data-asset-caption': attributes.caption ?? '',
          alt: attributes.caption ?? '',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[data-asset-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ContractImageNodeView);
  },
});
