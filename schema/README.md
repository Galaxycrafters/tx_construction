# Changing the site model

Everything the site knows is in `public/data/`. Each file has a schema here that explains its fields.
After any change, run `npm run validate`, and `npm test` before a pull request.

| To | Change |
|---|---|
| Add a structure | Add `structures/<id>.json` and `progress/<id>.json`, and its id to `manifest.json` |
| Add or rename a stage (say, solar panels on the roof) | `catalog.json` |
| Change what is counted, or its colour in the chart | `metrics` in `catalog.json` |
| Correct a height, or where a structure stands | its file in `structures/` |
| Change its bays | its file in `structures/`: change the grid, raise `modelRev`, and bring its progress log along |
| Record what a flight showed | add the flight to `flights.json`, and an entry at the end of the `progress/` files |
| Correct the surroundings | `site.overrides.json`. `site.geo.json` comes from the map and is not edited by hand |

Bays are named by row letter and column number: `A01` is the first row, first column. The columns run in the
direction of the zone's `angle`. A bay has four sides: `row-` faces row A, `row+` the last row, `col-` the
first column and `col+` the last. Only outer sides have walls.

## Seeing what you change

Add `debug` to the address of a page with a model, such as `model.html?view=optimus&debug`. A panel then lets you
switch layers off and on, and show bay names, a grid in site coordinates and the ids of the map buildings. It
gives the camera as text to paste into a structure file, and the coordinates under the pointer.
