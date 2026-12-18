import { useSearchParams } from 'react-router-dom';

/** Keeps the active tab in the URL (?tab=...) so refresh/back works. */
export function useTab(defaultTab: string) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? defaultTab;
  const setTab = (t: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set('tab', t);
        return n;
      },
      { replace: true },
    );
  return [tab, setTab] as const;
}
