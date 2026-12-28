"""python3 -m unittest discover pipeline/tests"""
import contextlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import stills  # noqa: E402
from stills import Frame, Problem, assign, choose, clock, seconds  # noqa: E402

SIZE = stills.THUMB[0] * stills.THUMB[1]


def picture(shift, base=60):
    """A grey slope that moves with `shift`: every step is a slightly different view."""
    return bytes((base + (i * 3 + shift * 4) % 120) for i in range(SIZE))


def series(*parts):
    """Frames at RATE per second from (count, sharpness, thumb of the nth)."""
    out = []
    for count, sharp, thumb in parts:
        for n in range(count):
            out.append(Frame(len(out) / stills.RATE, sharp(n) if callable(sharp) else sharp, thumb(n)))
    return out


class Choosing(unittest.TestCase):
    def test_the_sharpest_of_every_window(self):
        chosen, dropped = choose(series((24, lambda n: 9 if n % 8 == 5 else 6, picture)), 2)
        self.assertEqual([i for i, _ in chosen], [5, 13, 21])
        self.assertEqual(dropped, {'empty': 0, 'blurred': 0, 'same': 0})

    def test_a_blurred_stretch_is_left_out(self):
        chosen, dropped = choose(series((32, 8, picture), (8, 2, lambda n: picture(n + 32)), (32, 8, lambda n: picture(n + 40))), 2)
        self.assertEqual(dropped['blurred'], 1)
        self.assertFalse([i for i, _ in chosen if 32 <= i < 40])

    def test_a_soft_flight_is_not_a_blurred_one(self):
        chosen, dropped = choose(series((40, 1.1, picture)), 2)
        self.assertEqual((len(chosen), dropped['blurred']), (5, 0))

    def test_hovering_gives_one_still(self):
        chosen, dropped = choose(series((40, 8, lambda n: picture(0))), 2)
        self.assertEqual((len(chosen), dropped['same']), (1, 4))

    def test_black_and_empty_frames(self):
        chosen, dropped = choose(series((8, 0, lambda n: bytes(SIZE)), (8, 0, lambda n: bytes([200]) * SIZE), (8, 8, picture)), 2)
        self.assertEqual((len(chosen), dropped['empty']), (1, 2))

    def test_a_cut_starts_a_shot_with_a_still_of_its_own(self):
        # the cut is in the middle of a window
        chosen, _ = choose(series((12, 8, picture), (12, 5, lambda n: picture(n, 130))), 2)
        self.assertEqual([shot for _, shot in chosen], [0, 0, 1, 1])

    def test_nothing_in_nothing_out(self):
        self.assertEqual(choose([], 2)[0], [])


class Assigning(unittest.TestCase):
    def test_times(self):
        self.assertEqual([seconds(t) for t in ('7:10', '1:02:30', '430', 12.5)], [430, 3750, 430, 12.5])
        self.assertEqual([clock(t) for t in (430.9, 3750, 5)], ['7:10', '1:02:30', '0:05'])
        for wrong in ('7.10.2', '7:75', 'ten', ''):
            with self.assertRaises(Problem):
                seconds(wrong)

    def test_a_still_can_show_several_structures(self):
        got = [{'clip': 'a', 't': t} for t in (8, 10, 20, 30)] + [{'clip': 'b', 't': 10}]
        assign(got, [{'structure': 'chipfab', 'from': '0:10', 'to': '0:20'}, {'structure': 'optimus', 'from': '0:20', 'to': '0:30'}, {'structure': 'cortex', 'clip': 'b', 'from': 0, 'to': 60}], ['optimus', 'chipfab', 'cortex'])
        self.assertEqual([s['structures'] for s in got], [[], ['chipfab'], ['optimus', 'chipfab'], ['optimus'], ['cortex']])

    def test_mistakes_are_named(self):
        with self.assertRaisesRegex(Problem, 'no structure "moon"'):
            assign([], [{'structure': 'moon', 'from': 0, 'to': 1}], ['optimus'])
        with self.assertRaisesRegex(Problem, 'before it starts'):
            assign([], [{'structure': 'optimus', 'from': '2:00', 'to': '1:00'}], ['optimus'])


class FromVideo(unittest.TestCase):
    """A made video: 10 s of movement with a blurred moment from 4.0 to 4.8, 6 s standing still, 2 s black, then another view."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.dir = Path(cls.tmp.name)
        cls.video = cls.dir / 'flight.mp4'
        # detail that does not repeat, and does not change by itself
        noise = "geq=lum='128+60*sin(X/7+sin(Y/23)*3)*cos(Y/9+sin(X/31)*2)+40*sin((X+2*Y)/61)':cb=128:cr=128"
        move = "crop=640:360:x='if(lt(t,10),t*30,300)':y='if(lt(t,10),t*8,80)'"
        graph = (f"color=gray:s=1280x640:r=25:d=1,{noise},loop=-1:1:0,trim=duration=16,setpts=N/25/TB,{move},gblur=sigma=6:enable='between(t,4,4.8)'[a];"
                 'color=black:s=640x360:r=25:d=2[b];'
                 f"color=gray:s=1280x640:r=25:d=1,{noise},negate,eq=brightness=0.25,loop=-1:1:0,trim=duration=8,setpts=N/25/TB,crop=640:360:x='600-t*30':y=200[c];[a][b][c]concat=n=3,format=yuv420p[v]")
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-filter_complex', graph, '-map', '[v]', '-c:v', 'libx264', '-crf', '16', str(cls.video)], check=True)
        cls.flight = {'id': '2026-12-16', 'video': 'https://www.youtube.com/watch?v=x', 'footage': [2, 26]}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def go(self, *args, flight=None, segments=None):
        real, out, err = stills.read, io.StringIO(), io.StringIO()

        def read(path, *fallback):
            if path.name == 'flights.json':
                return {'flights': [flight or self.flight]}
            return segments if segments is not None and path.parent == stills.SEGMENTS else real(path, *fallback)
        with mock.patch.object(stills, 'read', read), contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = stills.main([str(a) for a in args])
        return code, out.getvalue() + err.getvalue()

    def sample(self, media, *more, **options):
        code, said = self.go('sample', '2026-12-16', self.video, '--media', self.dir / media, *more, **options)
        return code, said, self.dir / media / 'stills' / '2026-12-16'

    def test_the_stills_of_a_flight(self):
        code, said, folder = self.sample('one')
        self.assertEqual(code, 0, said)
        manifest = json.loads((folder / 'stills.json').read_text())
        times, shots = [s['t'] for s in manifest['stills']], [s['shot'] for s in manifest['stills']]
        self.assertGreaterEqual(times[0], 2)
        self.assertFalse([t for t in times if 4.0 <= t <= 4.8], 'none from the blurred moment')
        self.assertEqual(len([t for t in times if 9.7 < t < 16]), 1, 'one from standing still')
        self.assertFalse([t for t in times if 16 <= t < 18], 'none from the black')
        self.assertGreaterEqual(len([t for t in times if t >= 18]), 3)
        self.assertNotEqual(shots[0], shots[-1])
        self.assertEqual(shots, sorted(shots))
        # what is saved is the frame that was chosen, in full size and small
        names = {f'{s["id"]}.jpg' for s in manifest['stills']}
        self.assertEqual({p.name for p in folder.glob('*.jpg')}, names)
        self.assertEqual({p.name for p in (folder / 'small').glob('*.jpg')}, names)
        self.assertEqual(stills.probe(folder / f'{manifest["stills"][0]["id"]}.jpg')['width'], 640)
        self.assertEqual(sorted(p.name for p in (self.dir / 'one').iterdir()), ['stills'], 'nothing left behind')

    def test_a_saved_still_is_what_is_on_screen_at_its_time(self):
        def small(file):
            raw = stills.run('ffmpeg', '-v', 'error', '-i', file, '-vf', 'scale=64:36:flags=area,format=gray', '-f', 'rawvideo', 'pipe:1')
            return [raw[i:i + 2304] for i in range(0, len(raw), 2304)]
        _, _, folder = self.sample('two')
        frames = small(self.video)
        for still in json.loads((folder / 'stills.json').read_text())['stills']:
            if 9.9 <= still['t'] <= 16:
                continue    # standing still: many frames look the same
            [mine] = small(folder / f'{still["id"]}.jpg')
            # of the whole video, the frame that looks most like it is the one at that time, at 25 per second
            best = min(range(len(frames)), key=lambda n: stills.difference(mine, frames[n]))
            self.assertLess(abs(best / 25 - still['t']), 0.09, still['id'])

    def test_structures_can_be_assigned_afterwards(self):
        _, said, folder = self.sample('three')
        self.assertIn('No structures assigned yet', said)
        code, said = self.go('assign', '2026-12-16', '--media', self.dir / 'three', segments=[{'structure': 'optimus', 'from': '0:18', 'to': '0:26'}])
        self.assertEqual(code, 0, said)
        got = json.loads((folder / 'stills.json').read_text())['stills']
        self.assertTrue(all(('optimus' in s['structures']) == (s['t'] >= 17.5) for s in got))
        self.assertIn('"optimus"', (folder / 'index.html').read_text())

    def test_existing_stills_are_only_replaced_when_asked(self):
        _, _, folder = self.sample('four')
        before = (folder / 'stills.json').read_text()
        code, said, _ = self.sample('four', '--every', '4')
        self.assertEqual((code, (folder / 'stills.json').read_text()), (1, before))
        self.assertIn('--again', said)
        code, _, _ = self.sample('four', '--every', '4', '--again')
        after = json.loads((folder / 'stills.json').read_text())
        self.assertEqual((code, after['every']), (0, 4))
        self.assertEqual(len(list(folder.glob('*.jpg'))), len(after['stills']))

    def test_files_from_the_drone(self):
        code, said = self.go('sample', '2026-12-16', self.video, self.video, '--media', self.dir / 'five')
        self.assertEqual(code, 0, said)
        folder = self.dir / 'five' / 'stills' / '2026-12-16'
        manifest = json.loads((folder / 'stills.json').read_text())
        self.assertEqual(([c['clip'] for c in manifest['clips']], manifest['video'], {s['clip'] for s in manifest['stills']}), (['a', 'b'], None, {'a', 'b'}))

    def test_the_wrong_file_is_noticed(self):
        code, said, folder = self.sample('six', flight={**self.flight, 'footage': [282, 1872]})
        self.assertEqual(code, 1)
        self.assertIn('ends at 31:12', said)
        self.assertFalse(folder.exists())
        notes = self.dir / 'notes.txt'
        notes.write_text('not a video')
        self.assertEqual(self.go('sample', '2026-12-16', notes, '--media', self.dir / 'seven')[0], 1)


if __name__ == '__main__':
    unittest.main()
