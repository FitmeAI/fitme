/* FitMe standalone backend: mobile-number (SMS code) login + Supabase storage.
   Provides the same window.claude.use('db' | 'user' | 'sample') interface the app uses, backed by Supabase. */
(() => {
  const C = window.FITME_CONFIG || {};
  if (!/^https:\/\//.test(C.url || '') || !window.supabase) {
    document.addEventListener('DOMContentLoaded', () => { const el = document.createElement('div'); el.className = 'ov'; el.innerHTML = '<div class="in2 stack" style="max-width:440px;padding-top:12vh"><h1>FitMe is almost ready</h1><p class="muted">We’re finishing the server setup. Please check back soon.</p></div>'; document.body.appendChild(el); });
    window.claude = { use: async () => new Promise(() => {}) };
    return;
  }
  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } });
  window.FITME_SB = sb;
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
  function showLogin() {
    const el = document.createElement('div');
    el.id = 'login'; el.className = 'ov';
    el.innerHTML = `<div class="in2 stack" style="max-width:440px;padding-top:3vh">
      <div class="hero" style="background-image:url('https://images.unsplash.com/photo-1574680376345-b2995af0324f?w=900&q=70&auto=format&fit=crop');min-height:300px"><div class="logo" style="font-size:24px;position:absolute;top:18px;left:18px"><i style="width:36px;height:36px;border-radius:11px"></i>FitMe</div><span class="small" style="color:var(--lime);font-weight:800;letter-spacing:.08em">YOUR AI FITNESS COACH</span><h2>Train your body.<br>Elevate your spirit.</h2></div>
      <h1>Log in with your mobile number</h1><p class="muted">We’ll text you a 6-digit code. New here? The same step creates your account.</p>
      <form id="lgA" class="stack"><label class="f" for="lgN">Mobile number</label><div class="unit"><select class="in" id="lgC" style="flex:0 0 120px">${[['+971','UAE +971'],['+91','India +91'],['+966','KSA +966'],['+974','Qatar +974'],['+968','Oman +968'],['+965','Kuwait +965'],['+973','Bahrain +973'],['+44','UK +44'],['+1','US/CA +1']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select><input class="in" id="lgN" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="50 123 4567" required></div>
        <button class="btn block" id="lgSend">Send code</button></form>
      <form id="lgB" class="stack hide"><label class="f" for="lgO">Enter the 6-digit code sent to <span id="lgTo"></span></label><input class="in" id="lgO" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" style="font-size:28px;letter-spacing:.4em;text-align:center" required>
        <button class="btn block">Verify and continue</button><button type="button" class="btn ghost block" id="lgBack">Use a different number</button><button type="button" class="btn ghost sm" id="lgRe" disabled>Resend code</button></form>
      <p class="small" id="lgMsg" role="alert"></p>
      <p class="small muted">By continuing you agree to receive a one-time SMS. Standard message rates may apply.</p></div>`;
    document.body.appendChild(el);
    const $ = s => el.querySelector(s), msg = t => { $('#lgMsg').textContent = t; };
    let phone = '', t = 0;
    const timer = () => { let n = 60; $('#lgRe').disabled = true; clearInterval(t); t = setInterval(() => { n--; $('#lgRe').textContent = n > 0 ? `Resend code in ${n}s` : 'Resend code'; if (n <= 0) { clearInterval(t); $('#lgRe').disabled = false; } }, 1000); };
    const send = async () => {
      const d = $('#lgN').value.replace(/\D/g, '').replace(/^0+/, '');
      if (d.length < 7 || d.length > 12) return msg('Please enter a valid mobile number.');
      phone = $('#lgC').value + d; $('#lgSend').disabled = true; msg('Sending code…');
      const { error } = await sb.auth.signInWithOtp({ phone });
      $('#lgSend').disabled = false;
      if (error) return msg(/unsupported phone provider|phone.*disabled/i.test(error.message || '') ? 'SMS login is not switched on yet. Please try again later.' : (error.message || 'Could not send the code. Try again.'));
      msg(''); $('#lgTo').textContent = phone; $('#lgA').classList.add('hide'); $('#lgB').classList.remove('hide'); $('#lgO').focus(); timer();
    };
    $('#lgA').addEventListener('submit', e => { e.preventDefault(); send(); });
    $('#lgRe').addEventListener('click', send);
    $('#lgBack').addEventListener('click', () => { $('#lgB').classList.add('hide'); $('#lgA').classList.remove('hide'); msg(''); });
    $('#lgB').addEventListener('submit', async e => {
      e.preventDefault(); msg('Checking…');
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
