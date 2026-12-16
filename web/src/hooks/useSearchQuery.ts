import { useSearchParams } from 'react-router-dom';

/** Free-text filter kept in the URL (?q=...), so supporting-record links can pre-filter a list. */
export function useSearchQuery(): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const setQ = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  return [q, setQ];
}
