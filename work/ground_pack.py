# python3 -I work/ground_pack.py <polyhaven raw folder> <public/textures/ground>
# Stacks four Poly Haven surfaces (colour, normals) into two tall strips for src/world/layers.js, with the broad light and
# dark evened out so the tiles do not show from afar. Prints each layer's average colour (AVG in layers.js).
import os, sys
import numpy as np
from PIL import Image
P, T = sys.argv[1], sys.argv[2]; os.makedirs(T, exist_ok=True)
L, S = ['coast_sand_01', 'rocky_trail', 'rock_face_03', 'forrest_ground_01'], 512
lin = lambda f: np.where(f <= .04045, f / 12.92, ((f + .055) / 1.055) ** 2.4)
c, n = Image.new('RGB', (S, S * 4)), Image.new('RGB', (S, S * 4))
for i, k in enumerate(L):
    a, b = (Image.open(f'{P}/{k}/{q}.jpg').convert('RGB').resize((S, S), Image.LANCZOS) for q in ('diff', 'nor'))
    x = lin(np.asarray(a) / 255.); big = lin(np.asarray(a.resize((8, 8), Image.BOX).resize((S, S), Image.BICUBIC)) / 255.)
    x = np.clip(x * 0.4 + 0.6 * x / np.maximum(big, .02) * x.reshape(-1, 3).mean(0), 0, 1)
    print(k, [round(float(v), 4) for v in x.reshape(-1, 3).mean(0)])
    s = np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
    c.paste(Image.fromarray((s * 255 + .5).astype('uint8')), (0, i * S)); n.paste(b, (0, i * S))
c.save(f'{T}/layers.webp', quality=86, method=6); n.save(f'{T}/layers_n.webp', quality=88, method=6)
