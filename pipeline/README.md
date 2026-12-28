# From video to progress

The automatic way to turn a flight into progress on the site, for if Joe Tegtmeyer agrees to it. Until then progress is
recorded by hand, with `npm run record`. Only the first step exists. Matching stills to the model, reading
what is built, and Joe's review come after it.

## Before anything else: Joe's agreement

The videos are Joe Tegtmeyer's. Nothing here may be run on his footage until he has agreed to it. Ask him for the
files: the edited video, or better, what came from the drone. These tools work on files you have and never download
anything. YouTube's terms do not allow downloading videos without permission.

Stills stay out of this repository, which is public.

## Taking stills

Needs ffmpeg and Python 3.10 or later, and no Python packages.

```bash
python3 pipeline/stills.py sample 2026-12-16 path/to/video.mp4
```

It looks at four frames per second, only where `flights.json` says the footage of the flight is, and keeps the
sharpest of every two seconds. It leaves out frames that are black, blurred, or show the same as the one before. A cut
in the video starts a new shot. The stills go to `~/media/tx_construction/stills/<flight>/`; set `TX_MEDIA` or
`--media` for another place.

| Option | For |
|---|---|
| `--whole` | A file that is not the edited video, so that the times in `flights.json` do not apply |
| several files | What came from the drone, in order. Each becomes a clip: a, b, c |
| `--every 1` | More stills: one for every second |
| `--again` | Replacing the stills a flight has |

A still is named after its clip and its time in seconds: `a0312.25.jpg`. It is the frame on screen at that moment, to
within one frame. That matters for the next step, which works out where the camera was.

## Saying what is where

`sample` also makes a page, `index.html`, next to the stills. Open it, click the first and the last still that show a
structure, then its name. Put the text it makes in `pipeline/segments/<flight>.json`, and run:

```bash
python3 pipeline/stills.py assign 2026-12-16
```

Now `stills.json` lists the candidates for every structure. A still can show several.

## Tests

`npm run test:pipeline` runs them on a video it makes itself, with a blurred moment, a standstill, black and a cut at
known times.
