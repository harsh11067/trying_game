<p align="center">
  <a href="https://madecomics.com/yugure/"><img src="docs/img/banner.jpg" alt="Yūgure. A man in a wide hat stands on the lighthouse gallery at sunset, looking out to sea beside a brass telescope." width="100%"></a>
</p>

<h1 align="center">Yūgure</h1>

<p align="center">
  A small valley at dusk, between the mountains and the sea, and a treehouse in it that is yours.<br>
  Nothing to win, and no clock but the sun.
</p>

<h3 align="center"><a href="https://madecomics.com/yugure/">Play it free in your browser</a></h3>

<p align="center">
  <a href="https://madecomics.com">Website</a> &nbsp;|&nbsp;
  <a href="docs/GUIDE.md">Everything to do</a> &nbsp;|&nbsp;
  <a href="docs/HOW_ITS_MADE.md">How it is made</a> &nbsp;|&nbsp;
  <a href="CREDITS.md">Credits</a> &nbsp;|&nbsp;
  <a href="https://madecomics.com/#ideas">Send an idea</a>
</p>

| | | |
|:---:|:---:|:---:|
| <img src="docs/img/ride.webp" alt="Riding a painted horse along the beach" width="100%"> | <img src="docs/img/row.webp" alt="Rowing across the lake into the sunset" width="100%"> | <img src="docs/img/macaw.webp" alt="A blue and gold macaw lands on his arm" width="100%"> |
| Whistle, and a horse comes | Row out into the last light | Hold out an arm |

## The same tree, all year

Every three days the season turns. Leaves go gold and fall, the lake freezes hard enough to walk on, and the snow settles on everything, his shoulders too.

| Spring | Summer |
|:---:|:---:|
| <img src="docs/img/spring.jpg" alt="The treehouse in pink blossom" width="100%"> | <img src="docs/img/summer.jpg" alt="The treehouse in full green leaf" width="100%"> |
| **Autumn** | **Winter** |
| <img src="docs/img/autumn.jpg" alt="The treehouse with golden leaves" width="100%"> | <img src="docs/img/winter.jpg" alt="The treehouse with bare branches, in falling snow" width="100%"> |

## A day there

| | |
|:---:|:---:|
| <img src="docs/img/lighthouse.jpg" alt="The view from the lighthouse gallery at sunset" width="100%"><br>Climb the lighthouse and watch the ships | <img src="docs/img/works.jpg" alt="Inside the brick lantern works, with paper lanterns on the bench" width="100%"><br>Start the old lantern works and make a lantern |
| <img src="docs/img/campfire.jpg" alt="A campfire under the stars" width="100%"><br>Light a fire on the ridge, then look at the stars | <img src="docs/img/home.jpg" alt="Resting in a chair by the stove in the treehouse" width="100%"><br>Go home and put your feet up by the stove |
| <img src="docs/img/bison.jpg" alt="A bison in deep snow" width="100%"><br>Meet the bison in the snow | <img src="docs/img/above.jpg" alt="The treehouse seen from above, like a model" width="100%"><br>Press V to see the valley as a model |

There is also a story, **A light left burning**: Ren comes home after fifteen years with a broken lantern frame in his bag. It opens by itself the first time, and you can skip it.

## Controls

| Key | |
|---|---|
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Walk. <kbd>Shift</kbd> runs, <kbd>Space</kbd> jumps, drag the mouse to look |
| <kbd>E</kbd> | Do what the prompt says. <kbd>Q</kbd> is the other choice |
| <kbd>J</kbd> | Whistle for a horse |
| <kbd>V</kbd> | See the valley from above |
| <kbd>N</kbd> | The map. Pick a place, and <kbd>F</kbd> lets him run there himself |
| <kbd>I</kbd> | Home to the treehouse |
| <kbd>Y</kbd> <kbd>R</kbd> <kbd>T</kbd> | Next season, rain, and hold T to pass the time |
| <kbd>P</kbd> | Picture, music and sound |

You need a computer with a keyboard and mouse and a recent Chrome, Edge, Firefox or Safari. The first visit loads about 60 MB. Headphones are worth it.

## Run it yourself

```bash
npm install
npm run dev      # then open http://localhost:5173
```

`npm run build` writes a static build to `dist/` that can be hosted anywhere. There is no server and no account; progress is kept in the browser.

## Under the hood

Written in plain JavaScript with [three.js](https://threejs.org) and no game engine.

- The sea is a spectral ocean and the lake's 420 fish are a flock, both solved in WGSL compute shaders on WebGPU, with a JavaScript version for browsers without it.
- The mountains are the real Hotaka range above Kamikochi, from survey data.
- Buildings and furniture were modelled by script in Blender and Unreal Engine.
- Birds, wind, rain and footsteps are real recordings. The music writes itself from the hour, the season and the weather.

[How Yūgure is made](docs/HOW_ITS_MADE.md) goes through all of it, with the tests.

## Credits

Yūgure is free and non-commercial: no price, no adverts, no donations. It stands on the work of many artists and sound recordists, listed with their licences and the questions still open in [CREDITS.md](CREDITS.md). It was made with the help of Claude, an AI assistant.

The other half of [madecomics.com](https://madecomics.com) is a graphic novel, [The House With the Margin](https://madecomics.com/book).
