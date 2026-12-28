// What a page shows, kept in its address, so that a link or a reload brings back the same flight, view and bay.
import { useEffect, useState } from '../vendor/htm-preact.js';

const params = () => new URLSearchParams(location.search);
export const param = (name) => params().get(name);

/**
 * Returns [shown, change]. shown: { flight: its number, view: 'site' or a structure's id, bay: a bay's name or null }.
 * `fixedView` is for a page about one structure. Anything in the address that does not exist is ignored.
 */
export function useShown(data, fixedView) {
  const [shown, set] = useState(() => {
    const p = params(), view = fixedView || (data.structure(p.get('view')) ? p.get('view') : 'site'), s = data.structure(view);
    return {
      flight: data.flights.has(p.get('flight')) ? data.flights.indexOf(p.get('flight')) : data.flights.last,
      view, bay: s && s.bayIndex.has(p.get('bay')) ? p.get('bay') : null
    };
  });
  useEffect(() => {
    const p = params(), put = (name, value) => (value ? p.set(name, value) : p.delete(name));
    // the latest flight is left out, so that such a link keeps showing the latest one
    put('flight', shown.flight < data.flights.last && data.flights.list[shown.flight].id);
    if (!fixedView) put('view', shown.view !== 'site' && shown.view);
    put('bay', shown.bay);
    const query = p.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + location.hash);
  }, [shown]);
  return [shown, (part) => set((now) => ({ ...now, ...(typeof part === 'function' ? part(now) : part) }))];
}

/** The address of a page that shows this. */
export function urlFor(data, page, { id, flight, view, bay }) {
  const p = new URLSearchParams();
  if (id) p.set('id', id);
  if (flight !== undefined && flight < data.flights.last) p.set('flight', data.flights.list[flight].id);
  if (view && view !== 'site') p.set('view', view);
  if (bay) p.set('bay', bay);
  if (param('debug') !== null) p.set('debug', '');
  const query = p.toString();
  return page + (query ? '?' + query : '');
}
