# python3 work/itch_pack.py — release/itch: description.html (from the credits list itself) and the zip itch plays
import json, os, re, subprocess, zipfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = R + '/release/itch'
js = "import('%s/src/data/credits.js').then(m=>console.log(JSON.stringify(m.CREDITS||m.credits||m.default||Object.values(m)[0])))" % R
C = json.loads(subprocess.check_output(['node', '-e', js])); e = lambda s: str(s).replace('&', '&amp;').replace('<', '&lt;')
rows = [f"<li>{e(c['what'])}: {e(c['who'])} ({'<a href=' + chr(34) + c['link'] + chr(34) + '>' if c.get('link') else ''}{e(c['license'])}{'</a>' if c.get('link') else ''})</li>" for c in C if c.get('who') and not re.search(r'this project|unconfirmed', c['who'] + c['license'], re.I)]
K = lambda s: re.sub(r'\[(.+?)\]', r'<kbd>\1</kbd>', s)
LI = lambda L: '<ul>\n' + '\n'.join(f'<li>{K(x)}</li>' for x in L) + '\n</ul>'
html = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Yūgure: description (select all, copy, paste into itch)</title>
<style>body {{ font: 17px/1.5 Georgia, serif; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; }} h2 {{ margin-top: 1.8rem; }}</style></head><body>
<p><strong>Yūgure</strong> means dusk. It is a small valley between the mountains and the sea, and a treehouse in it that is yours. There is nothing to win and no clock but the sun. Walk out into the meadow, and stay as long as you like.</p>
<h2>A day there might go like this</h2>
{LI(['Wake in the treehouse, wash your face at the well, and hold out an arm: the macaw may come down to you', 'Whistle for a horse and ride it along the beach', 'Row across the lake, fish from the dock, or dive in and swim', 'Shake the fruit trees, sit on the swing, have tea at grandmother’s table', 'Start the machines at the old brick lantern works and make a paper lantern', 'Climb the lighthouse at sunset and watch the ships through its telescope', 'Light a fire on the ridge, lie back, and look at the stars'])}
<p>Spring turns to summer, leaves go gold and fall, and then snow lies on everything, on your shoulders too. Press [V] at any time and the whole valley becomes a model seen from above: click where you want to go and he walks there.</p>
<p>There is also a story, if you want one. It opens by itself the first time, and you can skip it.</p>
<h2>Controls</h2>
{LI(['[W] [A] [S] [D] walk, [Shift] run, [Space] jump, mouse to look, wheel to zoom', '[E] do what the prompt says, [Q] the other choice', '[J] whistle for a horse, [V] see it from above', '[N] map and routes, [F] let him walk the route himself, [I] home to the treehouse', '[Y] next season, [R] rain, hold [T] to pass time', '[P] settings and sound, [M] mute, [H] hide the help, [B] credits'])}
<h2>What you need</h2>
<p>A computer with a keyboard and mouse, and a recent Chrome, Edge, Firefox or Safari. On the title screen you can choose the picture: <em>Smooth</em> for a laptop, <em>Full</em> for a gaming graphics card, or leave it on <em>Automatic</em>. Headphones are worth it. Progress is kept in your browser.</p>
<h2>How it was made</h2>
<p>With three.js, by one person working with Claude, an AI assistant, which wrote the code, the modelling scripts for Blender and Unreal Engine, the music and the text. Wind, birds, rain, sea and footsteps are real recordings; many of the models and all of the scanned surfaces are by the artists below. Thank you to every one of them.</p>
<h2>Credits</h2>
<ul>
{chr(10).join(rows)}
<li>Fonts: Shippori Mincho and Zen Kaku Gothic New (SIL Open Font License). Engine: three.js (MIT).</li>
</ul>
</body></html>'''
open(O + '/description.html', 'w').write(html.replace('Press [V]', 'Press <kbd>V</kbd>'))
z = O + '/yugure-web.zip'; W = O + '/web'; n = 0
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as f:
    for d, _, fs in os.walk(W):
        for x in sorted(fs): p = os.path.join(d, x); f.write(p, os.path.relpath(p, W)); n += 1
print(n, 'files', round(os.path.getsize(z) / 1e6, 1), 'MB;', len(rows), 'credits')
