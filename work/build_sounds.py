#!/usr/bin/env python3
"""Field recordings (sound/, kept out of git) -> public/sounds/*.ogg + src/data/sounds.json.

  python3 work/build_sounds.py [--only name,name] [--ffmpeg /path/to/ffmpeg]

Two kinds of thing come out:
  beds   long stereo air (wind, rain, sea, birds): the clean part of a recording, rumble taken out, its own slow swells
         evened (the game brings its own gusts, the ones you see crossing the grass), the end folded into the start.
  shots  single events (a boot on a board, a hoof, a stone, an owl): found, cut out, lifted off the hiss, matched in loudness
         and laid one after another in one file with silence between. sounds.json says where each one starts.

Which seconds are clean was worked out with an audio tagger and spectrograms (no speech, engines or planes in them).
Needs numpy, scipy and an ffmpeg with libopus. Licences and authors: CREDITS.md.
"""
import argparse, glob, json, os, subprocess, sys
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
from scipy.ndimage import uniform_filter1d, convolve1d, median_filter
from scipy.signal import butter, sosfiltfilt, stft, istft, lfilter, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT, SR = os.path.join(ROOT, 'sound'), os.path.join(ROOT, 'public', 'sounds'), 48000
FF = 'ffmpeg'
db = lambda v: 20 * np.log10(np.maximum(v, 1e-9))
un = lambda d: 10 ** (d / 20)


def load(pat, ss, t, ch=2):
    f = [g for g in glob.glob(os.path.join(glob.escape(SRC), '*')) if pat in os.path.basename(g) and '.com (1)' not in g and not g.endswith('crdownload')]
    if len(f) != 1: sys.exit(f'{pat}: {len(f)} files match in {SRC}')
    r = subprocess.run([FF, '-v', 'error', '-ss', str(ss), '-t', str(t), '-i', f[0], '-f', 'f32le', '-ar', str(SR), '-'], capture_output=True, check=True)
    n = {4: 4}.get(ch, ch)
    probe = subprocess.run([FF, '-hide_banner', '-i', f[0]], capture_output=True, text=True).stderr
    have = 4 if '4 channels' in probe or 'quad' in probe or '4.0' in probe else 1 if 'mono' in probe else 2
    x = np.frombuffer(r.stdout, np.float32).reshape(-1, have).astype(np.float64)
    if n == 1: return x.mean(1, keepdims=True)
    return np.repeat(x, 2, 1) if have == 1 and n == 2 else x


def hp(x, f, o=2): return sosfiltfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfiltfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def widen(x, k): m, s = (x[:, :1] + x[:, 1:]) / 2, (x[:, :1] - x[:, 1:]) / 2; return np.hstack([m + s * k, m - s * k])


def kweight(x):  # ITU-R BS.1770 at 48 kHz: how loud it is to an ear, not to a meter
    x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x, axis=0)
    return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], x, axis=0)
def lufs(x): return -0.691 + 10 * np.log10(np.sum(np.mean(kweight(x) ** 2, 0)) * (2 if x.shape[1] == 1 else 1) + 1e-12)
def peak_loud(x, win=0.06):  # the loudest 60 ms
    e = np.sum(kweight(np.vstack([x, np.zeros((int(SR * 0.05), x.shape[1]))])) ** 2, 1); n = int(win * SR); c = np.cumsum(np.concatenate([[0], e])); return -0.691 + 10 * np.log10(np.max(c[n:] - c[:-n]) / n * (2 if x.shape[1] == 1 else 1) + 1e-12)


def even(x, k=0.7, win=3.0, lim=12):  # take out the recording's own slow swells (k of them)
    e = np.sqrt(np.mean(x ** 2, 1)); n = int(win * SR); w = np.hanning(n); w /= w.sum()
    s = np.sqrt(np.maximum(fftconvolve(np.pad(e ** 2, n // 2, mode='reflect'), w, 'same')[n // 2:n // 2 + len(e)], 1e-14)); g = np.clip(-k * (db(s) - np.median(db(s))), -lim, lim)
    return x * un(g)[:, None]


def tame(x, over=14):  # single knocks and ticks that would give a loop away: nothing may stand this far above its surroundings
    n = 256; m = len(x) // n; e = db(np.sqrt(np.mean(x[:m * n].reshape(m, n, -1) ** 2, (1, 2)))); med = median_filter(e, 201, mode='reflect')
    g = -np.maximum(0, e - med - over); g = np.convolve(np.pad(np.minimum.reduce([np.roll(g, j) for j in (-1, 0, 1)]), 2, mode='edge'), np.ones(5) / 5, 'valid')
    return x * un(np.interp(np.arange(len(x)), (np.arange(m) + 0.5) * n, g))[:, None]


def fold(x, xf=3.0):  # the last xf seconds dissolve into the first, so it can go round
    n = int(xf * SR); a = np.sin(np.linspace(0, np.pi / 2, n))[:, None]; y = x[:-n].copy(); y[:n] = y[:n] * a + x[-n:] * a[::-1]; return y


def clean(x, floor=8, amount=16, below=None):  # lift an event off steady hiss: per-frequency noise floor from its own quiet moments
    y = np.zeros_like(x)
    for c in range(x.shape[1]):
        f, t, Z = stft(x[:, c], SR, nperseg=1024, noverlap=768); M = np.abs(Z); fr = M.mean(0); q = np.percentile(fr, floor); N = np.sqrt(np.mean(M[:, fr <= max(q, np.sort(fr)[min(3, len(fr) - 1)])] ** 2, 1, keepdims=True)) + 1e-9
        snr = np.maximum(M ** 2 / N ** 2 - 1, 0); g = snr / (snr + 3.5); g = np.maximum(g, un(-amount))
        k = np.array([1, 2, 3, 2, 1.]) / 9; g = convolve1d(convolve1d(g, k, axis=1), k, axis=0)
        _, z = istft(Z * g, SR, nperseg=1024, noverlap=768); y[:, c] = z[:len(x)] if len(z) >= len(x) else np.pad(z, (0, len(x) - len(z)))
    return y


def env(x, ms=8): return np.sqrt(np.maximum(uniform_filter1d(np.mean(x ** 2, 1), int(SR * ms / 1000)), 0))


def cut(x, a, b, fin=0.004, fout=0.06):
    y = x[max(0, int(a * SR)):int(b * SR)].copy(); n, m = int(fin * SR), min(int(fout * SR), len(y) // 2); y[:n] *= np.linspace(0, 1, n)[:, None]; y[-m:] *= (np.cos(np.linspace(0, np.pi, m)) * 0.5 + 0.5)[:, None]; return y


def hits(x, gap=0.3, thr=13, pre=0.012, length=0.5, tail=20, rise=None, least=0.2):
    """where the single events are: [(start, end)]. thr: dB above the quiet; tail: an event ends this far below its own peak; least: but it is
    given this long to ring out (a boot is a heel and then a sole), unless the next one comes first"""
    e = db(env(x)); h = SR // 500; E = e[::h]; T = 1 / 500; q = np.percentile(E, 15); g = int(gap / T); out = []; last = -1e9
    P = [i for i in range(1, len(E) - 1) if E[i] >= E[max(0, i - g):i + g].max() and E[i] > q + thr]
    for n_, i in enumerate(P):
        if i - last < g: continue
        last = i; a = i; lim = E[i] - (rise or 16)
        while a > 0 and E[a] > lim and i - a < 0.22 / T: a -= 1
        b = i
        while b < len(E) - 1 and (E[b:b + 25].max() > E[i] - tail) and b - i < length / T: b += 1
        nxt = min([j for j in P[n_ + 1:] if j - i >= g] or [len(E)]); b = min(max(b, a + int(least / T)), max(b, nxt - int(0.045 / T)), len(E) - 1); out.append((max(0, a * T - pre), b * T))
    return out


def even_shots(L, loud=-13.0, top=0.93):
    out = []
    for y in L:
        y = y * un(loud - peak_loud(y)); p = np.abs(y).max()
        if p > top: y = np.tanh(y / p * 1.4) / np.tanh(1.4) * top if p < top * 1.9 else y * top / p
        out.append(y)
    return out


# ---------------------------------------------------------------- what is made of what
def bed_pines(): return even(widen(lp(hp(load('264083', 325, 58), 110, 3), 9000), 1.7), 0.88, 1.8)
def bed_open(): return even(hp(load('725604', 225, 50), 110, 2), 0.88, 1.8)
def bed_howl(): return even(hp(load('725604', 357, 32), 60, 2), 0.35)
def bed_foliage(): return tame(even(widen(hp(load('62056', 341, 57), 190, 3), 1.6), 0.88, 1.8), 12)
def bed_dawn(): return hp(load('ID 0999', 0, 63), 420, 3)
def bed_day(): return tame(hp(load('288899', 1.5, 62), 170, 3), 20)
def bed_meadow(): return hp(load('717573', 2, 62), 420, 4)
def bed_crickets(): return even(hp(load('216135', 150, 26), 1250, 4), 0.8)
def bed_rain(): return tame(tame(even(hp(load('ID 0740', 82, 36.5), 230, 2), 0.95), 8), 7)      # (twice: single drops fell on something right by the microphone)
def bed_sea(): x = load('548274', 22, 82, 4); w, y = x[:, 0], x[:, 1]; return hp(np.stack([w * 0.7 + y, w * 0.7 - y], 1), 45, 2)      # four channels, front pair coded as sum and side
def bed_lap(): x = load('548274', 38, 21, 4); w, y = x[:, 0], x[:, 1]; return even(lp(hp(np.stack([w * 0.6 + y, w * 0.6 - y], 1), 260, 2), 5200), 0.6, 2)
def bed_stream(): return tame(even(hp(load('ID 2713', 243, 38), 180, 2), 0.7), 14)
def bed_high(): return even(lp(hp(load('ID 3203', 85, 26), 130, 2), 7000), 0.9, 1.8)

# the second lot: fires, the works' boiler, a mill wheel, wading, a clear brook, a music box's worth of somebody's diary
def bed_fire(): return tame(even(hp(load('730704', 20, 46), 70, 2), 0.7), 16)
def bed_hearth(): return tame(even(hp(load('ID 2857', 1, 42), 90, 2), 0.6), 24)
def bed_boiler(): return even(hp(load('460789', 150, 46), 45, 2), 0.8)
def bed_mill(): return even(hp(load('ID 2768', 30, 46), 60, 2), 0.7)
def bed_wade(): return even(hp(load('553159', 9.5, 27), 180, 2), 0.95, 1.2)
def bed_brook(): return tame(even(hp(load('ID 2713', 96, 34), 420, 2), 0.8), 10)      # (501730 and 647284 are not used: their licence is non-commercial)

BEDS = {  # name: (maker, loudness LUFS, kbit/s, fold s)
    'pines': (bed_pines, -24, 72, 4), 'open': (bed_open, -24, 72, 4), 'howl': (bed_howl, -24, 72, 4), 'foliage': (bed_foliage, -24, 72, 3), 'dawn': (bed_dawn, -24, 88, 2.5), 'day': (bed_day, -24, 80, 3),
    'meadow': (bed_meadow, -24, 80, 2.5), 'crickets': (bed_crickets, -24, 80, 3), 'rain': (bed_rain, -24, 88, 3), 'sea': (bed_sea, -22, 80, 4), 'lap': (bed_lap, -24, 72, 3), 'stream': (bed_stream, -24, 80, 3), 'high': (bed_high, -26, 64, 3),
    'fire': (bed_fire, -24, 72, 3), 'hearth': (bed_hearth, -26, 72, 3), 'boiler': (bed_boiler, -24, 56, 3), 'mill': (bed_mill, -24, 72, 3), 'wade': (bed_wade, -24, 72, 2), 'brook': (bed_brook, -24, 72, 3),
}


def pick(x, L, n, want=None):  # the n most alike in length and loudness, in their own order
    P = np.array([peak_loud(cut(x, a, b)) for a, b in L]); D = np.array([b - a for a, b in L]); s = np.abs(P - np.median(P)) / 4 + np.abs(D - np.median(D)) / 0.12; k = sorted(np.argsort(s)[:n]); return [cut(x, *L[i]) for i in k]


def steps(pat, ss, t, n, f=80, am=14, **k): x = clean(hp(load(pat, ss, t, 1), f, 2), amount=am); return pick(x, hits(x, **k), n)
def shot_grass(): return steps('ID 1253', 0, 23.4, 12, 160, 10, gap=0.42, thr=7, length=0.3, tail=13, rise=9)
def shot_gravel(): return steps('ID 3216', 0, 18, 14, 90, 12, gap=0.34, thr=9, length=0.3, tail=16, rise=13)
def shot_dirt(): return steps('362137', 0.1, 14, 14, 130, 18, gap=0.3, thr=9, length=0.24, tail=17, rise=14)
def shot_wood(): return steps('ID 0165', 0, 8.6, 12, 42, 14, gap=0.33, thr=16, length=0.42, tail=24)
def shot_mud(): return steps('ID 0495', 0, 9.6, 9, 110, 12, gap=0.34, thr=9, length=0.3, tail=16, rise=13)
def shot_stone(): return steps('738035', 16.6, 21, 12, 95, 16, gap=0.3, thr=13, length=0.26, tail=18)
def shot_clop(): return steps('ID 0496', 0, 8.6, 12, 60, 10, gap=0.17, thr=18, length=0.26, tail=24, least=0.16)
def shot_hoof(): return [lp(y, 2600, 1) for y in steps('ID 0611', 0, 12.8, 14, 45, 10, gap=0.085, thr=16, length=0.15, tail=22, least=0.11)]
def shot_stones(): x = hp(load('ID 1022', 0, 29.3, 1), 90, 2); return [cut(x, a, b, fout=0.25) for a, b in [(0.1, 1.2), (1.6, 2.5), (3.05, 3.95), (4.55, 5.4), (8.25, 9.3), (10.0, 10.8), (11.6, 12.8), (14.9, 15.6), (18.5, 19.4), (25.0, 25.9)]]
def shot_owl(): x = hp(load('ID 1764', 0, 7.9, 1), 250, 2); return [cut(x, 0.05, 2.0, fout=0.4), cut(x, 4.45, 7.7, fout=0.5)]
def shot_moo(): x = clean(lp(hp(load('216135', 178, 13, 1), 105, 3), 1900, 3), floor=30, amount=30); return [cut(x, 4.9, 8.2, 0.12, 0.9)]
def shot_creak(): x = clean(hp(load('62056', 538, 134, 1), 150, 3), floor=35, amount=22); return [cut(x, a - 538, b - 538, 0.02, 0.12) for a, b in [(544.35, 545.8), (546.65, 548.1), (548.9, 549.8), (640.45, 641.2), (642.2, 643.45), (664.1, 665.2), (669.4, 670.0), (670.6, 671.5)]]
def shot_thunder():
    near = [(('ID 0740', 3.6, 21), 1500)]; far = [('ID 2719', 1185, 17), ('ID 2719', 454.5, 13), ('ID 2719', 1272, 15), ('ID 2719', 705, 19), ('ID 2719', 834, 24), ('ID 2719', 1009, 24)]; out = []
    for (p, s, t), f in near + [(q, 1100) for q in far]: x = clean(lp(hp(load(p, s, t), 32, 2), f, 2), floor=12, amount=10); out.append(cut(x, 0, len(x) / SR - 0.02, 0.25, 4.0))
    return out

def shot_snow(): return steps('ID 2890', 0, 45, 14, 160, 10, gap=0.6, thr=7, length=0.55, tail=15, rise=9, least=0.34)
def shot_moo2(): x = clean(hp(load('513558', 0, 10.3, 1), 90, 3), floor=20, amount=18); return [cut(x, 1.75, 4.85, 0.08, 0.35), cut(x, 6.95, 9.7, 0.05, 0.4)]
def shot_train(): x = hp(load('125211', 44.5, 44), 45, 2); return [cut(x, 0, 43.5, 1.2, 8)]

# A boot through grass: a brush, not a crush. Evened out, cut short or robbed of its top the same recording turns to snow (a sound tagger hears it
# so too); left airy, let in slowly and long enough for one foot's brush to run into the next, it is a meadow. The heel is only felt.
def brush(n, src, step, length, up, top, heel, first=0, low=250):
    x = hp(load(*src, 1), 200, 2); H = hits(clean(x, amount=8), gap=0.42, **step); r = np.random.default_rng(21 + first); out = []
    for i in range(n):
        a = max(0, H[(i * 5 + first) % len(H)][0] - 0.1); y = hp(x[int(a * SR):int((a + length) * SR)], low, 1); lo = lp(y, 4500, 1); y = (lo + (y - lo) * top)[:, 0]
        m, q = int(up * SR), len(y) // 2; y[:m] *= np.sin(np.linspace(0, np.pi / 2, m)) ** 2; y[-q:] *= np.cos(np.linspace(0, np.pi / 2, q)) ** 2; y /= np.sqrt(uniform_filter1d(y ** 2, int(SR * 0.05)).max()) + 1e-9
        t = np.arange(len(y)) / SR; h = np.sin(2 * np.pi * r.uniform(70, 82) * t) * np.exp(-t * 26) * (1 - np.exp(-t * 90)); out.append((y + h / np.abs(h).max() * heel)[:, None])      # (no heel at a run: thump upon thump is a march)
    return out
MEADOW = (('ID 1253', 0, 23.4), dict(thr=7, length=0.34, tail=18, rise=14, least=0.3)); LITTER = (('ID 0137', 0, 62), dict(thr=8, length=0.34, tail=15, rise=11, least=0.27))
def shot_blade(): return brush(16, *MEADOW, 0.74, 0.15, 2.0, 0.04)
def shot_bladerun(): return brush(16, *MEADOW, 0.52, 0.09, 2.2, 0, 1, 900)
def shot_leaves(): return brush(16, *LITTER, 0.55, 0.07, 1.2, 0.08)      # dry leaves, the same way: they give, they do not crack

# The weight of him going into soft ground: the knock of a heel in earth. It lies under his steps in snow, sand, mud and dust.
def slow(y, k): n = int(len(y) / k); return np.interp(np.arange(n) * k, np.arange(len(y)), y[:, 0])[:, None]
def turf(n, run):
    r = np.random.default_rng(7 + run); blades = [slow(y, 0.62 if run else 0.7) for y in steps('ID 1253', 0, 23.4, 12, 160, 10, gap=0.42, thr=7, length=0.3, tail=13, rise=9)]; earth = steps('362137', 0.1, 14, 14, 60, 18, gap=0.3, thr=9, length=0.24, tail=17, rise=14); pad = steps('ID 0165', 0, 8.6, 12, 42, 14, gap=0.33, thr=16, length=0.42, tail=24); out = []
    for i in range(n):
        L = int(SR * (0.34 if run else 0.42)); y = np.zeros((L, 1)); t = np.arange(L) / SR
        def lay(x, at, k): a = int(at * SR); m = min(L - a, len(x)); y[a:a + m] += x[:m] * k
        rms = lambda x: np.sqrt(np.mean(x ** 2)) + 1e-9; unit = lambda x: x / (np.sqrt(np.max(uniform_filter1d(x[:, 0] ** 2, int(SR * 0.03)))) + 1e-9)
        roll = 0.055 if run else 0.115                                                  # from the heel to the ball of the foot
        for at, k in ((0.0, 1.0), (roll, 0.55)):
            f = r.uniform(62, 78) * (1.12 if run else 1); th = np.sin(2 * np.pi * f * (t - 0.35 * (1 - np.exp(-t * 30)) / 30)) * np.exp(-t * (30 if run else 36)) * (1 - np.exp(-t * 260)); lay(th[:, None] * 0.9, at, k * (1.0 if run else 0.7))
            lay(unit(lp(pad[(i * 5 + int(at * 90)) % len(pad)], 230, 2)), at, 0.55 * k); lay(unit(lp(hp(earth[(i * 3 + int(at * 70)) % len(earth)], 110, 1), 620, 2)), at + 0.004, 0.5 * k)
        b = unit(lp(lp(hp(blades[(i * 7) % len(blades)], 260, 1), 900, 1), 2300, 2)); a = int(SR * 0.045); b = b.copy(); b[:a] *= (np.linspace(0, 1, a) ** 1.6)[:, None]; lay(b, 0.0, r.uniform(0.3, 0.42) * (0.85 if run else 1.0))
        e = int(SR * 0.12); y[-e:] *= (np.cos(np.linspace(0, np.pi, e)) * 0.5 + 0.5)[:, None]; out.append(lp(y, 3600, 1))
    return out
def shot_turfrun(): return turf(16, 1)

SHOTS = {  # name: (maker, loudness of the loudest 60 ms, kbit/s)
    'grass': (shot_grass, -17, 56), 'leaves': (shot_leaves, -20, 72), 'gravel': (shot_gravel, -16, 56), 'dirt': (shot_dirt, -16, 56), 'wood': (shot_wood, -15, 56), 'mud': (shot_mud, -16, 56), 'stone': (shot_stone, -16, 56),
    'clop': (shot_clop, -15, 56), 'hoof': (shot_hoof, -15, 48), 'stones': (shot_stones, -17, 56), 'owl': (shot_owl, -16, 48), 'moo': (shot_moo, -16, 48), 'creak': (shot_creak, -17, 56), 'thunder': (shot_thunder, -13, 64),
    'blade': (shot_blade, -20, 72), 'bladerun': (shot_bladerun, -20, 72), 'turfrun': (shot_turfrun, -18, 56), 'snow': (shot_snow, -17, 56), 'moo2': (shot_moo2, -15, 48), 'train': (shot_train, -14, 56),
}


def tune():      # one piece out of the fifty minutes, for the music box by the bed: a small instrument in a small wooden case
    x = load('763521', 14 * 60 + 14, 4 * 60 + 40); x = lp(hp(x, 140, 2), 9000, 1); n = int(SR * 2); e = env(x, 200); k = np.nonzero(e > e.max() * 0.02)[0]; x = x[max(0, k[0] - n // 4):k[-1]]; x[:n // 4] *= np.linspace(0, 1, n // 4)[:, None]; x[-3 * n:] *= np.linspace(1, 0, 3 * n)[:, None] ** 2; return x * un(-22 - lufs(x))


def write(name, x, kbps):
    p = os.path.join(OUT, name + '.ogg'); ch = x.shape[1]
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-application', 'audio', p], input=x.astype(np.float32).tobytes(), check=True)
    return os.path.getsize(p)


def main():
    global FF
    ap = argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--ffmpeg', default=os.environ.get('FFMPEG', 'ffmpeg')); a = ap.parse_args(); FF = a.ffmpeg; os.makedirs(OUT, exist_ok=True)
    J = os.path.join(ROOT, 'src', 'data', 'sounds.json'); M = json.load(open(J)) if os.path.exists(J) else {'beds': {}, 'shots': {}}; only = a.only.split(',') if a.only else None; total = 0
    for k, (fn, loud, kb, xf) in BEDS.items():
        if only and k not in only: continue
        x = fold(fn(), xf); x -= x.mean(0); x *= un(loud - lufs(x)); p = np.abs(x).max()
        if p > 0.9: x = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.35 * np.tanh((np.abs(x) - 0.6) / 0.35)), x)
        s = write(k, x, kb); total += s; M['beds'][k] = {'dur': round(len(x) / SR, 3)}; print(f'bed   {k:9s} {len(x)/SR:5.1f}s  {lufs(x):6.1f} LUFS  peak {np.abs(x).max():.2f} (was {p:.2f})  {s//1024} KB', flush=True)
    for k, (fn, loud, kb) in SHOTS.items():
        if only and k not in only: continue
        L = even_shots(fn(), loud); g = np.zeros((int(SR * 0.09), L[0].shape[1])); at = []; parts = [g]; t = len(g)
        for y in L: at.append([round(t / SR, 4), round(len(y) / SR, 4)]); parts += [y, g]; t += len(y) + len(g)
        s = write(k, np.vstack(parts), kb); total += s; M['shots'][k] = at; print(f'shots {k:9s} {len(L):2d} x {np.mean([d for _, d in at]):.2f}s  {s//1024} KB', flush=True)
    if not only or 'diary' in only: x = tune(); s = write('diary', x, 64); total += s; print(f'tune  diary     {len(x)/SR:.0f}s  peak {np.abs(x).max():.2f}  {s//1024} KB', flush=True)
    M['beds'] = {k: M['beds'][k] for k in BEDS if k in M['beds']}; M['shots'] = {k: M['shots'][k] for k in SHOTS if k in M['shots']}
    json.dump(M, open(J, 'w'), separators=(',', ':')); print(f'{total/1e6:.2f} MB written')


if __name__ == '__main__': main()
