import { useSearchParams } from 'react-router-dom';

/**
 * URL search params plus a patch setter. The patch reads window.location (not
 * the hook snapshot) so several patches in the same tick compose — react-router
 * v7 snapshot setters would overwrite each other. Every patch replaces the
 * current entry, so Back still leaves the page in one step.
 */
export function useUrlParams(): readonly [
  URLSearchParams,
  (updates: Record<string, string | null>) => void,
] {
  const [params, setParams] = useSearchParams();
  const patch = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };
  return [params, patch] as const;
}
