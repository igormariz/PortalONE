import { useRef, useState, type CSSProperties } from 'react';
import type {
  ContractPageSettings,
  ContractVariable,
} from '@portalone/shared';
import { EditorContent, useEditor } from '@tiptap/react';
import { NodeSelection } from '@tiptap/pm/state';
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
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from '@tiptap/extension-table';
import { ImagePlus, Loader2, Settings2, X } from 'lucide-react';
import { useAuthenticatedAssetUrl } from '@/hooks/use-authenticated-asset-url';
import { uploadContractAsset } from '@/lib/resources';
import { getErrorMessage } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ContractImage } from './contract-image-node';
import { ContractQr } from './contract-qr-node';
import { PageBreak } from './editor-extensions';
import { HeaderFooterEditor } from './header-footer-editor';
import { PageSettingsPanel } from './page-settings-panel';
import { QrInsertDialog, type QrInsertOptions } from './qr-dialog';
import { ContractEditorToolbar } from './toolbar';

export type ContractDocumentValue = {
  bodyHtml: string;
  headerHtml: string;
  footerHtml: string;
  pageSettings: ContractPageSettings;
};

const EDITOR_EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      HTMLAttributes: {
        rel: 'noopener noreferrer nofollow',
        target: '_blank',
      },
    },
  }),
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Table.configure({ resizable: true }),
  TableRow,
  TableHeader,
  TableCell,
  ContractImage,
  ContractQr,
  PageBreak,
];

async function compressImage(file: File, maxDimension: number): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione uma imagem JPEG ou PNG.');
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  if (!context) {
    bitmap.close();
    throw new Error('Não foi possível processar a imagem.');
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Não foi possível converter a imagem.'));
      },
      'image/jpeg',
      0.86,
    );
  });

  return new File([blob], 'contrato.jpg', { type: 'image/jpeg' });
}

function backgroundObjectFit(
  fit: ContractPageSettings['backgroundFit'],
): CSSProperties['objectFit'] {
  if (fit === 'stretch') return 'fill';
  return fit;
}

export function ContractDocumentEditor({
  value,
  onChange,
  variables,
  onPreview,
  readOnly = false,
}: {
  value: ContractDocumentValue;
  onChange: (next: ContractDocumentValue) => void;
  variables: ContractVariable[];
  onPreview?: () => void;
  readOnly?: boolean;
}) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: EDITOR_EXTENSIONS,
    content: value.bodyHtml,
    editable: !readOnly,
    editorProps: {
      attributes: {
        class:
          'contract-editor-prose min-h-[520px] outline-none focus:outline-none',
      },
    },
    onUpdate: ({ editor: current }) => {
      onChange({ ...valueRef.current, bodyHtml: current.getHTML() });
    },
  });

  function emit(next: Partial<ContractDocumentValue>) {
    onChange({ ...valueRef.current, ...next });
  }

  async function handlePhotoSelected(file: File) {
    setError(null);
    setUploadingImage(true);

    try {
      const compressed = await compressImage(file, 1_800);
      const asset = await uploadContractAsset('INLINE_IMAGE', compressed);
      const selection = editor?.state.selection;
      const insertAt =
        selection instanceof NodeSelection ? selection.to : (selection?.from ?? 0);
      editor
        ?.chain()
        .focus()
        .insertContentAt(insertAt, {
          type: 'contractImage',
          attrs: {
            assetId: asset.id,
            widthPercent: 60,
            align: 'center',
            float: 'none',
            caption: '',
          },
        })
        .run();
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleBackgroundSelected(file: File) {
    setError(null);
    setUploadingBackground(true);

    try {
      const compressed = await compressImage(file, 2_400);
      const asset = await uploadContractAsset('BACKGROUND', compressed);
      emit({
        pageSettings: {
          ...valueRef.current.pageSettings,
          backgroundAssetId: asset.id,
        },
      });
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setUploadingBackground(false);
    }
  }

  function insertQr(options: QrInsertOptions) {
    const selection = editor?.state.selection;
    const insertAt =
      selection instanceof NodeSelection ? selection.to : (selection?.from ?? 0);
    editor
      ?.chain()
      .focus()
      .insertContentAt(insertAt, {
        type: 'contractQr',
        attrs: options,
      })
      .run();
  }

  const settings = value.pageSettings;
  const backgroundStyle: CSSProperties = {
    objectFit: backgroundObjectFit(settings.backgroundFit),
    opacity: settings.backgroundOpacity,
  };

  const settingsPanel = (
    <PageSettingsPanel
      settings={settings}
      onChange={(next) => emit({ pageSettings: next })}
      onUploadBackground={handleBackgroundSelected}
      uploadingBackground={uploadingBackground}
    />
  );

  return (
    <div className="min-w-0 space-y-3">
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {editor && !readOnly ? (
        <ContractEditorToolbar
          editor={editor}
          variables={variables}
          onInsertPhoto={() => photoInputRef.current?.click()}
          onInsertQr={() => setQrOpen(true)}
          onPreview={onPreview}
        />
      ) : null}

      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handlePhotoSelected(file);
          event.target.value = '';
        }}
      />

      {uploadingImage ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Enviando foto...
        </p>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 overflow-x-auto rounded-xl bg-muted/60 p-2 sm:p-4">
          <div
            className="relative mx-auto w-full max-w-[210mm] overflow-hidden bg-white shadow-xl ring-1 ring-black/5"
            style={{
              minHeight: '297mm',
              paddingTop: `${settings.marginTopMm}mm`,
              paddingRight: `${settings.marginRightMm}mm`,
              paddingBottom: `${settings.marginBottomMm}mm`,
              paddingLeft: `${settings.marginLeftMm}mm`,
              fontFamily: settings.defaultFontFamily,
              fontSize: `${settings.defaultFontSizePt}pt`,
            }}
          >
            {settings.backgroundAssetId ? (
              <BackgroundImage
                assetId={settings.backgroundAssetId}
                style={backgroundStyle}
              />
            ) : null}

            <div className="relative z-10 flex min-h-[calc(297mm-40mm)] flex-col">
              <HeaderFooterEditor
                label="Cabeçalho"
                value={value.headerHtml}
                onChange={(html) => emit({ headerHtml: html })}
                variables={variables}
                placeholder="Cabeçalho do contrato"
                readOnly={readOnly}
              />

              <div className="contract-editor-content my-3 min-h-[400px] flex-1">
                <EditorContent editor={editor} />
              </div>

              <HeaderFooterEditor
                label="Rodapé"
                value={value.footerHtml}
                onChange={(html) => emit({ footerHtml: html })}
                variables={variables}
                placeholder="Rodapé do contrato"
                readOnly={readOnly}
              />
            </div>
          </div>
        </div>

        {!readOnly ? (
          <>
            <div className="flex items-center justify-between gap-2 lg:hidden">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMobileSettingsOpen((current) => !current)}
              >
                {mobileSettingsOpen ? (
                  <X className="size-4" />
                ) : (
                  <Settings2 className="size-4" />
                )}
                {mobileSettingsOpen ? 'Fechar configurações' : 'Página e margens'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingImage}
              >
                {uploadingImage ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ImagePlus className="size-4" />
                )}
                Foto
              </Button>
            </div>

            <aside
              className={cn(
                'w-full shrink-0 rounded-xl border border-border/70 bg-card p-4 lg:block lg:w-80',
                !mobileSettingsOpen && 'hidden lg:block',
              )}
            >
              {settingsPanel}
            </aside>
          </>
        ) : null}
      </div>

      {!readOnly ? (
        <QrInsertDialog
          open={qrOpen}
          onOpenChange={setQrOpen}
          onInsert={insertQr}
        />
      ) : null}
    </div>
  );
}

function BackgroundImage({
  assetId,
  style,
}: {
  assetId: string;
  style: CSSProperties;
}) {
  const url = useAuthenticatedAssetUrl(assetId);

  if (!url) return null;

  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 size-full"
      style={style}
    />
  );
}
