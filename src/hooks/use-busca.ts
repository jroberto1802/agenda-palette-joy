import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { buscaKeys } from "@/lib/query-keys";
import { buscarConteudo } from "@/services/busca";

export { buscaKeys };

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);

  return debounced;
}

/**
 * `open`: com o diálogo fechado a query fica inativa (invalidações só marcam stale);
 * ao reabrir, cache fresco (staleTime) não refaz a RPC e cache velho refaz com os
 * resultados anteriores visíveis.
 */
export function useBuscaConteudo(termo: string, open = true) {
  const debounced = useDebouncedValue(termo.trim(), 300);
  const enabled = debounced.length >= 2;

  const query = useQuery({
    queryKey: buscaKeys.term(debounced),
    queryFn: ({ signal }) => buscarConteudo(debounced, signal),
    enabled: enabled && open,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

  return {
    ...query,
    termoDebounced: debounced,
    enabled,
  };
}
