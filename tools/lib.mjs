import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const DATA = fileURLToPath(new URL('../public/data/', import.meta.url));
export const readData = async (path) => JSON.parse(await readFile(DATA + path, 'utf8'));

/** A progress log as text: one update per line, so a change to the log reads well in a diff. */
export function formatLog({ flights, ...head }) {
  const top = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('');
  const body = flights.map((f) => `    { "flight": ${JSON.stringify(f.flight)}, "updates": [${f.updates.length ? `\n${f.updates.map((u) => '      ' + JSON.stringify(u)).join(',\n')}\n    ` : ''}] }`).join(',\n');
  return `{\n${top}  "flights": [${body && `\n${body}\n  `}]\n}\n`;
}

/** The surroundings as text: one feature per line. */
export function formatGeo({ layers: { trees, ...layers }, ...head }) {
  const top = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('');
  const rows = (list) => (list.length ? `[\n${list.map((x) => '      ' + JSON.stringify(x)).join(',\n')}\n    ]` : '[]');
  const treeRows = Array.from({ length: Math.ceil(trees.length / 60) }, (_, i) => '      ' + trees.slice(i * 60, i * 60 + 60).join(','));
  return `{\n${top}  "layers": {\n${Object.entries(layers).map(([k, v]) => `    ${JSON.stringify(k)}: ${rows(v)}`).join(',\n')},\n    "trees": [\n${treeRows.join(',\n')}\n    ]\n  }\n}\n`;
}

/** The flights as text: one flight per line. */
export function formatFlights({ flights, ...head }) {
  const top = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('');
  return `{\n${top}  "flights": [\n${flights.map((f) => '    ' + JSON.stringify(f)).join(',\n')}\n  ]\n}\n`;
}
