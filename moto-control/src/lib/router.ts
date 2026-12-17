import { useEffect, useState } from 'react';

export type Route =
  | 'inicio'
  | 'corridas'
  | 'abastecimentos'
  | 'relatorios'
  | 'configuracoes'
  | 'turnos'
  | 'manutencao';

const ROUTES: Route[] = ['inicio', 'corridas', 'abastecimentos', 'relatorios', 'configuracoes', 'turnos', 'manutencao'];

function parse(): { route: Route; query: URLSearchParams } {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const route = (ROUTES as string[]).includes(path) ? (path as Route) : 'inicio';
  return { route, query: new URLSearchParams(qs ?? '') };
}

export function useRoute() {
  const [state, setState] = useState(parse);
  useEffect(() => {
    const on = () => {
      setState(parse());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return state;
}

export function navigate(route: Route, query?: Record<string, string>) {
  const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
  window.location.hash = `/${route}${qs}`;
}
