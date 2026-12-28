// The list of flights (data/flights.json), oldest first, and the dates on it.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 864e5;

export function buildFlights(raw) {
  const list = raw.flights.map((f, index) => {
    const t = Date.parse(f.date + 'T00:00:00Z'), d = new Date(t);
    return {
      ...f, page: f.video, index, t, label: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, clock: f.time ? clockOf(f.time) : null,
      // the video opens where the footage of the flight starts, after the introduction
      video: videoAt(f, f.footage?.[0])
    };
  });
  if (!list.length) throw new Error('There are no flights');
  const byId = new Map(list.map((f) => [f.id, f.index])), last = list.length - 1;
  const t0 = list[0].t, t1 = list[last].t;

  // Where a moment falls between two flights, as a share of the whole row of flights. A slider steps from
  // flight to flight, so its months have to follow the flights even when these are unevenly spaced.
  const shareByStep = (t) => {
    if (!last) return 0;
    let i = 0;
    while (i < last - 1 && list[i + 1].t <= t) i++;
    return (i + (t - list[i].t) / ((list[i + 1].t - list[i].t) || DAY)) / last;
  };
  const shareByDate = (t) => (t1 > t0 ? (t - t0) / (t1 - t0) : 0);

  return {
    basis: raw.basis, real: raw.basis === 'observed', channel: raw.channel, credit: raw.credit, list, last,
    indexOf(id) { if (!byId.has(id)) throw new Error(`There is no flight "${id}"`); return byId.get(id); },
    has: (id) => byId.has(id),
    shareByDate: (k) => shareByDate(list[k].t),
    /** Month marks for an axis: { name, date, step }, the last two as shares from 0 to 1. */
    months: monthsBetween(t0, t1).map((m) => ({ name: m.name, date: shareByDate(m.t), step: shareByStep(m.t) }))
  };
}

/** The link to a moment in a flight's video, or to its start; null when it has no video. */
export const videoAt = (flight, seconds) => {
  const url = flight.page ?? flight.video;
  return url ? url + (seconds === undefined ? '' : `&t=${Math.floor(seconds)}s`) : null;
};

/** 08:55 as 8:55 AM: the time is Texan, and so is the way to write it. */
function clockOf(time) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// The first flight's month sits at the start of the axis; the others at the first of the month.
function monthsBetween(t0, t1) {
  const out = [], first = new Date(t0);
  for (let y = first.getUTCFullYear(), m = first.getUTCMonth(); ; m === 11 ? (m = 0, y++) : m++) {
    const t = Math.max(t0, Date.UTC(y, m, 1));
    if (t > t1) break;
    out.push({ t, name: MONTHS[m] + (m === 0 && out.length ? ' ' + y : '') });
  }
  const every = Math.ceil(out.length / 14);
  return out.filter((_, i) => i % every === 0);
}
