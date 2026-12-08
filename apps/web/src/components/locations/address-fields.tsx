import { useState } from 'react';
import { Loader2, MapPin, Search } from 'lucide-react';
import { formatCep, digitsOnly } from '@/lib/masks';
import { getCitiesCached, getStatesCached } from '@/lib/location-cache';
import { useCities, useStates } from '@/hooks/use-locations';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type AddressValue = {
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  stateId: number | null;
  cityId: number | null;
};

type AddressFieldsProps = {
  value: AddressValue;
  onChange: (patch: Partial<AddressValue>) => void;
  required?: boolean;
  disabled?: boolean;
  legend?: string;
  idPrefix?: string;
};

type ViaCepResponse = {
  erro?: boolean;
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  ibge?: string;
};

export function AddressFields({
  value,
  onChange,
  required = false,
  disabled = false,
  legend = 'Endereço',
  idPrefix = 'address',
}: AddressFieldsProps) {
  const ids = {
    zip: `${idPrefix}-zip`,
    state: `${idPrefix}-state`,
    city: `${idPrefix}-city`,
    street: `${idPrefix}-street`,
    number: `${idPrefix}-number`,
    neighborhood: `${idPrefix}-neighborhood`,
    complement: `${idPrefix}-complement`,
  };
  const { states, loading: statesLoading, error: statesError } = useStates();
  const { cities, loading: citiesLoading, error: citiesError } = useCities(value.stateId);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);

  const stateOptions = states.map((state) => ({
    value: String(state.id),
    label: `${state.name} (${state.uf})`,
    description: state.uf,
  }));

  const cityOptions = cities.map((city) => ({
    value: String(city.id),
    label: city.name,
  }));

  async function lookupCep() {
    const digits = digitsOnly(value.zipCode);

    if (digits.length !== 8) {
      setCepError('Informe um CEP com 8 dígitos.');
      return;
    }

    setCepLoading(true);
    setCepError(null);

    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      if (!response.ok) {
        throw new Error('CEP não encontrado.');
      }

      const data = (await response.json()) as ViaCepResponse;
      if (data.erro) {
        throw new Error('CEP não encontrado.');
      }

      const loadedStates = await getStatesCached();
      const state = loadedStates.find((item) => item.uf === data.uf);

      if (!state) {
        throw new Error('Estado do CEP não encontrado na base local.');
      }

      const loadedCities = await getCitiesCached(state.id);
      const cityByIbge = loadedCities.find((item) => String(item.id) === data.ibge);
      const normalizedName = data.localidade?.toLocaleLowerCase('pt-BR');
      const cityByName = loadedCities.find(
        (item) => item.name.toLocaleLowerCase('pt-BR') === normalizedName,
      );
      const city = cityByIbge ?? cityByName;

      onChange({
        zipCode: formatCep(data.cep ?? digits),
        street: data.logradouro || value.street,
        neighborhood: data.bairro || value.neighborhood,
        stateId: state.id,
        cityId: city?.id ?? null,
      });

      if (!city) {
        setCepError('Estado preenchido. Selecione a cidade manualmente.');
      }
    } catch {
      setCepError('Não foi possível buscar o CEP. Selecione o endereço manualmente.');
    } finally {
      setCepLoading(false);
    }
  }

  return (
    <fieldset className="space-y-4" disabled={disabled}>
      <legend className="flex items-center gap-2 text-sm font-semibold">
        <MapPin className="size-4 text-muted-foreground" />
        {legend}
      </legend>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={ids.zip}>CEP</Label>
          <div className="flex gap-2">
            <Input
              id={ids.zip}
              value={value.zipCode}
              onChange={(event) => onChange({ zipCode: formatCep(event.target.value) })}
              placeholder="00000-000"
              inputMode="numeric"
              autoComplete="postal-code"
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0 px-3 md:h-9"
              onClick={() => void lookupCep()}
              disabled={cepLoading || disabled}
            >
              {cepLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Search className="size-4" />
              )}
              <span className="hidden sm:inline">Buscar</span>
            </Button>
          </div>
          {cepError ? <p className="text-xs text-amber-700">{cepError}</p> : null}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={ids.state}>
            Estado {required ? <span className="text-destructive">*</span> : null}
          </Label>
          <Combobox
            id={ids.state}
            value={value.stateId ? String(value.stateId) : null}
            onChange={(next) => {
              const stateId = next ? Number(next) : null;
              onChange({ stateId, cityId: null });
            }}
            options={stateOptions}
            placeholder="Selecione o estado"
            searchPlaceholder="Buscar UF ou estado..."
            loading={statesLoading}
            emptyMessage="Nenhum estado encontrado."
            allowClear={!required}
            disabled={disabled}
          />
          {statesError ? <p className="text-xs text-red-600">{statesError}</p> : null}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={ids.city}>
            Cidade {required ? <span className="text-destructive">*</span> : null}
          </Label>
          <Combobox
            id={ids.city}
            value={value.cityId ? String(value.cityId) : null}
            onChange={(next) => onChange({ cityId: next ? Number(next) : null })}
            options={cityOptions}
            placeholder={value.stateId ? 'Selecione a cidade' : 'Escolha o estado primeiro'}
            searchPlaceholder="Buscar cidade..."
            loading={citiesLoading}
            emptyMessage="Nenhuma cidade encontrada."
            allowClear={!required}
            disabled={disabled || !value.stateId}
          />
          {citiesError ? <p className="text-xs text-red-600">{citiesError}</p> : null}
        </div>

        <div className="space-y-2 sm:col-span-4">
          <Label htmlFor={ids.street}>
            Rua {required ? <span className="text-destructive">*</span> : null}
          </Label>
          <Input
            id={ids.street}
            value={value.street}
            onChange={(event) => onChange({ street: event.target.value })}
            autoComplete="address-line1"
            required={required}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={ids.number}>Número</Label>
          <Input
            id={ids.number}
            value={value.number}
            onChange={(event) => onChange({ number: event.target.value })}
            autoComplete="address-line2"
          />
        </div>

        <div className="space-y-2 sm:col-span-3">
          <Label htmlFor={ids.neighborhood}>
            Bairro {required ? <span className="text-destructive">*</span> : null}
          </Label>
          <Input
            id={ids.neighborhood}
            value={value.neighborhood}
            onChange={(event) => onChange({ neighborhood: event.target.value })}
            autoComplete="address-line3"
            required={required}
          />
        </div>

        <div className="space-y-2 sm:col-span-3">
          <Label htmlFor={ids.complement}>Complemento</Label>
          <Input
            id={ids.complement}
            value={value.complement}
            onChange={(event) => onChange({ complement: event.target.value })}
          />
        </div>
      </div>
    </fieldset>
  );
}
