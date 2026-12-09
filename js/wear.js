/* FitMe wearables: import exports from Apple Health, Fitbit, WHOOP, Garmin, Oura, Zepp/Mi Band, Samsung, plus manual check-ins.
   Normalised daily record: { steps, rhr, hrv, sleep (hours), rec (device recovery/readiness 0-100), active (kcal), weight (kg), strain } */
window.WEAR = (() => {
  const pad = n => String(n).padStart(2, '0');
  const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const KEEP_DAYS = 120;
  const cutoff = () => { const d = new Date(); d.setDate(d.getDate() - KEEP_DAYS); return dk(d); };
  const num = v => { if (v == null) return NaN; const n = parseFloat(String(v).replace(/,/g, '').replace('%', '')); return n; };

  // date parsing: accepts 2024-05-01, 2024-05-01 07:30:00 +0400, 05/01/24, 2024-05-01T07:30:00Z
  function day(v) {
    if (!v) return null; const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(m[1])}-${pad(m[2])}`; }
    const d = new Date(s); return isNaN(d) ? null : dk(d);
  }

  // tiny CSV parser with quotes
  function csv(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }

  // Map CSV headers to fields by keyword. Works for WHOOP, Oura, Garmin reports, Zepp, Samsung and hand-made sheets.
  const COLS = [
    ['date', /^(cycle start time|date|day|calendar date|summary_date|start|start time|time|datetime|wake onset)$/i],
    ['date', /(date|day|start time)/i],
    ['rec', /(recovery score|readiness score|readiness|body battery|recovery)/i],
    ['hrv', /(heart rate variability|hrv|rmssd|sdnn)/i],
    ['rhr', /(resting heart rate|resting hr|rhr|lowest resting|resting_heart)/i],
    ['sleepMin', /(asleep duration|total sleep duration \(min|minutes asleep|sleep duration \(min|sleep time \(min|total sleep \(min)/i],
    ['sleepSec', /(total sleep duration|total_sleep_duration)(?!.*min)/i],
    ['sleepH', /(sleep.*\(h|hours of sleep|sleep hours|^sleep$|total sleep)/i],
    ['steps', /(^steps$|step count|total steps|^steps\b|daily steps)/i],
    ['active', /(active calories|active energy|activity calories|energy burned|calories burned|active kcal)/i],
    ['strain', /(day strain|strain|training load)/i],
    ['weight', /(weight|body mass)/i],
  ];
  function fromCSV(text) {
    const rows = csv(text); if (rows.length < 2) return {};
    const h = rows[0].map(x => x.trim().replace(/^﻿/, '')), map = {};
    COLS.forEach(([k, re]) => { if (map[k] != null) return; const i = h.findIndex((x, j) => re.test(x) && !Object.values(map).includes(j)); if (i >= 0) map[k] = i; });
    if (map.date == null) return {};
    const out = {};
    for (const r of rows.slice(1)) {
      const d = day(r[map.date]); if (!d) continue;
      const o = out[d] ||= {};
      const g = k => map[k] != null ? num(r[map[k]]) : NaN;
      const set = (k, v) => { if (isFinite(v) && v > 0) o[k] = v; };
      set('rec', g('rec')); set('hrv', g('hrv')); set('rhr', g('rhr')); set('steps', g('steps')); set('active', g('active')); set('strain', g('strain'));
      let w = g('weight'); if (isFinite(w) && w > 0) { if (/lb/i.test(h[map.weight])) w = w / 2.2046; set('weight', Math.round(w * 10) / 10); }
      const sm = g('sleepMin'), ss = g('sleepSec'), sh = g('sleepH');
      const sl = isFinite(sm) ? sm / 60 : isFinite(ss) ? ss / 3600 : isFinite(sh) ? (sh > 24 ? sh / 60 : sh) : NaN;
      if (isFinite(sl) && sl > 0.5 && sl < 16) o.sleep = Math.round(sl * 10) / 10;
      if (o.active && /cal\)$|\(cal\)/i.test(h[map.active] || '') && o.active > 5000) o.active = Math.round(o.active / 1000); // WHOOP "Energy burned (cal)" is total kcal
    }
    return out;
  }

  // Fitbit JSON (Google Takeout "Global Export Data"): steps-*.json, resting_heart_rate-*.json, sleep-*.json, calories-*.json, weight-*.json
  function fromFitbitJSON(name, arr) {
    const out = {}, n = name.toLowerCase();
    if (!Array.isArray(arr)) return out;
    for (const x of arr) {
      if (n.startsWith('steps')) { const d = day(x.dateTime); if (d) { const o = out[d] ||= {}; o.steps = (o.steps || 0) + num(x.value); } }
      else if (n.startsWith('resting_heart_rate')) { const d = day(x.dateTime), v = num(x.value?.value); if (d && v > 0) (out[d] ||= {}).rhr = Math.round(v); }
      else if (n.startsWith('sleep')) { const d = day(x.dateOfSleep), v = num(x.minutesAsleep); if (d && v > 0 && x.mainSleep !== false) (out[d] ||= {}).sleep = Math.round(v / 6) / 10; }
      else if (n.startsWith('heart_rate_variability') || n.startsWith('daily_heart_rate_variability')) { const d = day(x.timestamp || x.dateTime), v = num(x.rmssd ?? x.value?.dailyRmssd); if (d && v > 0) (out[d] ||= {}).hrv = Math.round(v); }
      else if (n.startsWith('weight')) { const d = day(x.date || x.logDate), v = num(x.weight); if (d && v > 0) (out[d] ||= {}).weight = v > 200 ? Math.round(v / 2.2046 * 10) / 10 : v; }
    }
    return out;
  }

  // Apple Health export.xml, streamed in chunks so big exports don't need to fit in memory at once
  const AH = {
    HKQuantityTypeIdentifierStepCount: 'steps', HKQuantityTypeIdentifierRestingHeartRate: 'rhr', HKQuantityTypeIdentifierHeartRateVariabilitySDNN: 'hrv',
    HKQuantityTypeIdentifierActiveEnergyBurned: 'active', HKQuantityTypeIdentifierBodyMass: 'weight', HKCategoryTypeIdentifierSleepAnalysis: 'sleep',
  };
  function appleParser() {
    const agg = {}, cut = cutoff(); let carry = '';
    const attr = (s, a) => { const m = s.match(new RegExp(' ' + a + '="([^"]*)"')); return m ? m[1] : null; };
    function line(rec) {
      const t = attr(rec, 'type'), k = AH[t]; if (!k) return;
      const end = attr(rec, 'endDate'), d = day(end); if (!d || d < cut) return;
      const o = agg[d] ||= { steps: 0, active: 0, rhrA: [], hrvA: [], sleepM: 0, srcSteps: {} };
      if (k === 'sleep') {
        const v = attr(rec, 'value') || '';
        if (/Asleep/.test(v)) { const st = new Date(attr(rec, 'startDate').replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2')), en = new Date(end.replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2')); const m = (en - st) / 60000; if (m > 0 && m < 900) o.sleepM += m; }
        return;
      }
      let v = num(attr(rec, 'value')); if (!isFinite(v)) return;
      if (k === 'steps') { const src = attr(rec, 'sourceName') || 'x'; o.srcSteps[src] = (o.srcSteps[src] || 0) + v; }
      else if (k === 'active') { if ((attr(rec, 'unit') || '') === 'kJ') v /= 4.184; o.active += v; }
      else if (k === 'rhr') o.rhrA.push(v);
      else if (k === 'hrv') o.hrvA.push(v);
      else if (k === 'weight') o.weight = (attr(rec, 'unit') || '') === 'lb' ? v / 2.2046 : v;
    }
    return {
      push(chunk) { const s = carry + chunk; const parts = s.split('<Record '); carry = parts.pop(); for (const p of parts) line(' ' + p); },
      done() {
        line(' ' + carry); carry = '';
        const out = {}, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
        for (const [d, o] of Object.entries(agg)) {
          const r = {};
          const st = Math.max(0, ...Object.values(o.srcSteps)); // take the busiest source to avoid double counting iPhone + Watch
          if (st > 0) r.steps = Math.round(st);
          if (o.active > 0) r.active = Math.round(o.active);
          if (o.rhrA.length) r.rhr = Math.round(avg(o.rhrA));
          if (o.hrvA.length) r.hrv = Math.round(avg(o.hrvA));
          if (o.sleepM > 60) r.sleep = Math.round(Math.min(o.sleepM, 840) / 6) / 10;
          if (o.weight) r.weight = Math.round(o.weight * 10) / 10;
          if (Object.keys(r).length) out[d] = r;
        }
        return out;
      },
    };
  }

  async function streamText(file, onChunk, onProgress) {
    const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader(); let read = 0;
    for (;;) { const { value, done } = await reader.read(); if (done) break; read += value.length; onChunk(value); onProgress?.(Math.min(99, Math.round(read / file.size * 100))); }
  }
  async function loadZip() {
    if (window.JSZip) return window.JSZip;
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the unzip library')); document.head.appendChild(s); });
    return window.JSZip;
  }
  function merge(into, add) { for (const [d, o] of Object.entries(add)) { into[d] = Object.assign(into[d] || {}, o); } return into; }
  function guessSource(names) {
    const n = names.join(' ').toLowerCase();
    return /export\.xml|apple_health/.test(n) ? 'Apple Health' : /physiological_cycles|whoop/.test(n) ? 'WHOOP' : /resting_heart_rate|fitbit|global export/.test(n) ? 'Fitbit' : /oura|readiness/.test(n) ? 'Oura' : /garmin|body battery/.test(n) ? 'Garmin' : /zepp|amazfit|mi fit|mifit/.test(n) ? 'Zepp / Mi Band' : /samsung|com\.samsung/.test(n) ? 'Samsung Health' : 'Imported file';
  }

  // Import any mix of files: .zip, .xml, .csv, .json
  async function importFiles(files, onProgress) {
    let days = {}; const names = [];
    for (const f of files) {
      names.push(f.name); const low = f.name.toLowerCase();
      if (low.endsWith('.zip')) {
        const Z = await loadZip(); onProgress?.('Opening ' + f.name + '…');
        const zip = await Z.loadAsync(f);
        const entries = Object.values(zip.files).filter(e => !e.dir);
        names.push(...entries.map(e => e.name));
        const xml = entries.find(e => /(^|\/)export\.xml$/i.test(e.name));
        if (xml) {
          const ap = appleParser(); onProgress?.('Reading Apple Health data… this can take a minute');
          await new Promise((res, rej) => { xml.internalStream('string').on('data', c => ap.push(c)).on('error', rej).on('end', res).resume(); });
          merge(days, ap.done());
        }
        for (const e of entries) {
          const n = e.name.split('/').pop();
          if (/\.csv$/i.test(n) && !/workouts|journal|sleeps?\.csv$/i.test(n)) merge(days, fromCSV(await e.async('string')));
          else if (/\.csv$/i.test(n) && /sleeps?\.csv$/i.test(n)) { const s = fromCSV(await e.async('string')); for (const [d, o] of Object.entries(s)) if (o.sleep) (days[d] ||= {}).sleep ??= o.sleep; }
          else if (/^(steps|resting_heart_rate|sleep|daily_heart_rate_variability|heart_rate_variability|weight)-.*\.json$/i.test(n)) { try { merge(days, fromFitbitJSON(n, JSON.parse(await e.async('string')))); } catch (er) {} }
        }
      } else if (low.endsWith('.xml')) {
        const ap = appleParser(); onProgress?.('Reading Apple Health data…');
        await streamText(f, c => ap.push(c), p => onProgress?.(`Reading Apple Health data… ${p}%`));
        merge(days, ap.done());
      } else if (low.endsWith('.json')) {
        try { merge(days, fromFitbitJSON(f.name, JSON.parse(await f.text()))); } catch (er) {}
      } else {
        merge(days, fromCSV(await f.text()));
      }
    }
    const cut = cutoff();
    days = Object.fromEntries(Object.entries(days).filter(([d, o]) => d >= cut && Object.keys(o).length));
    return { days, source: guessSource(names), count: Object.keys(days).length };
  }

  /* ---------- readiness and suggestions ---------- */
  const med = a => { const s = a.filter(x => isFinite(x)).sort((x, y) => x - y); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  function series(days, k, n, end = new Date()) { const out = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i); const o = days[dk(d)]; out.push({ d: dk(d), v: o?.[k] }); } return out; }

  // Returns today's readiness, baselines and plain-language suggestions with optional actions.
  function analyse(days, ctx) {
    const today = dk(new Date()), keys = Object.keys(days).sort();
    if (!keys.length) return null;
    const latestKey = days[today] ? today : keys[keys.length - 1];
    const ageDays = Math.round((new Date(today) - new Date(latestKey)) / 864e5);
    const L = days[latestKey] || {};
    const prior = keys.filter(k => k < latestKey).slice(-30).map(k => days[k]);
    const base = { hrv: med(prior.map(o => o.hrv)), rhr: med(prior.map(o => o.rhr)), sleep: med(prior.map(o => o.sleep)), steps: med(prior.map(o => o.steps)), active: med(prior.map(o => o.active)) };
    const parts = [];
    if (isFinite(L.hrv) && isFinite(base.hrv)) parts.push(['HRV', clamp(55 + (L.hrv / base.hrv - 1) * 220), 0.3]);
    if (isFinite(L.rhr) && isFinite(base.rhr)) parts.push(['Resting HR', clamp(70 - (L.rhr - base.rhr) * 9), 0.25]);
    if (isFinite(L.sleep)) parts.push(['Sleep', clamp(L.sleep >= 7.5 ? 95 : L.sleep >= 7 ? 82 : L.sleep >= 6 ? 60 : L.sleep >= 5 ? 35 : 15), 0.3]);
    if (isFinite(L.energy)) parts.push(['How you feel', clamp((L.energy - 1) * 25), 0.2]);
    if (isFinite(L.sore)) parts.push(['Soreness', clamp(100 - (L.sore - 1) * 25), 0.15]);
    let score = parts.length ? parts.reduce((a, p) => a + p[1] * p[2], 0) / parts.reduce((a, p) => a + p[2], 0) : NaN;
    if (isFinite(L.rec)) score = isFinite(score) ? (score + L.rec) / 2 : L.rec;
    score = isFinite(score) ? Math.round(score) : null;
    const zone = score == null ? null : score >= 67 ? 'green' : score >= 40 ? 'yellow' : 'red';

    const tips = [];
    const last = n => keys.slice(-n).map(k => days[k]);
    const sleep7 = med(last(7).map(o => o.sleep)), steps7 = med(last(7).map(o => o.steps));
    const rhrHigh = isFinite(base.rhr) && last(2).length === 2 && last(2).every(o => o.rhr >= base.rhr + 5);
    const hrvLow = isFinite(base.hrv) && last(3).length === 3 && last(3).every(o => o.hrv && o.hrv < base.hrv * 0.88);
    const plan = ctx.dayKind;
    if (ageDays > 1) tips.push({ t: 'Your latest data is ' + ageDays + ' days old', d: 'Import a fresh export or add today’s check-in so suggestions match how you are today.', a: null, lvl: 'info' });
    if (zone === 'red' && plan !== 'rest') tips.push({ t: 'Recover today', d: `Readiness is ${score}. Your body hasn’t bounced back yet, so a hard session now adds fatigue without much gain. Do the 12-minute mobility reset and a walk instead.`, a: ['recovery', 'Switch to recovery'], lvl: 'bad' });
    else if (zone === 'yellow' && plan === 'strength') tips.push({ t: 'Train, but keep it moderate', d: `Readiness is ${score}. Do today’s session with one set fewer and stop each set with 2 to 3 reps in reserve.`, a: ['lighter', 'Make today lighter'], lvl: 'mid' });
    else if (zone === 'green' && (plan === 'strength' || plan === 'cardio')) tips.push({ t: 'Green light: push today', d: `Readiness is ${score}. A good day to add a set or try a little more weight on your first exercise.`, a: ['harder', 'Add one set per exercise'], lvl: 'good' });
    if (rhrHigh) tips.push({ t: 'Resting heart rate is up', d: `It has been 5+ bpm above your normal (${Math.round(base.rhr)} bpm) for two days. That often means stress, poor sleep, dehydration or the start of an illness. Keep training easy and drink more water.`, a: plan === 'rest' ? null : ['lighter', 'Make today lighter'], lvl: 'bad' });
    if (hrvLow) tips.push({ t: 'HRV has dipped for 3 days', d: `Below your usual ${Math.round(base.hrv)} ms. Consider a lighter week (fewer sets) and prioritise sleep.`, a: null, lvl: 'mid' });
    if (isFinite(L.sleep) && L.sleep < 6) tips.push({ t: `Only ${L.sleep} h sleep last night`, d: 'Skip max-effort lifts and HIIT today. Have caffeine before 2 PM at the latest, and aim for bed 45 minutes earlier tonight.', a: null, lvl: 'mid' });
    else if (isFinite(sleep7) && sleep7 < 7) tips.push({ t: `Averaging ${sleep7} h sleep`, d: 'Muscle growth and fat loss both stall on short sleep. Try a fixed bedtime, a dark cool room and no screens for 30 minutes before bed.', a: ['flow:bedtime', 'Bedtime yoga'], lvl: 'mid' });
    if (isFinite(steps7)) {
      const goal = ctx.goal === 'fat' ? 10000 : 8000;
      if (steps7 < goal - 1500) tips.push({ t: `Steps: ${Math.round(steps7).toLocaleString()} a day`, d: `Aim for ${goal.toLocaleString()}. Add a 10-minute walk after two meals; it helps ${ctx.goal === 'fat' ? 'fat loss' : 'recovery and blood sugar'} more than you’d think.`, a: null, lvl: 'info' });
      else tips.push({ t: `Great movement: ${Math.round(steps7).toLocaleString()} steps a day`, d: 'You’re hitting your daily movement target. Keep it up.', a: null, lvl: 'good' });
    }
    // calories: eat back about half of activity above your normal
    let kcalAdj = 0;
    if (isFinite(L.active) && isFinite(base.active) && latestKey === today) {
      const extra = L.active - base.active; if (Math.abs(extra) > 150) kcalAdj = Math.round(extra * 0.5 / 10) * 10;
      if (kcalAdj > 0) tips.push({ t: `+${kcalAdj} kcal today`, d: `Your watch shows ${Math.round(L.active)} active kcal, more than your usual ${Math.round(base.active)}. Your food target is raised by half of the difference${ctx.goal === 'fat' ? ', which still keeps you in a deficit' : ''}.`, a: null, lvl: 'info' });
    }
    if (isFinite(L.weight) && ctx.wkg && Math.abs(L.weight - ctx.wkg) >= 0.2) tips.push({ t: `New weight from your scale: ${L.weight} kg`, d: 'Log it so your calories and BMI stay accurate.', a: ['weight:' + L.weight, 'Log weight'], lvl: 'info' });
    return { score, zone, parts, latestKey, ageDays, L, base, tips, kcalAdj };
  }

  return { importFiles, analyse, series, dk, merge };
})();
