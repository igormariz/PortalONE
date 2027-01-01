import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  COMPANY_UNIT_TYPE_LABELS,
  type WarehouseUserUnit,
} from '@portalone/shared';
import {
  ArrowRight,
  Building2,
  Loader2,
  MapPin,
  RefreshCw,
  Warehouse,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { setActiveWarehouseUnitId } from '@/lib/api';
import { getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import { listWarehouseMyUnits } from '@/lib/resources';

const STORAGE_KEY = 'portalone.warehouse.unitId';

const WarehouseActiveUnitContext = createContext<WarehouseUserUnit | null>(null);

export function useWarehouseActiveUnit(): WarehouseUserUnit {
  const unit = useContext(WarehouseActiveUnitContext);
  if (!unit) {
    throw new Error(
      'useWarehouseActiveUnit deve ser usado dentro de WarehouseUnitGate.',
    );
  }
  return unit;
}

function readStoredUnitId(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredUnitId(unitId: string): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, unitId);
  } catch {
    // ignore storage failures (private mode, quota)
  }
}

function UnitCounts({ unit }: { unit: WarehouseUserUnit }) {
  return (
    <p className="text-xs font-medium text-zinc-600">
      {unit.assetCount} equipamento(s) · {unit.caseCount} case(s)
    </p>
  );
}

export function WarehouseUnitGate({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const canAccessSettings =
    usePermission('settings:read') || usePermission('settings:manage');

  const [units, setUnits] = useState<WarehouseUserUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const loadUnits = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await listWarehouseMyUnits();
      setUnits(response.units);
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUnits();
  }, [loadUnits, refreshToken]);

  useRealtimeSubscription({
    domains: ['settings', 'users', 'warehouse'],
    onEvent: () => {
      void loadUnits(true);
    },
  });

  useEffect(() => {
    return () => {
      setActiveWarehouseUnitId(null);
    };
  }, []);

  const rawUnitId = searchParams.get('unitId');
  const isWarehouseRoot =
    (location.pathname === '/armazem' || location.pathname === '/armazem/') &&
    !searchParams.has('tab');

  let activeUnit: WarehouseUserUnit | null = null;
  let needsStoredRedirect = false;

  if (units.length === 1) {
    activeUnit = units[0]!;
  } else if (units.length > 1) {
    if (rawUnitId) {
      activeUnit = units.find((unit) => unit.id === rawUnitId) ?? null;
    } else if (!isWarehouseRoot) {
      const stored = readStoredUnitId();
      activeUnit = stored
        ? (units.find((unit) => unit.id === stored) ?? null)
        : null;
      needsStoredRedirect = Boolean(activeUnit);
    }
  }

  useEffect(() => {
    if (!activeUnit || units.length === 0) return;
    writeStoredUnitId(activeUnit.id);
    if (units.length === 1) {
      if (rawUnitId && rawUnitId !== activeUnit.id) {
        const params = new URLSearchParams(searchParams);
        params.delete('unitId');
        setSearchParams(params, { replace: true });
      }
      return;
    }
    if (needsStoredRedirect && activeUnit.id !== rawUnitId) {
      const params = new URLSearchParams(searchParams);
      params.set('unitId', activeUnit.id);
      setSearchParams(params, { replace: true });
    }
  }, [
    activeUnit,
    units.length,
    rawUnitId,
    needsStoredRedirect,
    searchParams,
    setSearchParams,
  ]);

  // Sincroniza o cabeçalho das chamadas antes dos efeitos dos filhos.
  setActiveWarehouseUnitId(activeUnit ? activeUnit.id : null);

  function selectUnit(unit: WarehouseUserUnit) {
    writeStoredUnitId(unit.id);
    setActiveWarehouseUnitId(unit.id);
    const params = new URLSearchParams(searchParams);
    params.set('unitId', unit.id);
    setSearchParams(params);
  }

  if (loading && units.length === 0) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="size-4 animate-spin text-amber-600" />
        Carregando unidades...
      </div>
    );
  }

  if (error && units.length === 0) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-3 rounded-3xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">{error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRefreshToken((current) => current + 1)}
        >
          <RefreshCw className="size-4" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (units.length === 0) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 rounded-3xl border border-amber-200 bg-amber-50/70 p-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl border border-amber-200 bg-white text-amber-600">
          <Warehouse className="size-7" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-zinc-950">
            Nenhuma unidade disponível
          </h2>
          <p className="text-sm text-zinc-600">
            Seu usuário não está vinculado a nenhuma unidade de armazém.
          </p>
        </div>
        {canAccessSettings ? (
          <Button
            type="button"
            onClick={() => navigate('/configuracoes?tab=warehouse')}
          >
            <Building2 className="size-4" />
            Ir para Unidades, Matriz e Filiais
          </Button>
        ) : null}
      </div>
    );
  }

  if (!activeUnit) {
    return (
      <div className="min-w-0 space-y-5 pb-8">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-amber-700 uppercase">
            Armazém & Expedição
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Selecione o Armazém
          </h1>
          <p className="text-sm text-zinc-500">
            Escolha a unidade que você quer acessar para ver equipamentos,
            cases e expedições.
          </p>
        </div>
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {units.map((unit) => (
            <article
              key={unit.id}
              data-warehouse-unit-card="true"
              className="sv-surface flex min-w-0 flex-col gap-3 rounded-3xl p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold tracking-tight text-zinc-950">
                    {unit.name}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                    <MapPin className="size-3.5 shrink-0 text-amber-600" />
                    <span className="truncate">
                      {unit.city} · {unit.state}
                    </span>
                  </p>
                </div>
                <Badge variant="outline">
                  {COMPANY_UNIT_TYPE_LABELS[unit.unitType]}
                </Badge>
              </div>
              <p className="line-clamp-2 text-xs leading-5 text-zinc-600">
                {unit.addressSummary}
              </p>
              <UnitCounts unit={unit} />
              <Button
                type="button"
                size="sm"
                className="mt-auto w-full"
                onClick={() => selectUnit(unit)}
              >
                Acessar armazém
                <ArrowRight className="size-4" />
              </Button>
            </article>
          ))}
        </div>
      </div>
    );
  }

  return (
    <WarehouseActiveUnitContext.Provider value={activeUnit}>
      <div
        className="min-w-0 space-y-4"
        data-warehouse-active-unit={activeUnit.id}
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge variant="outline" className="bg-white">
              <Warehouse className="mr-1 size-3.5 text-amber-600" />
              Unidade ativa: {activeUnit.name}
            </Badge>
            <Badge variant="muted">
              {COMPANY_UNIT_TYPE_LABELS[activeUnit.unitType]}
            </Badge>
          </div>
          {units.length > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full bg-white"
              onClick={() => navigate('/armazem')}
            >
              Trocar unidade
            </Button>
          ) : null}
        </div>
        <Fragment key={activeUnit.id}>{children}</Fragment>
      </div>
    </WarehouseActiveUnitContext.Provider>
  );
}
