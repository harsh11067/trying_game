// HUD buttons (time speed, lie down, map, music), the About panel (B, or the link in the help
// bar), the Map (N), the Music & sound panel (P) and the little player dock for the player's own
// music: Spotify (connect → playlists → in-page Web Playback SDK, or the embed), YouTube Music and
// YouTube (links in an embed, or a mini window signed in as them). The dock and mini windows keep
// playing when the panel closes, the dock is minimised, the game pauses or the tab is hidden.
// Settings are remembered in localStorage.
import { CREDITS } from '../data/credits.js';
import { initMap } from './map.js';
import * as SP from './spotify.js';

const KEY = 'yugure-settings-v1';
const DEFAULTS = { master: 0.65, music: 0.65, ambience: 0.85, tempo: 1, timeSpeed: 1, link: '', duck: true, service: 'spotify' };
const SPEEDS = [1, 2, 4, 8];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Finish a Spotify sign-in redirect (or the hop from localhost to 127.0.0.1) as early as
// possible, before the rest of the valley loads, and clean the address bar.
const spotifyRedirect = SP.handleRedirect().catch(() => null);

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    // the valley used to start louder (100, 70, 100 %): whoever never moved those sliders gets the calmer start, a level someone chose stays
    if (!s.calm) { for (const [k, was] of [['master', 1], ['music', 0.7], ['ambience', 1]]) if (s[k] === was) delete s[k]; }
    return { ...DEFAULTS, ...s, calm: 1 };
  } catch (e) { return { ...DEFAULTS, calm: 1 }; }
}

// ---------------------------------------------------------------- link parsing
// Returns { kind: 'spotify'|'youtube', ... } or null.
export function parseMusicLink(raw) {
  const s = (raw || '').trim();
  if (!s) return null;
  const sp = s.match(/^spotify:(track|album|playlist|episode|show|artist):([A-Za-z0-9]+)/);
  if (sp) return { kind: 'spotify', type: sp[1], id: sp[2] };
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  if (host === 'open.spotify.com' || host === 'play.spotify.com') {
    const m = u.pathname.match(/\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/);
    return m ? { kind: 'spotify', type: m[1], id: m[2] } : null;
  }
  if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let video = null;
    const list = u.searchParams.get('list');
    if (host === 'youtu.be') video = u.pathname.slice(1).split('/')[0];
    else if (u.pathname === '/watch') video = u.searchParams.get('v');
    else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/); if (m) video = m[1]; }
    if (video && !/^[A-Za-z0-9_-]{6,}$/.test(video)) video = null;
    if (!video && !list) return null;
    return { kind: 'youtube', video, list, music: host === 'music.youtube.com' };
  }
  return null;
}

// load an external script once
const scripts = {};
function loadScript(src) {
  if (!scripts[src]) scripts[src] = new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = src; el.async = true; el.onerror = () => rej(new Error('blocked: ' + src));
    document.head.appendChild(el);
    setTimeout(() => rej(new Error('timeout: ' + src)), 9000);
    el.onload = () => res();
  });
  return scripts[src];
}

export function initPanels(app) {
  const settings = loadSettings();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} };
  const audio = app.audio;
  const toast = (m, s = 2) => app.activities?.toast?.(m, s);
  for (const k of ['master', 'music', 'ambience', 'tempo']) audio.set(k, settings[k]);

  // ---------------------------------------------------------------- About
  const about = $('about');
  const kinds = [['model', '3D models'], ['sound', 'Sound'], ['font', 'Type'], ['library', 'Built with']];
  const groups = {};
  for (const c of CREDITS) (groups[c.kind || 'model'] ||= []).push(c);
  $('credits-list').innerHTML = kinds.filter(([k]) => groups[k]).map(([k, title]) => `
    <li class="cr-group"><p class="label">${title}</p><ul>${groups[k].map((c) => `
      <li><span class="cr-what">${c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">${esc(c.what)}</a>` : esc(c.what)}</span>
        <span class="cr-who">${esc(c.who)}${c.license ? ` · ${esc(c.license)}` : ''}${c.note ? ` · ${esc(c.note)}` : ''}</span></li>`).join('')}
    </ul></li>`).join('');

  const panel = (el, focusEl) => {
    let opener = null;
    return {
      get open() { return !el.classList.contains('hidden'); },
      show() {
        opener = document.activeElement; el.classList.remove('hidden');
        // a just-unhidden panel is still visibility:hidden for its first frame, so focus is retried briefly
        const t = focusEl || el;
        const go = (n) => { if (el.classList.contains('hidden')) return; t.focus?.({ preventScroll: true }); if (document.activeElement !== t && n > 0) requestAnimationFrame(() => go(n - 1)); };
        go(8);
      },
      hide() {
        el.classList.add('hidden');
        if (el.contains(document.activeElement)) {
          const back = opener && document.contains(opener) && opener !== document.body && !el.contains(opener) ? opener : $('c');
          back?.focus?.({ preventScroll: true });
        }
      },
      toggle() { this.open ? this.hide() : this.show(); },
    };
  };
  const aboutP = panel(about, $('about-close'));
  $('about-close').onclick = () => aboutP.hide();
  about.addEventListener('mousedown', (e) => { if (e.target === about) aboutP.hide(); });
  $('help-about').onclick = () => { $('about-last-wrap').hidden = !(app.story?.step >= 3); aboutP.show(); };
  const film = (go) => () => { aboutP.hide(); if (app.mode === 'play' && !app.activities.active) go(); else if (app.mode === 'title') document.getElementById(go === last ? 'enter' : app.story.seen ? 'replay' : 'enter').click(); else app.activities?.toast('Finish what you are doing first.'); }, last = () => app.story.playLast(), first = () => app.story.playOpening();
  $('about-opening').onclick = film(first); $('about-last').onclick = film(last);

  // ---------------------------------------------------------------- how finely the valley is drawn (title screen and settings)
  const WORDS = { smooth: 'Lighter grass and a softer picture, for a laptop without a graphics card.', auto: 'Finds the best picture this computer can keep smooth.', full: 'Every blade and leaf, drawn sharper than the screen. For a gaming graphics card.' };
  const sets = [['t-picture', 't-hint', (w) => `${w} Headphones on, if you have them.`], ['s-picture', 's-hint', (w) => w]];
  const showQ = () => { const m = app.quality.mode; for (const [f, h, say] of sets) { for (const r of $(f).querySelectorAll('input')) r.checked = r.value === m; $(h).textContent = say(WORDS[m]); } };
  for (const [f] of sets) $(f).addEventListener('change', (e) => { app.quality.set(e.target.value); showQ(); }); showQ();
  $('btn-above').onclick = () => { if (app.mode === 'play') app.diorama.toggle(); $('c').focus({ preventScroll: true }); };

  // ---------------------------------------------------------------- Map (N)
  const map = initMap(app);
  $('btn-map').onclick = () => map.toggle();
  $('btn-home').onclick = () => app.activities?.goHome?.();

  // ---------------------------------------------------------------- Music & sound
  const musicEl = $('music');
  const musicP = panel(musicEl);
  $('music-close').onclick = () => musicP.hide();

  const fmt = {
    master: (v) => `${Math.round(v * 100)}%`, music: (v) => `${Math.round(v * 100)}%`, ambience: (v) => `${Math.round(v * 100)}%`,
    tempo: (v) => `${+v.toFixed(2)}×`, timeSpeed: (v) => `${+v.toFixed(2)}×`,
  };
  const inputs = {};
  const bind = (id, key) => {
    const input = $('s-' + id), out = $('o-' + id);
    inputs[key] = { input, out };
    input.value = settings[key]; out.textContent = fmt[key](+settings[key]);
    input.addEventListener('input', () => {
      const v = +input.value;
      settings[key] = v; out.textContent = fmt[key](v);
      if (key !== 'timeSpeed') audio.set(key, v);
      if (key === 'timeSpeed') syncSpeed();
      save();
    });
  };

  // ---------------------------------------------------------------- HUD: time speed
  const speedBtn = $('btn-speed'), speedLabel = $('speed-label');
  const speedText = (v) => `${+(+v).toFixed(2)}×`;
  function syncSpeed() {
    const v = settings.timeSpeed;
    speedLabel.textContent = speedText(v);
    speedBtn.setAttribute('aria-label', `Time speed ${speedText(v)}`);
    speedBtn.dataset.fast = v > 1 ? 'true' : 'false';
    if (inputs.timeSpeed) { inputs.timeSpeed.input.value = v; inputs.timeSpeed.out.textContent = fmt.timeSpeed(v); }
  }
  speedBtn.onclick = () => {
    const v = settings.timeSpeed;
    const next = SPEEDS.find((s) => s > v + 1e-6) ?? SPEEDS[0];
    settings.timeSpeed = next; save(); syncSpeed();
    toast(next === 1 ? 'Time flows as it should.' : `Time passes ${next}× faster.`, 1.6);
  };

  bind('master', 'master'); bind('music', 'music'); bind('ambience', 'ambience'); bind('tempo', 'tempo'); bind('time', 'timeSpeed');
  syncSpeed();

  // ---------------------------------------------------------------- HUD: lie down in the grass
  const lieBtn = $('btn-lie'), lieLabel = $('lie-label');
  lieBtn.onclick = () => {
    const A = app.activities;
    if (typeof A?.lieDown !== 'function') { toast('Lying down isn’t ready yet.', 1.6); return; }
    A.lieDown();
    syncLie();
  };
  let lieState = '';
  function syncLie() {
    const A = app.activities;
    const ready = typeof A?.lieDown === 'function';
    const lying = !!A?.isLying;
    const busy = !!A?.active && !lying;          // fishing, sitting, sleeping…
    const st = `${ready}|${lying}|${busy}`;
    if (st === lieState) return;
    lieState = st;
    lieLabel.textContent = lying ? 'Get up' : 'Lie down';
    lieBtn.dataset.lying = lying ? 'true' : 'false';
    lieBtn.disabled = !ready || busy;
    lieBtn.title = !ready ? 'Coming soon' : busy ? 'Finish what you’re doing first' : lying ? 'Get up from the grass' : 'Lie back in the grass and watch the sky';
  }
  syncLie();
  setInterval(syncLie, 250);

  // ---------------------------------------------------------------- your music: the dock
  const dock = $('dock'), frame = $('dock-frame'), err = $('link-error'), linkIn = $('link'), duckBox = $('duck');
  linkIn.value = settings.link || '';
  duckBox.checked = settings.duck;
  let playing = false, apiOk = false, current = null, token = 0;
  const updateDuck = () => {
    const own = current && (apiOk ? playing : true);
    audio.duck(!!(settings.duck && own));
  };
  duckBox.addEventListener('change', () => { settings.duck = duckBox.checked; save(); updateDuck(); });

  let mini = null, miniPoll = 0, sdk = null;
  const closeDock = () => {
    token++; current = null; playing = false; apiOk = false;
    if (sdk) { sdk.player.pause().catch(() => {}); }
    if (mini && !mini.closed) { /* leave their mini window alone: it is theirs to close */ }
    clearInterval(miniPoll); mini = null;
    frame.innerHTML = ''; dock.classList.add('hidden'); dock.classList.remove('min');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
    updateDuck();
  };
  $('dock-close').onclick = closeDock;
  $('dock-min').onclick = () => { dock.classList.toggle('min'); $('dock-min').setAttribute('aria-label', dock.classList.contains('min') ? 'Show player' : 'Minimise player'); };

  const openDock = (label, kind) => {
    dock.classList.remove('hidden', 'min');
    $('dock-min').setAttribute('aria-label', 'Minimise player');
    $('dock-src').textContent = label;
    dock.dataset.kind = kind;
  };

  async function play(link) {
    const my = ++token;
    if (sdk) sdk.player.pause().catch(() => {});
    frame.innerHTML = '<div id="dock-target"></div>';
    current = link; playing = false; apiOk = false;
    openDock(link.kind === 'spotify' ? `Spotify · ${link.type}` : link.music ? 'YouTube Music' : 'YouTube', link.kind);
    updateDuck();
    try {
      if (link.kind === 'spotify') await mountSpotify(link, my);
      else await mountYouTube(link, my);
    } catch (e) {
      if (my !== token) return;
      // the API didn't load: fall back to a plain embed and duck while it is open
      console.warn('music API unavailable, plain embed', e.message);
      apiOk = false;
      const src = link.kind === 'spotify'
        ? `https://open.spotify.com/embed/${link.type}/${link.id}?utm_source=generator&theme=0`
        : `https://www.youtube.com/embed/${link.video || 'videoseries'}?${new URLSearchParams({ ...(link.list ? { list: link.list } : {}), playsinline: '1', rel: '0' })}`;
      frame.innerHTML = `<iframe src="${esc(src)}" title="Your music" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
      updateDuck();
    }
  }

  function mountSpotify(link, my) {
    return new Promise((resolve, reject) => {
      const go = (IFrameAPI) => {
        if (my !== token) return resolve();
        IFrameAPI.createController($('dock-target'), { uri: `spotify:${link.type}:${link.id}`, width: '100%', height: 152 }, (ctl) => {
          if (my !== token) { ctl.destroy?.(); return resolve(); }
          apiOk = true;
          ctl.addListener('playback_update', (e) => { if (my === token) { playing = !e.data.isPaused; updateDuck(); } });
          updateDuck();
          resolve();
        });
      };
      if (window.__spotifyAPI) return go(window.__spotifyAPI);
      window.onSpotifyIframeApiReady = (api) => { window.__spotifyAPI = api; go(api); };
      loadScript('https://open.spotify.com/embed/iframe-api/v1').catch(reject);
      setTimeout(() => { if (!window.__spotifyAPI) reject(new Error('spotify api timeout')); }, 9500);
    });
  }

  function mountYouTube(link, my) {
    return new Promise((resolve, reject) => {
      const go = () => {
        if (my !== token) return resolve();
        const vars = { playsinline: 1, rel: 0, modestbranding: 1 };
        if (link.list) { vars.list = link.list; if (!link.video) vars.listType = 'playlist'; }
        const player = new window.YT.Player('dock-target', {
          width: '100%', height: '100%',
          ...(link.video ? { videoId: link.video } : {}),
          playerVars: vars,
          events: {
            onReady: () => { if (my === token) { apiOk = true; updateDuck(); resolve(); } },
            onStateChange: (e) => { if (my === token) { playing = e.data === 1 || e.data === 3; updateDuck(); } },
            onError: () => { if (my === token) { err.textContent = 'That video can’t be played here — its owner may have turned off embedding. Try the mini window.'; } },
          },
        });
        app.ytPlayer = player;
      };
      if (window.YT && window.YT.Player) return go();
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); go(); };
      loadScript('https://www.youtube.com/iframe_api').catch(reject);
      setTimeout(() => { if (!(window.YT && window.YT.Player)) reject(new Error('youtube api timeout')); }, 9500);
    });
  }

  $('link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const link = parseMusicLink(linkIn.value);
    if (!link) { err.textContent = 'That doesn’t look like a Spotify or YouTube link. Try copying it from Share → Copy link.'; return; }
    err.textContent = '';
    settings.link = linkIn.value.trim(); save();
    play(link);
  });

  // ---------------------------------------------------------------- mini windows (play as you, in the background)
  const MINI = {
    spotify: { url: 'https://open.spotify.com/', label: 'Spotify' },
    ytm: { url: 'https://music.youtube.com/', label: 'YouTube Music' },
    yt: { url: 'https://www.youtube.com/', label: 'YouTube' },
  };
  function openMini(which, url) {
    const m = MINI[which];
    const w = window.open(url || m.url, 'yugure-mini', 'popup=yes,width=460,height=760');
    if (!w) { err.textContent = 'Your browser blocked the mini window. Allow pop-ups for the valley and try again.'; return; }
    err.textContent = '';
    token++;
    if (sdk) sdk.player.pause().catch(() => {});
    mini = w; current = { kind: 'mini', which }; apiOk = false; playing = true;
    openDock(`${m.label} · mini window`, 'mini');
    frame.innerHTML = `<div class="mini-note"><span>Playing in its own window, signed in as you.</span><button type="button" class="pill" id="mini-show">Show</button></div>`;
    $('mini-show').onclick = () => { try { mini?.focus(); } catch (e) {} };
    updateDuck();
    clearInterval(miniPoll);
    miniPoll = setInterval(() => { if (!mini || mini.closed) { clearInterval(miniPoll); if (current?.kind === 'mini') closeDock(); } }, 1000);
  }
  const signIn = (cont) => window.open(`https://accounts.google.com/ServiceLogin?service=youtube&continue=${encodeURIComponent(cont)}`, '_blank', 'noopener');
  $('ytm-signin').onclick = () => signIn('https://music.youtube.com/');
  $('yt-signin').onclick = () => signIn('https://www.youtube.com/');
  $('ytm-popup').onclick = () => openMini('ytm');
  $('yt-popup').onclick = () => openMini('yt');
  $('sp-popup').onclick = () => openMini('spotify');

  // ---------------------------------------------------------------- service tabs
  const tabs = ['spotify', 'ytm', 'yt'].map((k) => ({ k, tab: $('tab-' + k), pane: $('pane-' + k) }));
  function selectTab(k, focus) {
    for (const t of tabs) {
      const on = t.k === k;
      t.tab.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tab.tabIndex = on ? 0 : -1;
      t.pane.hidden = !on;
      if (on && focus) t.tab.focus();
    }
    settings.service = k; save();
  }
  tabs.forEach((t, i) => {
    t.tab.onclick = () => selectTab(t.k);
    t.tab.addEventListener('keydown', (e) => {
      const n = tabs.length;
      const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (j >= 0) { selectTab(tabs[j].k, true); e.preventDefault(); }
    });
  });
  selectTab(tabs.some((t) => t.k === settings.service) ? settings.service : 'spotify');

  // ---------------------------------------------------------------- Spotify: connect → playlists → play
  const spStatus = $('sp-status'), spCid = $('sp-cid'), spList = $('sp-list');
  $('sp-redirect').textContent = SP.redirectUri();
  spCid.value = SP.clientId();
  const setStatus = (msg, isErr = false) => { spStatus.textContent = msg; spStatus.classList.toggle('err', isErr); };
  // Inside another site's frame (the itch.io page) Spotify's sign-in can't complete: its login page
  // refuses to be framed and the frame's address changes with every upload. Point to the full tab.
  const embedded = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  if (embedded) {
    $('sp-form').hidden = true; $('sp-steps').hidden = true;
    const note = document.createElement('p'); note.className = 'small';
    note.innerHTML = 'Spotify can’t sign in inside this page. To play your own Spotify playlists, open the valley in a tab of its own at <a href="https://madecomics.com/yugure/" target="_blank" rel="noopener">madecomics.com/yugure</a>. A Spotify link pasted below still plays here.';
    $('sp-setup').append(note);
  }
  $('sp-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(SP.redirectUri()); setStatus('Redirect URI copied.'); }
    catch (e) { setStatus('Select the address and copy it by hand.'); }
  };
  $('sp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = spCid.value.trim();
    if (!SP.validClientId(id)) { setStatus('A Client ID is 32 letters and numbers, from your app’s settings on developer.spotify.com.', true); spCid.focus(); return; }
    SP.setClientId(id);
    setStatus(SP.onLoopback() ? 'Opening Spotify…' : 'Reopening the valley at 127.0.0.1, then Spotify…');
    try { await SP.beginConnect(); } catch (er) { setStatus(er.message, true); }
  });
  $('sp-disconnect').onclick = async () => {
    await SP.stopPlayer(); sdk = null;
    if (current?.kind === 'spotify-sdk') closeDock();
    SP.disconnect(); renderSpotify(); setStatus('Disconnected from Spotify.');
  };

  let spPlaylists = null;
  async function renderSpotify() {
    const on = SP.connected();
    $('sp-setup').hidden = on;
    $('sp-connected').hidden = !on;
    if (!on) { if (SP.lastError()) setStatus(SP.lastError(), true); else setStatus(embedded ? '' : 'Connect your Spotify to play your own playlists here.'); return; }
    if (!SP.onLoopback()) setStatus('Connected. (Open the valley at 127.0.0.1 to use this connection.)');
    try {
      const [who, pls] = await Promise.all([SP.me(), spPlaylists ? Promise.resolve(spPlaylists) : SP.playlists()]);
      spPlaylists = pls;
      app.spotifyPremium = who.product === 'premium';
      setStatus(`Connected as ${who.display_name || who.id}${who.product === 'premium' ? '' : ' — without Premium, playlists play in Spotify’s player'}.`);
      spList.innerHTML = [
        `<li><button type="button" data-liked="1"><span class="ph liked" aria-hidden="true"></span><span class="sp-name">Liked Songs</span><span class="sp-count"></span></button></li>`,
        ...pls.map((p, i) => `<li><button type="button" data-i="${i}">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy" />` : '<span class="ph" aria-hidden="true"></span>'}<span class="sp-name">${esc(p.name)}</span><span class="sp-count">${p.total} <span class="sr-only">songs</span></span></button></li>`),
      ].join('');
    } catch (er) {
      setStatus(`Couldn’t reach Spotify: ${er.message}`, true);
    }
  }
  spList.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    for (const x of spList.querySelectorAll('button')) x.removeAttribute('aria-current');
    b.setAttribute('aria-current', 'true');
    if (b.dataset.liked) playSpotify({ liked: true, name: 'Liked Songs' });
    else playSpotify(spPlaylists[+b.dataset.i]);
  });

  async function playSpotify(item) {
    const my = ++token;
    setStatus(`Starting “${item.name}”…`);
    try {
      if (!sdk) {
        sdk = await SP.startPlayer({ volume: 0.7, onState: onSdkState });
        sdk.player.activateElement?.();
      }
      if (my !== token) return;
      const what = item.liked ? { uris: await SP.likedUris() } : { uri: item.uri };
      if (item.liked && !what.uris.length) { setStatus('Your Liked Songs are empty.', true); return; }
      await SP.playOn(sdk.deviceId, what);
      current = { kind: 'spotify-sdk' }; apiOk = true; playing = true;
      showSdkDock(item.name);
      setStatus(`Playing “${item.name}” in the valley.`);
      updateDuck();
    } catch (er) {
      if (my !== token) return;
      // no Premium, DRM unavailable, or the player wouldn't start: Spotify's own player instead
      const why = er.kind === 'premium' || /premium/i.test(er.message) ? 'Playing in the game needs Spotify Premium' : `Spotify’s in-game player didn’t start (${er.message})`;
      if (er.kind) { await SP.stopPlayer(); sdk = null; }
      if (item.liked) { setStatus(`${why}, so your Liked Songs open in a mini window.`, true); openMini('spotify', 'https://open.spotify.com/collection/tracks'); }
      else { setStatus(`${why}, so it plays in Spotify’s player below. Log in to Spotify in this browser for whole songs.`, true); play({ kind: 'spotify', type: 'playlist', id: item.id }); }
    }
  }

  function showSdkDock(name) {
    openDock(`Spotify · ${name}`, 'spotify-sdk');
    frame.innerHTML = `
      <div class="sdk">
        <img class="sdk-art" id="sdk-art" alt="" />
        <div class="sdk-meta"><p class="sdk-title" id="sdk-title">…</p><p class="sdk-artist" id="sdk-artist"></p></div>
        <div class="sdk-ctl">
          <button type="button" id="sdk-prev" aria-label="Previous song"><svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path d="M5 4v12M16 4 8 10l8 6z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>
          <button type="button" id="sdk-toggle" class="main" aria-label="Pause"><svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path id="sdk-icon" d="M6 4h3v12H6zM11 4h3v12h-3z" fill="currentColor"/></svg></button>
          <button type="button" id="sdk-next" aria-label="Next song"><svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path d="M15 4v12M4 4l8 6-8 6z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>
        </div>
      </div>`;
    $('sdk-prev').onclick = () => sdk?.player.previousTrack();
    $('sdk-next').onclick = () => sdk?.player.nextTrack();
    $('sdk-toggle').onclick = () => sdk?.player.togglePlay();
  }
  function onSdkState(s) {
    if (!s || current?.kind !== 'spotify-sdk') return;
    playing = !s.paused; updateDuck();
    const tr = s.track_window?.current_track;
    if (tr) {
      const artist = tr.artists.map((a) => a.name).join(', ');
      const art = tr.album?.images || [];
      const t = $('sdk-title'), a = $('sdk-artist'), img = $('sdk-art');
      if (t) t.textContent = tr.name;
      if (a) a.textContent = artist;
      if (img && art[0]) img.src = (art.find((i) => (i.width || 0) >= 128) || art[0]).url;
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new window.MediaMetadata({ title: tr.name, artist, album: tr.album?.name || '', artwork: art.map((i) => ({ src: i.url, sizes: `${i.width || 300}x${i.height || 300}` })) });
      }
    }
    const tg = $('sdk-toggle'), ic = $('sdk-icon');
    if (tg) tg.setAttribute('aria-label', s.paused ? 'Play' : 'Pause');
    if (ic) ic.setAttribute('d', s.paused ? 'M6 4l10 6-10 6z' : 'M6 4h3v12H6zM11 4h3v12h-3z');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = s.paused ? 'paused' : 'playing';
  }
  if ('mediaSession' in navigator) {
    const h = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch (e) {} };
    h('play', () => sdk?.player.resume());
    h('pause', () => sdk?.player.pause());
    h('nexttrack', () => sdk?.player.nextTrack());
    h('previoustrack', () => sdk?.player.previousTrack());
  }

  renderSpotify();
  spotifyRedirect.then((r) => {
    if (r === 'connected') { selectTab('spotify'); renderSpotify(); musicP.show(); }
    else if (r === 'error') { selectTab('spotify'); renderSpotify(); musicP.show(); }
  });

  // ---------------------------------------------------------------- keyboard: typing never moves the wanderer
  const guard = (e) => {
    const typing = e.target.matches?.('input[type="url"], input[type="text"], textarea');
    if (e.key === 'Escape') {
      if (typing) e.target.blur(); else if (musicP.open) musicP.hide(); else if (aboutP.open) aboutP.hide();
      e.stopPropagation();
      return;
    }
    if (!typing && !e.repeat) {
      const k = e.key.toLowerCase();
      if (k === 'p' && musicEl.contains(e.target)) { musicP.hide(); e.stopPropagation(); return; }
      if (k === 'b' && about.contains(e.target)) { aboutP.hide(); e.stopPropagation(); return; }
    }
    e.stopPropagation();
  };
  // keydown only: a keyup must still reach the game, or a key held while clicking into a panel would stick
  for (const el of [musicEl, about, dock]) el.addEventListener('keydown', guard);
  // Escape anywhere closes an open panel
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (map.open) map.hide(); else if (musicP.open) musicP.hide(); else if (aboutP.open) aboutP.hide();
  });

  $('btn-music').onclick = () => musicP.toggle();

  return {
    settings, about: aboutP, music: musicP, map,
    play: (raw) => { const l = parseMusicLink(raw); if (l) play(l); return l; },
    closeDock,
  };
}
