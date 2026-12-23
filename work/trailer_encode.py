# python3 -I work/trailer_encode.py <frames dir> <cards dir> <audio.webm> <out.mp4> — cut the trailer together.
# Each output frame is composed here (dissolves, captions, fades) and piped raw into one ffmpeg encode,
# so memory stays at a couple of frames however long the cut is.
import subprocess, sys
from PIL import Image
frames, cards, audio, out = sys.argv[1:5]
FF = '/home/hash/.local/ffmpeg7/ffmpeg-7.0.2-amd64-static/ffmpeg'
SHOTS = [('valley', 5.0), ('walk', 3.5), ('treehouse', 3.5), ('room', 3.5), ('fishing', 3.5), ('shake', 3.5),
         ('works', 3.5), ('hall', 4.0), ('hike', 3.5), ('lookout', 3.5), ('campfire', 3.5), ('stars', 5.0)]
XF, FPS, W, H = 0.5, 24, 1920, 1080
start, t = {}, 0.0
for name, d in SHOTS: start[name] = t; t += d - XF
TOTAL = t + XF
dur = dict(SHOTS)
CAPS = ['walk', 'room', 'fishing', 'shake', 'hall', 'hike', 'campfire']
# cards: (png, fade-in start, fade-in length, fade-out start or None, fade-out length)
CARDS = [('title', 0.9, 0.8, 3.6, 0.6)] + [(f'cap-{n}', start[n] + 0.55, 0.35, start[n] + dur[n] - 0.9, 0.35) for n in CAPS] + [('end', start['stars'] + 0.6, 0.9, None, 0)]
card_img = {c[0]: Image.open(f'{cards}/{c[0]}.png').convert('RGBA') for c in CARDS}

def shot_frame(name, t):
    n = round(dur[name] * FPS)
    i = min(n - 1, max(0, round((t - start[name]) * FPS)))
    return Image.open(f'{frames}/{name}/{i:04d}.jpg').convert('RGB').resize((W, H), Image.LANCZOS)

def ramp(t, a, ad, b, bd):
    v = min(1.0, max(0.0, (t - a) / ad))
    if b is not None: v *= min(1.0, max(0.0, 1 - (t - b) / bd))
    return v

N = round(TOTAL * FPS)
enc = subprocess.Popen([FF, '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-i', audio,
    '-filter_complex', f'[1:a]atrim=0:{TOTAL:.3f},asetpts=PTS-STARTPTS,alimiter=limit=0.89:attack=3:release=80:level=disabled,'
                       f'afade=t=in:st=0:d=1.2,afade=t=out:st={TOTAL - 2.2:.3f}:d=2.2,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]',
    '-map', '0:v', '-map', '[a]', '-t', f'{TOTAL:.3f}',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-profile:v', 'high', '-tune', 'film', '-pix_fmt', 'yuv420p', '-g', str(FPS * 2),
    '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
black = Image.new('RGB', (W, H))
for f in range(N):
    t = f / FPS
    live = [s for s, d in SHOTS if start[s] <= t < start[s] + d] or [SHOTS[-1][0]]
    img = shot_frame(live[0], t)
    if len(live) > 1: img = Image.blend(img, shot_frame(live[1], t), min(1.0, (t - start[live[1]]) / XF))   # the dissolve
    img = img.convert('RGBA')
    for name, a, ad, b, bd in CARDS:
        k = ramp(t, a, ad, b, bd)
        if k <= 0: continue
        c = card_img[name]
        if k < 1: c = c.copy(); c.putalpha(c.getchannel('A').point(lambda v, k=k: int(v * k)))
        img = Image.alpha_composite(img, c)
    img = img.convert('RGB')
    g = min(1.0, t / 1.0, (TOTAL - t) / 1.2)   # in from black, out to black
    if g < 1: img = Image.blend(black, img, max(0.0, g))
    enc.stdin.write(img.tobytes())
enc.stdin.close(); rc = enc.wait()
print('encoded' if rc == 0 else f'ffmpeg failed ({rc})', out, f'{TOTAL:.1f} s, {N} frames')
