# Claude Code Instructions

## About this repo
Giga Texas Build Tracker: a static website that shows the construction of Giga Texas bay by bay.
This project was scaffolded by the Project Manager. It is configured to work with the Claude Code GitHub Actions workflow.

## Layout
- `BRIEF.md` — product / build brief, including the rules for the site model (read this first)
- `public/` — static site served locally at `/tx_construction/` (Tailscale / host)
- `public/data/` — everything the site knows: structures, stages, flights, progress, map
- `public/js/model/`, `core/`, `view/` — reads the data files; counts and words; draws the model (one file per layer)
- `public/js/app/` — the pages, their shared header and footer (`shell.js`), and the parts they are made of
- `schema/` — a schema per data file, and `schema/README.md` on how to change the site model
- `pipeline/` — from video to progress, in Python; see `pipeline/README.md`. Never run it on Joe's footage without his agreement, and never download his videos
- `tools/` — preview server and other development tools (Node, never shipped)
- `tools/osm-extract.mjs` — rebuilds the surroundings in `site.geo.json` from OpenStreetMap (`npm run map`)
- `tools/record.mjs` — the page for recording what a video shows, on this computer only (`npm run record`)
- `tools/fetch-flights.mjs` — brings `flights.json` up to date with Joe's YouTube channel (`npm run flights`)
- `tools/remap-bays.mjs` — carries a structure's history over to a new grid of bays
- `tools/reference/site.js` — the design's own script; the tests compare the site's numbers with it. Do not edit
- `tests/` — run with `npm test`; `npm run test:pipeline` tests the pipeline; `npm run validate` checks only the data.
  `npm run test:pages` clicks through the pages in a browser, `npm run compare` draws the design's model next to ours and
  `npm run shots` pictures every page (these need `npx playwright install --with-deps chromium`)
- `.github/workflows/claude.yml` — Claude Code agent on issues / `@claude` comments

## Local clone
On the project host the repo is cloned to:
`/home/peeth/projects/tx_construction`

The live site is served straight from that clone's `public/`, so whatever is checked out there is live.
Develop in a git worktree and preview with `npm run serve`, which uses its own port.

## Behavior
- Always work on a new branch, never commit directly to main
- Open a pull request when done
- Keep changes small and focused
- Write clear commit messages
- Prefer updating `public/` for the live Tailscale site unless the brief says otherwise
