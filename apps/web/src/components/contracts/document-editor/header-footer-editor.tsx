import type { ContractVariable } from '@portalone/shared';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import {
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  TextStyle,
} from '@tiptap/extension-text-style';
import { Highlight } from '@tiptap/extension-highlight';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Underline,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { VariablePickerButton } from './variable-picker';

const MINI_EXTENSIONS = [
  StarterKit.configure({
    heading: false,
    codeBlock: false,
    blockquote: false,
    horizontalRule: false,
  }),
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  Highlight,
  TextAlign.configure({ types: ['paragraph'] }),
];

export function HeaderFooterEditor({
  label,
  value,
  onChange,
  variables,
  placeholder,
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange: (html: string) => void;
  variables: ContractVariable[];
  placeholder: string;
  readOnly?: boolean;
}) {
  const editor = useEditor({
    extensions: MINI_EXTENSIONS,
    content: value,
    editable: !readOnly,
    editorProps: {
      attributes: {
        class:
          'contract-mini-prose min-h-10 px-2 py-1 text-xs outline-none [&_p]:m-0',
        'data-placeholder': placeholder,
      },
    },
    onUpdate: ({ editor: current }) => {
      onChange(current.getHTML());
    },
  });

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
          {label}
        </span>
        {editor && !readOnly ? (
          <div className="flex flex-wrap items-center gap-0.5">
            <Button
              type="button"
              variant={editor.isActive('bold') ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Negrito no ${label.toLowerCase()}`}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <Bold className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant={editor.isActive('italic') ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Itálico no ${label.toLowerCase()}`}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <Italic className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant={editor.isActive('underline') ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Sublinhado no ${label.toLowerCase()}`}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <Underline className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant={editor.isActive({ textAlign: 'left' }) ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Alinhar ${label.toLowerCase()} à esquerda`}
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
            >
              <AlignLeft className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant={editor.isActive({ textAlign: 'center' }) ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Centralizar ${label.toLowerCase()}`}
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
            >
              <AlignCenter className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant={editor.isActive({ textAlign: 'right' }) ? 'default' : 'ghost'}
              size="icon-sm"
              aria-label={`Alinhar ${label.toLowerCase()} à direita`}
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
            >
              <AlignRight className="size-3.5" />
            </Button>
            <VariablePickerButton
              variables={variables}
              compact
              label={`Inserir variável no ${label.toLowerCase()}`}
              onInsert={(key) => {
                editor.chain().focus().insertContent(`{{${key}}}`).run();
              }}
            />
          </div>
        ) : null}
      </div>

      <div className="rounded-md border border-dashed border-border/80 bg-muted/10 px-1 py-0.5">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
