import { useCallback, useEffect, useState } from 'react';
import type { GeneralSettings } from '@portalone/shared';
import { Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/lib/format';
import { getGeneralSettings, updateGeneralSettings } from '@/lib/resources';

export function GeneralSettingsPanel({ canManage }: { canManage: boolean }) {
  const { showValidationAlert } = useValidationAlert();
  const [settings, setSettings] = useState<GeneralSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      setSettings(await getGeneralSettings());
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleToggle(checked: boolean) {
    if (!canManage || saving) {
      return;
    }

    const previous = settings;
    setSaving(true);
    setError(null);
    setSettings((current) =>
      current
        ? { ...current, coordinatorAllowCustomDatetime: checked }
        : { coordinatorAllowCustomDatetime: checked },
    );

    try {
      const updated = await updateGeneralSettings({
        coordinatorAllowCustomDatetime: checked,
      });
      setSettings(updated);
      showValidationAlert({
        tone: 'success',
        title: 'Configuração atualizada',
        messages: [
          checked
            ? 'O coordenador poderá selecionar outra data e hora ao atualizar o status do evento.'
            : 'As mudanças de status pelo coordenador serão registradas sempre no horário atual.',
        ],
      });
    } catch (caught) {
      setSettings(previous);
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível salvar a configuração',
        messages: [message],
      });
    } finally {
      setSaving(false);
    }
  }

  const checked = settings?.coordinatorAllowCustomDatetime ?? true;

  return (
    <SettingsDomainShell
      domainId="general"
      icon={Settings2}
      title="Geral"
      description="Configure parâmetros globais de operação do PortalONE."
      tabs={[{ id: 'operation', label: 'Operação' }]}
      activeTab="operation"
      onTabChange={() => undefined}
      sectionTitle="Operação"
      sectionDescription="Preferências globais aplicadas a toda a operação."
      beforeTabs={
        error ? (
          <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
              className="border-red-200 bg-white/60"
            >
              <RefreshCw className="size-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : null
      }
    >
      {loading && !settings ? (
        <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando configurações...
        </div>
      ) : (
        <Card
          data-general-settings-card="true"
          className="sv-spotlight-cone gap-0 rounded-3xl p-4 sm:p-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <Label
                htmlFor="general-coordinator-custom-datetime"
                className="block text-sm leading-5 font-semibold text-zinc-900"
              >
                Permitir que o coordenador selecione outra data e hora ao
                atualizar status do evento
              </Label>
              <p className="text-xs leading-5 text-muted-foreground">
                Quando desativado, as mudanças de status pelo coordenador serão
                registradas sempre no horário atual.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {saving ? (
                <Loader2 className="size-4 animate-spin text-amber-600" />
              ) : null}
              <Switch
                id="general-coordinator-custom-datetime"
                data-general-coordinator-custom-datetime="true"
                checked={checked}
                onCheckedChange={(value) => void handleToggle(value)}
                disabled={!canManage || loading || saving}
                aria-label="Permitir que o coordenador selecione outra data e hora ao atualizar status do evento"
              />
            </div>
          </div>
        </Card>
      )}
    </SettingsDomainShell>
  );
}
