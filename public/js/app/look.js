// The look the visitor picked, remembered between visits. Each page's <head> sets it before anything is drawn.
import { useEffect, useState } from '../vendor/htm-preact.js';

const KEY = 'gtt-look', LOOKS = ['tesla', 'spacex'], listeners = new Set();
export const currentLook = () => (LOOKS.includes(document.documentElement.dataset.look) ? document.documentElement.dataset.look : LOOKS[0]);

export function setLook(look) {
  document.documentElement.dataset.look = look;
  try { localStorage.setItem(KEY, look); } catch { /* it still changes on this page */ }
  listeners.forEach((fn) => fn(look));
}
export function useLook() {
  const [look, set] = useState(currentLook);
  useEffect(() => { listeners.add(set); return () => listeners.delete(set); }, []);
  return look;
}
