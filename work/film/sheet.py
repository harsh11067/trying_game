# python3 sheet.py dir out.jpg width columns names... (without .jpg), names written in the corner
import sys; from PIL import Image, ImageDraw
d, out, w, cols, *ns = sys.argv[1:]; w = int(w); cols = int(cols); im = [Image.open(f'{d}/{n}.jpg') for n in ns]; h = max(round(w * i.height / i.width) for i in im); S = Image.new('RGB', (w * cols, h * -(-len(im) // cols)))
for k, (i, n) in enumerate(zip(im, ns)): x, y = k % cols * w, k // cols * h; S.paste(i.resize((w, round(w * i.height / i.width)), Image.LANCZOS), (x, y)); ImageDraw.Draw(S).text((x + 5, y + 3), n, fill=(255, 240, 120), stroke_width=2, stroke_fill=(0, 0, 0))
S.save(out, quality=88)
