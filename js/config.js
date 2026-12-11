// FitMe standalone settings. Only public values belong here: the Supabase publishable key, a Spotify Client ID
// and a Cast receiver ID are public by design. Secrets live in Supabase Edge Function secrets, never here.
(function () {
  const env = window.FITME_ENV || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'development' : 'production');
  const base = {
    url: 'https://sgteufsmklryflyulgrn.supabase.co',
    key: 'sb_publishable_2UWMywv7_Z4APGoDyHx-fQ_fUNai_id',
    smsLogin: false, // set to true once Phone (Twilio) is enabled in Supabase; until then users sign in with just their number
    aiCoach: false, // set to true after the "coach" Edge Function has an ANTHROPIC_API_KEY secret
    media: {
      appleMusicTokenUrl: '', // after deploying supabase/functions/apple-music-token: 'https://sgteufsmklryflyulgrn.supabase.co/functions/v1/apple-music-token'
      spotifyClientId: '',    // from developer.spotify.com; add the redirect URIs listed in docs/SPOTIFY_SETUP.md
      castAppId: '',          // custom FitMe receiver ID from the Cast Developer Console; empty = Default Media Receiver
    },
  };
  const overrides = {
    development: { media: Object.assign({}, base.media) }, // point at a dev Supabase project or test Spotify app here
    production: {},
  };
  window.FITME_CONFIG = Object.assign({ env }, base, overrides[env] || {});
})();
