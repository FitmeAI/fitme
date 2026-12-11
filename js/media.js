/* FitMe media layer: exercise video library, one shared media state, music providers and output devices.
   Every feature checks its own capability first. Anything that is not available is shown as disabled with the
   reason, never simulated. No secrets live in this file: Apple's developer token comes from a Supabase Edge
   Function, and Spotify uses Authorization Code with PKCE (no client secret). */
(function () {
  const CFG = Object.assign({
    appleMusicTokenUrl: '',   // e.g. https://<project>.supabase.co/functions/v1/apple-music-token
    spotifyClientId: '',      // public Client ID from the Spotify developer dashboard
    castAppId: '',            // custom Cast receiver ID; empty uses Google's Default Media Receiver
  }, (window.FITME_CONFIG || {}).media || {});
  const LS = k => { try { return JSON.parse(localStorage.getItem('fm_' + k)); } catch (e) { return null; } };
  const LSW = (k, v) => { try { v == null ? localStorage.removeItem('fm_' + k) : localStorage.setItem('fm_' + k, JSON.stringify(v)); } catch (e) {} };
  const base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  const pub = u => /^https:\/\//.test(base) && !/localhost|127\.0\.0\.1/.test(base) ? u : u.replace(base, CFG.publicBase);

  /* ---------- Central state ---------- */
  const subs = new Set();
  const state = {
    video: { key: null, playing: false, quality: LS('vq') || 'auto' },
    workout: { active: false, paused: false, title: '', step: 0, steps: 0 },
    music: { provider: LS('musicProvider') || null, connected: false, muted: false, playing: false, track: null, volume: 1, duck: LS('duck') !== false },
    output: { kind: 'local', name: 'This device', casting: false },
    caps: {},
  };
  function set(path, patch) { Object.assign(state[path], patch); subs.forEach(f => { try { f(state, path); } catch (e) { console.warn(e); } }); }
  const sub = f => (subs.add(f), () => subs.delete(f));

  /* ---------- Capabilities (detected, never assumed) ---------- */
  const v = document.createElement('video');
  const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  state.caps = {
    native,
    airplay: !!window.WebKitPlaybackTargetAvailabilityEvent,
    remotePlayback: 'remote' in HTMLMediaElement.prototype,
    castSdk: !!window.chrome && !ios && /Chrome\//.test(ua) && !/Edg\//.test(ua),
    fullscreen: !!(document.fullscreenEnabled || v.webkitEnterFullscreen),
    hlsNative: !!v.canPlayType('application/vnd.apple.mpegurl'),
    appleMusic: !!CFG.appleMusicTokenUrl,
    spotify: !!CFG.spotifyClientId,
    youtubeMusic: true, // links out to the official YouTube Music app or site only
    wakeLock: 'wakeLock' in navigator,
    mediaSession: 'mediaSession' in navigator,
  };


  /* ---------- Native bridge (Capacitor iOS / Android). Only runs inside the native apps. ---------- */
  const NP = native && window.Capacitor.Plugins ? window.Capacitor.Plugins.FitMeMedia : null;
  const platform = native ? window.Capacitor.getPlatform() : 'web';
  if (NP) {
    state.caps.airplay = platform === 'ios';
    state.caps.castSdk = true; state.caps.nativeCast = true;
    NP.configureAudio().catch(() => {});
    NP.addListener('routeChange', r => {
      const out = (r.outputs || [])[0];
      set('output', { kind: r.airplay ? 'airplay' : r.bluetooth ? 'bluetooth' : state.output.casting ? 'cast' : 'local', name: r.airplay || r.bluetooth ? (out && out.name) : state.output.casting ? state.output.name : 'This device' });
      if (r.reason === 'deviceDisconnected') { state.interrupted = 'deviceDisconnected'; window.dispatchEvent(new CustomEvent('fm:interrupt', { detail: 'deviceDisconnected' })); }
    });
    NP.addListener('interruption', e => { state.interrupted = e.state === 'began' ? 'interrupted' : 'none'; window.dispatchEvent(new CustomEvent('fm:interrupt', { detail: e.state })); });
    const App = window.Capacitor.Plugins.App;
    App && App.addListener('appStateChange', ({ isActive }) => { state.interrupted = isActive ? 'none' : 'backgrounded'; window.dispatchEvent(new CustomEvent('fm:appstate', { detail: isActive })); });
  }

  /* ---------- Exercise video library ---------- */
  let LIB = null, libP = null; const POS = {};
  function loadLib() {
    if (LIB) return Promise.resolve(LIB);
    return libP || (libP = fetch(base + 'data/videos.json?v=' + (window.FM_V || 57)).then(r => r.json()).then(j => {
      LIB = { byKey: {}, byEx: {}, list: j.videos || [] };
      LIB.list.forEach(x => { LIB.byKey[x.id] = x; (x.exercises || []).forEach(e => { (LIB.byEx[e] = LIB.byEx[e] || []).push(x); }); });
      window.dispatchEvent(new Event('fm:lib'));
      return LIB;
    }).catch(() => (LIB = { byKey: {}, byEx: {}, list: [] })));
  }
  const sexPref = () => (window.__SEX === 'f' ? 'female' : window.__SEX === 'm' ? 'male' : null);
  // Exact exercise id first, then a move name match. Prefers a trainer matching the user's sex if both exist.
  function videoFor(exId, name) {
    if (!LIB) return null;
    let c = (exId && LIB.byEx[exId]) || null;
    if (!c && name) {
      // Whole-word alias match; the longest alias wins so "curl-up" never picks the biceps curl.
      const n = ' ' + String(name).toLowerCase().replace(/[^a-z0-9-]+/g, ' ') + ' '; let best = 0;
      LIB.list.forEach(x => (x.aliases || []).forEach(a => { if (n.includes(' ' + a + ' ') || n.includes(' ' + a + 's ')) { if (a.length > best) { best = a.length; c = [x]; } else if (a.length === best) c.push(x); } }));
    }
    if (!c) return null;
    const p = sexPref(); return c.find(x => x.trainer_gender === p) || c[0];
  }
  function src(x, q) {
    q = q || state.video.quality;
    if (q === 'auto') { const c = navigator.connection; q = (c && (c.saveData || /2g|3g/.test(c.effectiveType || ''))) || innerWidth < 380 ? '480' : '720'; }
    return base + (x.video_url || `video/${x.id}-${q}.mp4`).replace('{q}', q);
  }
  function vtt(x) {
    const lines = (x.instructions || []).slice(0, 6), per = Math.max(2, (x.clip_seconds || 8) / Math.max(1, lines.length));
    const t = s => { const m = Math.floor(s / 60), r = (s % 60).toFixed(3); return `00:${String(m).padStart(2, '0')}:${r.padStart(6, '0')}`; };
    return 'data:text/vtt;charset=utf-8,' + encodeURIComponent('WEBVTT\n\n' + lines.map((l, i) => `${t(i * per)} --> ${t((i + 1) * per)}\n${l}`).join('\n\n'));
  }
  // Markup for a looping, muted trainer clip with poster, captions and a fallback slot.
  function videoHTML(x, opts = {}) {
    const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    return `<div class="exv${opts.cls ? ' ' + opts.cls : ''}" data-vkey="${e(x.id)}">
      <video class="exvid" muted playsinline loop autoplay preload="metadata" poster="${e(base + (x.thumbnail || `video/${x.id}.jpg`))}" src="${e(src(x))}" x-webkit-airplay="allow" aria-label="${e(x.name)} demonstration video">
        <track kind="captions" srclang="en" label="Steps" src="${vtt(x)}"></track></video>
      ${opts.credit === false ? '' : `<a class="exvcred" href="${e(x.license && x.license.source_url)}" target="_blank" rel="noopener">Video: ${x.license && x.license.creator ? e(x.license.creator) + ' · ' : ''}Pexels</a>`}
    </div>`;
  }
  // After markup lands in the page: start playback, and swap to the figure fallback if the file fails.
  function wire(root, fallbackHTML) {
    root.querySelectorAll('.exv').forEach(w => {
      const vid = w.querySelector('video');
      const fail = () => { if (fallbackHTML != null) w.outerHTML = `<div class="exvfb">${fallbackHTML}</div>`; };
      vid.addEventListener('error', fail, { once: true });
      vid.querySelector('track') && vid.addEventListener('loadedmetadata', () => { if (vid.textTracks[0]) vid.textTracks[0].mode = LS('cc') ? 'showing' : 'hidden'; });
      // Continuous playback: the same clip picks up where it left off (next set, after rest, after a reload).
      const k = w.dataset.vkey;
      vid.addEventListener('loadedmetadata', () => { const t = POS[k]; if (t && t < vid.duration - 0.5) vid.currentTime = t; }, { once: true });
      vid.addEventListener('timeupdate', () => { POS[k] = vid.currentTime; });
      vid.addEventListener('play', () => set('video', { key: w.dataset.vkey, playing: true }));
      vid.addEventListener('pause', () => set('video', { playing: false }));
      const p = vid.play(); p && p.catch(() => {});
      if (state.output.casting) castLoad(LIB && LIB.byKey[w.dataset.vkey]);
    });
  }
  function setQuality(q) { LSW('vq', q); set('video', { quality: q }); document.querySelectorAll('.exv').forEach(w => { const x = LIB && LIB.byKey[w.dataset.vkey], vid = w.querySelector('video'); if (x && vid) { const t = vid.currentTime; vid.src = src(x); vid.currentTime = t; vid.play().catch(() => {}); } }); }
  function toggleCaptions() { const on = !LS('cc'); LSW('cc', on); document.querySelectorAll('video.exvid').forEach(v => { if (v.textTracks[0]) v.textTracks[0].mode = on ? 'showing' : 'hidden'; }); return on; }
  function fullscreen(el) {
    const vid = el.querySelector ? el.querySelector('video') : null;
    if (document.fullscreenElement) return document.exitFullscreen();
    if (el.requestFullscreen) return el.requestFullscreen().catch(() => vid && vid.webkitEnterFullscreen && vid.webkitEnterFullscreen());
    if (vid && vid.webkitEnterFullscreen) vid.webkitEnterFullscreen();
  }

  /* ---------- Output devices ---------- */
  function currentVideo() { return document.querySelector('#player video.exvid') || document.querySelector('video.exvid'); }
  function airplay() { if (NP && platform === 'ios') { NP.showRoutePicker({ video: true }); return true; } const vid = currentVideo(); if (vid && vid.webkitShowPlaybackTargetPicker) { vid.webkitShowPlaybackTargetPicker(); return true; } return false; }
  function remotePrompt() { const vid = currentVideo(); if (vid && vid.remote) return vid.remote.prompt().then(() => true).catch(() => false); return Promise.resolve(false); }
  // Google Cast web sender. The SDK only loads when the person asks to cast, and only in Chrome.
  let castReady = null;
  function loadCast() {
    if (!state.caps.castSdk) return Promise.reject(new Error('Casting from a web page needs Chrome on Android or desktop.'));
    return castReady || (castReady = new Promise((res, rej) => {
      window.__onGCastApiAvailable = ok => {
        if (!ok) return rej(new Error('No Cast devices support on this browser.'));
        const ctx = cast.framework.CastContext.getInstance();
        ctx.setOptions({ receiverApplicationId: CFG.castAppId || chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
        ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, ev => {
          const on = ev.sessionState === 'SESSION_STARTED' || ev.sessionState === 'SESSION_RESUMED';
          const s = ctx.getCurrentSession();
          set('output', on ? { kind: 'cast', casting: true, name: s && s.getCastDevice().friendlyName } : { kind: 'local', casting: false, name: 'This device' });
          if (on) castLoad(LIB && LIB.byKey[state.video.key]);
        });
        res(ctx);
      };
      const s = document.createElement('script'); s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
      s.onerror = () => rej(new Error('Could not load the Google Cast SDK.')); document.head.appendChild(s);
    }));
  }
  function castStart() {
    if (NP) return NP.castShowDialog().then(() => { const poll = setInterval(() => NP.castState().then(c => { if (c.connected) { clearInterval(poll); set('output', { kind: 'cast', casting: true, name: c.device }); castLoad(LIB && LIB.byKey[state.video.key]); } }), 1500); setTimeout(() => clearInterval(poll), 60000); });
    return loadCast().then(ctx => ctx.requestSession());
  }
  function castStop() { if (NP) { NP.castControl({ action: 'stop' }).catch(() => {}); return set('output', { kind: 'local', casting: false, name: 'This device' }); } try { cast.framework.CastContext.getInstance().endCurrentSession(true); } catch (e) {} }
  function castLoad(x) {
    if (x && NP && state.output.casting) return NP.castLoad({ url: pub(src(x, '720')), title: x.name, subtitle: state.workout.active ? `${state.workout.title} · ${state.workout.step}/${state.workout.steps}` : 'FitMe AI', image: pub(base + (x.thumbnail || `video/${x.id}.jpg`)), customData: { fitme: { workout: state.workout } } }).catch(() => {});
    if (!x || !window.cast || !cast.framework) return;
    const s = cast.framework.CastContext.getInstance().getCurrentSession(); if (!s) return;
    const mi = new chrome.cast.media.MediaInfo(pub(src(x, '720')), 'video/mp4');
    mi.metadata = new chrome.cast.media.GenericMediaMetadata(); mi.metadata.title = x.name;
    mi.metadata.subtitle = state.workout.active ? `${state.workout.title} · ${state.workout.step}/${state.workout.steps}` : 'FitMe AI';
    mi.metadata.images = [new chrome.cast.Image(pub(base) + (x.thumbnail || `video/${x.id}.jpg`))];
    mi.customData = { fitme: { workout: state.workout } }; // read by the custom FitMe receiver, ignored by the default one
    const rq = new chrome.cast.media.LoadRequest(mi); rq.autoplay = true;
    s.loadMedia(rq).then(() => { try { s.getMediaSession().repeatMode = chrome.cast.media.RepeatMode.SINGLE; } catch (e) {} }).catch(e => console.warn('cast load', e));
  }

  /* ---------- Screen wake lock during workouts ---------- */
  let wl = null;
  async function keepAwake(on) { try { if (on && state.caps.wakeLock && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => (wl = null)); } else if (!on && wl) { await wl.release(); wl = null; } } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.workout.active && !state.workout.paused) keepAwake(true); });

  /* ---------- Music providers: one interface, three independent adapters ----------
     Every adapter has: connect, disconnect, authenticate, search, getPlaylists, getCurrentTrack, play, pause,
     resume, next, previous, seek, setVolume, getPlaybackState, getCapabilities. A method a provider cannot do
     rejects with a clear reason instead of pretending. */
  const NO = what => () => Promise.reject(new Error(what));
  const mkTrack = (name, by, art, extra) => Object.assign({ name, by, art }, extra || {});

  /* Spotify: Authorization Code with PKCE (no client secret). FitMe acts as a Spotify Connect remote: music
     plays in the person's Spotify app or speaker, never inside FitMe videos (Spotify Developer Policy). */
  const SP_SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private user-read-private';
  const spRedirect = base;
  const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function spLogin() {
    if (!CFG.spotifyClientId) throw new Error('Spotify is not set up yet (no Client ID).');
    const ver = b64u(crypto.getRandomValues(new Uint8Array(48))), st = b64u(crypto.getRandomValues(new Uint8Array(16)));
    const ch = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
    sessionStorage.setItem('fm_sp_pkce', JSON.stringify({ ver, st, back: location.hash }));
    location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: CFG.spotifyClientId, response_type: 'code', redirect_uri: spRedirect, code_challenge_method: 'S256', code_challenge: ch, scope: SP_SCOPES, state: st });
    return new Promise(() => {});
  }
  async function spToken(body) {
    const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.assign({ client_id: CFG.spotifyClientId }, body)) });
    const j = await r.json(); if (!r.ok) { if (j.error === 'invalid_grant') LSW('sp', null); throw new Error(j.error_description || j.error || 'Spotify sign-in failed'); }
    const t = { at: j.access_token, rt: j.refresh_token || (LS('sp') || {}).rt, exp: Date.now() + (j.expires_in - 60) * 1000 };
    LSW('sp', t); return t;
  }
  async function spHandleRedirect() {
    const q = new URLSearchParams(location.search), code = q.get('code'), st = q.get('state'), p = JSON.parse(sessionStorage.getItem('fm_sp_pkce') || 'null');
    if (!code || !p || p.st !== st) return;
    sessionStorage.removeItem('fm_sp_pkce');
    history.replaceState(null, '', location.pathname + (p.back || ''));
    try { await spToken({ grant_type: 'authorization_code', code, redirect_uri: spRedirect, code_verifier: p.ver }); selectProvider('spotify'); set('music', { connected: true }); spotify.getCapabilities(true); } catch (e) { console.warn(e); }
  }
  async function spAuth() { let t = LS('sp'); if (!t) return null; if (Date.now() > t.exp && t.rt) t = await spToken({ grant_type: 'refresh_token', refresh_token: t.rt }); return t.at; }
  async function sp(path, opt = {}) {
    const at = await spAuth(); if (!at) throw new Error('Connect Spotify first.');
    const r = await fetch('https://api.spotify.com/v1' + path, Object.assign({}, opt, { headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' } }));
    if (r.status === 204 || r.status === 202) return null;
    const j = await r.json().catch(() => null);
    if (r.status === 401) { LSW('sp', Object.assign(LS('sp') || {}, { exp: 0 })); throw new Error('Spotify sign-in expired. Try again.'); }
    if (r.status === 429) throw new Error('Spotify is rate limiting requests. Wait a moment.');
    if (r.status === 404 && /player/.test(path)) throw new Error('Open Spotify on your phone, speaker or computer first. FitMe controls Spotify; it does not play it inside the app.');
    if (r.status === 403 && /player/.test(path)) throw new Error('Controlling playback needs Spotify Premium.');
    if (!r.ok) throw new Error((j && j.error && j.error.message) || 'Spotify request failed');
    return j;
  }
  const spList = j => ((j && j.playlists && j.playlists.items) || (j && j.items) || []).filter(Boolean).map(p => ({ id: p.uri, name: p.name, art: p.images && p.images[0] && p.images[0].url, by: p.owner && p.owner.display_name, url: p.external_urls && p.external_urls.spotify }));
  const spotify = {
    id: 'spotify', name: 'Spotify',
    authenticate: spLogin,
    connect: spLogin,
    async disconnect() { LSW('sp', null); LSW('spCaps', null); if (state.music.provider === 'spotify') set('music', { connected: false, playing: false, track: null }); },
    connected: () => !!LS('sp'),
    search: async q => spList(await sp('/search?' + new URLSearchParams({ q, type: 'playlist', limit: 10 }))),
    getPlaylists: async () => spList(await sp('/me/playlists?limit=20')),
    async getCurrentTrack() { const j = await sp('/me/player'); return j && j.item ? mkTrack(j.item.name, (j.item.artists || []).map(a => a.name).join(', '), j.item.album && j.item.album.images[0] && j.item.album.images[0].url, { device: j.device && j.device.name, ms: j.progress_ms, dur: j.item.duration_ms }) : null; },
    async getPlaybackState() { const j = await sp('/me/player'); const s = j ? { playing: j.is_playing, volume: j.device && j.device.volume_percent, device: j.device && j.device.name } : { playing: false }; set('music', { playing: s.playing }); return s; },
    play: uri => sp('/me/player/play', { method: 'PUT', body: JSON.stringify(uri ? { context_uri: uri } : {}) }).then(() => set('music', { playing: true })),
    resume: () => sp('/me/player/play', { method: 'PUT' }).then(() => set('music', { playing: true })),
    pause: () => sp('/me/player/pause', { method: 'PUT' }).then(() => set('music', { playing: false })),
    next: () => sp('/me/player/next', { method: 'POST' }),
    previous: () => sp('/me/player/previous', { method: 'POST' }),
    seek: sec => sp('/me/player/seek?position_ms=' + Math.round(sec * 1000), { method: 'PUT' }),
    setVolume: pct => sp('/me/player/volume?volume_percent=' + Math.round(pct), { method: 'PUT' }),
    async getCapabilities(refresh) {
      let c = LS('spCaps');
      if ((!c || refresh) && LS('sp')) { try { const me = await sp('/me'); c = { premium: me.product === 'premium' }; LSW('spCaps', c); } catch (e) {} }
      const prem = !!(c && c.premium);
      return { configured: !!CFG.spotifyClientId, connected: !!LS('sp'), premium: c ? prem : null, search: true, playlists: true, remoteControl: prem, playsInApp: false, volume: prem, seek: prem, syncWithVideo: false, note: 'Plays in your Spotify app or on a Spotify Connect speaker. Playback control needs Premium.' };
    },
  };

  /* Apple Music: MusicKit on the Web. The developer token comes from the apple-music-token Edge Function. */
  let mkP = null;
  function mk() {
    if (!CFG.appleMusicTokenUrl) return Promise.reject(new Error('Apple Music is not set up yet (needs the developer token function).'));
    return mkP || (mkP = (async () => {
      const r = await fetch(CFG.appleMusicTokenUrl); const j = await r.json(); if (!j.token) throw new Error(j.error || 'No developer token');
      await new Promise((res, rej) => { if (window.MusicKit) return res(); document.addEventListener('musickitloaded', res, { once: true }); const s = document.createElement('script'); s.src = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js'; s.async = true; s.onerror = () => rej(new Error('Could not load MusicKit')); document.head.appendChild(s); });
      await MusicKit.configure({ developerToken: j.token, app: { name: 'FitMe AI', build: '1.0' } });
      const m = MusicKit.getInstance();
      m.addEventListener('playbackStateDidChange', () => set('music', { playing: m.isPlaying }));
      m.addEventListener('nowPlayingItemDidChange', () => set('music', { track: m.nowPlayingItem ? mkTrack(m.nowPlayingItem.title, m.nowPlayingItem.artistName, m.nowPlayingItem.artwork && MusicKit.formatArtworkURL(m.nowPlayingItem.artwork, 200, 200)) : null }));
      return m;
    })().catch(e => { mkP = null; throw e; }));
  }
  const amList = arr => (arr || []).map(p => ({ id: p.id, name: p.attributes.name, art: p.attributes.artwork && MusicKit.formatArtworkURL(p.attributes.artwork, 120, 120), by: p.attributes.curatorName || '', url: p.attributes.url }));
  const apple = {
    id: 'apple', name: 'Apple Music',
    async authenticate() { const m = await mk(); await m.authorize(); set('music', { connected: m.isAuthorized }); return m.isAuthorized; },
    async connect() { await apple.authenticate(); selectProvider('apple'); },
    async disconnect() { try { await (await mk()).unauthorize(); } catch (e) {} if (state.music.provider === 'apple') set('music', { connected: false, playing: false, track: null }); },
    connected: () => !!(window.MusicKit && mkP && MusicKit.getInstance && MusicKit.getInstance().isAuthorized),
    async search(q) { const m = await mk(); const j = await m.api.music(`/v1/catalog/${m.storefrontId || 'us'}/search`, { term: q, types: 'playlists', limit: 10 }); return amList((((j.data || {}).results || {}).playlists || {}).data); },
    async getPlaylists() { const m = await mk(); const j = await m.api.music('/v1/me/library/playlists', { limit: 25 }); return amList((j.data || {}).data); },
    async getCurrentTrack() { const m = await mk(), i = m.nowPlayingItem; return i ? mkTrack(i.title, i.artistName, i.artwork && MusicKit.formatArtworkURL(i.artwork, 200, 200), { ms: m.currentPlaybackTime * 1000, dur: m.currentPlaybackDuration * 1000 }) : null; },
    async getPlaybackState() { const m = await mk(); return { playing: m.isPlaying, volume: Math.round(m.volume * 100) }; },
    async play(id) { const m = await mk(); if (id) await m.setQueue({ playlist: id, startPlaying: true }); else await m.play(); },
    resume: async () => (await mk()).play(),
    pause: async () => (await mk()).pause(),
    next: async () => (await mk()).skipToNextItem(),
    previous: async () => (await mk()).skipToPreviousItem(),
    seek: async sec => (await mk()).seekToTime(sec),
    setVolume: async pct => { (await mk()).volume = pct / 100; },
    async getCapabilities() { let sub = null; try { if (apple.connected()) { const m = MusicKit.getInstance(); sub = m.isAuthorized; } } catch (e) {} return { configured: !!CFG.appleMusicTokenUrl, connected: apple.connected(), subscription: sub, search: true, playlists: true, remoteControl: false, playsInApp: true, volume: true, seek: true, syncWithVideo: true, note: 'Plays inside FitMe with an Apple Music subscription. Without one, only previews play.' }; },
  };

  /* YouTube Music: there is no public YouTube Music playback API. FitMe opens YouTube Music with an official
     link, and can play an embeddable YouTube video in YouTube's own IFrame player (with its branding and
     controls, labelled as a YouTube video, not as YouTube Music). */
  let ytApiP = null, ytPlayer = null;
  function ytApi() { return ytApiP || (ytApiP = new Promise((res, rej) => { if (window.YT && YT.Player) return res(); window.onYouTubeIframeAPIReady = res; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytApiP = null; rej(new Error('Could not load the YouTube player')); }; document.head.appendChild(s); })); }
  const ytId = v => { const m = String(v || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || String(v).match(/^([\w-]{11})$/); return m && m[1]; };
  const ytList = v => { const m = String(v || '').match(/[?&]list=([\w-]+)/); return m && m[1]; };
  const ytNeed = () => { if (!ytPlayer) throw new Error('Load a YouTube video first.'); return ytPlayer; };
  const youtube = {
    id: 'youtube', name: 'YouTube Music',
    url: q => 'https://music.youtube.com/search?q=' + encodeURIComponent(q),
    authenticate: NO('YouTube Music has no public sign-in for third-party playback.'),
    connect: async () => { selectProvider('youtube'); },
    disconnect: async () => { try { ytPlayer && ytPlayer.destroy(); } catch (e) {} ytPlayer = null; },
    connected: () => true,
    search: async q => [{ id: 'open:' + q, name: 'Search "' + q + '" in YouTube Music', by: 'Opens the YouTube Music app or site', url: youtube.url(q) }],
    getPlaylists: async () => [],
    // Mounts YouTube's official embedded player for a video or playlist link the person pastes.
    async embed(el, link) {
      const id = ytId(link), list = ytList(link); if (!id && !list) throw new Error('Paste a YouTube video or playlist link.');
      await ytApi(); try { ytPlayer && ytPlayer.destroy(); } catch (e) {}
      return new Promise((res, rej) => { ytPlayer = new YT.Player(el, { width: '100%', height: '200', videoId: id || undefined, playerVars: Object.assign({ playsinline: 1, rel: 0 }, list ? { listType: 'playlist', list } : {}), events: { onReady: () => res(ytPlayer), onError: e => rej(new Error(e.data === 101 || e.data === 150 ? 'The owner of this video does not allow it to be played outside YouTube.' : 'This video cannot be played.')), onStateChange: e => set('music', { playing: e.data === 1 }) } }); });
    },
    async getCurrentTrack() { if (!ytPlayer || !ytPlayer.getVideoData) return null; const d = ytPlayer.getVideoData(); return mkTrack(d.title, d.author, null, { ms: ytPlayer.getCurrentTime() * 1000, dur: ytPlayer.getDuration() * 1000 }); },
    async getPlaybackState() { return ytPlayer ? { playing: ytPlayer.getPlayerState() === 1, volume: ytPlayer.getVolume() } : { playing: false }; },
    play: async () => ytNeed().playVideo(), resume: async () => ytNeed().playVideo(), pause: async () => ytNeed().pauseVideo(),
    next: async () => ytNeed().nextVideo(), previous: async () => ytNeed().previousVideo(),
    seek: async s => ytNeed().seekTo(s, true), setVolume: async p => ytNeed().setVolume(p),
    async getCapabilities() { return { configured: true, connected: true, search: false, playlists: false, remoteControl: false, playsInApp: !!ytPlayer, embedOnly: true, volume: !!ytPlayer, seek: !!ytPlayer, syncWithVideo: false, note: 'No official YouTube Music playback API exists. FitMe opens YouTube Music, or plays an embeddable YouTube video in YouTube’s own player.' }; },
  };
  const providers = { apple, spotify, youtube };
  function selectProvider(id) { LSW('musicProvider', id); set('music', { provider: id, connected: id ? providers[id].connected() : false }); }
  const provider = () => providers[state.music.provider] || null;
  // Mute keeps the provider's own volume so unmute restores it. Music is never touched by video changes.
  async function mute(on) { const p = provider(); if (!p) return; if (on) { const s = await p.getPlaybackState().catch(() => ({})); state.music._mv = s.volume != null ? s.volume : 70; await p.setVolume(0); } else await p.setVolume(state.music._mv || 70); set('music', { muted: on }); }

  // Ducking: while the coach speaks, lower in-app music (Apple MusicKit only; Spotify plays on another device).
  function duck(on) { if (!state.music.duck || state.music.provider !== 'apple' || !window.MusicKit) return; try { const m = MusicKit.getInstance(); if (on) { state.music._v = m.volume; m.volume = Math.min(m.volume, .25); } else if (state.music._v != null) { m.volume = state.music._v; } } catch (e) {} }

  // Lock-screen / headset controls for the workout itself.
  function mediaSession(title, sub, handlers) {
    if (!state.caps.mediaSession) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist: sub || 'FitMe AI', artwork: [{ src: base + 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
      ['play', 'pause', 'nexttrack', 'previoustrack'].forEach(a => { try { navigator.mediaSession.setActionHandler(a, handlers[a] || null); } catch (e) {} });
    } catch (e) {}
  }

  // The single snapshot the brief asks for; every part of the app reads from here instead of keeping its own copy.
  function snapshot() { return { activeWorkout: state.workout.active ? { title: state.workout.title, step: state.workout.step, steps: state.workout.steps } : null, activeExercise: state.workout.exercise || null, exerciseVideoState: { key: state.video.key, playing: state.video.playing, quality: state.video.quality }, workoutTimerState: state.workout.timer || null, restTimerState: state.workout.rest || null, selectedMusicProvider: state.music.provider, musicPlaybackState: { playing: state.music.playing, muted: !!state.music.muted, track: state.music.track }, selectedDevice: state.output.name, castingState: state.output.casting ? 'connected' : 'idle', audioInterruptionState: state.interrupted || 'none' }; }
  // Calls, Siri, other apps taking audio: the page is hidden or the video is paused by the system.
  document.addEventListener('visibilitychange', () => { state.interrupted = document.hidden ? 'backgrounded' : 'none'; set('workout', {}); });
  window.FMMedia = { platform, native: NP, state, set, sub, snapshot, providers, provider, selectProvider, mute, caps: state.caps, cfg: CFG, loadLib, videoFor, videoHTML, wire, setQuality, toggleCaptions, fullscreen, airplay, remotePrompt, castStart, castStop, castLoad, keepAwake, spotify, apple, youtube, duck, mediaSession, captionsOn: () => !!LS('cc') };
  spHandleRedirect();
  loadLib();
})();
