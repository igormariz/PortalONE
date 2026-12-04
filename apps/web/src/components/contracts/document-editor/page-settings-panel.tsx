import type {
  ContractBackgroundFit,
  ContractPageSettings,
} from '@portalone/shared';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useAuthenticatedAssetUrl } from '@/hooks/use-authenticated-asset-url';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { FONT_FAMILIES, FONT_SIZES } from './editor-extensions';

const FIT_OPTIONS: Array<{ value: ContractBackgroundFit; label: string }> = [
  { value: 'cover', label: 'Preencher página' },
  { value: 'contain', label: 'Conter na página' },
  { value: 'stretch', label: 'Esticar' },
];

function updateMargin(
  settings: ContractPageSettings,
  key: keyof Pick<
    ContractPageSettings,
    'marginTopMm' | 'marginRightMm' | 'marginBottomMm' | 'marginLeftMm'
  >,
  value: string,
  onChange: (next: ContractPageSettings) => void,
) {
  const number = Number(value);
  if (!Number.isFinite(number)) return;
  onChange({ ...settings, [key]: Math.min(50, Math.max(5, number)) });
}

export function PageSettingsPanel({
  settings,
  onChange,
  onUploadBackground,
  uploadingBackground,
}: {
  settings: ContractPageSettings;
  onChange: (next: ContractPageSettings) => void;
  onUploadBackground: (file: File) => Promise<void>;
  uploadingBackground: boolean;
}) {
  const backgroundUrl = useAuthenticatedAssetUrl(settings.backgroundAssetId);
  const fontOptions: Array<{ label: string; value: string }> = [...FONT_FAMILIES];

  if (!fontOptions.some((font) => font.value === settings.defaultFontFamily)) {
    fontOptions.push({
      label: settings.defaultFontFamily,
      value: settings.defaultFontFamily,
    });
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Margens da página</h3>
          <p className="text-xs text-muted-foreground">
            Medidas em milímetros (5 a 50 mm).
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { key: 'marginTopMm' as const, label: 'Topo' },
            { key: 'marginRightMm' as const, label: 'Direita' },
            { key: 'marginBottomMm' as const, label: 'Base' },
            { key: 'marginLeftMm' as const, label: 'Esquerda' },
          ].map((item) => (
            <div key={item.key} className="space-y-1.5">
              <Label htmlFor={`page-${item.key}`} className="text-xs">
                {item.label}
              </Label>
              <div className="relative">
                <Input
                  id={`page-${item.key}`}
                  type="number"
                  min={5}
                  max={50}
                  value={settings[item.key]}
                  onChange={(event) =>
                    updateMargin(settings, item.key, event.target.value, onChange)
                  }
                  className="h-9 pr-9"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                  mm
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 border-t border-border/70 pt-4">
        <div>
          <h3 className="text-sm font-semibold">Imagem de fundo</h3>
          <p className="text-xs text-muted-foreground">
            Papel timbrado ou marca d'água atrás do texto em todas as páginas.
          </p>
        </div>

        {backgroundUrl ? (
          <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/20">
            <img
              src={backgroundUrl}
              alt="Imagem de fundo atual"
              className="h-24 w-full object-cover"
            />
          </div>
        ) : (
          <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
            Nenhuma imagem de fundo
          </div>
        )}

        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm" className="flex-1">
            <label className="cursor-pointer">
              {uploadingBackground ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ImagePlus className="size-4" />
              )}
              {settings.backgroundAssetId ? 'Trocar imagem' : 'Enviar imagem'}
              <input
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                className="sr-only"
                disabled={uploadingBackground}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void onUploadBackground(file);
                  event.target.value = '';
                }}
              />
            </label>
          </Button>

          {settings.backgroundAssetId ? (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Remover imagem de fundo"
              onClick={() => onChange({ ...settings, backgroundAssetId: null })}
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="page-background-opacity" className="text-xs">
              Opacidade
            </Label>
            <span className="text-xs text-muted-foreground">
              {Math.round(settings.backgroundOpacity * 100)}%
            </span>
          </div>
          <input
            id="page-background-opacity"
            type="range"
            min={5}
            max={100}
            value={Math.round(settings.backgroundOpacity * 100)}
            onChange={(event) =>
              onChange({
                ...settings,
                backgroundOpacity: Number(event.target.value) / 100,
              })
            }
            className="w-full accent-foreground"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="page-background-fit" className="text-xs">
            Ajuste da imagem
          </Label>
          <Select
            id="page-background-fit"
            value={settings.backgroundFit}
            onChange={(event) =>
              onChange({
                ...settings,
                backgroundFit: event.target.value as ContractBackgroundFit,
              })
            }
            className="h-9"
          >
            {FIT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </section>

      <section className="space-y-3 border-t border-border/70 pt-4">
        <div>
          <h3 className="text-sm font-semibold">Tipografia e paginação</h3>
          <p className="text-xs text-muted-foreground">
            Padrões usados no documento e no PDF.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="page-font-family" className="text-xs">
            Fonte padrão
          </Label>
          <Select
            id="page-font-family"
            value={settings.defaultFontFamily}
            onChange={(event) =>
              onChange({ ...settings, defaultFontFamily: event.target.value })
            }
            className="h-9"
          >
            {fontOptions.map((font) => (
              <option key={font.value} value={font.value}>
                {font.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="page-font-size" className="text-xs">
            Tamanho padrão
          </Label>
          <Select
            id="page-font-size"
            value={String(settings.defaultFontSizePt)}
            onChange={(event) =>
              onChange({
                ...settings,
                defaultFontSizePt: Number(event.target.value),
              })
            }
            className="h-9"
          >
            {FONT_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} pt
              </option>
            ))}
          </Select>
        </div>

        <div className="flex min-h-11 items-center justify-between rounded-lg border border-border/70 px-3">
          <div>
            <p className="text-sm font-medium">Numeração de páginas</p>
            <p className="text-xs text-muted-foreground">Página X de Y no PDF</p>
          </div>
          <Switch
            checked={settings.showPageNumbers}
            onCheckedChange={(checked) =>
              onChange({ ...settings, showPageNumbers: checked })
            }
            aria-label="Exibir numeração de páginas"
          />
        </div>
      </section>
    </div>
  );
}
