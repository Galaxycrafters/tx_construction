// One bay in words: its state on a flight, and how it got there.
import { compassName } from '../model/structure.js';
import { videoAt } from './flights.js';
import { dateOf } from './stats.js';

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

/** `limit` is how many lines of history to give, newest first. */
export function describeBay(dataset, structure, bayId, k, limit = 7) {
  const bay = structure.bays[structure.bayIndex.get(bayId)];
  if (!bay) return null;
  const { at, from, known, seen } = structure.progress, b = bay.index, { list } = dataset.flights;
  const about = { id: bay.id, title: `${structure.name}, bay ${bay.id}` };
  if (!known(k)) return { ...about, now: `Not recorded yet on ${list[k].label}.${from < list.length ? ` The record of this structure starts on ${list[from].label}.` : ''}`, events: [] };
  const parts = structure.parts.map((part, p) => ({ ...part, p })).filter((part) => part.in(bay));

  const now = structure.kind.elements.flatMap((element) => {
    const mine = parts.filter((x) => x.element === element), stages = mine.map((x) => at(x.p, b, k)), done = stages.filter(Boolean).length;
    if (!done) return [];
    if (element.nowCount) return [fill(element.nowCount, { done, total: mine.length })];
    const words = element.per === 'bay' && element.stages[stages[0] - 1].now;
    return words ? [words] : [];
  });

  // only when there is nothing at all: a log can start with the slab and never mention the ground
  if (!now.length) now.push(structure.kind.elements.find((e) => e.none)?.none ?? 'Nothing built yet');

  const events = [];
  for (let f = k; f >= from && events.length < limit; f--) {
    // of two things seen on the same flight, the one that is built later comes first
    for (const x of [...parts].reverse()) {
      const value = at(x.p, b, f), before = f > from ? at(x.p, b, f - 1) : 0;
      if (value === before) continue;
      const total = parts.filter((y) => y.element === x.element).length;
      const words = { part: x.part, total, side: x.side === undefined ? '' : compassName(bay.sides[x.side].normal) };
      const stage = x.element.stages[value - 1], text = stage ? stage.history : `${x.element.name} taken away`;
      const moment = seen(x.p, b, f);
      if (text) events.push({ flight: f, date: dateOf(dataset.flights, f, from), text: fill(text, words), video: moment === undefined ? null : videoAt(list[f], moment) });
    }
  }
  return {
    ...about,
    now: `On ${list[k].label}: ${now.join(', ')}.`,
    events: events.slice(0, limit)
  };
}
