# The brushed words on the guide posts → public/textures/signs.webp: 峠みち (the way to the pass) · 湖みち (the way to the lake) ·
# 村へ (to the village) · 牛 (cattle, over the barn). Drawn with Shippori Mincho (SIL Open Font License, from @fontsource), then
# worn by weather. python3 work/signs.py
import os, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = R + '/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-japanese-800-normal.woff2'
W, H = 512, 128; words = ['峠みち', '湖みち', '村へ', '牛']; font = ImageFont.truetype(F, 104); S = Image.new('L', (W, H * 4), 0); d = ImageDraw.Draw(S)
for i, w in enumerate(words):
    x = 44
    for k, ch in enumerate(w): b = d.textbbox((0, 0), ch, font=font); d.text((x - b[0], i * H + (H - (b[3] - b[1])) / 2 - b[1] + (3 if k % 2 else -2)), ch, font=font, fill=255); x += (b[2] - b[0]) + 26
rng = np.random.default_rng(4)
def noise(n):
    a = rng.random((H * 4 // n + 2, W // n + 2)); return np.asarray(Image.fromarray((a * 255).astype('uint8')).resize((W, H * 4), Image.BICUBIC), float) / 255
a = np.asarray(S.filter(ImageFilter.GaussianBlur(1.3)), float) / 255; grain = np.asarray(Image.fromarray((rng.random((H * 4, 40)) * 255).astype('uint8')).resize((W, H * 4), Image.BICUBIC), float) / 255
a = np.clip((a - 0.5 + (noise(5) - 0.5) * 0.28) * 4 + 0.5, 0, 1) * np.clip(0.55 + 0.75 * noise(24) - 0.42 * (grain > 0.72) * noise(9), 0.12, 1)
im = np.zeros((H * 4, W, 4), 'uint8'); im[..., :3] = (24, 20, 17); im[..., 3] = (a * 255).astype('uint8'); Image.fromarray(im).save(R + '/public/textures/signs.webp', quality=90, method=6, exact=True); print(os.path.getsize(R + '/public/textures/signs.webp'))
