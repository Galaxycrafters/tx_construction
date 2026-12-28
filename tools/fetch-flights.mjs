// Brings public/data/flights.json up to date with Joe Tegtmeyer's YouTube channel.
//   npm run flights               read the channel, write the file, and say what changed
//   npm run flights -- --check    only say what would change
//
// With a YouTube Data API key in YOUTUBE_API_KEY, or in a file called .env, it reads every video since the day in
// "since". Without one it reads the channel's public feed, which has only the 15 newest videos. Nothing is lost
// either way: flights that are in the file already stay.
//
// YouTube asks that titles and links are not kept for more than 30 days without being refreshed, so every run
// refreshes all it can see, and a video that was taken off the channel loses its title and link here too.
// A video that is taken for a flight by mistake: add its id to "notFlights".
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DATA, formatFlights, readData } from './lib.mjs';
import { updateIllustrative } from './make-illustrative.mjs';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAY = 864e5;
const link = (id) => `https://www.youtube.com/watch?v=${id}`, idOf = (url) => url && new URL(url).searchParams.get('v');

// ---- what a video says about its flight ----
// Joe's titles read "Steel Rises, Cybercabs Depart! 7 Dec 2026 Giga Texas Update (07:35AM)", and his descriptions
// "Drone flight footage & infographics: 5:13 to 30:57". Videos of other places leave out "Giga Texas".
const DATE = /(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\.?,?\s+(\d{4})/, TIME = /\(?\s*(\d{1,2}):(\d{2})\s*([AP])\.?M\.?\s*\)?/i;
const FOOTAGE = /^.*\bflight\s+footage\b[^\n]*?(\d{1,2}(?::\d{2}){1,2})\s*(?:to|-|–)\s*(\d{1,2}(?::\d{2}){1,2})/im;
const seconds = (t) => t.split(':').reduce((sum, v) => sum * 60 + Number(v), 0);
const inTexas = (time) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(time));

/** { date, time, title, footage, note } of a video ({ id, title, description, published }), or null if it is not a flight over the site. */
export function readFlight({ title, description = '', published }) {
  if (!/giga\s*(factory\s*)?texas/i.test(title) || !/update|flight|flyover/i.test(title)) return null;
  const d = title.match(DATE), month = d ? MONTHS.indexOf(d[2].toLowerCase()) : -1, t = title.match(TIME), f = description.match(FOOTAGE), posted = inTexas(published);
  let date = month >= 0 ? `${d[3]}-${String(month + 1).padStart(2, '0')}-${d[1].padStart(2, '0')}` : null, note = null;
  // a video goes up on the day of the flight or a few days later; anything else is a slip in the title
  const late = date ? (Date.parse(posted) - Date.parse(date)) / DAY : NaN;
  if (!(late >= 0 && late <= 7)) { note = date ? `its title says ${date}, but it went up on ${posted}: used that` : `there is no date in its title: used ${posted}, the day it went up`; date = posted; }
  const words = (d ? title.slice(0, d.index) : title.replace(TIME, '')).replace(/\s+/g, ' ').replace(/[\s,;:–-]+$/, '').trim();
  const hour = t && (Number(t[1]) % 12) + (t[3].toLowerCase() === 'p' ? 12 : 0), range = f && [seconds(f[1]), seconds(f[2])];
  return { date, ...(t && { time: `${String(hour).padStart(2, '0')}:${t[2]}` }), ...(words && { title: words }), ...(range && range[1] > range[0] && { footage: range }), ...(note && { note }) };
}

// ---- the list ----
/**
 * `before` is flights.json; `videos` what the channel has, `complete` whether that is everything since "since".
 * Returns { data, added, changed, gone, notes, others }.
 */
export function mergeFlights(before, videos, { complete, today }) {
  // made-up flights make way for real ones
  const old = before.basis === 'observed' ? before.flights : [], known = new Map(old.filter((f) => f.video).map((f) => [idOf(f.video), f]));
  const skip = new Set(before.notFlights ?? []), taken = new Set(old.map((f) => f.id)), out = [...old], report = { added: [], changed: [], gone: [], notes: [], others: [] }, seen = new Set();
  for (const v of [...videos].sort((a, b) => a.published.localeCompare(b.published))) {
    seen.add(v.id);
    const read = skip.has(v.id) ? null : readFlight(v);
    if (!read) { report.others.push(v.title); continue; }
    const { note, ...flight } = read, was = known.get(v.id);
    if (flight.date < before.since && !was) continue;
    if (note) report.notes.push(`"${v.title}": ${note}`);
    if (was) {
      // the id of a flight never changes: the progress logs refer to it. So neither does its date
      const now = { id: was.id, date: was.date, ...(flight.time && { time: flight.time }), ...(flight.title && { title: flight.title }), video: link(v.id), ...(flight.footage && { footage: flight.footage }) };
      if (flight.date !== was.date) report.notes.push(`"${v.title}": the title now says ${flight.date}, but the flight stays at ${was.date}, because progress may refer to it`);
      if (JSON.stringify(now) !== JSON.stringify(was)) { out[out.indexOf(was)] = now; report.changed.push(now); }
      continue;
    }
    let id = flight.date;
    for (let n = 98; taken.has(id); n++) id = flight.date + String.fromCharCode(n);
    taken.add(id);
    const { date, time, title, footage } = flight, added = { id, date, ...(time && { time }), ...(title && { title }), video: link(v.id), ...(footage && { footage }) };
    out.push(added);
    report.added.push(added);
  }
  // the flight was still flown, but a video that is no longer there cannot be linked
  if (complete) for (const [id, f] of known) if (!seen.has(id) && out.includes(f)) { out[out.indexOf(f)] = { id: f.id, date: f.date, ...(f.time && { time: f.time }) }; report.gone.push(f); }
  const flights = out.filter((f) => !skip.has(idOf(f.video))).sort((a, b) => (a.id < b.id ? -1 : 1));
  const { basis, refreshed, flights: _, ...head } = before;
  return { data: { basis: 'observed', ...head, refreshed: today, flights }, ...report };
}

// ---- YouTube ----
const get = async (url, options) => {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (res.ok) return res;
  const why = await res.json().then((j) => j.error?.message, () => null);
  throw new Error(`YouTube answered ${res.status}${why ? `: ${why.replace(/<[^>]*>/g, '')}` : ''}`);
};
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s = '') => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => (dec ? String.fromCodePoint(dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : entities[name] ?? all));

/** The channel's public feed: the 15 newest videos. */
export function readFeed(xml) {
  const tag = (entry, name) => plain(entry.match(new RegExp(`<${name}>([^]*?)</${name}>`))?.[1]);
  return xml.split('<entry>').slice(1).map((e) => ({ id: tag(e, 'yt:videoId'), title: tag(e, 'title'), description: tag(e, 'media:description'), published: tag(e, 'published') })).filter((v) => v.id && v.published);
}
/** Everything the channel uploaded since a day, through the YouTube Data API. */
export async function readUploads(channelId, since, key, load = get) {
  const videos = [];
  let page = '';
  do {
    const query = new URLSearchParams({ part: 'snippet,contentDetails', maxResults: '50', playlistId: 'UU' + channelId.slice(2), ...(page && { pageToken: page }) });
    // the key goes in a header, so that it does not end up in an address in some log
    const { items, nextPageToken } = await (await load(`https://www.googleapis.com/youtube/v3/playlistItems?${query}`, { headers: { 'x-goog-api-key': key } })).json();
    videos.push(...items.filter((i) => i.contentDetails.videoPublishedAt).map((i) => ({ id: i.contentDetails.videoId, title: i.snippet.title, description: i.snippet.description, published: i.contentDetails.videoPublishedAt })));
    // newest first, so a page that ends before that day is the last one that matters
    page = videos.length && videos.at(-1).published.slice(0, 10) >= since ? nextPageToken : null;
  } while (page);
  return videos;
}

// ---- the command ----
async function run() {
  const { values: args } = parseArgs({ options: { check: { type: 'boolean' } } }), before = await readData('flights.json'), key = process.env.YOUTUBE_API_KEY;
  const videos = key ? await readUploads(before.channelId, before.since, key) : readFeed(await (await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${before.channelId}`)).text());
  if (!videos.length) throw new Error('The channel came back empty. Nothing was changed');
  const r = mergeFlights(before, videos, { complete: !!key, today: new Date().toISOString().slice(0, 10) }), { flights } = r.data;
  if (!flights.length) throw new Error('There is no flight among these videos. Nothing was changed');

  const say = (what, list, line) => { if (list.length) console.log(`${list.length} ${what}\n${list.slice(0, 40).map((x) => '  ' + line(x)).join('\n')}${list.length > 40 ? `\n  and ${list.length - 40} more` : ''}`); };
  console.log(`${videos.length} videos read ${key ? `through the YouTube Data API, since ${before.since}` : 'from the public feed, which has only the newest 15'}`);
  say('new flights', r.added, (f) => `${f.id}  ${f.title ?? ''}`);
  say('flights with another title, time or footage', r.changed, (f) => `${f.id}  ${f.title ?? ''}`);
  say('flights whose video is gone', r.gone, (f) => f.id);
  say('videos that are not flights over the site', r.others, (t) => t);
  say('to look at', r.notes, (n) => n);
  console.log(`${flights.length} flights, from ${flights[0].date} to ${flights.at(-1).date}`);
  if (!key) console.log(`For everything since ${before.since}, set YOUTUBE_API_KEY. See schema/README.md`);
  if (args.check) return;
  await writeFile(DATA + 'flights.json', formatFlights(r.data));
  console.log('flights.json written');
  // illustrative progress is spread over the flights there are, so it has to follow
  for (const line of await updateIllustrative()) console.log(line);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run().catch((e) => { console.error(e.message); process.exit(1); });
