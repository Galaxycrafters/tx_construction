// Runs the design's own script outside the browser. It is the yardstick the site's numbers are tested against.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadReference() {
  const context = { window: {}, localStorage: { getItem: () => null, setItem: () => {} } };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('./site.js', import.meta.url), 'utf8'), context);
  return context.window.GTT;
}
