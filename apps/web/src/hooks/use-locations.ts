import { useEffect, useState } from 'react';
import type { CityItem, StateItem } from '@portalone/shared';
import { getCitiesCached, getStatesCached } from '@/lib/location-cache';

export function useStates() {
  const [states, setStates] = useState<StateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void getStatesCached()
      .then((data) => {
        if (active) setStates(data);
      })
      .catch(() => {
        if (active) setError('Não foi possível carregar os estados.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { states, loading, error };
}

export function useCities(stateId: number | null) {
  const [cities, setCities] = useState<CityItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (!stateId) {
      setCities([]);
      setLoading(false);
      setError(null);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError(null);

    void getCitiesCached(stateId)
      .then((data) => {
        if (active) setCities(data);
      })
      .catch(() => {
        if (active) {
          setCities([]);
          setError('Não foi possível carregar as cidades.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [stateId]);

  return { cities, loading, error };
}
