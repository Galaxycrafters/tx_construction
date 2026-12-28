// The page for recording what a video shows: npm run record
// It runs on this computer only, and writes to public/data/progress/. Commit those files to put them on the site.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DATA, formatLog, readData } from './lib.mjs';
import { serve, typeOf } from './serve.mjs';
import { validateData } from './validate-data.mjs';

const PAGE = new URL('./record/', import.meta.url), FILES = ['index.html', 'app.js'], MOST = 5e6;

/** Checks a log against everything else on the site. Resolves to a list of problems. */
export async function check(id, log) {
  const { structures } = await readData('manifest.json');
  if (!structures.includes(id)) return [`There is no structure "${id}"`];
  if (log?.basis !== 'observed') return ['This page only writes observed records'];
  return validateData(async (path) => (path === `progress/${id}.json` ? structuredClone(log) : readData(path)));
}

/** `write(id, text)` stores a log; the tests use one of their own. */
export const routes = (write = (id, text) => writeFile(`${DATA}progress/${id}.json`, text)) => async (req, res, path, send) => {
  if (!path.startsWith('/record')) return false;
  const save = path.match(/^\/record\/progress\/([a-z][a-z0-9-]*)$/), json = (code, body) => { send(code, JSON.stringify(body), { 'content-type': 'application/json' }); return true; };
  if (!save) {
    const name = path.slice('/record/'.length) || 'index.html';
    if (path === '/record') send(302, '', { location: '/record/' });
    else if (FILES.includes(name)) send(200, await readFile(new URL(name, PAGE)), { 'content-type': typeOf(name) });
    else send(404, 'Not found');
    return true;
  }
  if (req.method !== 'PUT') return json(405, { problems: ['Only PUT'] });
  // another website open in the same browser must not be able to write here
  if (req.headers.origin !== `http://${req.headers.host}` || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return json(403, { problems: ['This can only be done from the recording page itself'] });
  let text = '', log;
  for await (const part of req) { text += part; if (text.length > MOST) return json(413, { problems: ['That is too much'] }); }
  try { log = JSON.parse(text); } catch { return json(400, { problems: ['That is not JSON'] }); }
  const problems = await check(save[1], log);
  if (problems.length) return json(422, { problems });
  await write(save[1], formatLog(log));
  return json(200, { saved: save[1] });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve(Number(process.argv[2]) || 8170, routes());
  console.log(`Record what the videos show at ${new URL('/record/', url)}\nIt writes to public/data/progress/. Stop it with Ctrl+C.`);
}
