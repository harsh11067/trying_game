// Connect Spotify: OAuth Authorization Code + PKCE (no client secret), with a Client ID the player
// creates once on developer.spotify.com and pastes into the Music panel. Tokens live only in this
// browser's localStorage. After connecting we list their playlists and play them in the page with
// the Web Playback SDK (Spotify Premium only); without Premium the caller falls back to the embed.
//
// Spotify accepts https redirect URIs, but http ones only on a loopback IP, never "localhost". Served over
// https (the published site) the flow runs right where the page is; served locally it (and the tokens) live
// on http://127.0.0.1:<port>/, and started from localhost we hop over first.

const LS = 'yugure-spotify-v1';
const SCOPES = [
  'streaming', 'user-read-email', 'user-read-private',
  'user-read-playback-state', 'user-modify-playback-state',
  'playlist-read-private', 'playlist-read-collaborative', 'user-library-read',
].join(' ');
const AUTH = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';
const API = 'https://api.spotify.com/v1';

const load = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
const store = (s) => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) {} };
let S = load();

const secure = () => location.protocol === 'https:';
export const redirectUri = () => (secure() ? location.origin + location.pathname : `http://127.0.0.1:${location.port || '80'}/`);
export const onLoopback = () => secure() || location.hostname === '127.0.0.1';
export const clientId = () => S.clientId || '';
export const connected = () => !!S.refresh;
export const lastError = () => S.error || '';
export function setClientId(id) { S.clientId = (id || '').trim(); delete S.error; store(S); }
export function disconnect() { S = { clientId: S.clientId }; store(S); }
export const validClientId = (id) => /^[0-9a-f]{32}$/i.test((id || '').trim());

// ---------------------------------------------------------------- PKCE
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function randomString(n) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const v = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(v, (x) => chars[x % chars.length]).join('');
}
export async function challengeFor(verifier) {
  return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
}
// Build the authorize URL (exported so it can be checked without logging in).
export async function buildAuthUrl(id) {
  const verifier = randomString(64), state = randomString(16);
  const challenge = await challengeFor(verifier);
  const url = new URL(AUTH);
  url.search = new URLSearchParams({
    response_type: 'code', client_id: id, scope: SCOPES, redirect_uri: redirectUri(),
    code_challenge_method: 'S256', code_challenge: challenge, state,
  }).toString();
  return { url: url.toString(), verifier, state };
}

// Start connecting. From "localhost" we first move to 127.0.0.1 (a different origin, so the
// verifier and tokens must be created there) and carry the Client ID across in the URL.
export async function beginConnect() {
  if (!validClientId(S.clientId)) throw new Error('Paste your Spotify Client ID first.');
  if (!onLoopback()) {
    const u = new URL(location.href);
    u.hostname = '127.0.0.1';
    u.search = new URLSearchParams({ 'spotify-connect': S.clientId }).toString();
    location.href = u.toString();
    return;
  }
  const { url, verifier, state } = await buildAuthUrl(S.clientId);
  S.verifier = verifier; S.state = state; delete S.error; store(S);
  location.href = url;
}

// Call once at start-up. Finishes a redirect back from Spotify (or a hop from localhost) and
// cleans the address bar. Resolves to 'connected', 'error' or null.
export async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  const clean = () => history.replaceState(null, '', location.pathname + location.hash);
  if (q.has('spotify-connect')) {
    const id = q.get('spotify-connect');
    clean();
    if (validClientId(id)) { setClientId(id); await beginConnect(); }
    return null;
  }
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return null;
  const code = q.get('code'), state = q.get('state'), error = q.get('error');
  clean();
  if (!S.state || state !== S.state) return null;          // not ours
  if (error) { S.error = error === 'access_denied' ? 'Spotify access was not allowed.' : `Spotify said: ${error}`; delete S.state; store(S); return 'error'; }
  try {
    const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), client_id: S.clientId, code_verifier: S.verifier });
    delete S.verifier; delete S.state; delete S.error;
    saveToken(t);
    return 'connected';
  } catch (e) {
    S.error = `Couldn’t finish connecting: ${e.message}`; delete S.state; store(S);
    return 'error';
  }
}

async function tokenRequest(body) {
  const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || `HTTP ${r.status}`);
  return j;
}
function saveToken(t) {
  S.access = t.access_token;
  if (t.refresh_token) S.refresh = t.refresh_token;
  S.expires = Date.now() + (t.expires_in || 3600) * 1000;
  store(S);
}
let refreshing = null;
export async function getToken() {
  if (!S.refresh) throw new Error('not connected');
  if (S.access && Date.now() < S.expires - 60000) return S.access;
  refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: S.refresh, client_id: S.clientId })
    .then(saveToken)
    .catch((e) => { if (/invalid_grant|revoked/i.test(e.message)) disconnect(); throw e; })
    .finally(() => { refreshing = null; });
  await refreshing;
  return S.access;
}

export async function api(path, opts = {}, retry = true) {
  const r = await fetch(API + path, { ...opts, headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  if (r.status === 401 && retry) { S.expires = 0; return api(path, opts, false); }
  if (r.status === 204) return null;
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error?.message || `HTTP ${r.status}`);
  return j;
}
export const me = () => api('/me');
export async function playlists() {
  const out = [];
  let next = '/me/playlists?limit=50';
  for (let page = 0; next && page < 4; page++) {
    const j = await api(next.replace(API, ''));
    for (const p of j.items || []) if (p) out.push({ name: p.name, uri: p.uri, id: p.id, total: p.tracks?.total ?? 0, image: p.images?.at(-1)?.url || p.images?.[0]?.url || '' });
    next = j.next;
  }
  return out;
}
export async function likedUris() {
  const j = await api('/me/tracks?limit=50');
  return (j.items || []).map((i) => i.track?.uri).filter(Boolean);
}
export function playOn(deviceId, what) {
  const body = what.uris ? { uris: what.uris } : { context_uri: what.uri };
  return api(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT', body: JSON.stringify(body) });
}

// ---------------------------------------------------------------- Web Playback SDK
let sdkReady = null;
function loadSdk() {
  sdkReady ||= new Promise((res, rej) => {
    if (window.Spotify?.Player) return res();
    window.onSpotifyWebPlaybackSDKReady = () => res();
    const el = document.createElement('script');
    el.src = 'https://sdk.scdn.co/spotify-player.js'; el.async = true;
    el.onerror = () => { sdkReady = null; rej(new Error('Spotify player script blocked')); };
    document.head.appendChild(el);
    setTimeout(() => { if (!window.Spotify?.Player) { sdkReady = null; rej(new Error('Spotify player timed out')); } }, 12000);
  });
  return sdkReady;
}

// Resolves to { player, deviceId } or rejects with an Error whose .kind is 'premium' when the
// account can't stream in the page.
let current = null;
export async function startPlayer({ volume = 0.7, onState } = {}) {
  if (current) return current;
  await loadSdk();
  const player = new window.Spotify.Player({ name: 'Yūgure — the valley', getOAuthToken: (cb) => getToken().then(cb, () => cb('')), volume });
  current = new Promise((resolve, reject) => {
    let settled = false;
    const fail = (kind) => ({ message }) => {
      if (settled) return;
      settled = true;
      const e = new Error(message || kind); e.kind = kind; current = null; player.disconnect(); reject(e);
    };
    player.addListener('ready', ({ device_id }) => { if (!settled) { settled = true; resolve({ player, deviceId: device_id }); } });
    player.addListener('initialization_error', fail('init'));
    player.addListener('authentication_error', fail('auth'));
    player.addListener('account_error', fail('premium'));
    player.addListener('player_state_changed', (s) => onState?.(s));
    player.connect().then((ok) => { if (!ok) fail('init')({ message: 'Spotify player could not start in this browser' }); });
    setTimeout(() => fail('init')({ message: 'Spotify player did not become ready' }), 15000);
  });
  return current;
}
export async function stopPlayer() {
  if (!current) return;
  try { (await current).player.disconnect(); } catch (e) {}
  current = null;
}
