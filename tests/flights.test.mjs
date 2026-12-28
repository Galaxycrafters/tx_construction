import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFlights } from '../public/js/core/flights.js';
import { mergeFlights, readFeed, readFlight, readUploads } from '../tools/fetch-flights.mjs';

const video = (title, published, description = '', id = title.slice(0, 11).padEnd(11, '_').replace(/[^\w-]/g, '_')) => ({ id, title, published, description });

test('a title gives the date, the time and what it is about', () => {
  const about = 'Timestamps:\nDrone flight overview with discussion & illustration: 0:06 to 3:54\nDrone flight footage & infographics:4:15  to 37:52\n';
  assert.deepEqual(readFlight(video('Test Drill N of Cortex 2, “Lone Tree” Grading & Chip Fab Grows! 9 Dec 2026 Giga Texas Update(7:55AM)', '2026-12-09T18:30:00+00:00', about)),
    { date: '2026-12-09', time: '07:55', title: 'Test Drill N of Cortex 2, “Lone Tree” Grading & Chip Fab Grows!', footage: [255, 2272] });
  // the month in full, no footage range, and a video that went up late at night in Texas
  assert.deepEqual(readFlight(video('Massive Progress! 18 November 2026 Giga Texas Update (12:05 PM)', '2026-11-19T05:30:00Z')), { date: '2026-11-18', time: '12:05', title: 'Massive Progress!' });
  assert.deepEqual(readFlight(video('Long one! 3 Aug 2026 Giga Texas Update (12:10AM)', '2026-08-03T18:00:00Z', 'Drone flight footage: 5:00 to 1:02:03')), { date: '2026-08-03', time: '00:10', title: 'Long one!', footage: [300, 3723] });
});

test('videos of other places are not flights over the site', () => {
  for (const title of ['Tesla Lithium Plant Review & Discussion! 19 Dec 2026 Development Site & Operations Update (09:25 AM)', 'Starbase Flight 16! 20 Dec 2026', 'What I think of Giga Texas']) assert.equal(readFlight(video(title, '2026-12-20T14:00:00Z')), null, title);
});

test('a date that cannot be right gives way to the day the video went up', () => {
  const slip = readFlight(video('Happy New Year! 2 Jan 2026 Giga Texas Update (8:00AM)', '2027-01-02T20:00:00Z'));
  assert.equal(slip.date, '2027-01-02');
  assert.match(slip.note, /its title says 2026-01-02/);
  // half past two at night in universal time is still the evening before in Texas
  assert.equal(readFlight(video('Giga Texas Update, no date', '2026-12-24T02:21:00Z')).date, '2026-12-23');
});

const start = (flights = [], more = {}) => ({ basis: 'observed', credit: 'Joe', since: '2026-04-01', flights, ...more });
const at = (day, name = 'Work', hour = 20) => video(`${name}! ${day} Dec 2026 Giga Texas Update (8:00AM)`, `2026-12-${String(day).padStart(2, '0')}T${hour}:00:00Z`, '', `${name}-${day}`.padEnd(11, 'x'));
const merge = (before, videos, complete = false) => mergeFlights(before, videos, { complete, today: '2026-12-28' });

test('new flights join the list in order, and made-up ones make way', () => {
  const r = merge({ ...start([{ id: '2026-04-01', date: '2026-04-01' }]), basis: 'illustrative' }, [at(9), at(7), at(7, 'Again', 23)]);
  assert.deepEqual(r.data.flights.map((f) => f.id), ['2026-12-07', '2026-12-07b', '2026-12-09']);
  assert.deepEqual([r.data.basis, r.data.refreshed, r.added.length], ['observed', '2026-12-28', 3]);
  assert.equal(r.data.flights[0].video, 'https://www.youtube.com/watch?v=Work-7xxxxx');
  assert.equal(merge(start([], { since: '2026-12-08' }), [at(7), at(9)]).data.flights.length, 1);
});

test('running it again changes nothing, and keeps what the feed no longer shows', () => {
  const once = merge(start(), [at(7), at(9)]).data, again = merge(once, [at(9)]);
  assert.deepEqual(again.data, once);
  assert.deepEqual([again.added, again.changed, again.gone], [[], [], []]);
});

test('a flight keeps its id and date when Joe changes the title', () => {
  const once = merge(start(), [at(7)]).data, renamed = { ...at(7), title: 'Better title! 8 Dec 2026 Giga Texas Update (9:30AM)', published: '2026-12-08T20:00:00Z' }, r = merge(once, [renamed]);
  assert.deepEqual(r.data.flights, [{ id: '2026-12-07', date: '2026-12-07', time: '09:30', title: 'Better title!', video: 'https://www.youtube.com/watch?v=Work-7xxxxx' }]);
  assert.match(r.notes[0], /stays at 2026-12-07/);
});

test('a video that is gone loses its link, but only when the whole channel was read', () => {
  const once = merge(start(), [at(7), at(9)]).data;
  assert.equal(merge(once, [at(9)]).gone.length, 0);
  const r = merge(once, [at(9)], true);
  assert.deepEqual(r.data.flights[0], { id: '2026-12-07', date: '2026-12-07', time: '08:00' });
  assert.equal(r.gone[0].id, '2026-12-07');
});

test('a video in "notFlights" stays out', () => {
  const once = merge(start(), [at(7), at(9)]).data;
  assert.deepEqual(merge({ ...once, notFlights: ['Work-7xxxxx'] }, [at(7), at(9)]).data.flights.map((f) => f.id), ['2026-12-09']);
});

test('the public feed is read as it comes', () => {
  const xml = `<?xml version="1.0"?><feed><title>Joe</title><entry><id>yt:video:abc</id><yt:videoId>abc</yt:videoId><title>Steel &amp; Roofs! 7 Dec 2026 Giga Texas Update (07:35AM)</title><published>2026-12-07T21:28:00+00:00</published><media:group><media:title>x</media:title><media:description>Model Y&#39;s
Drone flight footage: 5:13 to 30:57</media:description></media:group></entry></feed>`;
  assert.deepEqual(readFeed(xml), [{ id: 'abc', title: 'Steel & Roofs! 7 Dec 2026 Giga Texas Update (07:35AM)', description: 'Model Y\'s\nDrone flight footage: 5:13 to 30:57', published: '2026-12-07T21:28:00+00:00' }]);
});

test('the YouTube Data API is read page by page, until the first day that counts', async () => {
  const item = (id, day) => ({ snippet: { title: id, description: '' }, contentDetails: { videoId: id, videoPublishedAt: `${day}T20:00:00Z` } }), asked = [];
  const pages = { '': { items: [item('c', '2026-05-02'), { snippet: {}, contentDetails: { videoId: 'private' } }], nextPageToken: 'P2' }, P2: { items: [item('b', '2026-04-10'), item('a', '2026-03-01')], nextPageToken: 'P3' } };
  const load = async (url, { headers }) => { const q = new URL(url).searchParams; asked.push([q.get('playlistId'), q.get('pageToken'), headers['x-goog-api-key'], url.includes('SECRET')]); return { json: async () => pages[q.get('pageToken') ?? ''] }; };
  assert.deepEqual((await readUploads('UC123', '2026-04-01', 'SECRET', load)).map((v) => v.id), ['c', 'b', 'a']);
  assert.deepEqual(asked, [['UU123', null, 'SECRET', false], ['UU123', 'P2', 'SECRET', false]]);
});

test('the video opens where the flight starts', () => {
  const [a, b, c] = buildFlights({ flights: [{ id: '2026-12-07', date: '2026-12-07', time: '07:35', video: 'https://www.youtube.com/watch?v=x', footage: [313, 1857] }, { id: '2026-12-08', date: '2026-12-08', time: '12:05', video: 'https://www.youtube.com/watch?v=y' }, { id: '2026-12-09', date: '2026-12-09' }] }).list;
  assert.deepEqual([a.video, a.clock, b.video, b.clock, c.video, c.clock], ['https://www.youtube.com/watch?v=x&t=313s', '7:35 AM', 'https://www.youtube.com/watch?v=y', '12:05 PM', null, null]);
});
