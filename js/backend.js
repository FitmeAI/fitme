/* FitMe standalone backend: mobile-number (SMS code) login + Supabase storage.
   Provides the same window.claude.use('db' | 'user' | 'sample') interface the app uses, backed by Supabase. */
window.FITME_LOGO = '<svg aria-hidden="true" viewBox="0 0 512 512"><defs><linearGradient id="fmg" gradientUnits="userSpaceOnUse" x1="80" y1="60" x2="440" y2="450"><stop offset="0" stop-color="#e9ff6a"/><stop offset=".55" stop-color="#b8ff2e"/><stop offset="1" stop-color="#2ee6a6"/></linearGradient><clipPath id="fmgc"><rect width="512" height="512" rx="116"/></clipPath></defs><g clip-path="url(#fmgc)"><rect width="512" height="512" fill="url(#fmg)"/><path d="M0 0H330C250 60 160 160 0 300Z" fill="#fff" opacity=".16"/></g><g fill="#0a0a0a" transform="translate(-6 6)"><rect x="150" y="110" width="74" height="300" rx="24"/><rect x="150" y="128" width="230" height="56" rx="18"/><rect x="294" y="209" width="46" height="120" rx="16"/><rect x="348" y="227" width="30" height="84" rx="13"/><rect x="150" y="242" width="150" height="54" rx="18"/></g></svg>';
(() => {
  const C = window.FITME_CONFIG || {};
  if (!/^https:\/\//.test(C.url || '') || !window.supabase) {
    document.addEventListener('DOMContentLoaded', () => { const el = document.createElement('div'); el.className = 'ov'; el.innerHTML = '<div class="in2 stack" style="max-width:440px;padding-top:12vh"><h1>FitMe AI is almost ready</h1><p class="muted">We’re finishing the server setup. Please check back soon.</p></div>'; document.body.appendChild(el); });
    window.claude = { use: async () => new Promise(() => {}) };
    return;
  }
  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } });
  window.FITME_SB = sb;
  if (!C.smsLogin) { // number-only sign-in, data stays on this device until SMS login is switched on
    window.FITME_LOGOUT = () => { try { localStorage.removeItem('fitme.phone'); localStorage.removeItem('fitme.v1'); } catch (e) {} location.reload(); };
    window.claude = { use: async () => null };
    let has = false; try { has = !!localStorage.getItem('fitme.phone'); } catch (e) {}
    if (!has) { const go = () => showLogin(true); document.body ? go() : document.addEventListener('DOMContentLoaded', go); }
    return;
  }
  let session = null;
  const ready = (async () => {
    const { data } = await sb.auth.getSession(); session = data.session;
    if (!session) { showLogin(); return new Promise(() => {}); } // app waits until login reloads the page
    // a different person signing in on this device starts with a clean local copy
    try { const last = localStorage.getItem('fitme.uid'); if (last && last !== session.user.id) localStorage.removeItem('fitme.v1'); localStorage.setItem('fitme.uid', session.user.id); } catch (e) {}
    await sb.rpc('claim_first_admin').catch(() => {});
    await sb.from('profiles').upsert({ id: session.user.id, phone: session.user.phone || '' }, { onConflict: 'id', ignoreDuplicates: false }).then(() => {}, () => {});
    return session;
  })();

  /* ---------- login screen ---------- */
  function showLogin(quick) {
    const CCS = [['+971','🇦🇪 +971'],['+91','🇮🇳 +91'],['+966','🇸🇦 +966'],['+974','🇶🇦 +974'],['+968','🇴🇲 +968'],['+965','🇰🇼 +965'],['+973','🇧🇭 +973'],['+44','🇬🇧 +44'],['+1','🇺🇸 +1']];
    const el = document.createElement('div');
    el.id = 'login'; el.className = 'ov login';
    el.innerHTML = `<div class="lg-bg" aria-hidden="true"></div><div class="lg-wrap">
      <div class="lg-top"><div class="logo"><i>${window.FITME_LOGO}</i>FitMe AI</div><span class="lg-pill"><b></b>AI + real experts</span></div>
      <div class="lg-head"><span class="lg-eyebrow">AI COACH · DIETITIAN · FITNESS DOCTOR</span>
        <h1>Your fitness team.<br><em>In one app.</em></h1>
        <p>AI builds your gym, yoga, boxing and diet plan. Connect your fitness band to monitor heart rate, steps, sleep and recovery, and book a real 1:1 consultation whenever you need one.</p>
        <div class="lg-team">
          <div class="lg-x" style="--c:#d4ff3a"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12"/></svg></span><b>Real coach</b><small>1:1 consultation</small></div>
          <div class="lg-x" style="--c:#ff8a1f"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21c-4-2-7-6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4-3 8-7 10zM12 8c0-2 1-4 3-5"/></svg></span><b>Dietitian</b><small>Diet consult</small></div>
          <div class="lg-x" style="--c:#5ac8fa"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v4a3 3 0 0 0 6 0V3M12 10v4a4 4 0 0 0 8 0v-2M20 10a2 2 0 1 0 0 .01"/></svg></span><b>Fitness doctor</b><small>Health check-up</small></div>
        </div>
        <div class="lg-feats"><span>🏋️ Gym</span><span>🧘 Yoga</span><span>🥊 Boxing</span><span>🥗 Diet</span><span>❤️ Heart &amp; steps</span><span>😴 Sleep &amp; recovery</span><span>⌚ Band sync</span><span>🤖 AI form check</span></div></div>
      <div class="lg-card">
        <form id="lgA"><label class="lg-l" for="lgN">${quick ? 'Enter your mobile number to get started' : 'Log in with your mobile number'}</label>
          <div class="lg-phone"><select id="lgC" aria-label="Country code">${CCS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select><input id="lgN" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="50 123 4567" required></div>
          <button class="btn block lg-go" id="lgSend">${quick ? 'Get started' : 'Send code'} <span aria-hidden="true">→</span></button>${quick ? '<button type="button" class="btn ghost block lg-guest" id="lgGuest">Continue as guest</button>' : ''}</form>
        <form id="lgB" class="hide"><label class="lg-l" for="lgO">Enter the 6-digit code sent to <span id="lgTo"></span></label><input class="in lg-otp" id="lgO" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>
          <button class="btn block lg-go">Verify and continue</button><div class="row between" style="margin-top:8px"><button type="button" class="btn ghost sm" id="lgBack">Change number</button><button type="button" class="btn ghost sm" id="lgRe" disabled>Resend code</button></div></form>
        <p class="small" id="lgMsg" role="alert" style="color:var(--coral);margin:8px 0 0"></p>
        <p class="lg-fine">${quick ? 'Your number is your FitMe AI ID. No password needed.' : 'We’ll text you a one-time code. Standard message rates may apply.'}</p></div></div>`;
    document.body.appendChild(el);
    const $ = s => el.querySelector(s), msg = t => { $('#lgMsg').textContent = t; };
    let phone = '', t = 0;
    const read = () => { const d = $('#lgN').value.replace(/\D/g, '').replace(/^0+/, ''); return d.length < 7 || d.length > 12 ? null : d; };
    const timer = () => { let n = 60; $('#lgRe').disabled = true; clearInterval(t); t = setInterval(() => { n--; $('#lgRe').textContent = n > 0 ? `Resend in ${n}s` : 'Resend code'; if (n <= 0) { clearInterval(t); $('#lgRe').disabled = false; } }, 1000); };
    const send = async () => {
      const d = read(); if (!d) return msg('Please enter a valid mobile number.');
      if (quick) { try { localStorage.setItem('fitme.phone', JSON.stringify({ cc: $('#lgC').value, d })); } catch (e) {} location.reload(); return; }
      phone = $('#lgC').value + d; $('#lgSend').disabled = true; msg('');
      const { error } = await sb.auth.signInWithOtp({ phone });
      $('#lgSend').disabled = false;
      if (error) return msg(/unsupported phone provider|phone.*disabled/i.test(error.message || '') ? 'SMS login is not switched on yet. Please try again later.' : (error.message || 'Could not send the code. Try again.'));
      $('#lgTo').textContent = phone; $('#lgA').classList.add('hide'); $('#lgB').classList.remove('hide'); $('#lgO').focus(); timer();
    };
    $('#lgA').addEventListener('submit', e => { e.preventDefault(); send(); });
    $('#lgRe').addEventListener('click', send);
    $('#lgGuest')?.addEventListener('click', () => { try { localStorage.setItem('fitme.phone', JSON.stringify({ guest: true })); } catch (e) {} location.reload(); });
    $('#lgBack').addEventListener('click', () => { $('#lgB').classList.add('hide'); $('#lgA').classList.remove('hide'); msg(''); });
    $('#lgB').addEventListener('submit', async e => {
      e.preventDefault(); msg('');
      const { error } = await sb.auth.verifyOtp({ phone, token: $('#lgO').value.trim(), type: 'sms' });
      if (error) return msg(error.message || 'That code didn’t work. Check it and try again.');
      location.reload();
    });
  }
  window.FITME_LOGOUT = async () => { await sb.auth.signOut(); try { localStorage.removeItem('fitme.v1'); } catch (e) {} location.reload(); };

  /* ---------- db shim over the "docs" table ---------- */
  const split = path => { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
  const snapOf = (path, row) => ({ id: split(path)[1], exists: !!row, data: () => row ? Object.freeze(row.data) : undefined, metadata: { fromCache: false } });
  function docRef(path) {
    const [coll, id] = split(path);
    const get = async () => { const { data, error } = await sb.from('docs').select('data').eq('path', path).maybeSingle(); if (error) throw error; return snapOf(path, data); };
    return {
      id, get,
      set: async d => { const { error } = await sb.from('docs').upsert({ path, coll, doc_id: id, data: d, updated_at: new Date().toISOString() }); if (error) throw error; },
      update: async d => { const s = await get(); if (!s.exists) throw new Error('not found'); const { error } = await sb.from('docs').update({ data: { ...s.data(), ...d }, updated_at: new Date().toISOString() }).eq('path', path); if (error) throw error; },
      delete: async () => { const { error } = await sb.from('docs').delete().eq('path', path); if (error) throw error; },
      onSnapshot(cb, onErr) {
        const pull = () => get().then(cb, e => onErr?.(e)); pull();
        const ch = sb.channel('d:' + path + ':' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `path=eq.${path}` }, pull).subscribe();
        return () => sb.removeChannel(ch);
      },
    };
  }
  function collRef(coll) {
    const list = async () => { const { data, error } = await sb.from('docs').select('path,data').eq('coll', coll).limit(1000); if (error) throw error; return { docs: data.map(r => snapOf(r.path, r)) }; };
    return {
      doc: id => docRef(coll + '/' + id),
      get: list,
      onSnapshot(cb, onErr) {
        let tmo = 0; const pull = () => { clearTimeout(tmo); tmo = setTimeout(() => list().then(cb, e => onErr?.(e)), 120); }; pull();
        const ch = sb.channel('c:' + coll + ':' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `coll=eq.${coll}` }, pull).subscribe();
        return () => sb.removeChannel(ch);
      },
    };
  }
  // keep the member's name in profiles so coaches see who booked
  const dbApi = Object.freeze({
    collection: p => {
      const c = collRef(p);
      if (/^data\/users\//.test(p)) return { ...c, doc: id => { const r = c.doc(id); return { ...r, set: async d => { await r.set(d); const n = d?.profile?.name; if (n && session) sb.from('profiles').update({ name: n }).eq('id', session.user.id).then(() => {}, () => {}); } }; } };
      return c;
    },
    doc: p => docRef(p),
  });

  const userApi = Object.freeze({
    id: async () => session?.user.id || null,
    me: async () => ({ id: session?.user.id, name: '' }),
    isOwner: async () => { const { data } = await sb.rpc('is_admin'); return !!data; },
    canEdit: async () => { const { data } = await sb.rpc('is_admin'); return !!data; },
    profiles: async ids => { const { data } = await sb.from('profiles').select('id,name,phone').in('id', ids); return Object.fromEntries((data || []).map(r => [r.id, { name: r.name ? r.name + (r.phone ? ' (' + r.phone + ')' : '') : r.phone || '' }])); },
  });

  // AI coach via the "coach" Edge Function (optional; the app falls back to built-in replies when it fails)
  const sampleFn = async (input, opts = {}) => {
    const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
    const { data, error } = await sb.functions.invoke('coach', { body: { messages } });
    if (error || !data?.text) throw { code: 'unavailable', message: error?.message || 'coach unavailable' };
    const text = data.text; opts.onText?.({ text, delta: text });
    if (data.action && opts.tools) { const t = opts.tools.find(t => t.name === 'adjust_today'); try { t && t.execute({ mode: data.action }); } catch (e) {} }
    return { text, truncated: false };
  };

  window.claude = { use: async name => {
    if (name === 'db') { await ready; return dbApi; }
    if (name === 'user') { await ready; return userApi; }
    if (name === 'sample') { await ready; return C.aiCoach ? sampleFn : null; }
    return null;
  } };
})();
