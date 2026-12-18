"use client";

import { useEffect, useState } from "react";

/** Devolve `value` só depois de `delay` ms sem alterações (ex.: pesquisa ao escrever). */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
