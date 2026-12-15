import { useDebouncedValue } from '@/hooks/use-debounced-value';

export function useInlineSearchQuery(search: string, delay = 300) {
  const debouncedSearch = useDebouncedValue(search, delay);
  const trimmedSearch = search.trim();
  const debouncedQuery = debouncedSearch.trim();
  const hasQuery = trimmedSearch.length > 0;
  const isWaitingForDebounce = hasQuery && debouncedQuery !== trimmedSearch;

  return {
    debouncedQuery,
    hasQuery,
    isWaitingForDebounce,
  };
}
