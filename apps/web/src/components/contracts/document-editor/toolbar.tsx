import type { ContractVariable } from '@portalone/shared';
import type { Editor } from '@tiptap/core';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Columns3,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  QrCode,
  Redo2,
  Rows3,
  SeparatorHorizontal,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { FONT_FAMILIES, FONT_SIZES, LINE_HEIGHTS } from './editor-extensions';
import { VariablePickerButton } from './variable-picker';

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? 'default' : 'ghost'}
      size="icon-sm"
      className="shrink-0"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

export function ContractEditorToolbar({
  editor,
  variables,
  onInsertPhoto,
  onInsertQr,
  onPreview,
}: {
  editor: Editor;
  variables: ContractVariable[];
  onInsertPhoto: () => void;
  onInsertQr: () => void;
  onPreview?: () => void;
}) {
  const blockType = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
      ? 'h2'
      : editor.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p';
  const fontSize = String(editor.getAttributes('textStyle').fontSize ?? '').replace(
    /pt$/i,
    '',
  );
  const lineHeight =
    editor.getAttributes('paragraph').lineHeight ??
    editor.getAttributes('heading').lineHeight ??
    '1';
  const fontFamily = String(
    editor.getAttributes('textStyle').fontFamily ?? '',
  ).replace(/['"]/g, '');
  const color = String(editor.getAttributes('textStyle').color ?? '#111827');

  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-card p-2 shadow-xs">
      <div className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
        <ToolbarButton
          label="Desfazer"
          disabled={!editor.can().chain().focus().undo().run()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Refazer"
          disabled={!editor.can().chain().focus().redo().run()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="size-4" />
        </ToolbarButton>

        <span className="mx-1 h-6 w-px shrink-0 bg-border" />

        <Select
          value={blockType}
          onChange={(event) => {
            const value = event.target.value;
            const chain = editor.chain().focus();

            if (value === 'p') {
              chain.setParagraph().run();
            } else {
              chain
                .setHeading({ level: Number(value.charAt(1)) as 1 | 2 | 3 })
                .run();
            }
          }}
          aria-label="Estilo do bloco"
          className="h-8 w-32 shrink-0 text-xs"
        >
          <option value="p">Parágrafo</option>
          <option value="h1">Título 1</option>
          <option value="h2">Título 2</option>
          <option value="h3">Título 3</option>
        </Select>

        <Select
          value={fontFamily}
          onChange={(event) => {
            const value = event.target.value;
            if (!value) {
              editor.chain().focus().unsetFontFamily().run();
            } else {
              editor.chain().focus().setFontFamily(value).run();
            }
          }}
          aria-label="Família da fonte"
          className="h-8 w-36 shrink-0 text-xs"
        >
          <option value="">Fonte</option>
          {FONT_FAMILIES.map((font) => (
            <option key={font.value} value={font.value}>
              {font.label}
            </option>
          ))}
        </Select>

        <Select
          value={fontSize}
          onChange={(event) => {
            if (event.target.value) {
              editor
                .chain()
                .focus()
                .setFontSize(`${event.target.value}pt`)
                .run();
            } else {
              editor.chain().focus().unsetFontSize().run();
            }
          }}
          aria-label="Tamanho da fonte"
          className="h-8 w-20 shrink-0 text-xs"
        >
          <option value="">Tam.</option>
          {FONT_SIZES.map((size) => (
            <option key={size} value={size}>
              {size} pt
            </option>
          ))}
        </Select>

        <span className="mx-1 h-6 w-px shrink-0 bg-border" />

        <ToolbarButton
          label="Negrito"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Itálico"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Sublinhado"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Tachado"
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="size-4" />
        </ToolbarButton>

        <label
          className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-medium text-muted-foreground"
          title="Cor do texto"
        >
          A
          <input
            type="color"
            value={color.startsWith('#') ? color : '#111827'}
            onChange={(event) =>
              editor.chain().focus().setColor(event.target.value).run()
            }
            className="size-5 cursor-pointer border-0 bg-transparent p-0"
            aria-label="Cor do texto"
          />
        </label>

        <label
          className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-medium text-muted-foreground"
          title="Cor de destaque"
        >
          Marca
          <input
            type="color"
            defaultValue="#fef08a"
            onChange={(event) =>
              editor
                .chain()
                .focus()
                .toggleHighlight({ color: event.target.value })
                .run()
            }
            className="size-5 cursor-pointer border-0 bg-transparent p-0"
            aria-label="Cor de destaque"
          />
        </label>

        <span className="mx-1 h-6 w-px shrink-0 bg-border" />

        <ToolbarButton
          label="Alinhar à esquerda"
          active={editor.isActive({ textAlign: 'left' })}
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        >
          <AlignLeft className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Centralizar"
          active={editor.isActive({ textAlign: 'center' })}
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        >
          <AlignCenter className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Alinhar à direita"
          active={editor.isActive({ textAlign: 'right' })}
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        >
          <AlignRight className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Justificar"
          active={editor.isActive({ textAlign: 'justify' })}
          onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        >
          <AlignJustify className="size-4" />
        </ToolbarButton>

        <Select
          value={String(lineHeight)}
          onChange={(event) =>
            editor.chain().focus().setLineHeight(event.target.value).run()
          }
          aria-label="Espaçamento entre linhas"
          className="h-8 w-20 shrink-0 text-xs"
        >
          {LINE_HEIGHTS.map((height) => (
            <option key={height} value={height}>
              {height}
            </option>
          ))}
        </Select>

        <span className="mx-1 h-6 w-px shrink-0 bg-border" />

        <ToolbarButton
          label="Lista com marcadores"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Lista numerada"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Diminuir recuo"
          onClick={() => editor.chain().focus().liftListItem('listItem').run()}
        >
          <IndentDecrease className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Aumentar recuo"
          onClick={() => editor.chain().focus().sinkListItem('listItem').run()}
        >
          <IndentIncrease className="size-4" />
        </ToolbarButton>

        <span className="mx-1 h-6 w-px shrink-0 bg-border" />

        <ToolbarButton
          label="Inserir tabela 3x3"
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        >
          <Table2 className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Adicionar linha"
          disabled={!editor.can().addRowAfter()}
          onClick={() => editor.chain().focus().addRowAfter().run()}
        >
          <Rows3 className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Adicionar coluna"
          disabled={!editor.can().addColumnAfter()}
          onClick={() => editor.chain().focus().addColumnAfter().run()}
        >
          <Columns3 className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Excluir linha"
          disabled={!editor.can().deleteRow()}
          onClick={() => editor.chain().focus().deleteRow().run()}
        >
          <span className="text-[10px] font-semibold">L−</span>
        </ToolbarButton>
        <ToolbarButton
          label="Excluir coluna"
          disabled={!editor.can().deleteColumn()}
          onClick={() => editor.chain().focus().deleteColumn().run()}
        >
          <span className="text-[10px] font-semibold">C−</span>
        </ToolbarButton>
        <ToolbarButton
          label="Excluir tabela"
          disabled={!editor.can().deleteTable()}
          onClick={() => editor.chain().focus().deleteTable().run()}
        >
          <Trash2 className="size-4" />
        </ToolbarButton>

        <span className="mx-1 h-6 w-px shrink-0 bg-border" />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() =>
            editor.chain().focus().insertContent({ type: 'pageBreak' }).run()
          }
        >
          <SeparatorHorizontal className="size-4" />
          Quebra de página
        </Button>

        <VariablePickerButton
          variables={variables}
          onInsert={(key) => {
            editor.chain().focus().insertContent(`{{${key}}}`).run();
          }}
        />
      </div>

      <div className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onInsertPhoto}
        >
          <ImagePlus className="size-4" />
          Inserir Foto
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onInsertQr}
        >
          <QrCode className="size-4" />
          Inserir QR Code
        </Button>

        {onPreview ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="shrink-0 lg:ml-auto"
            onClick={onPreview}
          >
            Pré-visualizar PDF A4
          </Button>
        ) : null}
      </div>
    </div>
  );
}
