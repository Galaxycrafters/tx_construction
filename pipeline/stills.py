#!/usr/bin/env python3
"""Takes stills from the video of a flight. See pipeline/README.md.

    python3 pipeline/stills.py sample <flight> <video file> [more files]
    python3 pipeline/stills.py assign <flight>

`sample` picks the frames worth looking at, saves them outside the repository, and makes a page to look through them.
`assign` says which stills may show which structure, from pipeline/segments/<flight>.json.

It works on files you have. It never downloads anything. Needs ffmpeg, and nothing but Python itself.
"""
import argparse
import html
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'public' / 'data'
SEGMENTS = ROOT / 'pipeline' / 'segments'
MEDIA = Path(os.environ.get('TX_MEDIA') or Path.home() / 'media' / 'tx_construction')

RATE = 4              # frames looked at per second
# ffmpeg's own rounding hands over a frame up to half a step later than the time it gives it. Rounding up gives the
# frame that is on screen at that very time.
GRID = f'fps={RATE}:round=up'
THUMB = (32, 18)      # size in which frames are compared with each other
DARK, FLAT = 14, 20   # a frame darker than this on average, or with less contrast, shows nothing
SAME = 1.2            # average difference, of 255, below which two frames show the same
CUT = 22              # and above which the video has cut to something else
BLURRED = 0.45        # a still is dropped when it is less than this share as sharp as those around it
AROUND = 8            # that is, this many windows before and after


class Problem(Exception):
    """Something the person running this can do something about."""


@dataclass
class Frame:
    t: float          # seconds into the video
    sharpness: float
    thumb: bytes      # THUMB grey values


# ---- choosing ----
def difference(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)


def shots_of(frames):
    """The number of the shot each frame is in. A new one starts where the picture changes all at once."""
    steps = [difference(a.thumb, b.thumb) for a, b in zip(frames, frames[1:])]
    out, shot = [0] if frames else [], 0
    for i, step in enumerate(steps):
        near = steps[max(0, i - 4):i] + steps[i + 1:i + 5]
        if step > CUT and step > 3 * (statistics.median(near) if near else 0):
            shot += 1
        out.append(shot)
    return out


def choose(frames, every):
    """Picks the sharpest frame of every so many seconds. Returns [(index, shot)] and how many windows were dropped, by reason."""
    shots, dropped = shots_of(frames), {'empty': 0, 'blurred': 0, 'same': 0}
    windows = {}
    for i, f in enumerate(frames):
        # a window never runs over a cut, so that every shot gets a still of its own
        windows.setdefault((int((f.t - frames[0].t) / every + 1e-9), shots[i]), []).append(i)

    best = []
    for members in windows.values():
        seen = [i for i in members if sum(frames[i].thumb) / len(frames[i].thumb) >= DARK and max(frames[i].thumb) - min(frames[i].thumb) >= FLAT]
        if seen:
            best.append(max(seen, key=lambda i: frames[i].sharpness))
        else:
            dropped['empty'] += 1

    kept = []
    for n, i in enumerate(best):
        # sharp is relative: haze and height make all of a flight softer than a close look
        around = [frames[j].sharpness for j in best[max(0, n - AROUND):n + AROUND + 1] if shots[j] == shots[i]]
        if frames[i].sharpness < BLURRED * statistics.median(around):
            dropped['blurred'] += 1
        elif kept and shots[kept[-1]] == shots[i] and difference(frames[kept[-1]].thumb, frames[i].thumb) < SAME:
            dropped['same'] += 1
        else:
            kept.append(i)
    return [(i, shots[i]) for i in kept], dropped


# ---- video ----
def run(*args, **options):
    try:
        return subprocess.run([str(a) for a in args], check=True, capture_output=True, **options).stdout
    except FileNotFoundError:
        raise Problem(f'{args[0]} is not installed') from None
    except subprocess.CalledProcessError as e:
        why = e.stderr.decode(errors='replace').strip().splitlines()
        raise Problem(f'{args[0]} could not do this: {why[-1] if why else e}') from None


def probe(file):
    if not Path(file).is_file():
        raise Problem(f'There is no file {file}')
    info = json.loads(run('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file))
    if not info.get('streams'):
        raise Problem(f'{file} is not a video')
    return {'width': info['streams'][0]['width'], 'height': info['streams'][0]['height'], 'duration': float(info['format']['duration'])}


def look(file, start, end):
    """Reads the video once, small, and returns its Frames, RATE per second."""
    with tempfile.TemporaryDirectory() as tmp:
        # how much fine detail there is: what an edge filter leaves, on average
        graph = (f'[0:v]{GRID},split=2[a][b];'
                 f"[a]scale=960:-2,format=gray,convolution='0 -1 0 -1 4 -1 0 -1 0':'0 -1 0 -1 4 -1 0 -1 0':'0 -1 0 -1 4 -1 0 -1 0':'0 -1 0 -1 4 -1 0 -1 0',"
                 'signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=sharp.txt[sharp];'
                 f'[b]scale={THUMB[0]}:{THUMB[1]}:flags=area,format=gray[thumb]')
        raw = run('ffmpeg', '-v', 'error', '-ss', start, '-t', end - start, '-i', Path(file).resolve(), '-filter_complex', graph,
                  '-map', '[thumb]', '-f', 'rawvideo', 'pipe:1', '-map', '[sharp]', '-f', 'null', '-', cwd=tmp)
        sharp = [float(v) for v in re.findall(r'YAVG=([\d.]+)', (Path(tmp) / 'sharp.txt').read_text())]
    size = THUMB[0] * THUMB[1]
    thumbs = [raw[i:i + size] for i in range(0, len(raw) - size + 1, size)]
    return [Frame(start + n / RATE, s, t) for n, (s, t) in enumerate(zip(sharp, thumbs))]


def save(file, start, end, numbers, folder, name):
    """Saves frames, by their number in look(), in full size and as a thumbnail. name(number) is the file name without its end."""
    if not numbers:
        return
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        tmp = Path(tmp)
        # the same reading of the video as look() does, so that the same numbers are the same frames
        pick = '+'.join(f'eq(n,{n})' for n in numbers)
        graph = f"[0:v]{GRID},select='{pick}',split=2[full][b];[b]scale=360:-2[small]"
        run('ffmpeg', '-v', 'error', '-ss', start, '-t', end - start, '-i', Path(file).resolve(), '-filter_complex', graph,
            '-map', '[full]', '-fps_mode', 'passthrough', '-q:v', '2', tmp / 'full%06d.jpg', '-map', '[small]', '-fps_mode', 'passthrough', '-q:v', '5', tmp / 'small%06d.jpg')
        made = sorted(tmp.glob('full*.jpg'))
        if len(made) != len(numbers):
            raise Problem(f'ffmpeg saved {len(made)} of the {len(numbers)} stills')
        (folder / 'small').mkdir(exist_ok=True)
        for full, number in zip(made, numbers):
            full.rename(folder / f'{name(number)}.jpg')
            (tmp / full.name.replace('full', 'small')).rename(folder / 'small' / f'{name(number)}.jpg')


# ---- which structure ----
def seconds(text):
    """7:10 or 1:02:30 or 430 as seconds."""
    if not re.fullmatch(r'\d+(:[0-5]?\d){0,2}(\.\d+)?', str(text)):
        raise Problem(f'"{text}" is not a time. Write 7:10, or a number of seconds')
    total = 0.0
    for part in str(text).split(':'):
        total = total * 60 + float(part)
    return total


def clock(t):
    h, rest = divmod(int(t), 3600)
    return f'{h}:{rest // 60:02}:{rest % 60:02}' if h else f'{rest // 60}:{rest % 60:02}'


def assign(stills, segments, structures):
    """Gives every still the structures it may show. A segment is { structure, from, to, clip }; clip is "a" when left out."""
    ranges = []
    for s in segments:
        if s.get('structure') not in structures:
            raise Problem(f'There is no structure "{s.get("structure")}". There are: {", ".join(structures)}')
        start, end = seconds(s['from']), seconds(s['to'])
        if end < start:
            raise Problem(f'A segment of {s["structure"]} ends at {s["to"]}, before it starts at {s["from"]}')
        ranges.append((s['structure'], s.get('clip', 'a'), start, end))
    for still in stills:
        # give or take what a click on a still can be off
        found = {name for name, clip, start, end in ranges if clip == still['clip'] and start - 0.5 <= still['t'] <= end + 0.5}
        still['structures'] = [s for s in structures if s in found]
    return stills


# ---- the commands ----
def read(path, fallback=None):
    if fallback is not None and not path.exists():
        return fallback
    return json.loads(path.read_text())


def flight_of(name):
    flights = read(DATA / 'flights.json')['flights']
    found = next((f for f in flights if f['id'] == name), None)
    if not found:
        raise Problem(f'There is no flight "{name}". The newest are {", ".join(f["id"] for f in flights[-3:])}')
    return found


def finish(folder, manifest):
    """Assigns structures, and writes the list of stills and the page to look through them."""
    structures = read(DATA / 'manifest.json')['structures']
    assign(manifest['stills'], read(SEGMENTS / f'{manifest["flight"]}.json', []), structures)
    (folder / 'stills.json').write_text(json.dumps(manifest, indent=1) + '\n')
    (folder / 'index.html').write_text(page(manifest, structures))
    counts = {s: sum(s in still['structures'] for still in manifest['stills']) for s in structures}
    return counts


def sample(args):
    flight, folder = flight_of(args.flight), args.media / 'stills' / args.flight
    if (folder / 'stills.json').exists() and not args.again:
        raise Problem(f'{folder} already has the stills of this flight. Add --again to make them anew')
    edited = len(args.video) == 1 and not args.whole
    if edited and not flight.get('footage'):
        raise Problem('flights.json does not say where the footage of this flight starts and ends. Add --whole to use all of the file')

    clips, stills, total = [], [], {'empty': 0, 'blurred': 0, 'same': 0}
    args.media.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.media) as tmp:
        new = Path(tmp) / 'stills'
        new.mkdir()
        for n, file in enumerate(args.video):
            info, clip = probe(file), chr(97 + n)
            start, end = flight['footage'] if edited else (0, info['duration'])
            if end > info['duration'] + 2:
                raise Problem(f'{file} is {clock(info["duration"])} long, but the footage of this flight ends at {clock(end)}. Is it Joe\'s edited video? Add --whole if it is not')
            end = min(end, info['duration'])
            print(f'{Path(file).name}: looking from {clock(start)} to {clock(end)}', flush=True)
            frames = look(file, start, end)
            if not frames:
                raise Problem(f'There are no frames in {file} between {clock(start)} and {clock(end)}')
            chosen, dropped = choose(frames, args.every)
            name = lambda i, clip=clip, frames=frames: f'{clip}{frames[i].t:07.2f}'
            print(f'  saving {len(chosen)} stills', flush=True)
            save(file, start, end, [i for i, _ in chosen], new, name)
            for reason, count in dropped.items():
                total[reason] += count
            clips.append({'clip': clip, 'file': Path(file).name, 'from': start, 'to': round(end, 2), **info})
            stills += [{'id': name(i), 'clip': clip, 't': round(frames[i].t, 2), 'shot': shot, 'sharpness': round(frames[i].sharpness, 2), 'structures': []} for i, shot in chosen]
        manifest = {'flight': args.flight, 'edited': edited, 'video': flight.get('video') if edited else None, 'every': args.every, 'clips': clips, 'stills': stills}
        counts = finish(new, manifest)
        # only now does it take the place of an earlier set, which this tool made
        old = Path(tmp) / 'old'
        if folder.exists():
            folder.rename(old)
        folder.parent.mkdir(parents=True, exist_ok=True)
        new.rename(folder)
    print(f'{len(stills)} stills. Left out: {total["empty"]} black or empty, {total["blurred"]} blurred, {total["same"]} the same as the one before')
    report(folder, counts)


def assign_again(args):
    folder = args.media / 'stills' / args.flight
    if not (folder / 'stills.json').exists():
        raise Problem(f'There are no stills of {args.flight} in {args.media}. Run sample first')
    report(folder, finish(folder, read(folder / 'stills.json')))


def report(folder, counts):
    if any(counts.values()):
        print('Candidates: ' + ', '.join(f'{s} {n}' for s, n in counts.items()))
    else:
        print('No structures assigned yet: the page helps to say what is where')
    print(f'Look through them at {folder / "index.html"}')


def page(manifest, structures):
    template = (Path(__file__).parent / 'stills.html').read_text()
    # inside a script, "</" would end it
    data = json.dumps({**manifest, 'structures': structures}).replace('</', '<\\/')
    return template.replace('{{flight}}', html.escape(manifest['flight'])).replace('{{data}}', data)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    s = commands.add_parser('sample', help='pick and save the stills of a flight')
    s.add_argument('flight', help='its id in flights.json, such as 2026-12-16')
    s.add_argument('video', nargs='+', help="Joe's edited video, or the files from the drone in order")
    s.add_argument('--every', type=float, default=2, metavar='SECONDS', help='one still for so many seconds (2)')
    s.add_argument('--whole', action='store_true', help='use all of the file, not only the footage range in flights.json')
    s.add_argument('--again', action='store_true', help='replace the stills this flight has')
    s.set_defaults(run=sample)
    a = commands.add_parser('assign', help='read pipeline/segments/<flight>.json again')
    a.add_argument('flight')
    a.set_defaults(run=assign_again)
    for p in (s, a):
        p.add_argument('--media', type=Path, default=MEDIA, help=f'where stills are kept ({MEDIA})')
    args = parser.parse_args(argv)
    if getattr(args, 'every', 1) < 1 / RATE:
        parser.error(f'--every cannot be less than {1 / RATE}')
    try:
        args.run(args)
    except Problem as e:
        print(e, file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
