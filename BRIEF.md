# Giga Texas Build Tracker: brief

## What it is

A website that shows how Giga Texas is being built, bay by bay. Every tracked structure is a 3D model
on a grid of bays. Pick a building, a bay and a flight, and see what stood there on that date.

The record comes from what Joe Tegtmeyer's public flyover videos show. Someone watches a flight and notes what
stands in each bay, on a page made for it (`npm run record`). The site links to his videos and shows none of his images.

Joe Tegtmeyer is not involved in the site, and the site must not suggest that he is. If he agrees to it, stills from
his videos could be matched to the model and read by an AI (see `pipeline/`). Until then nothing is downloaded or copied.

**Today the progress data is illustrative.** The site layout is real (OpenStreetMap), and so are the flights and
videos (Joe's YouTube channel). The progress is made up to show how the site works, and can differ a lot from what
a video shows. The site says so wherever it shows progress next to a flight, until real data replaces it.

## Who it is for

People who follow the construction and want more than a video: what changed since last time, how far
along a building is, when a given bay was poured, framed or roofed.

## Pages

| Page | What it answers |
|---|---|
| Home | What is this, and what changed on the latest flight? |
| Site model | What did the whole site look like on any flight? |
| Structure page, one per tracked structure | How far along is it, how did it get there, what happened in this bay? |
| Flights | What did each flight show? |

The design is the canvas "Giga Texas tracker website design":
<https://claude.ai/artifact/1FuxD9FZNzxepHcP5C7xda>. It has two looks, Tesla and SpaceX, and a switch
between them that is remembered per visitor.

## Rules for the site model

The model will be corrected, refined and extended for as long as the site is being built. These rules
keep that cheap. A change that breaks one needs a good reason, written in its pull request.

1. **Nothing about a specific structure lives in code.** Structures, stages, flights, progress and map
   geometry are data files in `public/data/`.
2. **Stable ids, never array positions.** Bays (`A01`), flights (`2026-04-01`), elements and stages are
   referred to by id.
3. **Model revisions.** Each structure file has a `modelRev`, and progress is recorded against one. A new
   grid ships with a remap, so history is carried over instead of lost.
4. **One catalog drives everything.** `catalog.json` lists the elements and their stages. Legends,
   progress rows, chart lines, milestones, colours, and later the AI prompt, all come from it.
5. **Geometry is not limited to boxes.** Uneven bays, missing bays, floor heights and several zones are
   all allowed in a structure file. Only `public/js/model/structure.js` turns them into polygons.
6. **The renderer sits behind one small interface:** `attach`, `detach`, `draw`, `flyTo`, `zoomBy`,
   `pick`, `labels`. Pages know nothing else about it, so it can be refined or replaced.
7. **Map context can be regenerated.** Extracted map layers and hand-made additions live in separate files.
8. **Schemas, tests and screenshots guard every change.**

## Must always be on the site

- "An independent project. Not affiliated with or endorsed by Tesla, SpaceX or Joe Tegtmeyer, whose public videos it
  links to."
- "Map data © OpenStreetMap contributors", linked to <https://www.openstreetmap.org/copyright>.
- A clear label wherever the progress shown is illustrative.

## Technical constraints

- Static files in `public/`, served at `/tx_construction/`. All URLs in the site are relative, so it
  also works from any other path.
- No build step and no runtime dependencies from a CDN, apart from Google Fonts. Node is used for tests
  and tools only.
- Works at phone width, by keyboard, and with reduced motion.
