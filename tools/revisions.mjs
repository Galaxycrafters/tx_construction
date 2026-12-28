// Earlier versions of a structure file, from git.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** Every committed version of the file with this modelRev, newest first. Empty without git. */
export function committed(id, modelRev) {
  const path = `public/data/structures/${id}.json`;
  try {
    return git('log', '--format=%H', '--', path).split('\n').filter(Boolean).flatMap((commit) => {
      try { const def = JSON.parse(git('show', `${commit}:${path}`)); return def.modelRev === modelRev ? [def] : []; } catch { return []; }
    });
  } catch { return []; }
}

// The grid is what bay names depend on. Where it stands and how high it is can be corrected freely.
const list = (axis) => (Array.isArray(axis) ? axis : Array(axis.count).fill(axis.size));
const gridOf = (def) => JSON.stringify(def.zones.map((z) => [z.prefix ?? '', list(z.columns), list(z.rows), [...(z.omit ?? [])].sort()]));
export const sameGrid = (a, b) => gridOf(a) === gridOf(b);
