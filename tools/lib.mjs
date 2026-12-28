import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const DATA = fileURLToPath(new URL('../public/data/', import.meta.url));
export const readData = async (path) => JSON.parse(await readFile(DATA + path, 'utf8'));

/** A progress log as text: one update per line, so a change to the log reads well in a diff. */
export function formatLog({ flights, ...head }) {
  const top = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('');
  const body = flights.map((f) => `    { "flight": ${JSON.stringify(f.flight)}, "updates": [\n${f.updates.map((u) => '      ' + JSON.stringify(u)).join(',\n')}\n    ] }`).join(',\n');
  return `{\n${top}  "flights": [\n${body}\n  ]\n}\n`;
}
