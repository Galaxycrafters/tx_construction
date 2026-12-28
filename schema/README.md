# Changing the site model

Everything the site knows is in `public/data/`. Each file has a schema here that explains its fields.
After any change, run `npm run validate`, and `npm test` before a pull request.

| To | Change |
|---|---|
| Add a structure | Add `structures/<id>.json` and `progress/<id>.json`, and its id to `manifest.json` |
| Add or rename a stage (say, solar panels on the roof) | `catalog.json` |
| Change what is counted, or its colour in the chart | `metrics` in `catalog.json` |
| Correct a height, or where a structure stands | its file in `structures/` |
| Change its bays | its file in `structures/`: change the grid, raise `modelRev`, and run `node tools/remap-bays.mjs <id>` |
| Bring the flights up to date | run `npm run flights`, or `npm run flights -- --check` to only see what is new |
| Record what a flight showed | run `npm run record` |
| Bring the surroundings up to date with the map | run `npm run map`, or `npm run map -- --check` to only see what changed |
| Correct or add to the surroundings | `site.overrides.json`. `site.geo.json` comes from the map and is not edited by hand |

Bays are named by row letter and column number: `A01` is the first row, first column. The columns run in the
direction of the zone's `angle`. A bay has four sides: `row-` faces row A, `row+` the last row, `col-` the
first column and `col+` the last. Only outer sides have walls.

## Changing the bays of a structure

A grid can be corrected at any time without losing what was recorded:

1. Change `zones` in the structure's file and raise its `modelRev` by one. Bays can have different sizes
   (`"columns": [30, 25, 25]`), be left out (`omit`), and stand in several zones.
2. Run `node tools/remap-bays.mjs <id> --check` to see what will happen, and without `--check` to do it. Add
   `--moved` if the structure was also put in another place or turned.
3. Commit both files together.

The tool finds the old bays in git and gives each new one the history of the old bays it covers. A bay made of
several is at a stage once more than half of it is, so splitting loses nothing and joining is careful. It lists
the bays, floors and outer sides that got no history. `npm run validate` fails when bays changed without a new
`modelRev`, because every bay would then quietly show the history of another.

Progress goes by size, square metres or metres of wall, so a new grid does not change how far along a building is.

## Seeing what you change

Add `debug` to the address of a page with a model, such as `model.html?view=optimus&debug`. A panel then lets you
switch layers off and on, and show bay names, a grid in site coordinates and the ids of the map buildings. It
gives the camera as text to paste into a structure file, and the coordinates under the pointer.

## Flights

`npm run flights` reads Joe Tegtmeyer's YouTube channel and adds every flight over the site to `flights.json`: its
date and time, his title, the video, and where in it the flight starts and ends. It lists the videos it left out.

- **With a key** it reads everything since the day in `since`. Make a key for the "YouTube Data API v3" at
  <https://console.cloud.google.com/apis/credentials>. It is free for this use. Put it in a file called `.env` in
  the root of the project, as `YOUTUBE_API_KEY=...`. Git ignores that file.
- **Without a key** it reads the channel's public feed, which only has the 15 newest videos. Flights that are in the
  list already stay, so running it every few weeks misses nothing.
- A flight keeps its id and date, because the progress logs refer to them, even when Joe changes the title.
- A video that is taken for a flight by mistake: put its id in `notFlights`.
- [YouTube's rules](https://developers.google.com/youtube/terms/developer-policies) ask that titles and links are
  refreshed or removed within 30 days. Every run refreshes what it reads, and `npm run validate` says when it is time.

Illustrative progress is spread over the flights there are: the tool rewrites it after adding any. Logs with real
progress are never touched. The tests use the design's own 38 weekly flights, so new flights do not change them.

## Recording progress

`npm run record` opens a page at <http://localhost:8170/record/>, on this computer only. Joe's video plays there in
YouTube's own player, next to the plan of a structure:

1. Choose a flight and a structure. The first time, press "Start the record": the made-up progress of that structure
   makes way for a real one.
2. Select bays by clicking them or dragging over them, and say what stands there. What must be under it is filled in:
   a roof brings the steel, the foundation and cleared ground (`after` in the catalog).
3. The moment in the video goes along, and the site links to it.
4. Press Save. The page writes `public/data/progress/<id>.json`. Commit it to put it on the site.

What the record says, and what it does not:

- The first flight in a record is its starting point. Before it, the site says "Not recorded yet".
- A flight you looked at without noting a change is in the record with no updates: "No change". One that is missing
  has not been looked at, and the site says that too.
- A structure is either made up or recorded. The site marks what is made up as long as there is any.

## How the model is drawn

- `public/js/view/layers/` has one file per kind of thing. `elements.js` draws what the catalog lists: an element
  names its drawer in `draw`, and a stage picks a variant with `style`. Without either it is a plain coloured top.
- `fine.js` adds what shows from close by: joists, seams, panels, the thickness of steel and decks. It fades in
  while zooming, so the view from afar stays as designed. The debug panel has a switch for it.
- Fine detail, cranes and the finish of the surrounding buildings are how such things usually look. They do not come
  from footage. Only the stages do.

## Where the site is on earth

`origin` in `site.geo.json` is the latitude and longitude of x = 0, y = 0. It was found by matching 590 building
corners of the design to OpenStreetMap, and it does not change: every structure is placed from it. North is up
(y) and there is no rotation. `public/js/model/geography.js` converts both ways.

`tools/osm-extract.mjs` rebuilds the surroundings from the map. A table at its top says what goes into each layer,
from which size, and how much its shapes are simplified. Features keep the number they have on the map, so
corrections in `site.overrides.json` stay with the right building. If one of them is no longer on the map, the
tool says so and writes nothing.
