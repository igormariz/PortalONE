import { useCallback, useEffect, useState } from 'react';
import { isValidCnpj, type GeneralSettings } from '@portalone/shared';
import { Building2, Loader2, RefreshCw, Save, Settings2 } from 'lucide-react';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/lib/format';
import { digitsOnly, formatCnpj } from '@/lib/masks';
import { getGeneralSettings, updateGeneralSettings } from '@/lib/resources';

export function GeneralSettingsPanel({ canManage }: { canManage: boolean }) {
  const { showValidationAlert } = useValidationAlert();
  const [settings, setSettings] = useState<GeneralSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companyCnpjText, setCompanyCnpjText] = useState('');
  const [companyLegalNameText, setCompanyLegalNameText] = useState('');

  const applySettings = useCallback((next: GeneralSettings) => {
    setSettings(next);
    setCompanyCnpjText(formatCnpj(next.companyCnpj));
    setCompanyLegalNameText(next.companyLegalName);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      applySettings(await getGeneralSettings());
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [applySettings]);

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
        : null,
    );

    try {
      const updated = await updateGeneralSettings({
        coordinatorAllowCustomDatetime: checked,
      });
      applySettings(updated);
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

  async function handleSaveCompany() {
    if (!canManage || savingCompany) return;
    const cnpjDigits = digitsOnly(companyCnpjText);
    if (cnpjDigits.length > 0 && !isValidCnpj(cnpjDigits)) {
      showValidationAlert({
        tone: 'error',
        title: 'CNPJ inválido',
        messages: ['Informe um CNPJ válido com 14 dígitos ou deixe o campo vazio.'],
      });
      return;
    }

    setSavingCompany(true);
    setError(null);
    try {
      const updated = await updateGeneralSettings({
        companyCnpj: cnpjDigits,
        companyLegalName: companyLegalNameText.trim(),
      });
      applySettings(updated);
      showValidationAlert({
        tone: 'success',
        title: 'Dados da empresa atualizados',
        messages: ['As informações passam a ser usadas na conferência das NF-es.'],
      });
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível salvar os dados da empresa',
        messages: [message],
      });
    } finally {
      setSavingCompany(false);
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
        <div className="space-y-4">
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

          <Card
            data-general-company-card="true"
            className="sv-warm-amber-glow gap-0 rounded-3xl p-4 sm:p-5"
          >
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-amber-100/80 text-amber-800">
                <Building2 className="size-5" />
              </span>
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-bold text-zinc-900">
                  Dados da empresa (NF-e)
                </h3>
                <p className="text-xs leading-5 text-zinc-600">
                  Informações usadas para conferir automaticamente o CNPJ do
                  Tomador nas NF-es enviadas pelos colaboradores.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="general-company-cnpj"
                  className="text-xs font-semibold text-zinc-700"
                >
                  CNPJ da empresa (Tomador NF-e)
                </Label>
                <Input
                  id="general-company-cnpj"
                  data-general-company-cnpj="true"
                  value={companyCnpjText}
                  onChange={(event) =>
                    setCompanyCnpjText(formatCnpj(event.target.value))
                  }
                  placeholder="00.000.000/0000-00"
                  inputMode="numeric"
                  maxLength={18}
                  disabled={!canManage || loading || savingCompany}
                />
                <p className="text-[11px] leading-4 text-zinc-500">
                  Obrigatório para que a conferência do Tomador seja aprovada.
                </p>
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="general-company-legal-name"
                  className="text-xs font-semibold text-zinc-700"
                >
                  Razão social da empresa
                </Label>
                <Input
                  id="general-company-legal-name"
                  data-general-company-legal-name="true"
                  value={companyLegalNameText}
                  onChange={(event) =>
                    setCompanyLegalNameText(event.target.value)
                  }
                  placeholder="Razão social (opcional)"
                  maxLength={200}
                  disabled={!canManage || loading || savingCompany}
                />
              </div>
            </div>

            {canManage ? (
              <div className="mt-4 flex justify-end">
                <Button
                  type="button"
                  className="min-h-11"
                  onClick={() => void handleSaveCompany()}
                  disabled={loading || savingCompany}
                >
                  {savingCompany ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  Salvar dados da empresa
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </SettingsDomainShell>
  );
}
