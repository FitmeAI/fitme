window.FITME_LOGO = window.FITME_LOGO || '<svg aria-hidden="true" viewBox="0 0 512 512"><defs><linearGradient id="fmg" gradientUnits="userSpaceOnUse" x1="80" y1="60" x2="440" y2="450"><stop offset="0" stop-color="#e9ff6a"/><stop offset=".55" stop-color="#b8ff2e"/><stop offset="1" stop-color="#2ee6a6"/></linearGradient><clipPath id="fmgc"><rect width="512" height="512" rx="116"/></clipPath></defs><g clip-path="url(#fmgc)"><rect width="512" height="512" fill="url(#fmg)"/><path d="M0 0H330C250 60 160 160 0 300Z" fill="#fff" opacity=".16"/></g><g fill="#0a0a0a" transform="translate(-6 6)"><rect x="150" y="110" width="74" height="300" rx="24"/><rect x="150" y="128" width="230" height="56" rx="18"/><rect x="294" y="209" width="46" height="120" rx="16"/><rect x="348" y="227" width="30" height="84" rx="13"/><rect x="150" y="242" width="150" height="54" rx="18"/></g></svg>';
/* FitMe app logic */
{
const D = window.FX;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const r1 = x => Math.round(x * 10) / 10;
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

/* ---------- state & persistence ---------- */
const KEY = 'fitme.v1';
let S = { profile: null, logs: { workouts: [], weights: [], food: {}, }, mode: {}, swaps: {}, chat: [], wear: { days: {}, sources: [] }, updated: 0 };
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch (e) {}
const fixS = () => { S.wear ||= { days: {}, sources: [] }; S.wear.days ||= {}; S.wear.sources ||= []; }; fixS();
let dbRef = null, saveT = 0;
function save() {
  S.updated = Date.now();
  // keep logs bounded
  const fk = Object.keys(S.logs.food).sort(); while (fk.length > 90) delete S.logs.food[fk.shift()];
  if (S.logs.workouts.length > 400) S.logs.workouts = S.logs.workouts.slice(-400);
  if (S.logs.weights.length > 400) S.logs.weights = S.logs.weights.slice(-400);
  if (S.chat.length > 40) S.chat = S.chat.slice(-40);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveT);
  saveT = setTimeout(() => { if (dbRef) dbRef.set(JSON.parse(JSON.stringify(S))).catch(() => {}); }, 800);
}
(async () => {
  try {
    if (!window.claude?.use) return;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const ref = db.collection('data/users/' + id).doc('state');
    const snap = await ref.get();
    if (snap.exists) {
      const d = snap.data();
      if (d && (d.updated || 0) > (S.updated || 0)) { S = Object.assign(S, JSON.parse(JSON.stringify(d))); fixS(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} render(); }
    }
    dbRef = ref;
    if (S.profile && (!snap.exists || (snap.data()?.updated || 0) < S.updated)) ref.set(JSON.parse(JSON.stringify(S))).catch(() => {});
  } catch (e) {}
})();

/* ---------- voice ---------- */
let tts = null, voiceOn = false;
(async () => { try { if (window.claude?.use) tts = await claude.use('tts'); } catch (e) {} })();
const FEM = /samantha|karen|moira|tessa|serena|victoria|fiona|allison|ava|susan|zira|aria|jenny|libby|sonia|natasha|catherine|kate|martha|nicky|female|woman|salli|joanna|kendra|kimberly|amy|emma|olivia|neerja|veena|heera|hazel/i;
const MAL = /daniel|alex|fred|aaron|arthur|oliver|tom\b|evan|nathan|rishi|david|mark|guy|ryan|thomas|james|male|man\b|matthew|joey|justin|brian|george|lee|gordon|ravi|prabhat/i;
const GOOD = /premium|enhanced|natural|neural|online|google/i;
/* named coach voices: each picks the best matching voice on the device and adds its own pitch and pace */
const VOICES = [
  { id: 'nova', n: 'Nova', g: 'f', d: 'Warm and friendly', lang: /en-US/i, pitch: 1.05, rate: 1.0, c: ['#ff9ad5', '#8b5cf6'], line: 'Hi, I’m Nova. Let’s build a stronger you, one rep at a time.' },
  { id: 'aria', n: 'Aria', g: 'f', d: 'Bright and upbeat', lang: /en-US/i, pitch: 1.2, rate: 1.08, c: ['#ffd24a', '#ff8a1f'], line: 'Hey, I’m Aria! Big energy today. Let’s go!' },
  { id: 'luna', n: 'Luna', g: 'f', d: 'Calm and soothing', lang: /en-(GB|IE|ZA)/i, pitch: 0.98, rate: 0.88, c: ['#9fd8ff', '#5a7dfa'], line: 'I’m Luna. Breathe in slowly… and let it go.' },
  { id: 'maya', n: 'Zeba', g: 'f', d: 'British, crisp', lang: /en-GB/i, pitch: 1.06, rate: 1.0, c: ['#d4ff3a', '#21c08b'], line: 'I’m Zeba. Chest up, core tight. Lovely form.' },
  { id: 'zara', n: 'Zahra', g: 'f', d: 'Indian English', lang: /en-IN/i, pitch: 1.05, rate: 1.0, c: ['#ffb36b', '#ff5a7a'], line: 'Hi, I’m Zahra. Ready to sweat? Let’s begin.' },
  { id: 'atlas', n: 'Atlas', g: 'm', d: 'Deep and steady', lang: /en-US/i, pitch: 0.78, rate: 0.95, c: ['#5ac8fa', '#1e3a8a'], line: 'I’m Atlas. Strong and steady. Own every rep.' },
  { id: 'leo', n: 'Leo', g: 'm', d: 'Energetic hype coach', lang: /en-(US|CA)/i, pitch: 1.02, rate: 1.14, c: ['#ff8a1f', '#e11d48'], line: 'Leo here! Push it! Three more, you’ve got this!' },
  { id: 'orion', n: 'Orion', g: 'm', d: 'Calm and focused', lang: /en-(GB|IE)/i, pitch: 0.9, rate: 0.92, c: ['#8b5cf6', '#312e81'], line: 'I’m Orion. Slow down, control the weight, focus.' },
  { id: 'kai', n: 'Kai', g: 'm', d: 'Australian, relaxed', lang: /en-(AU|NZ)/i, pitch: 0.96, rate: 1.0, c: ['#34d399', '#0e7490'], line: 'G’day, I’m Kai. Nice and easy, let’s warm up.' },
  { id: 'arjun', n: 'Zaim', g: 'm', d: 'Indian English', lang: /en-IN/i, pitch: 0.92, rate: 1.0, c: ['#fbbf24', '#b45309'], line: 'Namaste, I’m Zaim. Let’s make today count.' },
];
const curVoice = () => { const v = S.voice === 'male' ? 'atlas' : S.voice === 'female' || !S.voice ? 'nova' : S.voice; return VOICES.find(x => x.id === v) || VOICES[0]; };
function coachVoice(pv) {
  try {
    const P = pv || curVoice(), all = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); if (!all.length) return null;
    const male = P.g === 'm', want = male ? MAL : FEM, avoid = male ? FEM : MAL;
    const fits = all.filter(v => want.test(v.name) && !(male ? /female/i : /\bmale/i).test(v.name) && !(avoid.test(v.name) && !want.test(v.name)));
    const pool = fits.length ? fits : all;
    const score = v => (P.lang.test(v.lang) ? 4 : /en-(US|GB)/i.test(v.lang) ? 1 : 0) + (GOOD.test(v.name) ? 2 : 0);
    const ranked = pool.slice().sort((a, b) => score(b) - score(a)), top = ranked.filter(v => score(v) === score(ranked[0]));
    const same = VOICES.filter(x => x.g === P.g && x.lang.source === P.lang.source), k = same.indexOf(P);
    return top[Math.max(0, k) % top.length] || ranked[0];
  } catch (e) { return null; }
}
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) {}
let VOICE_TRY = null;
function say(t, force) {
  if (!voiceOn && !force) return;
  try {
    const P = VOICE_TRY || curVoice(), u = new SpeechSynthesisUtterance(t), v = coachVoice(P);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = P.rate; u.pitch = P.pitch; u.volume = 1;
    u.onstart = () => document.querySelectorAll('.vcard').forEach(c => c.classList.toggle('talk', c.dataset.voice === P.id)); u.onend = () => document.querySelectorAll('.vcard.talk').forEach(c => c.classList.remove('talk'));
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { if (tts) tts.speak(t).catch(() => {}); }
}
/* 1:1 with a personal coach, dietitian or sports doctor on WhatsApp */
const WA_COACH = '971529620546';
const EXPERTS = {
  coach: { n: 'Personal coach', d: 'Goals, technique and your training plan', c: '#25d366', ic: 'M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12' },
  diet: { n: 'Dietitian', d: 'Meal plan, weight goals, diabetes or allergies', c: '#ff8a1f', ic: 'M12 21c-4-2-7-6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4-3 8-7 10zM12 8c0-2 1-4 3-5' },
  doc: { n: 'Sports doctor', d: 'Injuries, pain, heart or blood pressure, medical clearance', c: '#5ac8fa', ic: 'M12 5v14M5 12h14' },
};
function waLink(kind = 'coach') {
  const p = S.profile || ob || {}, who = p.name || 'a new member';
  const info = [p.age && `Age ${p.age}`, p.sex && (p.sex === 'f' ? 'female' : 'male'), p.hcm && `${p.hcm} cm`, p.wkg && `${p.wkg} kg`].filter(Boolean).join(', ');
  const goal = p.goal && GOALS[p.goal] ? ` My goal: ${GOALS[p.goal].n}.` : '', cond = (p.cond || []).filter(c => c !== 'none').map(c => COND[c]).join(', ');
  const msg = kind === 'diet' ? `Hi FitMe AI! I'm ${who} and I'd like to book a consultation with a dietitian.${goal}${info ? ' ' + info + '.' : ''}${p.diet && DIETS[p.diet] ? ' Diet: ' + DIETS[p.diet] + '.' : ''}${p.allergies?.length ? ' Allergies: ' + p.allergies.map(a => ALLERG[a]).join(', ') + '.' : ''}${cond ? ' Health: ' + cond + '.' : ''}`
    : kind === 'doc' ? `Hi FitMe AI! I'm ${who} and I'd like to book a consultation with a sports and fitness doctor.${info ? ' ' + info + '.' : ''}${cond ? ' Health: ' + cond + '.' : ''}${p.parq === 'yes' ? ' I answered yes to the health check (chest pain, dizziness or similar).' : ''}${goal}`
    : `Hi FitMe AI coach! I'm ${who} and I'd like to book a personal coaching appointment before I start.${goal}` + (p.lvl && LEVELS[p.lvl] ? ` Level: ${LEVELS[p.lvl].n}.` : '');
  return `https://wa.me/${WA_COACH}?text=${encodeURIComponent(msg)}`;
}
const expertBtn = k => { const e = EXPERTS[k]; return `<a class="xrow" data-wa="${k}" href="${waLink(k)}" target="_blank" rel="noopener"><span class="xic" style="background:${e.c}22;color:${e.c}">${icon(e.ic)}</span><span class="grow"><b>${e.n}</b>${e.free ? ' <span class="tag" style="background:#25d366;color:#04210f">FREE</span>' : ''}<br><span class="small muted">${e.d}</span></span><span class="xgo">${WA_ICON}</span></a>`; };
const expertsCard = (title, sub, keys = ['coach', 'diet', 'doc']) => `<div class="card stack experts"><div><h3>${title || 'Talk to an expert'}</h3><p class="small muted">${sub || 'Book a consultation on WhatsApp. Your details are filled in for you.'}</p></div><div class="xlist">${keys.map(expertBtn).join('')}</div></div>`;
const WA_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>';
const waCard = (sub) => `<div class="card wa stack"><div class="row" style="flex-wrap:nowrap;gap:12px"><span class="wa-ic">${WA_ICON}</span><div class="grow"><h3>1:1 with a personal coach</h3><p class="small muted">${sub || 'Before you start, talk to a real coach about your goals, injuries and plan. Book on WhatsApp in one tap.'}</p></div></div><a class="btn block wa-btn" data-wa="coach" href="${waLink()}" target="_blank" rel="noopener">${WA_ICON} Book appointment on WhatsApp</a></div>`;

/* ---------- stick figures ---------- */
const P = {
  guard:{h:[48,16],n:[49,26],p:[52,54],a:[[42,36],[44,22]],b:[[58,34],[57,21]],l:[[44,73],[36,92]],r:[[58,73],[66,92]]},
  jab:{h:[50,16],n:[51,26],p:[52,54],a:[[44,36],[45,22]],b:[[66,24],[84,22]],l:[[44,73],[36,92]],r:[[58,73],[66,92]]},
  cross:{h:[54,17],n:[54,27],p:[52,54],a:[[66,25],[86,23]],b:[[60,34],[60,21]],l:[[44,73],[36,92]],r:[[58,73],[64,92]]},
  hook:{h:[50,16],n:[51,26],p:[52,54],a:[[43,36],[45,22]],b:[[68,26],[64,15]],l:[[44,73],[36,92]],r:[[58,73],[66,92]]},
  upper:{h:[50,17],n:[51,27],p:[53,55],a:[[44,36],[45,23]],b:[[60,42],[62,27]],l:[[44,74],[36,92]],r:[[59,74],[66,92]]},
  duck:{h:[55,32],n:[54,40],p:[52,62],a:[[50,46],[52,34]],b:[[62,46],[62,34]],l:[[42,76],[36,92]],r:[[62,76],[68,92]]},
  stand:{h:[50,14],n:[50,24],p:[50,54],a:[[40,38],[36,52]],b:[[60,38],[64,52]],l:[[46,73],[44,92]],r:[[54,73],[56,92]]},
  mountain:{h:[50,14],n:[50,24],p:[50,54],a:[[46,39],[45,54]],b:[[54,39],[55,54]],l:[[48,73],[48,92]],r:[[52,73],[52,92]]},
  squat:{h:[44,30],n:[46,38],p:[60,62],a:[[34,44],[22,44]],b:[[34,47],[22,47]],l:[[38,64],[42,92]],r:[[40,67],[46,92]]},
  chair:{h:[40,18],n:[42,27],p:[58,56],a:[[36,16],[32,4]],b:[[38,16],[35,4]],l:[[40,67],[46,92]],r:[[42,69],[49,92]]},
  hinge:{h:[26,38],n:[33,42],p:[62,48],a:[[34,58],[35,72]],b:[[36,58],[37,72]],l:[[60,70],[60,92]],r:[[64,70],[64,92]],bar:[[24,72],[48,72]]},
  row:{h:[26,38],n:[33,42],p:[62,48],a:[[46,54],[38,62]],b:[[48,55],[40,63]],l:[[60,70],[60,92]],r:[[64,70],[64,92]]},
  push:{h:[14,52],n:[22,56],p:[56,68],a:[[22,73],[22,90]],b:[[24,73],[24,90]],l:[[72,78],[90,88]],r:[[72,78],[90,88]]},
  plank:{h:[14,62],n:[22,67],p:[56,72],a:[[22,82],[34,90]],b:[[24,82],[36,90]],l:[[72,80],[90,88]],r:[[72,80],[90,88]]},
  press:{h:[50,16],n:[50,26],p:[50,56],a:[[38,20],[38,6]],b:[[62,20],[62,6]],l:[[46,74],[44,92]],r:[[54,74],[56,92]],bar:[[28,6],[72,6]]},
  hang:{h:[50,22],n:[50,32],p:[50,62],a:[[40,18],[38,6]],b:[[60,18],[62,6]],l:[[48,78],[48,94]],r:[[52,78],[54,94]],bar:[[24,6],[76,6]]},
  lunge:{h:[50,22],n:[50,31],p:[50,58],a:[[46,44],[46,58]],b:[[54,44],[54,58]],l:[[68,62],[68,92]],r:[[38,86],[22,92]]},
  run:{h:[52,14],n:[50,24],p:[48,52],a:[[40,34],[44,46]],b:[[60,36],[64,26]],l:[[60,64],[56,82]],r:[[42,72],[30,88]]},
  curl:{h:[50,14],n:[50,24],p:[50,54],a:[[45,40],[38,28]],b:[[55,40],[62,28]],l:[[46,73],[44,92]],r:[[54,73],[56,92]]},
  star:{h:[50,14],n:[50,24],p:[50,54],a:[[38,14],[28,4]],b:[[62,14],[72,4]],l:[[40,72],[32,92]],r:[[60,72],[68,92]]},
  bridge:{h:[12,86],n:[20,84],p:[52,64],a:[[30,88],[40,90]],b:[[30,89],[40,91]],l:[[68,58],[74,90]],r:[[68,58],[74,90]]},
  tree:{h:[50,22],n:[50,32],p:[50,60],a:[[42,20],[50,8]],b:[[58,20],[50,8]],l:[[50,76],[50,94]],r:[[64,72],[52,76]]},
  warrior:{h:[50,18],n:[50,28],p:[50,56],a:[[47,14],[47,2]],b:[[53,14],[53,2]],l:[[66,62],[70,92]],r:[[36,74],[22,92]]},
  warrior2:{h:[50,18],n:[50,28],p:[50,56],a:[[34,28],[16,28]],b:[[66,28],[84,28]],l:[[66,62],[72,92]],r:[[34,74],[22,92]]},
  triangle:{h:[30,40],n:[36,42],p:[54,52],a:[[30,58],[26,74]],b:[[42,26],[46,8]],l:[[40,72],[28,92]],r:[[64,72],[74,92]]},
  downdog:{h:[30,72],n:[32,62],p:[56,30],a:[[26,76],[20,90]],b:[[27,77],[21,91]],l:[[66,60],[76,90]],r:[[66,60],[76,90]]},
  child:{h:[24,84],n:[34,79],p:[62,76],a:[[20,88],[8,90]],b:[[20,89],[8,91]],l:[[46,88],[68,90]],r:[[46,88],[68,90]]},
  cobra:{h:[22,50],n:[28,58],p:[56,84],a:[[30,74],[30,90]],b:[[31,74],[31,90]],l:[[74,88],[92,90]],r:[[74,88],[92,90]]},
  table:{h:[18,46],n:[28,50],p:[62,50],a:[[28,70],[28,90]],b:[[29,70],[29,90]],l:[[62,88],[84,90]],r:[[62,88],[84,90]]},
  pigeon:{h:[40,40],n:[42,50],p:[54,74],a:[[36,66],[34,88]],b:[[37,66],[35,88]],l:[[34,86],[52,90]],r:[[74,88],[94,90]]},
  fold:{h:[62,64],n:[54,62],p:[30,86],a:[[66,72],[80,86]],b:[[66,73],[80,87]],l:[[56,88],[88,88]],r:[[56,88],[88,88]]},
  standfold:{h:[46,82],n:[48,70],p:[54,46],a:[[44,82],[44,92]],b:[[46,82],[46,92]],l:[[54,70],[54,92]],r:[[55,70],[56,92]]},
  twist:{h:[12,86],n:[20,86],p:[50,86],a:[[22,74],[24,62]],b:[[30,90],[38,92]],l:[[68,86],[88,88]],r:[[60,72],[72,80]]},
  happy:{h:[14,86],n:[22,86],p:[48,86],a:[[40,72],[50,56]],b:[[41,73],[51,57]],l:[[42,64],[52,52]],r:[[43,65],[53,53]]},
  legsup:{h:[14,88],n:[24,88],p:[56,88],a:[[38,90],[46,90]],b:[[38,91],[46,91]],l:[[58,62],[60,36]],r:[[59,62],[61,36]],bar:[[64,30],[64,92]]},
  butterfly:{h:[50,30],n:[50,40],p:[50,72],a:[[42,58],[48,80]],b:[[58,58],[52,80]],l:[[28,80],[48,86]],r:[[72,80],[52,86]]},
  boat:{h:[30,30],n:[34,38],p:[48,72],a:[[50,48],[66,48]],b:[[50,49],[66,49]],l:[[62,54],[78,40]],r:[[62,54],[78,40]]},
  camel:{h:[68,34],n:[60,38],p:[48,62],a:[[66,62],[70,86]],b:[[66,63],[70,87]],l:[[46,88],[70,90]],r:[[46,88],[70,90]]},
  corpse:{h:[12,86],n:[20,86],p:[52,86],a:[[36,90],[44,90]],b:[[36,91],[44,91]],l:[[70,86],[90,86]],r:[[70,87],[90,87]]},
  lowlunge:{h:[50,18],n:[50,28],p:[50,62],a:[[48,14],[48,2]],b:[[52,14],[52,2]],l:[[68,62],[70,90]],r:[[36,86],[18,90]]},
  breathe:{h:[50,30],n:[50,40],p:[50,72],a:[[40,58],[34,76]],b:[[60,58],[66,76]],l:[[30,82],[60,88]],r:[[70,82],[40,88]]},
};
const figFor = {
  squat:'squat',quad:'squat',hinge:'hinge',lunge:'lunge',hpush:'push',hpush2:'push',vpush:'press',delt:'press',hpull:'row',rear:'row',vpull:'hang',
  bi:'curl',tri:'push',core:'plank',calf:'stand',cardio:'run',
  bridge:'bridge',hipthrust:'bridge',wallsit:'chair',jacks:'star',stepjacks:'star',ohext:'press',pushdown:'curl',sideplank:'plank',deadbug:'happy',birddog:'table',bicycle:'happy',pallof:'stand',
  mountain:'mountain',catcow:'table',thread:'table',downdog:'downdog',cobra:'cobra',sphinx:'cobra',warrior1:'warrior',warrior2:'warrior2',triangle:'triangle',tree:'tree',chair:'chair',
  lowlunge:'lowlunge',pigeon:'pigeon',fold:'fold',standfold:'standfold',bridgey:'bridge',twist:'twist',happybaby:'happy',legsup:'legsup',butterfly:'butterfly',boat:'boat',plankY:'push',garland:'squat',camel:'camel',corpse:'corpse',child:'child',
  climbers:'push',jumpsquat:'squat',burpee:'push',shadowbox:'run',
  chest:'push',back:'row',delts:'press',traps:'stand',biceps:'curl',triceps:'press',forearms:'curl',quads:'squat',hams:'hinge',glutes:'bridge',calves:'stand',abs:'plank',
  wpullup:'hang',sacpull:'hang',straightarm:'hang',deadhang:'hang',legext:'chair',seatedcurl:'chair',abductor:'chair',seatedcalf:'chair',lyingcurl:'plank',nordic:'table',kickback:'table',cablecrunch:'table',
  cablelat:'star',leanlat:'star',revpec:'star',abwheel:'push',dragon:'boat',declinesit:'boat',sldl:'hinge',ghr:'hinge',pushpress:'press',arnold:'press',farmer:'stand',
};
const NO3D = true; // 3D coach switched off: the original animated figures are used everywhere
if (NO3D) document.documentElement.classList.add('no3d');
function fig(k, cls = '') {
  if (!NO3D && !/\bfig\b/.test(cls)) return `<img class="fig3d ${cls}" data-snap="${P[k] ? k : 'stand'}" alt="">`;
  const q = P[k] || P.stand;
  const L = (a, b) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  let s = `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true" data-k="${P[k] ? k : 'stand'}"><g stroke="currentColor" stroke-width="5.5" stroke-linecap="round" fill="none">`;
  s += `<line x1="4" y1="96" x2="96" y2="96" stroke-width="2" opacity=".25"/>`;
  for (const e of q.eq || []) {
    const [t, x, y, x2, y2] = e;
    if (t === 'ln') s += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="3" opacity=".45"/>`;
    else if (t === 'cb') s += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="1.6" stroke-dasharray="3 3" opacity=".6"/>`;
    else if (t === 'bb') s += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="3" opacity=".7"/><line x1="${x + 2}" y1="${y - 6}" x2="${x + 2}" y2="${y + 6}" stroke-width="4" opacity=".7"/><line x1="${x2 - 2}" y1="${y2 - 6}" x2="${x2 - 2}" y2="${y2 + 6}" stroke-width="4" opacity=".7"/>`;
    else if (t === 'pl') s += `<circle cx="${x}" cy="${y}" r="${x2 || 6}" stroke-width="3" opacity=".7"/>`;
    else if (t === 'wh') s += `<circle cx="${x}" cy="${y}" r="${x2 || 5}" stroke-width="3" opacity=".6"/>`;
    else if (t === 'db') s += `<line x1="${x - 5}" y1="${y}" x2="${x + 5}" y2="${y}" stroke-width="2.5" opacity=".8"/><rect x="${x - 7}" y="${y - 3.5}" width="3" height="7" rx="1" fill="currentColor" stroke="none" opacity=".8"/><rect x="${x + 4}" y="${y - 3.5}" width="3" height="7" rx="1" fill="currentColor" stroke="none" opacity=".8"/>`;
    else if (t === 'dbv') s += `<line x1="${x}" y1="${y - 5}" x2="${x}" y2="${y + 5}" stroke-width="2.5" opacity=".8"/><rect x="${x - 3.5}" y="${y - 7}" width="7" height="3" rx="1" fill="currentColor" stroke="none" opacity=".8"/><rect x="${x - 3.5}" y="${y + 4}" width="7" height="3" rx="1" fill="currentColor" stroke="none" opacity=".8"/>`;
    else if (t === 'kb') s += `<circle cx="${x}" cy="${y + 3}" r="5" fill="currentColor" stroke="none" opacity=".8"/><path d="M${x - 3} ${y - 1}a3 3 0 0 1 6 0" stroke-width="2" opacity=".8"/>`;
  }
  if (q.bar) s += `<line x1="${q.bar[0][0]}" y1="${q.bar[0][1]}" x2="${q.bar[1][0]}" y2="${q.bar[1][1]}" stroke-width="3.5" opacity=".6"/>`;
  s += L(q.n, q.p) + L(q.n, q.a[0]) + L(q.a[0], q.a[1]) + L(q.n, q.b[0]) + L(q.b[0], q.b[1]) + L(q.p, q.l[0]) + L(q.l[0], q.l[1]) + L(q.p, q.r[0]) + L(q.r[0], q.r[1]);
  s += `</g><circle cx="${q.h[0]}" cy="${q.h[1]}" r="7" fill="currentColor"/></svg>`;
  return s;
}
if (window.FIGS) Object.assign(P, window.FIGS);
P.neck = P.mountain; P.armcircle = P.stand; P.hipcircle = P.stand; window.__P = P;
const figKey = (id, p) => P['x_' + id] ? 'x_' + id : figFor[id] || figFor[p] || 'stand';
const MOVEX = [[/neck/, 'neck'], [/arm circle/, 'armcircle'], [/hip circle/, 'hipcircle'], [/calf raise/, 'x_calfraise'], [/jumping jack/, 'x_jacks'], [/step jack/, 'x_stepjacks'], [/burpee/, 'x_burpee'], [/mountain climb/, 'x_climbers'], [/high knee|knee drive/, 'x_highknees'], [/march/, 'x_marching'], [/jump squat/, 'x_jumpsquat'], [/bodyweight squat/, 'x_bwsquat'], [/reverse lunge/, 'x_revlunge'], [/glute bridge/, 'x_bridge'], [/wall sit/, 'x_wallsit'], [/calf raise/, 'x_calfraise'], [/side plank/, 'x_sideplank'], [/plank shoulder|plank/, 'x_plank'], [/dead bug/, 'x_deadbug'], [/bird dog/, 'x_birddog'], [/russian twist|bicycle/, 'x_bicycle'], [/hollow/, 'x_dragon'], [/skater/, 'x_skaters'], [/jump rope|skip/, 'x_jacks'], [/push-up|push up/, 'x_pushup'], [/sprawl/, 'x_burpee']];
const moveFig = name => { const n = name.toLowerCase(); const mx = MOVEX.find(([re]) => re.test(n)); if (mx) return mx[1];
  return /duck|weave|slip|roll|defence/.test(n) ? 'duck' : /hook/.test(n) ? 'hook' : /upper/.test(n) ? 'upper' : /stance|footwork/.test(n) ? 'guard' : /jab|cross|punch|round|box|combo|counter|angle|inside|1-2/.test(n) ? 'jab' : /sprawl|burpee/.test(n) ? 'plank' : /plank|climb|push/.test(n) ? 'plank' : /squat|wall/.test(n) ? 'squat' : /lunge/.test(n) ? 'lunge' : /bridge/.test(n) ? 'bridge' : /jack/.test(n) ? 'star' :
    /cat|bird|thread/.test(n) ? 'table' : /child/.test(n) ? 'child' : /bug/.test(n) ? 'happy' : /circle|neck/.test(n) ? 'mountain' : /stretch|hamstring/.test(n) ? 'lowlunge' :
    /breath/.test(n) ? 'breathe' : /calf/.test(n) ? 'stand' : 'run'; };

/* ---------- metrics ---------- */
const GOALS = {
  fat:{n:'Lose fat',d:'Burn fat, keep muscle'},
  muscle:{n:'Build muscle',d:'Bodybuilding and size'},
  strength:{n:'Get stronger',d:'Lift heavier on big lifts'},
  fit:{n:'General fitness',d:'Feel fit and energetic'},
  flex:{n:'Yoga and flexibility',d:'Mobility, calm, posture'},
  endure:{n:'Stamina',d:'Cardio and endurance'},
};
const LEVELS = [null,{n:'Beginner',d:'New or less than 6 months'},{n:'Intermediate',d:'6 months to 2 years'},{n:'Advanced',d:'More than 2 years'}];
const WHERE = {g:{n:'Gym',d:'Full equipment'},d:{n:'Home with dumbbells',d:'Dumbbells, bench or bands'},b:{n:'Home, no equipment',d:'Bodyweight only'}};
const ACT = [['Mostly sitting','Desk job, little walking',1.2],['Lightly active','Some walking daily',1.375],['Active','On your feet most of the day',1.55],['Very active','Physical job',1.725]];
const COND = {none:'None',knee:'Knee pain',back:'Lower-back pain',shoulder:'Shoulder injury',bp:'High blood pressure',heart:'Heart condition',diabetes:'Diabetes',asthma:'Asthma',preg:'Pregnant or postpartum',surgery:'Recent surgery or injury'};
const DIETS = {any:'No restriction',halal:'Halal',pesc:'Pescatarian',egg:'Eggetarian',veg:'Vegetarian',vegan:'Vegan'};
const ALLERG = {nuts:'Nuts',dairy:'Dairy',gluten:'Gluten',egg:'Eggs',soy:'Soy',fish:'Fish and seafood'};
const CUIS = {in:'Indian',me:'Middle Eastern',med:'Mediterranean',we:'Western',as:'Asian'};

function bmiCat(b) { return b < 18.5 ? ['Underweight', 'var(--sky)'] : b < 25 ? ['Healthy', 'var(--lime)'] : b < 30 ? ['Overweight', '#ffc35a'] : ['Obese', 'var(--coral)']; }
function metrics(p) {
  const m = p.hcm / 100, bmi = p.wkg / (m * m);
  const bmr = 10 * p.wkg + 6.25 * p.hcm - 5 * p.age + (p.sex === 'f' ? -161 : 5);
  const train = p.days * p.mins * 6 / 7;
  const tdee = bmr * ACT[p.act][2] + train;
  const adj = { fat: -0.2, muscle: p.lvl === 1 ? 0.12 : 0.08, strength: 0.05, fit: 0, flex: 0, endure: 0.05 }[p.goal];
  let kcal = tdee * (1 + adj);
  const notes = [];
  if (p.goal === 'fat' && bmi < 18.5) { kcal = tdee; notes.push('Your BMI is already under 18.5, so we set calories to maintenance instead of a deficit. Focus on strength and performance.'); }
  const floor = p.sex === 'f' ? 1300 : 1500;
  if (kcal < floor) kcal = floor;
  if (p.cond.includes('preg')) { kcal = Math.max(kcal, tdee); }
  kcal = Math.round(kcal / 10) * 10;
  const refW = bmi >= 30 ? 25 * m * m : p.wkg; // protein on a healthier reference weight if BMI is high
  const pk = { fat: 2.0, muscle: 1.8, strength: 1.8, fit: 1.4, flex: 1.2, endure: 1.5 }[p.goal];
  const protein = Math.round(refW * pk);
  const fat = Math.round(kcal * 0.27 / 9);
  const carbs = Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const water = r1((p.wkg * 35 + (p.days * 500) / 7) / 1000);
  const healthyLo = r1(18.5 * m * m), healthyHi = r1(24.9 * m * m);
  let weeks = null;
  if (p.target && Math.abs(p.target - p.wkg) >= 0.5) {
    const rate = p.target < p.wkg ? p.wkg * 0.006 : (p.lvl === 1 ? 0.3 : 0.2);
    weeks = Math.ceil(Math.abs(p.target - p.wkg) / rate);
  }
  return { bmi: r1(bmi), cat: bmiCat(bmi), bmr: Math.round(bmr), tdee: Math.round(tdee), kcal, protein, fat, carbs, water, healthyLo, healthyHi, weeks, notes };
}
function flags(p, mt) {
  const f = [];
  if (p.parq === 'yes' || p.cond.includes('heart')) f.push(['See your doctor first','You told us about chest pain, dizziness or a heart condition. Please get medical clearance before training. Until then, FitMe AI keeps you to walking, mobility and gentle yoga, and leaves out high-intensity work.']);
  if (p.cond.includes('bp')) f.push(['High blood pressure','Keep effort moderate (you can still talk), never hold your breath while lifting, and skip long head-down yoga holds.']);
  if (p.cond.includes('diabetes')) f.push(['Diabetes','Check your blood sugar before and after workouts and keep a fast-acting snack nearby. Meals are spread evenly through the day.']);
  if (p.cond.includes('asthma')) f.push(['Asthma','Warm up for at least 8 minutes and keep your inhaler with you.']);
  if (p.cond.includes('preg')) f.push(['Pregnancy','Plan is low-impact with no lying-flat core work. Talk to your midwife or doctor before starting, and stop if anything feels wrong.']);
  if (p.cond.includes('surgery')) f.push(['Recent surgery or injury','Follow your surgeon or physio’s timeline. Exercises that load the injured area should be cleared by them first.']);
  if (mt.bmi >= 35) f.push(['Joint-friendly plan','Jumping moves are swapped for low-impact versions to protect your knees and back.']);
  if (p.age >= 60) f.push(['Age 60+','Plan adds balance work and avoids jumping. Progress slowly and prioritise good form.']);
  return f;
}

/* ---------- plan generator ---------- */
const DAYSETS = { 2:[1,4], 3:[1,3,5], 4:[1,2,4,5], 5:[1,2,3,5,6], 6:[1,2,3,4,5,6] };
const T = {
  fbA:['Full body A','Legs, chest, back',['!squat','hpush','hpull','hinge','core','delt','bi']],
  fbB:['Full body B','Hips, shoulders, back',['!hinge','vpush','vpull','lunge','core','tri','calf']],
  fbC:['Full body C','Full body',['!squat','hpush','hpull','lunge','core','rear','bi']],
  up:['Upper body','Chest, back, shoulders, arms',['!hpush','hpull','vpush','vpull','bi','tri','delt']],
  lo:['Lower body','Quads, glutes, hamstrings',['!squat','hinge','lunge','quad','calf','core']],
  up2:['Upper body B','Back, chest, arms',['!vpull','hpush','hpull','delt','rear','bi','tri']],
  lo2:['Lower body B','Glutes and hamstrings',['!hinge','squat','lunge','calf','core']],
  push:['Push','Chest, shoulders, triceps',['!hpush','vpush','hpush','hpush2','delt','tri']],
  pull:['Pull','Back, rear delts, biceps',['!vpull','hpull','hpull','rear','bi','bi']],
  legs:['Legs','Quads, glutes, hamstrings, calves',['!squat','hinge','lunge','quad','calf','core']],
  sSq:['Squat day','Heavy squat plus accessories',['!squat','!hpush','hpull','core']],
  sBp:['Bench day','Heavy press plus back',['!hpush','!vpull','hpull','tri','delt']],
  sDl:['Deadlift day','Heavy pull plus legs',['!hinge','!squat','lunge','core']],
  sOh:['Press day','Overhead press plus upper',['!vpush','!hpull','hpush','bi','rear']],
  cA:['Fat-burn circuit A','Full body circuit',['squat','hpush','hpull','lunge','core','cardio']],
  cB:['Fat-burn circuit B','Full body circuit',['hinge','vpush','hpull','squat','core','cardio']],
};
function avoidSet(p, mt) {
  const a = new Set();
  for (const c of p.cond) { if (c === 'knee' || c === 'back' || c === 'shoulder') a.add(c); if (c === 'preg') { a.add('preg'); a.add('impact'); a.add('hi'); } if (c === 'heart' || c === 'bp') a.add('hi'); }
  if (p.parq === 'yes') { a.add('hi'); a.add('impact'); }
  if (mt.bmi >= 35 || p.age >= 60) a.add('impact');
  if (p.lvl === 1) a.add('hi');
  return a;
}
function weekTemplate(p) {
  const g = p.goal, n = p.days;
  const medical = p.parq === 'yes' || p.cond.includes('heart');
  if (medical) return Array.from({ length: n }, (_, i) => i % 2 ? { kind: 'yoga', flow: ['lowback','desk','morning'][i % 3] } : { kind: 'class', cls: 'mobility', walk: true });
  const C = k => ({ kind: 'strength', t: k }), Y = f => ({ kind: 'yoga', flow: f }), K = c => ({ kind: 'class', cls: c }), CD = () => ({ kind: 'cardio' });
  const map = {
    muscle: { 2:[C('fbA'),C('fbB')], 3:[C('fbA'),C('fbB'),C('fbC')], 4:[C('up'),C('lo'),C('up2'),C('lo2')], 5:[C('push'),C('pull'),C('legs'),C('up'),C('lo')], 6:[C('push'),C('pull'),C('legs'),C('push'),C('pull'),C('legs')] },
    strength: { 2:[C('sSq'),C('sDl')], 3:[C('sSq'),C('sBp'),C('sDl')], 4:[C('sSq'),C('sBp'),C('sDl'),C('sOh')], 5:[C('sSq'),C('sBp'),C('sDl'),C('sOh'),C('fbC')], 6:[C('sSq'),C('sBp'),C('sDl'),C('sOh'),C('fbC'),Y('hips')] },
    fat: { 2:[C('cA'),C('cB')], 3:[C('cA'),CD(),C('cB')], 4:[C('cA'),CD(),C('cB'),K('core15')], 5:[C('up'),C('lo'),CD(),C('cA'),CD()], 6:[C('up'),C('lo'),CD(),C('up2'),C('lo2'),CD()] },
    fit: { 2:[C('fbA'),C('fbB')], 3:[C('fbA'),CD(),C('fbB')], 4:[C('up'),C('lo'),CD(),Y('morning')], 5:[C('up'),C('lo'),CD(),C('fbC'),Y('morning')], 6:[C('up'),C('lo'),CD(),C('up2'),C('lo2'),Y('hips')] },
    flex: { 2:[Y('morning'),Y('hips')], 3:[Y('morning'),C('fbA'),Y('hips')], 4:[Y('morning'),C('fbA'),Y('hips'),Y('power')], 5:[Y('morning'),C('fbA'),Y('hips'),Y('power'),Y('lowback')], 6:[Y('morning'),C('fbA'),Y('hips'),Y('power'),C('fbB'),Y('bedtime')] },
    endure: { 2:[CD(),C('cA')], 3:[CD(),C('cA'),CD()], 4:[CD(),C('fbA'),CD(),C('cB')], 5:[CD(),C('fbA'),CD(),C('cB'),CD()], 6:[CD(),C('fbA'),CD(),C('cB'),CD(),Y('hips')] },
  };
  let w = map[g][n].map(x => ({ ...x }));
  if (p.styles?.includes('yoga') && g !== 'flex' && n >= 4) w[w.length - 1] = Y(g === 'strength' ? 'hips' : 'power');
  if (p.styles?.includes('boxing') && !p.cond.includes('preg')) {
    const av = avoidSet(p, metrics(p)), hi = av.has('hi') || av.has('impact');
    const bx = p.lvl === 1 || hi ? 'box_fund' : p.lvl === 2 ? (p.where === 'b' ? 'box_hiit' : 'box_bag') : (p.where === 'b' ? 'box_hiit' : 'box_fight');
    let i = w.findIndex(x => x.kind === 'cardio'); if (i < 0) i = w.findIndex(x => x.kind === 'class' && x.cls !== 'mobility');
    if (i < 0 && n >= 3) i = g === 'muscle' || g === 'strength' ? (n >= 5 ? n - 1 : -1) : n - 1;
    if (i >= 0) w[i] = K(bx);
    if (p.styles.includes('boxing') && (g === 'fat' || g === 'endure' || g === 'fit')) { const j = w.findIndex((x, k) => k !== i && x.kind === 'cardio'); if (j >= 0) w[j] = K(hi ? 'box_fund' : 'box_hiit'); }
  }
  if (p.cond.includes('preg')) w = w.map(x => x.kind === 'cardio' ? K('lowimpact') : x);
  return w;
}
function rx(p, main, slot) {
  const g = p.goal, L = p.lvl;
  if (slot === 'core') return { sets: L === 1 ? 2 : 3, time: L === 1 ? 30 : 45, rest: 30 };
  if (slot === 'cardio') return { sets: 3, time: 40, rest: 20 };
  if (g === 'strength' && main) return L === 1 ? { sets: 3, reps: '5', rest: 150, rpe: 'RPE 7: leave 3 reps in reserve' } : L === 2 ? { sets: 5, reps: '5', rest: 180, rpe: 'RPE 8: 2 reps in reserve' } : { sets: 5, reps: '3', rest: 210, rpe: 'RPE 8 to 9' };
  if (g === 'strength') return { sets: 3, reps: '8', rest: 90, rpe: 'RPE 8' };
  if (g === 'muscle') return { sets: L === 1 ? 3 : main ? 4 : 3, reps: main ? '6-10' : '10-12', rest: main ? 120 : 75, rpe: L === 1 ? 'RPE 7: focus on form' : 'RPE 8: 1 to 2 reps in reserve' };
  if (g === 'fat') return { sets: 3, reps: '12-15', rest: 40, rpe: 'Keep moving, short rests' };
  if (g === 'endure') return { sets: 3, reps: '15-20', rest: 30, rpe: 'Light weight, steady pace' };
  if (g === 'flex') return { sets: 2, reps: '10-12', rest: 45, rpe: 'Easy to moderate' };
  return { sets: 3, reps: '10-12', rest: 60, rpe: L === 1 ? 'RPE 6 to 7' : 'RPE 7 to 8' };
}
function pickEx(p, av, slot, used, seed) {
  const fit = e => e.p === slot && e.eq.includes(p.where) && !e.avoid.some(a => av.has(a)) && !used.has(e.id);
  let c = D.ex.filter(e => fit(e) && e.lvl <= p.lvl);
  if (!c.length) c = D.ex.filter(e => fit(e) && e.lvl <= p.lvl + 1 && p.lvl > 1);
  if (!c.length) return null;
  c.sort((a, b) => b.lvl - a.lvl);
  return c[seed % Math.min(2, c.length)];
}
function setMin(r) { return r.time ? r.sets * (r.time + r.rest) / 60 : r.sets * (40 + r.rest) / 60; }
function buildStrength(p, av, tk, dayIdx) {
  const [title, focus, slots] = T[tk];
  const used = new Set(), items = [];
  slots.forEach((s, i) => {
    const main = s[0] === '!', slot = main ? s.slice(1) : s;
    const e = pickEx(p, av, slot, used, dayIdx + i);
    if (!e) return; used.add(e.id);
    items.push({ id: e.id, ...rx(p, main, slot) });
  });
  const budget = p.mins - 9;
  let tot = items.reduce((a, it) => a + setMin(it), 0);
  while (items.length > 3 && tot > budget) { tot -= setMin(items.pop()); }
  if (tot > budget) items.forEach(it => { if (it.sets > 2) { tot -= setMin(it); it.sets--; tot += setMin(it); } });
  return { kind: 'strength', title, focus, items };
}
function buildCardio(p, av, dayIdx) {
  if (p.where === 'g' && !av.has('hi') && dayIdx % 2 === 0) return { kind: 'cardio', title: 'Interval cardio', focus: 'Treadmill, rower or bike intervals', items: [{ id: 'treadint', sets: Math.max(6, Math.round((p.mins - 10) / 2.5)), time: 60, rest: 90 }] };
  const pool = D.ex.filter(e => e.p === 'cardio' && e.eq.includes(p.where) && !e.avoid.some(a => av.has(a)) && e.lvl <= p.lvl + (p.lvl > 1 ? 1 : 0) && !['treadint','brisk','rower','bike'].includes(e.id));
  const moves = pool.slice(dayIdx % 2).concat(pool).slice(0, 5);
  const rounds = Math.max(2, Math.min(5, Math.floor((p.mins - 10) / (moves.length * 1))));
  return { kind: 'cardio', title: av.has('impact') ? 'Low-impact cardio' : 'HIIT conditioning', focus: `${rounds} rounds, 40s on and 20s off`, rounds, items: moves.map(m => ({ id: m.id, sets: rounds, time: 40, rest: 20 })) };
}
function muscleWorkout(ids, p) {
  const av = avoidSet(p, metrics(p)), per = Math.max(2, Math.ceil(7 / ids.length)), items = [], used = new Set(), notes = [];
  for (const mid of ids) {
    const m = D.muscles.find(m => m.id === mid); let n = 0;
    for (const [id, sets, reps, rest, tech] of m.ex) {
      if (n >= (ids.length === 1 ? 9 : per) || used.has(id)) continue;
      const e = exById(id); if (!e) continue;
      if (!e.eq.includes(p.where) || e.avoid.some(a => av.has(a)) || e.lvl > p.lvl + 1) continue;
      used.add(id); n++;
      const t = p.lvl === 3 ? D.techniques[tech] : null;
      items.push({ id, sets: p.lvl === 1 ? Math.max(2, sets - 1) : sets, reps, rest, rpe: (t ? t[0] + ' on the last set' : p.lvl === 1 ? 'RPE 7, 3 reps in reserve' : 'RPE 8 to 9, 1 to 2 reps in reserve'), tech: t ? tech : '' });
    }
  }
  const names = ids.map(i => D.muscles.find(m => m.id === i).n);
  return { kind: 'strength', title: names.join(' + '), focus: ids.length === 1 ? D.muscles.find(m => m.id === ids[0]).note : 'Body-part split day', items, muscle: true };
}
function buildPlan(p) {
  const mt = metrics(p), av = avoidSet(p, mt), w = weekTemplate(p), on = DAYSETS[p.days];
  const week = [];
  for (let d = 0; d < 7; d++) {
    const i = on.indexOf(d);
    if (i < 0) { week.push({ kind: 'rest', title: d === 0 ? 'Rest day' : 'Active recovery', focus: d === 0 ? 'Rest, sleep, walk if you like' : '20 to 30 minute walk plus light stretching', flowSug: 'bedtime' }); continue; }
    const x = w[i];
    if (p.split === 'bodypart' && p.days >= 4 && D.splits[p.days]) { week.push(muscleWorkout(D.splits[p.days][i], p)); continue; }
    if (x.kind === 'strength') week.push(buildStrength(p, av, x.t, i));
    else if (x.kind === 'cardio') week.push(buildCardio(p, av, i));
    else if (x.kind === 'yoga') { const f = D.flows.find(f => f.id === x.flow); week.push({ kind: 'yoga', title: f.n, focus: f.mood + ' yoga flow', flow: f.id }); }
    else { const c = D.classes.find(c => c.id === x.cls); week.push({ kind: 'class', title: c.n + (x.walk ? ' + 20 min walk' : ''), focus: c.tag + ' follow-along class', cls: c.id }); }
  }
  return week;
}
function dayPlan(date) {
  const p = S.profile; if (!p) return null;
  let d = JSON.parse(JSON.stringify(buildPlan(p)[date.getDay()]));
  if (!p.start) { p.start = dkey(); save(); }
  const wk = Math.floor((date - new Date(p.start)) / 6048e5);
  if (d.items && p.lvl > 1 && wk > 0 && wk % 6 === 5) { d.items.forEach(it => { it.sets = Math.max(2, it.sets - 1); if (it.rpe) it.rpe = 'Deload: RPE 6, smooth and fast'; }); d.adjusted = 'Deload week: lighter so you recover and come back stronger'; }
  const mode = S.mode[dkey(date)];
  if (mode === 'recovery' && d.kind !== 'rest') d = { kind: 'class', title: 'Recovery: Mobility reset', focus: 'Adjusted by your coach', cls: 'mobility', adjusted: true };
  else if (mode === 'lighter' && d.items) { d.items.forEach(it => { it.sets = Math.max(1, it.sets - 1); }); d.adjusted = 'Lighter: one set fewer per exercise'; }
  else if (mode === 'harder' && d.items) { d.items.forEach(it => { it.sets += 1; }); d.adjusted = 'Harder: one extra set per exercise'; }
  return d;
}
const exById = id => D.ex.find(e => e.id === id);
function readiness() { try { if (!window.WEAR || !S.profile) return null; const base = JSON.parse(JSON.stringify(buildPlan(S.profile)[new Date().getDay()])); return WEAR.analyse(S.wear.days, { dayKind: base.kind, goal: S.profile.goal, wkg: S.profile.wkg }); } catch (e) { return null; } }
const kcalTarget = (mt, rd) => mt.kcal + (rd?.kcalAdj || 0);
const dayMinutes = d => d.kind === 'yoga' ? Math.round(D.flows.find(f => f.id === d.flow).seq.reduce((a, x) => a + x[1], 0) / 60) : d.kind === 'class' ? D.classes.find(c => c.id === d.cls).min : d.items ? Math.round(9 + d.items.reduce((a, it) => a + setMin(it), 0)) : 0;
const rxText = it => it.time ? `${it.sets} × ${it.time}s` : `${it.sets} × ${it.reps}`;

/* ---------- meals ---------- */
const DIET_OK = { any:['vegan','veg','egg','fish','meat'], halal:['vegan','veg','egg','fish','meat'], pesc:['vegan','veg','egg','fish'], egg:['vegan','veg','egg'], veg:['vegan','veg'], vegan:['vegan'] };
function slotsFor(n) { return n === 3 ? [['breakfast',.3],['lunch',.4],['dinner',.3]] : n === 4 ? [['breakfast',.25],['lunch',.35],['snack',.1],['dinner',.3]] : [['breakfast',.22],['snack',.09],['lunch',.3],['snack',.09],['dinner',.3]]; }
function mealPool(p, slot) {
  const ok = m => DIET_OK[p.diet].includes(m.t) && !m.al.some(a => p.allergies.includes(a));
  const all = D.meals[slot].filter(ok);
  const pref = all.filter(m => m.cu.some(c => p.cuisine.includes(c)));
  return pref.length >= 2 ? pref.concat(all.filter(m => !pref.includes(m))) : all;
}
function dayMeals(date) {
  const p = S.profile, mt = metrics(p), k = dkey(date);
  const seed = Math.floor(date.getTime() / 864e5);
  return slotsFor(p.meals).map(([slot, share], i) => {
    const pool = mealPool(p, slot); if (!pool.length) return null;
    const top = Math.max(2, Math.min(pool.length, Math.ceil(pool.length * .7)));
    const sw = S.swaps[k + ':' + i] || 0;
    const m = pool[(seed * 3 + i * 5 + sw) % (sw ? pool.length : top)];
    const target = mt.kcal * share;
    const f = Math.min(1.8, Math.max(0.6, Math.round(target / m.kcal * 10) / 10));
    return { i, slot, m, f, kcal: Math.round(m.kcal * f), p: Math.round(m.p * f), c: Math.round(m.c * f), fat: Math.round(m.f * f) };
  }).filter(Boolean);
}

/* ---------- UI shell ---------- */
let selMus = 'chest';
let tab = location.hash.slice(1) || 'today', trainSeg = 'plan', selDay = new Date().getDay(), foodOff = 0, libQ = '', libP = 'all', obStep = 0, ob = null;
const TABS = [['today','Today','M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],['workouts','Workouts','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M10 8.5v7l6-3.5z'],['train','My plan','M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12'],['food','Food','M7 3v8a3 3 0 0 0 6 0V3M10 3v18M17 3c-2 2-2 7 0 9v9'],['live','Live','M15 10l5-3v10l-5-3zM3 7h12v10H3z'],['coach','Coach','M4 5h16v11H9l-5 4z']];
const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
/* photos: free Unsplash images, self-hosted in img/ (see assets_list.txt) */
const PH = { strength:'1574680376345-b2995af0324f', legs:'1722925541142-5db2668ca492', arms:'1574680088814-c9e8a10d8a4d', muscle:'1554344728-77cf90d9ed26', back:'1641337221253-fdc7237f6b61', cardio:'1581889470536-467bdbe30cd0', yoga:'1544367567-0f2fcb009e0b', yoga2:'1599901860904-17e6ed7083a0', calm:'1506126613408-eca07ce68773', home:'1571019613454-1cb2f99b2d8b', push:'1714646442330-9068099f5521', box:'1591504771094-a1ca4de142d7', stretch:'1552196527-bffef41ef674', food1:'1546069901-ba9599a7e63c', food2:'1512621776951-a57141f2eefd', food3:'1490645935967-10de6ba17061', ySun:'1606663368493-131f4f97c095', yTwist:'1767611129027-c8c9e40c02e3', yChild:'1767611102585-baf80e9be291', yPigeon:'1791371783222-f6e4ef6983db', yWarrior:'1767611131739-a009e323f62f', yRest:'1767611104976-86ce57776dc3' };
Object.assign(PH, { cBoxFund: '1606335543042-57c525922933', cBoxBag: '1762744828343-42b6d865dd8e', cBoxHiit: '1622599504752-14e0a7eba919', cBoxFight: '1506799699865-4c8d6491b32b', boxHero: '1716307046875-4c4ba2f43cab', cHiit: '1536922246289-88c42f957773', cLow: '1606903037631-f09fd0bd74b4', cCore: '1767611097425-87ceea79a3f0', cMob: '1593431763017-c689a61b729a', cLegs: '1649887974297-4be052375a67', tLive: '1758875569399-99a7d80ace43', tForm: '1764426445448-95103b0024a6', tMuscle: '1704223523169-52feeed90365', tWalk: '1480179087180-d9f0ec044897', tExpert: '1675270745543-883eae091a5c', onboard: '1517838277536-f5f99be501cd' });
Object.assign(PH, { catChair: '1781698334159-d92aaaa0eef6', catTaichi: '1758798469179-dea5d63257ba', catPilates: '1747239069226-55382c570116', catCali: '1634225251578-d5f6ffced78a', wp1: '1623605931891-d5b95ee98459', wp2: '1732464517760-ca7a7be3cc76', wp3: '1756314355668-7d3056db8600', wp4: '1606335544053-c43609e6155d', wp5: '1759476530865-15f7411b4a3c', wp6: '1694712301331-1088f9dacb1a', wp7: '1764971590992-6cb000c079ac', wp8: '1758875568932-0eefd3e60090', wp9: '1746559845100-0f5a36bfdbe6' });
const CLSPH = { box_fund: 'cBoxFund', box_bag: 'cBoxBag', box_hiit: 'cBoxHiit', box_fight: 'cBoxFight', box: 'box', hiit20: 'cHiit', lowimpact: 'cLow', core15: 'cCore', mobility: 'cMob', legs: 'cLegs' };
const FLOWPH = { morning: 'ySun', desk: 'yTwist', lowback: 'yChild', hips: 'yPigeon', power: 'yWarrior', bedtime: 'yRest' };
const ph = (k, w = 800) => `img/${PH[k] || k === 'aiform' ? k : 'strength'}${w <= 500 ? '-sm' : ''}.jpg`;
const bgph = (k, w) => `background-image:url('${ph(k, w)}')`;
function photoFor(d) {
  if (!d) return 'strength';
  if (d.kind === 'yoga') return FLOWPH[d.flow] || 'yoga'; if (d.kind === 'rest') return 'calm'; if (d.kind === 'cardio') return 'cardio';
  if (d.kind === 'class') return CLSPH[d.cls] || 'home';
  const t = (d.title + ' ' + d.focus).toLowerCase();
  if (S.profile && S.profile.where === 'b') return 'push';
  if (/leg|lower|squat|glute/.test(t)) return 'legs'; if (/arm|bicep|tricep/.test(t)) return 'arms'; if (/back|pull/.test(t)) return 'back';
  return /full/.test(t) ? 'muscle' : 'strength';
}
const PLAYI = '<i><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></i>';
function toast(t) { const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); }
function go(t) { tab = t; if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t); render(); scrollTo(0, 0); }
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== tab) { tab = h; render(); } });

function render() {
  const app = $('#app');
  if (!S.profile || tab === 'onboard') { app.innerHTML = renderOnboard(); $('#tabs').classList.add('hide'); bindOnboard(); return; }
  window.__SEX = S.profile.sex;
  $('#tabs').classList.remove('hide');
  $('#tabs').innerHTML = TABS.map(([k, n, d]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}" aria-label="${n}">${icon(d)}${n}</button>`).join('');
  const hr = new Date().getHours(), hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const head = `<header class="top"><button class="hello" data-tab="me" style="background:none;border:0;padding:0;text-align:left" aria-label="Profile and progress"><span class="pic">${esc((S.profile.name || 'M')[0].toUpperCase())}</span><span><small>${hi}</small><b>Hello, ${esc((S.profile.name || 'there').split(' ')[0])}</b></span></button><div class="sp"></div><button class="av" data-tab="devices" aria-label="Watches and bands" title="Watches and bands">${icon('M8 3h8l1 4H7zM7 17h10l-1 4H8zM6 7h12v10H6zM12 10v3l2 1')}</button><button class="av" data-tab="live" aria-label="Live coaching" title="Live coaching">${icon('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4')}</button></header>`;
  const V = { today: vToday, train: vTrain, form: vForm, food: vFood, coach: vCoach, me: vMe, devices: vDevices, live: vLive, sleep: vSleep, walk: vWalk, experts: vExperts, weight: vWeight, program: vProgram, progress: vProgress, workouts: gVWorkouts, wcat: gVWCat, wk: gVWk }[tab] || vToday;
  document.body.classList.toggle('light', ['workouts', 'wcat', 'wk'].includes(tab));
  app.innerHTML = head + V();
  after[tab]?.();
}
document.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) go(t.dataset.tab); });

/* ---------- onboarding ---------- */
function obInit() {
  let lp = {}; try { lp = JSON.parse(localStorage.getItem('fitme.phone') || '{}') || {}; } catch (e) {}
  ob = S.profile ? JSON.parse(JSON.stringify(S.profile)) : { cc: lp.cc || '+971', phone: lp.d || '', name: '', age: '', sex: '', hcm: '', wkg: '', target: '', units: 'metric', goal: '', lvl: 0, where: '', styles: [], days: 3, mins: 45, cond: [], parq: '', act: 1, sleep: 7, diet: 'any', allergies: [], meals: 4, cuisine: ['in'] };
  ob.zones = ob.zones || []; ob.wtime = ob.wtime || ''; ob.styles = ob.styles || []; ob.cond = ob.cond || [];
  obStep = S.profile ? 1 : 0;
}
const opt = (key, val, n, d, multi) => { const on = multi ? ob[key].includes(val) : ob[key] === val; return `<button class="opt ${on ? 'on' : ''}" data-k="${key}" data-v="${val}" data-m="${multi ? 1 : 0}" aria-pressed="${on}"><b>${n}</b>${d ? `<span>${d}</span>` : ''}</button>`; };
const chips = (key, list, multi) => `<div class="row">${list.map(([v, n]) => { const on = multi ? ob[key].includes(v) : String(ob[key]) === String(v); return `<button class="chip ${on ? 'on' : ''}" data-k="${key}" data-v="${v}" data-m="${multi ? 1 : 0}" aria-pressed="${on}">${n}</button>`; }).join('')}</div>`;
function bmiDial(b) {
  const x = Math.max(15, Math.min(40, b || 15)), a = Math.PI * (1 - (x - 15) / 25);
  const seg = (lo, hi, c) => { const a1 = Math.PI * (1 - (lo - 15) / 25), a2 = Math.PI * (1 - (hi - 15) / 25); return `<path d="M${100 + 80 * Math.cos(a1)} ${100 - 80 * Math.sin(a1)} A80 80 0 0 1 ${100 + 80 * Math.cos(a2)} ${100 - 80 * Math.sin(a2)}" stroke="${c}" stroke-width="16" fill="none"/>`; };
  return `<div class="dial"><svg viewBox="0 0 200 112">${seg(15, 18.5, 'var(--sky)')}${seg(18.6, 24.9, 'var(--lime)')}${seg(25, 29.9, '#ffc35a')}${seg(30, 40, 'var(--coral)')}
    ${b ? `<circle cx="${100 + 80 * Math.cos(a)}" cy="${100 - 80 * Math.sin(a)}" r="11" fill="var(--ink)" stroke="var(--bg)" stroke-width="4"/>` : ''}</svg>
    <div class="v"><b class="num">${b ? r1(b) : '--'}</b><span class="muted small">${b ? 'BMI · ' + bmiCat(b)[0] : 'BMI'}</span></div></div>`;
}
function obBMI() { const h = +ob.hcm, w = +ob.wkg; return h > 90 && w > 25 ? w / (h / 100) ** 2 : 0; }
const loginPhone = () => { try { return !!localStorage.getItem('fitme.phone'); } catch (e) { return false; } };
function normalise(o) {
  return { ...o, age: +o.age, hcm: +o.hcm, wkg: +o.wkg, target: o.target ? +o.target : 0, lvl: +o.lvl, days: +o.days, mins: +o.mins, act: +o.act, meals: +o.meals, sleep: +o.sleep, cond: o.cond.filter(c => c !== 'none'), cuisine: o.cuisine.length ? o.cuisine : ['in'] };
}
/* ---- onboarding quiz: one question per screen ---- */
const QI = { fat: '🔥', muscle: '💪', strength: '🏋️', fit: '⚡', flex: '🧘', endure: '🏃' };
const ZONES = [['arms', 'Arms'], ['chest', 'Chest'], ['back', 'Back'], ['abs', 'Abs'], ['butt', 'Butt'], ['legs', 'Legs']];
const SLEEPS = [[4.5, 'Less than 5 hours', '😵'], [5.5, '5 to 6 hours', '🥱'], [7.5, '7 to 8 hours', '😴'], [9, 'More than 8 hours', '🛌']];
const WTIME = [['am', 'Morning', 'Before work, 5 to 9 AM', '🌅'], ['mid', 'Midday', 'Lunch break, 11 AM to 2 PM', '☀️'], ['pm', 'Evening', 'After work, 5 to 9 PM', '🌆'], ['any', 'It varies', 'Different times each day', '🔄']];
const STYLEI = { weights: ['Strength workout', '🏋️'], yoga: ['Yoga', '🧘'], hiit: ['HIIT', '⚡'], cardio: ['Cardio and running', '🏃'], boxing: ['Boxing', '🥊'], classes: ['Follow-along classes', '📺'] };
const PICKS = [['weights', 'Strength', 'strength'], ['yoga', 'Yoga', 'yoga2'], ['hiit', 'HIIT', 'cHiit'], ['cardio', 'Cardio', 'cardio'], ['boxing', 'Boxing', 'boxHero'], ['classes', 'Follow-along', 'home']];
const WHEREI = { g: '🏢', d: '🏠', b: '🤸' }, ACTI = ['💺', '🚶', '🧍', '🏗️'], DIETI = { any: '🍽️', halal: '☪️', pesc: '🐟', egg: '🥚', veg: '🥦', vegan: '🌱' };
const OB = [['', 'hi'], ['Goal', 'goal'], ['Goal', 'sex'], ['Goal', 'zones'], ['Goal', 'lvl'],
  ['Lifestyle', 'styles'], ['Lifestyle', 'where'], ['Lifestyle', 'days'], ['Lifestyle', 'wtime'], ['Lifestyle', 'act'], ['Lifestyle', 'diet'], ['Lifestyle', 'sleep'],
  ['About you', 'age'], ['About you', 'height'], ['About you', 'weight'], ['About you', 'target'],
  ['Personal', 'health'], ['Personal', 'food'], ['Personal', 'name'], ['Personal', 'path'],
  ['Your plan', 'picks'], ['', 'build'], ['Your plan', 'ready']];
const OBSEC = ['Goal', 'Lifestyle', 'About you', 'Personal', 'Your plan'];
const OB_AUTO = ['goal', 'sex', 'lvl', 'where', 'wtime', 'act', 'diet', 'sleep'];
let obWheels = [], obBuildT = 0;
const obId = () => OB[obStep][1];
const qo = (key, val, n, d, ic, multi) => { const on = multi ? (ob[key] || []).includes(String(val)) : String(ob[key]) === String(val); return `<button class="qo ${on ? 'on' : ''}" data-k="${key}" data-v="${val}" data-m="${multi ? 1 : 0}" aria-pressed="${on}">${ic ? `<span class="qi">${ic}</span>` : ''}<span class="qt"><b>${n}</b>${d ? `<small>${d}</small>` : ''}</span><span class="qc">${on ? '✓' : ''}</span></button>`; };
const qh = (t, sub) => `<h1 class="qh">${t}</h1>${sub ? `<p class="qsub">${sub}</p>` : ''}`;
function wheel(id, vals, cur, fmt, set) {
  let i = vals.findIndex(v => v == cur); if (i < 0) i = Math.floor(vals.length / 2);
  obWheels.push({ id, vals, i, set });
  return `<div class="qwheel" id="${id}"><div class="qwsel"></div><div class="qwl"><div></div><div></div>${vals.map((v, j) => `<div class="${j === i ? 'on' : ''}">${fmt ? fmt(v) : v}</div>`).join('')}<div></div><div></div></div></div>`;
}
function bodyFig() {
  const z = ob.zones || [], on = k => z.includes(k) ? 'on' : '';
  const fig = (back) => `<g class="bf-base"><circle cx="50" cy="22" r="13"/><rect x="44" y="33" width="12" height="9" rx="3"/></g>
    <path class="bz ${on('arms')}" data-zone="arms" d="M24 46c-6 2-9 8-10 16l-5 44c-1 5 6 7 8 2l8-40 3-14zM76 46c6 2 9 8 10 16l5 44c1 5-6 7-8 2l-8-40-3-14z"/>
    ${back ? `<path class="bz ${on('back')}" data-zone="back" d="M27 44c8-4 38-4 46 0 3 2 4 5 3 9l-4 38c-1 4-3 6-7 6H35c-4 0-6-2-7-6l-4-38c-1-4 0-7 3-9z"/>
    <path class="bz ${on('butt')}" data-zone="butt" d="M30 99h40c3 0 5 3 4 7l-2 14c-1 4-4 6-8 6H36c-4 0-7-2-8-6l-2-14c-1-4 1-7 4-7z"/>`
    : `<path class="bz ${on('chest')}" data-zone="chest" d="M27 44c8-4 38-4 46 0 3 2 4 5 3 9l-1 13c-1 4-4 6-8 6H33c-4 0-7-2-8-6l-1-13c-1-4 0-7 3-9z"/>
    <path class="bz ${on('abs')}" data-zone="abs" d="M32 75h36c3 0 4 2 4 5l-2 22c0 4-3 7-7 7H37c-4 0-7-3-7-7l-2-22c0-3 1-5 4-5z"/>
    <path class="bf-base" d="M30 111h40c3 0 4 3 3 6l-2 8H29l-2-8c-1-3 0-6 3-6z"/>`}
    <path class="bz ${on('legs')}" data-zone="legs" d="M29 128h19l-2 82c0 5-3 7-6 7h-1c-3 0-6-2-6-7zM52 128h19l-4 82c0 5-3 7-6 7h-1c-3 0-6-2-6-7z"/>`;
  return `<div class="bfig"><div><svg viewBox="0 0 100 222">${fig(0)}</svg><small>Front</small></div><div><svg viewBox="0 0 100 222">${fig(1)}</svg><small>Back</small></div></div>`;
}
function pathChart() {
  const p = normalise({ ...ob, cond: ob.cond || [] }), mt = metrics(p), im = ob.units === 'imperial', u = v => im ? Math.round(v * 2.2046) + ' lb' : r1(v) + ' kg';
  const hasT = p.target && Math.abs(p.target - p.wkg) >= 0.5;
  const wks = hasT ? (mt.weeks || Math.ceil(Math.abs(p.target - p.wkg) / 0.5)) : 4;
  const down = hasT && p.target < p.wkg, y0 = hasT ? (down ? 30 : 118) : 118, y1 = hasT ? (down ? 118 : 30) : 34;
  const c = `M12 ${y0}C${90} ${y0 + (y1 - y0) * .08} ${140} ${y0 + (y1 - y0) * .55} ${190} ${y0 + (y1 - y0) * .82}S${250} ${y1} ${268} ${y1}`;
  const head = hasT ? `<span>Weight</span><span class="lime">${down ? '−' : '+'}${u(Math.abs(p.target - p.wkg))} in about ${wks} weeks</span>` : `<span>Fitness and energy</span><span class="lime">Noticeably fitter in 4 weeks</span>`;
  return `<div class="qchart"><div class="qch">${head}</div><svg viewBox="0 0 280 150"><defs><linearGradient id="qpa" x1="0" x2="1"><stop offset="0" stop-color="#ffb23e"/><stop offset=".5" stop-color="#d4ff3a"/><stop offset="1" stop-color="#2ee6a6"/></linearGradient><linearGradient id="qpf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4ff3a" stop-opacity=".22"/><stop offset="1" stop-color="#d4ff3a" stop-opacity="0"/></linearGradient></defs>
    <path d="${c}V140H12Z" fill="url(#qpf)"/><path class="qline" d="${c}" fill="none" stroke="url(#qpa)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="12" cy="${y0}" r="6" fill="#ffb23e"/><circle class="qend" cx="268" cy="${y1}" r="7" fill="#2ee6a6" stroke="#050505" stroke-width="3"/>
    ${hasT ? `<text x="14" y="${y0 - 12}" fill="#bbb" font-size="11" font-weight="700">${u(p.wkg)}</text><text x="266" y="${y1 - 13}" fill="#fff" font-size="12" font-weight="800" text-anchor="end">${u(p.target)}</text>` : `<text x="14" y="${y0 - 12}" fill="#bbb" font-size="11" font-weight="700">Now</text><text x="266" y="${y1 - 13}" fill="#fff" font-size="12" font-weight="800" text-anchor="end">You, fitter</text>`}</svg>
    <div class="qcx"><span>Today</span><span>Week ${Math.max(2, Math.round(wks / 2))}</span><span>Week ${wks}</span></div></div>`;
}
function bmiCard() {
  const b = obBMI(); if (!b) return '';
  const pos = Math.max(2, Math.min(98, (b - 15) / 25 * 100)), cat = bmiCat(b)[0], ok = b >= 18.5 && b < 25;
  return `<div class="qbmi ${ok ? 'ok' : ''}"><b>${ok ? '✓ ' : ''}Your BMI is <em>${r1(b)}</em>, ${ok ? 'in the healthy range.' : cat.toLowerCase() + '.'}</b><span>${ok ? 'Great start. Your plan builds strength and keeps you here.' : 'Your plan is paced to move you towards the healthy range safely.'}</span><div class="qbar"><i style="left:${pos}%"></i></div><div class="qbl"><span>Under</span><span>Healthy</span><span>Over</span><span>High</span></div></div>`;
}
function renderOnboard() {
  if (!ob) obInit();
  obWheels = [];
  const s = obStep, id = obId(), im = ob.units === 'imperial', first = (ob.name || '').trim().split(' ')[0];
  let body = '';
  if (id === 'hi') body = `<div class="qgrid">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<i style="${bgph('wp' + i, 400)};animation-delay:${i * 60}ms"></i>`).join('')}<span class="qbadge">${window.FITME_LOGO || ''}</span></div><div class="qhi"><h1>Your body. Your plan.<br><span class="lime">Built by AI.</span></h1><p class="qsub">Answer a few quick questions. FitMe AI builds your workouts, yoga and meals around your goal, your body and your day, with real experts one tap away.</p><div class="qpills"><span>⏱ 2 minutes</span><span>🏠 Home or gym</span><span>👥 Men and women</span><span>🩺 Dietitian and doctor</span></div></div>`;
  if (id === 'goal') body = qh('What’s your main goal?', 'We’ll shape every workout around it.') + Object.entries(GOALS).map(([k, g]) => qo('goal', k, g.n, g.d, QI[k])).join('');
  if (id === 'sex') body = qh('What’s your sex?', 'This sets your calorie maths and how we build your plan.') + qo('sex', 'f', 'Female', '', '♀️') + qo('sex', 'm', 'Male', '', '♂️');
  if (id === 'zones') body = qh('Which zones need more attention?', 'Tap the body or the list. Pick as many as you like.') + `<div class="qzones">${bodyFig()}<div class="qzl">${ZONES.map(([k, n]) => qo('zones', k, n, '', '', 1)).join('')}${qo('zones', 'full', 'Full body', '', '', 1)}</div></div>`;
  if (id === 'lvl') body = qh('How experienced are you?', 'Be honest. If it’s too easy, we’ll move you up fast.') + [1, 2, 3].map(l => qo('lvl', l, LEVELS[l].n, LEVELS[l].d, ['', '🌱', '🌿', '🌳'][l])).join('');
  if (id === 'styles') body = qh('Which activities do you enjoy?', 'Pick as many as you like.') + Object.entries(STYLEI).map(([k, [n, ic]]) => qo('styles', k, n, '', ic, 1)).join('');
  if (id === 'where') body = qh('Where will you train?', '') + Object.entries(WHERE).map(([k, w]) => qo('where', k, w.n, w.d, WHEREI[k])).join('');
  if (id === 'days') body = qh('How often can you train?', 'Pick what you can really keep up.') + `<label class="qlab">Days per week</label><div class="qnums">${[2, 3, 4, 5, 6].map(n => `<button class="qn ${+ob.days === n ? 'on' : ''}" data-k="days" data-v="${n}" data-m="0"><b>${n}</b><small>days</small></button>`).join('')}</div>
    <label class="qlab">Minutes per session</label><div class="qnums">${[20, 30, 45, 60, 90].map(n => `<button class="qn ${+ob.mins === n ? 'on' : ''}" data-k="mins" data-v="${n}" data-m="0"><b>${n}</b><small>min</small></button>`).join('')}</div>`;
  if (id === 'wtime') body = qh('When’s a good time to work out?', 'We’ll remind you at the right time.') + WTIME.map(([k, n, d, ic]) => qo('wtime', k, n, d, ic)).join('');
  if (id === 'act') body = qh('What does your typical day look like?', 'Outside of workouts.') + ACT.map((a, i) => qo('act', i, a[0], a[1], ACTI[i])).join('');
  if (id === 'diet') body = qh('Which diet do you follow?', 'Your meal plan will match it.') + Object.entries(DIETS).map(([k, n]) => qo('diet', k, n, '', DIETI[k])).join('');
  if (id === 'sleep') body = qh('How much do you sleep?', 'Sleep drives recovery. We plan around it.') + SLEEPS.map(([v, n, ic]) => qo('sleep', v, n, '', ic)).join('');
  if (id === 'age') { if (!ob.age) ob.age = 30; body = qh('How old are you?', 'Your age shapes intensity and recovery.') + wheel('wAge', Array.from({ length: 83 }, (_, i) => i + 13), ob.age, v => v, v => ob.age = v); }
  if (id === 'height') {
    if (!ob.hcm) ob.hcm = ob.sex === 'f' ? 162 : 175;
    body = qh('How tall are you?', '') + `<div class="qunit">${chips('units', [['metric', 'cm'], ['imperial', 'ft']])}</div>` + (im
      ? wheel('wH', Array.from({ length: 40 }, (_, i) => i + 48), Math.round(ob.hcm / 2.54), v => `${Math.floor(v / 12)}′ ${v % 12}″`, v => ob.hcm = Math.round(v * 2.54))
      : wheel('wH', Array.from({ length: 101 }, (_, i) => i + 120), Math.round(ob.hcm), v => v + ' cm', v => ob.hcm = v));
  }
  if (id === 'weight') {
    if (!ob.wkg) ob.wkg = ob.sex === 'f' ? 62 : 78;
    body = qh('What’s your current weight?', '') + `<div class="qunit">${chips('units', [['metric', 'kg'], ['imperial', 'lb']])}</div>` + (im
      ? wheel('wW', Array.from({ length: 375 }, (_, i) => i + 66), Math.round(ob.wkg * 2.2046), v => v + ' lb', v => ob.wkg = r1(v / 2.2046))
      : wheel('wW', Array.from({ length: 171 }, (_, i) => i + 30), Math.round(ob.wkg), v => v + ' kg', v => ob.wkg = v)) + `<div id="bmiBox">${bmiCard()}</div>`;
  }
  if (id === 'target') {
    const def = ob.target || Math.round(+ob.wkg + (ob.goal === 'fat' ? -5 : ob.goal === 'muscle' ? 3 : 0));
    if (ob.target === '' || ob.target == null) ob.target = def;
    body = qh('What’s your goal weight?', 'Optional. Skip it if you just want to get fitter.') + (im
      ? wheel('wT', Array.from({ length: 375 }, (_, i) => i + 66), Math.round(ob.target * 2.2046), v => v + ' lb', v => ob.target = r1(v / 2.2046))
      : wheel('wT', Array.from({ length: 171 }, (_, i) => i + 30), Math.round(ob.target), v => v + ' kg', v => ob.target = v)) + `<p style="text-align:center;margin-top:14px"><button class="btn ghost sm" id="obSkipT">Skip, no goal weight</button></p>`;
  }
  if (id === 'health') body = qh('Any injuries or health conditions?', 'We’ll avoid moves that could hurt. Pick all that apply.') + `<div class="row" style="margin-top:4px">${Object.entries(COND).map(([k, n]) => { const on = ob.cond.includes(k) || (k === 'none' && !ob.cond.length); return `<button class="chip ${on ? 'on' : ''}" data-cond="${k}" aria-pressed="${on}">${n}</button>`; }).join('')}</div>
    <label class="qlab">In the last year, have you had chest pain, fainting or dizziness during activity, or has a doctor told you to avoid exercise?</label>${chips('parq', [['no', 'No'], ['yes', 'Yes']])}`;
  if (id === 'food') body = qh('A few food details', 'So every meal fits you.') + `<label class="qlab">Allergies or foods to avoid</label>${chips('allergies', Object.entries(ALLERG), true)}
    <label class="qlab">Meals per day</label>${chips('meals', [[3, '3 meals'], [4, '3 + snack'], [5, '3 + 2 snacks']])}
    <label class="qlab">Favourite cuisines</label>${chips('cuisine', Object.entries(CUIS), true)}`;
  if (id === 'name') body = qh('What should your coach call you?', 'A nickname is fine.') + `<input class="in qname" id="nm" data-f="name" value="${esc(ob.name)}" autocomplete="given-name" placeholder="Your name">
    ${loginPhone() ? '' : `<label class="qlab" for="ph">Mobile number</label><div class="unit"><select class="in" id="cc" data-f="cc" style="flex:0 0 110px">${[['+971', 'UAE +971'], ['+91', 'India +91'], ['+966', 'KSA +966'], ['+974', 'Qatar +974'], ['+968', 'Oman +968'], ['+965', 'Kuwait +965'], ['+973', 'Bahrain +973'], ['+44', 'UK +44'], ['+1', 'US/CA +1']].map(([v, n]) => `<option value="${v}" ${(ob.cc || '+971') === v ? 'selected' : ''}>${n}</option>`).join('')}</select><input class="in" id="ph" data-f="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="50 123 4567" value="${esc(ob.phone || '')}"></div>`}`;
  if (id === 'path') body = qh(`${first ? esc(first) + ', here’s' : 'Here’s'} your path`, 'A steady, safe pace based on your answers.') + pathChart() + `<p class="qsub" style="margin-top:12px">This is an estimate, not a promise. Your AI coach adjusts it every week from your logs, and a real coach can check it with you.</p>`;
  if (id === 'picks') {
    if (!ob.styles.length) ob.styles = { fat: ['hiit', 'weights', 'cardio'], muscle: ['weights'], strength: ['weights'], flex: ['yoga'], endure: ['cardio', 'hiit'], fit: ['weights', 'yoga'] }[ob.goal] || ['weights'];
    body = qh('We picked these for you', 'Based on your answers. Tap to change.') + `<div class="qpicks">${PICKS.map(([k, n, ph]) => `<button class="qpk ${ob.styles.includes(k) ? 'on' : ''}" data-k="styles" data-v="${k}" data-m="1" style="${bgph(ph, 400)}"><em></em><b>${n}</b></button>`).join('')}</div>`;
  }
  if (id === 'build') body = `<div class="qbuild"><h1 class="qh" style="text-align:center">Building your plan</h1><div class="qring"><svg viewBox="0 0 190 190"><circle cx="95" cy="95" r="80" fill="none" stroke="#1a1a1a" stroke-width="14"/><circle id="qrc" cx="95" cy="95" r="80" fill="none" stroke="var(--lime)" stroke-width="14" stroke-linecap="round" stroke-dasharray="0 503" transform="rotate(-90 95 95)"/></svg><b id="qrp">0%</b></div>
    <div class="qsteps">${['Reading your profile', 'Calculating your metabolism', 'Matching moves to your body and injuries', 'Writing your weekly plan and meals'].map(t => `<div class="qst">${t}</div>`).join('')}</div></div>`;
  if (id === 'ready') {
    const p = normalise(ob), mt = metrics(p), fl = flags(p, mt), wk = buildPlan(p);
    body = `<h1 class="qh">${first ? esc(first) + ', your' : 'Your'} plan is ready</h1><div style="margin-top:14px">${notifCard()}</div><div style="margin-top:12px">${S.waBooked?.coach ? '' : waCard('Before your first workout, book a call with a personal coach to check your plan and technique.')}</div>
      <div class="grid g2" style="margin-top:16px"><div class="card">${bmiDial(mt.bmi)}<p class="small muted" style="text-align:center">Healthy range for your height: ${mt.healthyLo} to ${mt.healthyHi} kg</p></div>
      <div class="card lime"><div class="muted small">Daily calories</div><div class="big num">${mt.kcal}</div><p class="small">Protein ${mt.protein} g · Carbs ${mt.carbs} g · Fat ${mt.fat} g<br>Water ${mt.water} L · Maintenance ${mt.tdee} kcal</p>${mt.weeks ? `<p class="small"><b>About ${mt.weeks} weeks</b> to reach ${p.target} kg at a safe pace.</p>` : ''}</div></div>
      ${mt.notes.map(n => `<div class="card warn" style="margin-top:12px"><p>${esc(n)}</p></div>`).join('')}
      ${fl.map(([t, d]) => `<div class="card warn" style="margin-top:12px"><h3>${esc(t)}</h3><p class="small">${esc(d)}</p></div>`).join('')}
      <div class="card" style="margin-top:12px"><h3>Your week</h3><div class="list" style="margin-top:6px">${wk.map((d, i) => `<div><b style="width:42px">${DOW[i]}</b><div class="grow"><b>${esc(d.title)}</b><div class="small muted">${esc(d.focus)}</div></div>${d.kind !== 'rest' ? `<span class="tag num">${dayMinutes(d)} min</span>` : ''}</div>`).join('')}</div></div>`;
  }
  const sec = OB[s][0], si = OBSEC.indexOf(sec);
  const segs = OBSEC.map((n, k) => { const all = OB.filter(o => o[0] === n), idx = all.indexOf(OB[s]); const f = k < si ? 1 : k > si ? 0 : (idx + 1) / all.length; return `<i><u style="width:${Math.round(f * 100)}%"></u></i>`; }).join('');
  const top = id === 'hi' || id === 'build' ? '' : `<div class="qtop">${s > 1 || (s === 1 && !S.profile) ? `<button class="qback" id="obBack" aria-label="Back">‹</button>` : '<span class="qback" style="visibility:hidden"></span>'}<div class="qprog"><small>${sec.toUpperCase()}</small><div class="qseg">${segs}</div></div>${S.profile && id !== 'ready' ? `<button class="qx" id="obCancel" aria-label="Cancel editing">✕</button>` : '<span class="qback" style="visibility:hidden"></span>'}</div>`;
  const auto = OB_AUTO.includes(id) && !(id === 'goal' ? ob.goal : id === 'sex' ? ob.sex : id === 'lvl' ? ob.lvl : id === 'where' ? ob.where : id === 'wtime' ? ob.wtime : 1);
  const label = { hi: 'Get started', path: 'Looks good', picks: 'Build my plan', ready: 'Start training' }[id] || 'Next';
  return `<div class="ob qz q-${id}">${top}<div class="qbody">${body}</div><p class="small muted" id="obErr" role="alert"></p>
    ${id === 'build' ? '' : `<div class="qnav"><button class="btn block qnext ${auto ? 'dim' : ''}" id="obNext">${label}</button>${id === 'hi' && !S.profile ? '' : ''}</div>`}</div>`;
}
function obValid() {
  const id = obId();
  if (id === 'goal' && !ob.goal) return 'Pick a goal to continue.';
  if (id === 'sex' && !ob.sex) return 'Pick an option to continue.';
  if (id === 'zones' && !(ob.zones || []).length) return 'Pick at least one zone.';
  if (id === 'lvl' && !ob.lvl) return 'Pick your experience level.';
  if (id === 'where' && !ob.where) return 'Pick where you’ll train.';
  if (id === 'age' && !(+ob.age >= 13 && +ob.age <= 95)) return 'Please pick an age between 13 and 95.';
  if (id === 'weight' && !(obBMI() > 10 && +ob.hcm < 250 && +ob.wkg < 350)) return 'Please pick a realistic height and weight.';
  if (id === 'health' && !ob.parq) return 'Please answer the safety question.';
  if (id === 'name' && !ob.name.trim()) return 'Please add your name.';
  if (id === 'name' && !loginPhone()) { const d = String(ob.phone || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length < 7 || d.length > 12) return 'Please enter a valid mobile number.'; ob.phone = d; ob.cc = ob.cc || '+971'; }
  if (id === 'picks' && !ob.styles.length) return 'Pick at least one.';
  return '';
}
function obGo(d) { clearInterval(obBuildT); obStep = Math.max(0, Math.min(OB.length - 1, obStep + d)); render(); scrollTo(0, 0); }
function bindOnboard() {
  const app = $('#app');
  clearInterval(obBuildT);
  app.querySelectorAll('[data-f]').forEach(i => { i.addEventListener('input', () => { ob[i.dataset.f] = i.value; }); i.addEventListener('change', () => { ob[i.dataset.f] = i.value; }); });
  obWheels.forEach(w => {
    const el = $('#' + w.id + ' .qwl'); if (!el) return;
    const items = [...el.children].slice(2, -2), H = () => items[0]?.offsetHeight || 52;
    requestAnimationFrame(() => { el.scrollTop = w.i * H(); });
    let raf = 0;
    el.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const j = Math.max(0, Math.min(w.vals.length - 1, Math.round(el.scrollTop / H())));
      if (j === w.i) return; w.i = j; items.forEach((x, k) => x.classList.toggle('on', k === j)); w.set(w.vals[j]);
      if (navigator.vibrate) try { navigator.vibrate(4); } catch (e) {}
      const bb = $('#bmiBox'); if (bb) bb.innerHTML = bmiCard();
    }); }, { passive: true });
    items.forEach((x, k) => x.addEventListener('click', () => el.scrollTo({ top: k * H(), behavior: 'smooth' })));
  });
  app.querySelectorAll('[data-zone]').forEach(z => z.addEventListener('click', () => { const k = z.dataset.zone, a = ob.zones || (ob.zones = []), i = a.indexOf(k); i < 0 ? a.push(k) : a.splice(i, 1); const f = a.indexOf('full'); if (f >= 0) a.splice(f, 1); render(); }));
  app.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.k, v = isNaN(+b.dataset.v) || k === 'parq' ? b.dataset.v : +b.dataset.v;
    if (b.dataset.m === '1') {
      const a = ob[k] || (ob[k] = []), i = a.indexOf(b.dataset.v);
      if (k === 'zones' && b.dataset.v === 'full') { ob.zones = i < 0 ? ['full', ...ZONES.map(z => z[0])] : []; }
      else { i < 0 ? a.push(b.dataset.v) : a.splice(i, 1); if (k === 'zones') { const f = a.indexOf('full'); if (f >= 0) a.splice(f, 1); } }
    } else ob[k] = v;
    const id = obId(), st = obStep; render();
    if (OB_AUTO.includes(id) && b.dataset.m !== '1') setTimeout(() => { if (obStep === st && !obValid()) obGo(1); }, 320);
  }));
  app.querySelectorAll('[data-cond]').forEach(b => b.addEventListener('click', () => {
    const c = b.dataset.cond;
    if (c === 'none') ob.cond = []; else { const i = ob.cond.indexOf(c); i < 0 ? ob.cond.push(c) : ob.cond.splice(i, 1); }
    render();
  }));
  $('#obSkipT')?.addEventListener('click', () => { ob.target = 0; obGo(1); });
  $('#obBack')?.addEventListener('click', () => obGo(obId() === 'ready' ? -2 : -1));
  $('#obCancel')?.addEventListener('click', () => { clearInterval(obBuildT); ob = null; go('me'); });
  $('#obNotif')?.addEventListener('click', async () => { await askNotif(); render(); });
  if (obId() === 'build') {
    let pct = 0; const sts = [...app.querySelectorAll('.qst')];
    obBuildT = setInterval(() => {
      pct = Math.min(100, pct + 2); const c = $('#qrc'), t = $('#qrp'); if (!c) { clearInterval(obBuildT); return; }
      c.setAttribute('stroke-dasharray', `${pct * 5.03} 503`); t.textContent = pct + '%';
      sts.forEach((x, i) => x.classList.toggle('d', pct >= (i + 1) * 25 - 5));
      if (pct >= 100) { clearInterval(obBuildT); setTimeout(() => { if (obId() === 'build') obGo(1); }, 500); }
    }, 60);
  }
  $('#obNext')?.addEventListener('click', () => {
    const id = obId();
    if (id === 'ready' && notifState() === 'default') askNotif();
    const err = obValid(); if (err) { $('#obErr').textContent = err; return; }
    if (id !== 'ready') { obGo(1); return; }
    const p = normalise(ob);
    const first = !S.profile;
    S.profile = p;
    if (first || !S.logs.weights.length || S.logs.weights[S.logs.weights.length - 1].kg !== p.wkg) S.logs.weights.push({ d: dkey(), kg: p.wkg });
    save(); ob = null; go('today'); toast(first ? 'Welcome to FitMe AI!' : 'Plan updated');
  });
}

/* remember WhatsApp bookings so the coach card stops showing once a message is sent */
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[data-wa]'); if (!a) return;
  S.waBooked = { ...(S.waBooked || {}), [a.dataset.wa]: Date.now() }; save();
  setTimeout(() => { if (!ob && (location.hash.slice(1) || 'today') === 'today') render(); }, 800);
});
/* notifications: asked during registration */
const notifState = () => !('Notification' in window) ? 'unsupported' : Notification.permission;
async function askNotif() {
  if (notifState() !== 'default') return notifState();
  try { const r = await Notification.requestPermission(); if (r === 'granted') { S.waterRem && (S.waterRem.on = true); try { new Notification('FitMe AI reminders are on 🎉', { body: 'We’ll nudge you for water, workouts and bedtime.', icon: 'apple-touch-icon.png' }); } catch (e) {} } return r; } catch (e) { return 'denied'; }
}
function notifCard() {
  const st = notifState(), ios = /iphone|ipad/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const body = st === 'granted' ? '<p class="small" style="color:var(--lime)"><b>✓ Notifications are on.</b> You’ll get water, workout and bedtime reminders.</p>'
    : st === 'denied' ? '<p class="small muted">Notifications are blocked. You can turn them on later in your phone’s settings for this app.</p>'
    : st === 'unsupported' ? `<p class="small muted">${ios && !standalone ? 'On iPhone, first add FitMe AI to your Home Screen (Share, then Add to Home Screen) and open it from there. Then you can allow notifications.' : 'This browser can’t show notifications. FitMe AI will still remind you while it’s open.'}</p>`
    : '<button class="btn block" id="obNotif">🔔 Allow notifications</button><p class="small muted" style="margin-top:6px">Reminders to drink water, train and go to bed on time. You can change them any time.</p>';
  return `<div class="card stack notifcard"><div class="row" style="gap:12px;flex-wrap:nowrap"><span class="bellic">🔔</span><div><h3>Stay on track with reminders</h3><p class="small muted">Allow notifications so your coach can remind you.</p></div></div>${body}</div>`;
}

/* ---------- Today ---------- */
function streak() {
  const done = new Set(S.logs.workouts.map(w => w.d)); let n = 0, d = new Date();
  if (!done.has(dkey(d))) d = addDays(d, -1);
  const plan = buildPlan(S.profile);
  for (let i = 0; i < 60; i++) { const k = dkey(d); if (done.has(k)) n++; else if (plan[d.getDay()].kind !== 'rest') break; d = addDays(d, -1); }
  return n;
}
function weekBars() {
  const now = new Date(), start = addDays(now, -((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => { const d = addDays(start, i), k = dkey(d); const m = S.logs.workouts.filter(w => w.d === k).reduce((a, w) => a + (w.min || 0), 0); return { l: DOW[d.getDay()][0], m }; });
}
function ringsSvg(vals) {
  // vals: [[fraction, colour], ...] outer to inner
  const sz = 132, c = sz / 2;
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" style="transform:rotate(-90deg)" aria-hidden="true">${vals.map(([f, col], i) => { const r = 56 - i * 17, C = 2 * Math.PI * r; return `<circle cx="${c}" cy="${c}" r="${r}" stroke="${col}" stroke-opacity=".18" stroke-width="12" fill="none"/><circle cx="${c}" cy="${c}" r="${r}" stroke="${col}" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.max(0.001, Math.min(1, f)))}" style="filter:drop-shadow(0 0 5px ${col})"/>`; }).join('')}</svg>`;
}
function vToday() {
  const p = S.profile, mt = metrics(p), today = new Date(), d = dayPlan(today), fl = flags(p, mt);
  const doneToday = S.logs.workouts.some(w => w.d === dkey(today));
  const fm = dayMeals(today), fl0 = S.logs.food[dkey(today)] || {}, eaten = (fl0.eaten || []), kc = fm.filter(x => eaten.includes(x.i)).reduce((a, x) => a + x.kcal, 0);
  const wb = weekBars(), mx = Math.max(30, ...wb.map(b => b.m)), minsToday = S.logs.workouts.filter(w => w.d === dkey(today)).reduce((a, w) => a + (w.min || 0), 0);
  const rd = readiness(), kt = kcalTarget(mt, rd), glasses = Math.ceil(mt.water / 0.25), wt = fl0.water || 0;
  const goalMin = d.kind === 'rest' ? 20 : dayMinutes(d), walkSteps = (S.logs.walks || []).filter(w => w.d === dkey()).reduce((a, w) => a + w.steps, 0), steps = S.wear.days[dkey()]?.steps ?? (walkSteps || NaN);
  const ic = (d2, col) => `<span class="ic" style="color:${col};background:color-mix(in srgb,${col} 16%,#111)">${icon(d2)}</span>`;
  return `<section class="stack">
    <div class="hero" style="${bgph(photoFor(d), 900)}">
      <div class="top2"><span class="glass">${DOW[today.getDay()]} · ${d.kind === 'rest' ? 'Recovery day' : 'Today’s workout'}</span>${doneToday ? '<span class="glass" style="background:var(--lime);color:var(--onLime)">Done ✓</span>' : ''}</div>
      <h2>${esc(d.title)}</h2><p class="muted">${esc(d.focus)}</p>${d.adjusted ? `<p class="small" style="color:var(--lime)"><b>${esc(typeof d.adjusted === 'string' ? d.adjusted : 'Adjusted by your coach')}</b></p>` : ''}
      <div class="meta">${d.kind !== 'rest' ? `<span>⏱ ${dayMinutes(d)} min</span>${d.items ? `<span>${d.items.length} exercise${d.items.length > 1 ? "s" : ""}</span>` : ''}<span>${esc(LEVELS[p.lvl].n)}</span>` : '<span>Walk · stretch · sleep</span>'}</div>
      ${d.kind === 'rest' ? `<button class="play" data-flow="${d.flowSug}">Bedtime yoga ${PLAYI}</button>` : `<button class="play" id="startToday">Start workout ${PLAYI}</button>`}
    </div>
    ${S.logs.workouts.length < 3 && !S.waBooked?.coach ? waCard() : ''}
    ${readyCard(rd, true)}
    ${sleepMini()}
    ${streakCard(true)}
    <div class="card"><div class="row between"><h3>Today’s activity</h3><button class="tag" data-tab="progress" style="border:0">Progress ›</button></div>
      <div class="rings" style="margin-top:12px">${ringsSvg([[kc / kt, 'var(--orange)'], [minsToday / goalMin, 'var(--lime)'], [wt / glasses, 'var(--sky)']])}
      <div class="lg"><div><i style="background:var(--orange)"></i><div><b>${kc}</b><span>of ${kt} kcal eaten</span></div></div><div><i style="background:var(--lime)"></i><div><b>${minsToday}</b><span>of ${goalMin} min trained</span></div></div><div><i style="background:var(--sky)"></i><div><b>${(wt * 0.25).toFixed(1)}</b><span>of ${mt.water} L water</span></div></div></div></div></div>
    <div class="grid g2">
      <div class="card stat" role="button" data-tab="weight" tabindex="0">${ic('M12 3v18M5 8h14M7 21h10', 'var(--lime)')}<div class="muted small">BMI · ${wFmt(p.wkg)}</div><div class="v">${mt.bmi}</div><span class="tag" style="background:${mt.cat[1]};color:#0a0a0a;align-self:flex-start">${mt.cat[0]}</span></div>
      <div class="card stat" role="button" data-tab="food" tabindex="0">${ic('M12 2c3 4 6 7 6 11a6 6 0 0 1-12 0c0-2 1-4 3-6 0 2 1 3 2 3 0-3 1-6 1-8z', 'var(--orange)')}<div class="muted small">Calories left</div><div class="v">${Math.max(0, kt - kc)}<small> kcal</small></div><div class="bar"><i style="width:${Math.min(100, kc / kt * 100)}%;background:var(--orange)"></i></div></div>
      <div class="card stat">${ic('M6 4h12v4a6 6 0 0 1-12 0zM12 14v7M8 21h8', 'var(--violet)')}<div class="muted small">Protein goal</div><div class="v">${mt.protein}<small> g</small></div></div>
      <div class="card stat" role="button" data-tab="walk" tabindex="0">${ic('M4 20l4-8 4 4 4-10 4 6', 'var(--sky)')}<div class="muted small">Steps</div><div class="v">${isFinite(steps) ? Math.round(steps).toLocaleString() : '--'}</div><div class="small muted">${S.wear.days[dkey()]?.steps != null ? 'from your watch' : walkSteps ? 'from your walks' : 'Tap to track a walk'}</div></div>
    </div>
    <div class="card stack"><div class="row between"><h3>This week</h3><span class="small muted">${wb.filter(b => b.m).length} of ${p.days} sessions</span></div>
      <div class="bars">${wb.map(b => `<div><i class="${b.m ? '' : 'z'}" style="height:${Math.max(4, b.m / mx * 100)}%"></i>${b.l}</div>`).join('')}</div></div>
    ${fl.length ? `<div class="card warn"><h3>${esc(fl[0][0])}</h3><p class="small">${esc(fl[0][1])}</p>${fl.length > 1 ? `<p class="small"><a href="#me" style="color:inherit">See ${fl.length - 1} more health note${fl.length > 2 ? 's' : ''}</a></p>` : ''}</div>` : ''}
    <div class="sectionh"><h3>Explore</h3><button data-gotrain="classes">See all</button></div>
    <div class="tiles">
      <button class="hero sm" style="${bgph('tLive', 500)};background-position:30% 40%;text-align:left;color:#fff" data-tab="live"><span class="top2"><span class="glass">● Live</span></span><h3>Train live with a coach</h3><span class="small muted">Classes and 1:1 video</span></button>
      <button class="hero sm" style="${bgph('aiform', 500)};background-position:center 30%;text-align:left;color:#fff" data-tab="form"><span class="top2"><span class="glass">AI</span></span><h3>AI form check</h3><span class="small muted">Rep count and posture tips</span></button>
      <button class="hero sm" style="${bgph('catPilates', 500)};text-align:left;color:#fff" data-gotrain="programs"><span class="top2"><span class="glass">30 days</span></span><h3>Home programs</h3><span class="small muted">Chair yoga, tai chi, pilates</span></button>
      <button class="hero sm" style="${bgph('yoga2', 500)};text-align:left;color:#fff" data-gotrain="yoga"><h3>Yoga and breathing</h3><span class="small muted">${D.flows.length} guided flows</span></button>
      <button class="hero sm" style="${bgph('tWalk', 500)};text-align:left;color:#fff" data-tab="walk"><span class="top2"><span class="glass">GPS</span></span><h3>Track a walk</h3><span class="small muted">Km, speed, steps, calories</span></button>
      <button class="hero sm" style="${bgph('tMuscle', 500)};text-align:left;color:#fff" data-gotrain="muscles"><h3>Train by muscle</h3><span class="small muted">Advanced programs</span></button>
      <button class="hero sm" style="${bgph('tExpert', 500)};text-align:left;color:#fff" data-tab="experts"><span class="top2"><span class="glass">1:1</span></span><h3>Talk to an expert</h3><span class="small muted">Coach, dietitian, doctor</span></button>
    </div>
    <div class="card stack"><div class="row between"><div class="row" style="gap:10px"><span class="pic" style="width:40px;height:40px;border-radius:50%;background:var(--lime);display:grid;place-items:center;color:var(--onLime)">${icon('M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z')}</span><div><h3>AI coach</h3><span class="small muted">Ask anything, it adjusts your day</span></div></div><button class="btn sm" data-tab="coach">Open</button></div>
      <div class="row">${['I feel tired today','Make today harder','My knee hurts','What should I eat after training?'].map(q => `<button class="chip" data-ask="${esc(q)}">${q}</button>`).join('')}</div></div>
  </section>`;
}
const after = {};
function bindCommon() {
  $('#startToday')?.addEventListener('click', () => startDay(dayPlan(new Date())));
  document.querySelectorAll('[data-flow]').forEach(b => b.addEventListener('click', () => startFlow(b.dataset.flow)));
  document.querySelectorAll('[data-cls]').forEach(b => b.addEventListener('click', () => startClass(b.dataset.cls)));
  document.querySelectorAll('[data-ask]').forEach(b => b.addEventListener('click', () => { go('coach'); sendChat(b.dataset.ask); }));
  document.querySelectorAll('[data-gotrain]').forEach(b => b.addEventListener('click', () => { trainSeg = b.dataset.gotrain; go('train'); }));
  document.querySelectorAll('[data-ex]').forEach(b => b.addEventListener('click', () => showEx(b.dataset.ex)));
}
after.today = () => { bindCommon(); bindActs(); };
const ZC = { green: 'var(--lime)', yellow: '#ffc35a', red: 'var(--coral)' }, ZN = { green: 'Ready to push', yellow: 'Train smart', red: 'Recover' };
function readyCard(rd, compact) {
  if (!rd) return compact ? `<div class="card row between"><div class="grow"><h3>Connect your watch or band</h3><p class="small muted">Apple Watch, Fitbit, WHOOP, Garmin, Oura, Mi Band, Samsung. FitMe AI reads your sleep, heart rate, HRV and steps and adjusts your training.</p></div><button class="btn sm" data-tab="devices">Connect</button></div>` : '';
  const R = 44, C = 2 * Math.PI * R, sc = rd.score;
  const tips = rd.tips.filter(t => !compact || t.lvl !== 'info' || t.a).slice(0, compact ? 3 : 8);
  const L = rd.L, chip = (n, v, u) => isFinite(v) ? `<span class="tag num">${n} ${v}${u}</span>` : '';
  return `<div class="card stack"><div class="row" style="flex-wrap:nowrap;gap:16px">
    <div class="ring" style="width:104px;flex:none"><svg width="104" height="104" viewBox="0 0 104 104"><circle cx="52" cy="52" r="${R}" stroke="var(--card2)" stroke-width="10" fill="none"/>${sc != null ? `<circle cx="52" cy="52" r="${R}" stroke="${ZC[rd.zone]}" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - sc / 100)}"/>` : ''}</svg><div class="c"><div class="num" style="font-size:28px;font-weight:900">${sc ?? '--'}</div><div class="small muted">readiness</div></div></div>
    <div class="grow"><h3>${sc != null ? ZN[rd.zone] : 'Readiness'}</h3><p class="small muted">From ${esc([...new Set(S.wear.sources.map(x => x.n))].slice(-3).join(', ') || 'your data')} · ${rd.latestKey === dkey() ? 'today' : esc(rd.latestKey)}</p>
      <div class="row" style="gap:6px;margin-top:6px">${chip('Sleep', L.sleep, 'h')}${chip('RHR', L.rhr, '')}${chip('HRV', L.hrv, 'ms')}${chip('Steps', isFinite(L.steps) ? Math.round(L.steps).toLocaleString() : NaN, '')}${chip('Recovery', L.rec, '%')}</div></div></div>
    ${tips.map(t => `<div style="border-top:1px solid var(--line);padding-top:10px"><b style="color:${t.lvl === 'bad' ? 'var(--coral)' : 'inherit'}">${esc(t.t)}</b><p class="small">${esc(t.d)}</p>${t.a ? `<button class="btn sm ${t.lvl === 'bad' || t.lvl === 'good' ? '' : 'ghost'}" data-act="${esc(t.a[0])}">${esc(t.a[1])}</button>` : ''}</div>`).join('')}
    ${compact ? `<button class="btn ghost sm" data-tab="devices">Trends and devices</button>` : ''}</div>`;
}
function bindActs() {
  document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a.startsWith('flow:')) return startFlow(a.slice(5));
    if (a.startsWith('weight:')) { const kg = +a.slice(7), k = dkey(); S.logs.weights = S.logs.weights.filter(w => w.d !== k); S.logs.weights.push({ d: k, kg }); S.profile.wkg = kg; save(); render(); return toast('Weight logged'); }
    S.mode[dkey()] = a; save(); render(); toast(a === 'recovery' ? 'Today switched to recovery' : a === 'lighter' ? 'Today is now lighter' : 'Extra set added to today');
  }));
}



/* ---------- GPS walk tracker ---------- */
const WK = { on: false, paused: false, pts: [], dist: 0, t0: 0, acc: 0, last: 0, watch: null, tick: null, wake: null, motion: 0, mOn: false, lastPeak: 0, err: '', kind: 'walk' };
const hav = (a, b) => { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const strideM = () => (+S.profile?.hcm || 170) * (WK.kind === 'run' ? 0.0065 : 0.00415);
const metFor = kmh => kmh < 3.2 ? 2.0 : kmh < 4 ? 2.8 : kmh < 4.8 ? 3.5 : kmh < 5.6 ? 4.3 : kmh < 6.4 ? 5.0 : kmh < 8 ? 7.0 : kmh < 9.7 ? 9.0 : 10.5;
function wkStats() {
  const sec = WK.on ? (WK.acc + (WK.paused ? 0 : (Date.now() - WK.t0))) / 1000 : 0, km = WK.dist / 1000, kmh = sec > 20 ? km / (sec / 3600) : 0;
  const steps = WK.mOn && WK.motion > 20 ? WK.motion : Math.round(WK.dist / strideM());
  const kcal = Math.round(metFor(kmh || 4.5) * (+S.profile?.wkg || 70) * (sec / 3600) * (km > 0.02 ? 1 : 0.6));
  const pace = km > 0.05 ? sec / 60 / km : 0;
  return { sec, km, kmh, steps, kcal, pace };
}
const mmssL = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function routeSvg(pts) {
  if (pts.length < 2) return `<div class="route empty"><span>${WK.on ? 'Waiting for GPS…' : 'Your route appears here'}</span></div>`;
  const la = pts.map(p => p[0]), lo = pts.map(p => p[1]), mla = Math.min(...la), Mla = Math.max(...la), mlo = Math.min(...lo), Mlo = Math.max(...lo), k = Math.cos(mla * Math.PI / 180);
  const w = Math.max((Mlo - mlo) * k, Mla - mla, 1e-5), X = p => 10 + ((p[1] - mlo) * k) / w * 280, Y = p => 190 - (p[0] - mla) / w * 180;
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p).toFixed(1) + ' ' + Y(p).toFixed(1)).join(''), e = pts[pts.length - 1];
  return `<svg class="route" viewBox="0 0 300 200" preserveAspectRatio="xMidYMid meet"><defs><pattern id="rg" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#ffffff0d"/></pattern></defs><rect width="300" height="200" fill="url(#rg)"/><path d="${d}" fill="none" stroke="var(--lime)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px #d4ff3a)"/><circle cx="${X(pts[0])}" cy="${Y(pts[0])}" r="6" fill="#fff"/><circle cx="${X(e)}" cy="${Y(e)}" r="8" fill="var(--lime)" stroke="#000" stroke-width="3"/></svg>`;
}
function onMotion(ev) {
  const a = ev.accelerationIncludingGravity; if (!a || WK.paused) return;
  const m = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2), t = Date.now();
  WK.f = (WK.f ?? m) * 0.8 + m * 0.2;
  if (WK.f > 11.2 && !WK.up && t - WK.lastPeak > 280) { WK.up = true; WK.lastPeak = t; WK.motion++; WK.mOn = true; } else if (WK.f < 10.2) WK.up = false;
}
async function wkStart() {
  if (!('geolocation' in navigator)) { WK.err = 'Location is not available on this device.'; return render(); }
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) {}
  Object.assign(WK, { on: true, paused: false, pts: [], dist: 0, t0: Date.now(), acc: 0, motion: 0, mOn: false, err: '', km1: 1 });
  window.addEventListener('devicemotion', onMotion);
  try { WK.wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  WK.watch = navigator.geolocation.watchPosition(pos => {
    const c = pos.coords; if (WK.paused || c.accuracy > 35) return;
    const p = [c.latitude, c.longitude, Date.now()], l = WK.pts[WK.pts.length - 1];
    if (l) { const d = hav(l, p), dt = (p[2] - l[2]) / 1000; if (d < Math.max(4, c.accuracy * 0.4) || d / Math.max(dt, 1) > 12) return; WK.dist += d; }
    WK.pts.push(p);
    if (WK.dist / 1000 >= WK.km1) { const st = wkStats(); say(`${WK.km1} kilometre${WK.km1 > 1 ? 's' : ''}. Pace ${Math.floor(st.pace)} minutes ${Math.round((st.pace % 1) * 60)} seconds per kilometre.`); WK.km1++; }
  }, er => { WK.err = er.code === 1 ? 'Location permission was denied. Allow location for this site in your phone settings to track walks.' : 'Searching for GPS… go outside for a better signal.'; wkPaint(); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  WK.tick = setInterval(wkPaint, 1000);
  render(); say(WK.kind === 'run' ? 'Run started. Let’s go!' : 'Walk started. Enjoy it!');
}
function wkPause() { if (WK.paused) { WK.paused = false; WK.t0 = Date.now(); } else { WK.paused = true; WK.acc += Date.now() - WK.t0; } render(); }
function wkStop(save2) {
  const st = wkStats();
  navigator.geolocation.clearWatch(WK.watch); clearInterval(WK.tick); window.removeEventListener('devicemotion', onMotion); try { WK.wake?.release(); } catch (e) {}
  if (save2 && st.sec > 30) {
    const w = { d: dkey(), at: Date.now(), kind: WK.kind, km: Math.round(st.km * 100) / 100, min: Math.max(1, Math.round(st.sec / 60)), kmh: Math.round(st.kmh * 10) / 10, steps: st.steps, kcal: st.kcal, pts: WK.pts.filter((_, i, a) => a.length < 300 || i % Math.ceil(a.length / 300) === 0).map(p => [+p[0].toFixed(5), +p[1].toFixed(5)]) };
    (S.logs.walks ||= []).push(w); if (S.logs.walks.length > 60) S.logs.walks = S.logs.walks.slice(-60);
    S.logs.workouts.push({ d: w.d, t: `${WK.kind === 'run' ? 'Run' : 'Walk'} ${w.km} km`, min: w.min, sets: [], vol: 0, done: true });
    save(); toast(`Saved: ${w.km} km, ${w.steps.toLocaleString()} steps, ${w.kcal} kcal`); say('Great job. Saved.');
  } else if (save2) toast('Too short to save. Walk at least 30 seconds.');
  WK.on = false; render();
}
function wkPaint() {
  if (tab !== 'walk' || !WK.on) return; const st = wkStats(), set = (id, v) => { const e = $('#' + id); if (e) e.textContent = v; };
  set('wkT', mmssL(st.sec)); set('wkKm', st.km.toFixed(2)); set('wkSp', st.kmh.toFixed(1)); set('wkSt', st.steps.toLocaleString()); set('wkKc', st.kcal); set('wkPace', st.pace ? `${Math.floor(st.pace)}:${String(Math.round(st.pace % 1 * 60)).padStart(2, '0')} /km` : '--');
  const r = $('#wkRoute'); if (r) r.innerHTML = routeSvg(WK.pts); const e = $('#wkErr'); if (e) e.textContent = WK.err && !WK.pts.length ? WK.err : '';
}
function vWalk() {
  const st = wkStats(), walks = (S.logs.walks || []).slice().reverse(), wk7 = walks.filter(w => (Date.now() - w.at) < 7 * 864e5);
  const tile = (id, v, u, l, c) => `<div class="wtile"><span class="small muted">${l}</span><b class="num" id="${id}" style="color:${c || 'inherit'}">${v}</b><span class="small muted">${u}</span></div>`;
  return `<section class="stack"><div class="row between"><h1>${WK.on ? (WK.paused ? 'Paused' : WK.kind === 'run' ? 'Running' : 'Walking') : 'Walk tracker'}</h1>${WK.on ? '<span class="tag live-dot">● GPS on</span>' : ''}</div>
    ${WK.on ? '' : `<div class="seg"><button class="${WK.kind === 'walk' ? 'on' : ''}" data-wkind="walk">🚶 Walk</button><button class="${WK.kind === 'run' ? 'on' : ''}" data-wkind="run">🏃 Run</button></div>`}
    <div class="card walkcard"><div id="wkRoute">${routeSvg(WK.pts)}</div>
      <div class="wtime num" id="wkT">${mmssL(st.sec)}</div>
      <div class="wgrid">${tile('wkKm', st.km.toFixed(2), 'km', 'Distance', 'var(--lime)')}${tile('wkSp', st.kmh.toFixed(1), 'km/h', 'Avg speed')}${tile('wkSt', st.steps.toLocaleString(), 'steps', 'Steps', 'var(--sky)')}${tile('wkKc', st.kcal, 'kcal', 'Calories', 'var(--orange)')}</div>
      <div class="row between small muted" style="margin-top:8px"><span>Pace <b id="wkPace" class="num" style="color:var(--ink)">--</b></span><span>${WK.mOn ? 'Steps from motion sensor' : 'Steps estimated from your height'}</span></div>
      <p class="small" id="wkErr" style="color:var(--coral)">${esc(WK.err)}</p>
      ${WK.on ? `<div class="row" style="flex-wrap:nowrap"><button class="btn ghost grow" id="wkP">${WK.paused ? '▶ Resume' : '❚❚ Pause'}</button><button class="btn grow" id="wkS" style="background:var(--coral);color:#fff">■ Finish</button></div>`
        : `<button class="play" id="wkGo">Start ${WK.kind === 'run' ? 'run' : 'walk'} ${PLAYI}</button>`}
    </div>
    <p class="small muted">Keep FitMe AI open with the screen on while you ${WK.kind}: phones pause GPS for websites when the screen locks. The coach voice announces every kilometre.</p>
    <div class="card"><div class="row between"><h3>This week</h3><span class="small muted">${wk7.length} ${wk7.length === 1 ? 'session' : 'sessions'}</span></div>
      <div class="grid g3" style="margin-top:10px">${[['km', r1(wk7.reduce((a, w) => a + w.km, 0)), 'km'], ['steps', wk7.reduce((a, w) => a + w.steps, 0).toLocaleString(), 'steps'], ['kcal', wk7.reduce((a, w) => a + w.kcal, 0), 'kcal']].map(([k, v, u]) => `<div><div class="big num" style="font-size:26px">${v}</div><span class="small muted">${u}</span></div>`).join('')}</div></div>
    ${walks.length ? `<div class="card"><h3>History</h3><div class="list" style="margin-top:6px">${walks.slice(0, 10).map(w => `<div><span class="thumb" style="color:var(--limeInk)">${fig(w.kind === 'run' ? 'run' : 'stand')}</span><span class="grow"><b>${w.km} km ${w.kind === 'run' ? 'run' : 'walk'}</b><br><span class="small muted">${esc(w.d)} · ${w.min} min · ${w.kmh} km/h</span></span><span class="small num" style="text-align:right">${w.steps.toLocaleString()} steps<br><span class="muted">${w.kcal} kcal</span></span></div>`).join('')}</div></div>` : ''}
  </section>`;
}
after.walk = () => {
  $('#wkGo')?.addEventListener('click', wkStart);
  $('#wkP')?.addEventListener('click', wkPause);
  $('#wkS')?.addEventListener('click', () => wkStop(true));
  document.querySelectorAll('[data-wkind]').forEach(b => b.addEventListener('click', () => { WK.kind = b.dataset.wkind; render(); }));
  wkPaint();
};

/* ---------- Sleep schedule ---------- */
const getSl = () => (S.sleepSet ||= SLEEP.defaults(+S.profile?.age));
function sleepMini() {
  const sl = getSl(), we = sl.weekend && [5, 6].includes(new Date().getDay()), bed = we ? sl.wbed : sl.bed, wake = we ? sl.wwake : sl.wake, u = SLEEP.until(bed);
  return `<button class="card sleepmini" data-tab="sleep"><span class="moon">${icon('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z')}</span><span class="grow" style="text-align:left"><span class="small muted">Sleep schedule</span><b>Bedtime ${SLEEP.fmt(SLEEP.toMin(bed))}</b><span class="small muted">Wake ${SLEEP.fmt(SLEEP.toMin(wake))} · ${SLEEP.dur(SLEEP.length(bed, wake))}</span></span><span class="tag num">${u < 60 ? 'in ' + u + ' min' : 'in ' + Math.floor(u / 60) + 'h ' + (u % 60) + 'm'}</span></button>`;
}
function vSleep() {
  const sl = getSl(), len = SLEEP.length(sl.bed, sl.wake), tgt = sl.target * 60, ok = len >= tgt - 15, R = 62, C = 2 * Math.PI * R;
  const bm = SLEEP.toMin(sl.bed), arcStart = bm / 1440, arcLen = len / 1440;
  const pts = WEAR.series(S.wear.days, 'sleep', 7), mx = Math.max(10, ...pts.map(p => p.v).filter(isFinite));
  const notif = 'Notification' in window ? Notification.permission : 'unsupported';
  const timeIn = (id, v, l) => `<label class="tbox" for="${id}"><span class="small muted">${l}</span><input type="time" id="${id}" value="${v}"></label>`;
  return `<section class="stack"><div class="row between"><h1>Sleep</h1><button class="btn ghost sm" data-tab="me">Done</button></div>
    <div class="card sleephero"><div class="row" style="flex-wrap:nowrap;gap:18px">
      <div class="ring" style="width:150px;flex:none"><svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="${R}" stroke="#8b5cf62e" stroke-width="14" fill="none"/><circle cx="75" cy="75" r="${R}" stroke="url(#sg)" stroke-width="14" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, len / tgt))}" style="filter:drop-shadow(0 0 6px #8b5cf6)"/><defs><linearGradient id="sg"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#5ac8fa"/></linearGradient></defs></svg><div class="c"><div class="num" style="font-size:26px;font-weight:800">${SLEEP.dur(len)}</div><div class="small muted">in bed</div></div></div>
      <div class="grow stack" style="gap:6px"><div><span class="small muted">Bedtime</span><div class="big num" style="font-size:30px">${SLEEP.fmt(bm)}</div></div><div><span class="small muted">Wake up</span><div class="big num" style="font-size:30px">${SLEEP.fmt(SLEEP.toMin(sl.wake))}</div></div>
      <span class="tag" style="align-self:flex-start;background:${ok ? 'var(--lime)' : 'var(--coral)'};color:#0a0a0a">${ok ? 'Meets your ' + sl.target + 'h goal' : 'Under your ' + sl.target + 'h goal'}</span></div></div></div>
    <div class="card stack"><h3>Set your schedule</h3>
      <div class="grid g2">${timeIn('slBed', sl.bed, 'Bedtime')}${timeIn('slWake', sl.wake, 'Wake up')}</div>
      <label class="f">Sleep goal</label><div class="row">${[7, 7.5, 8, 8.5, 9].map(h => `<button class="chip ${sl.target === h ? 'on' : ''}" data-slt="${h}">${h} h</button>`).join('')}</div>
      <label class="f">Wind-down reminder</label><div class="row">${[15, 30, 45, 60].map(m => `<button class="chip ${sl.wind === m ? 'on' : ''}" data-slw="${m}">${m} min before</button>`).join('')}</div>
      <label class="row" style="gap:10px;margin-top:6px;cursor:pointer;flex-wrap:nowrap"><input type="checkbox" id="slWe" ${sl.weekend ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--lime)"><b>Different times on weekends</b></label>
      ${sl.weekend ? `<div class="grid g2">${timeIn('slWBed', sl.wbed, 'Fri & Sat bedtime')}${timeIn('slWWake', sl.wwake, 'Sat & Sun wake up')}</div><p class="small muted">Keep weekend times within an hour of weekdays to avoid “social jet lag”.</p>` : ''}
      <div><span class="small muted">Best bedtimes for waking at ${SLEEP.fmt(SLEEP.toMin(sl.wake))} (full 90-minute sleep cycles):</span><div class="row" style="margin-top:6px">${SLEEP.cycles(sl.wake).map(c => `<button class="chip" data-slbed="${c.bed}">${SLEEP.fmt(SLEEP.toMin(c.bed))} · ${c.h} h</button>`).join('')}</div></div></div>
    <div class="card stack"><h3>Reminders</h3>
      <label class="row" style="gap:10px;cursor:pointer;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="slRem" ${sl.remind ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--lime)"><span><b>Remind me in FitMe AI</b><br><span class="small muted">A wind-down alert ${sl.wind} min before bed, and a voice nudge if the coach voice is on. Works while FitMe AI is open${notif === 'granted' ? ' and with notifications.' : '.'}</span></span></label>
      <button class="btn block" id="slCal">${icon('M7 3v3M17 3v3M4 8h16M5 5h14v15H5z')} Add bedtime and wake alarms to my calendar</button>
      <p class="small muted">Best way to get reminders when the app is closed. Your phone’s calendar will alert you every day at the right times. On iPhone, open the downloaded file and tap Add All.</p></div>
    ${pts.some(p => isFinite(p.v)) ? `<div class="card"><div class="row between"><h3>Last 7 nights</h3><span class="small muted">from your watch</span></div><div class="bars" style="margin-top:10px">${pts.map(p => `<div><i class="${isFinite(p.v) ? '' : 'z'}" style="height:${isFinite(p.v) ? Math.max(6, p.v / mx * 100) : 4}%;background:${isFinite(p.v) && p.v >= sl.target - .25 ? 'linear-gradient(180deg,#8b5cf6,#5ac8fa)' : '#ff6b4a'}"></i>${new Date(p.d).toLocaleDateString(undefined, { weekday: 'narrow' })}</div>`).join('')}</div></div>` : `<button class="card" data-tab="devices" style="text-align:left"><h3>Track your real sleep</h3><p class="small muted">Connect Apple Watch, Fitbit, WHOOP, Oura or Garmin to see each night against your goal.</p></button>`}
    <div class="hero sm" style="${bgph('calm', 700)};min-height:190px"><h3>Bedtime calm yoga</h3><span class="small muted">7 minutes to switch off</span><button class="play" data-flow="bedtime" style="margin-top:12px">Start wind-down ${PLAYI}</button></div>
    <div class="card"><h3>Coach tips for better sleep</h3><div class="list" style="margin-top:6px">${SLEEP.tips(sl, S.profile).map(([t, d]) => `<div><span class="grow"><b>${esc(t)}</b><br><span class="small muted">${esc(d)}</span></span></div>`).join('')}</div></div>
  </section>`;
}
after.sleep = () => {
  bindCommon();
  const sl = getSl(), upd = () => { S.profile.sleep = Math.round(SLEEP.length(sl.bed, sl.wake) / 30) / 2; save(); render(); };
  [['slBed', 'bed'], ['slWake', 'wake'], ['slWBed', 'wbed'], ['slWWake', 'wwake']].forEach(([id, k]) => $('#' + id)?.addEventListener('change', e => { if (e.target.value) { sl[k] = e.target.value; upd(); } }));
  document.querySelectorAll('[data-slt]').forEach(b => b.addEventListener('click', () => { sl.target = +b.dataset.slt; upd(); }));
  document.querySelectorAll('[data-slw]').forEach(b => b.addEventListener('click', () => { sl.wind = +b.dataset.slw; upd(); }));
  document.querySelectorAll('[data-slbed]').forEach(b => b.addEventListener('click', () => { sl.bed = b.dataset.slbed; upd(); toast('Bedtime set to ' + SLEEP.fmt(SLEEP.toMin(sl.bed))); }));
  $('#slWe').addEventListener('change', e => { sl.weekend = e.target.checked; upd(); });
  $('#slRem').addEventListener('change', async e => { sl.remind = e.target.checked; if (sl.remind && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (er) {} } upd(); toast(sl.remind ? 'Bedtime reminders on' : 'Reminders off'); });
  $('#slCal').addEventListener('click', () => { const b = new Blob([SLEEP.ics(sl, S.profile.name)], { type: 'text/calendar' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'FitMe-sleep-schedule.ics'; document.body.appendChild(a); a.click(); a.remove(); toast('Calendar file ready: open it to add the alarms'); });
};
// in-app wind-down and wake reminders while FitMe is open
setInterval(() => {
  const sl = S.sleepSet; if (!sl || !sl.remind || !S.profile) return;
  const d = new Date(), we = sl.weekend && [5, 6].includes(d.getDay()), bed = SLEEP.toMin(we ? sl.wbed : sl.bed), now = d.getHours() * 60 + d.getMinutes(), k = dkey(d);
  const fire = (id, title, body) => { if (S.slFired === k + id) return; S.slFired = k + id; save(); toast(title); say(body, true); try { if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: 'apple-touch-icon.png' }); } catch (e) {} };
  if (now === ((bed - sl.wind) + 1440) % 1440) fire('w', `Wind down: bedtime in ${sl.wind} minutes`, `Time to wind down. Lights low and screens away. Bedtime in ${sl.wind} minutes.`);
  else if (now === bed) fire('b', 'Bedtime 🌙', 'It is bedtime. Sleep well, you earned it.');
}, 30000);

/* ---------- Live video sessions booked over WhatsApp ---------- */
const VTYPES = [
  ['pt', '1:1 personal training', 45, 'coach', 'M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12'], ['form', 'Form check', 20, 'coach', 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 9v6M9 12h6'],
  ['yoga', 'Yoga 1:1', 45, 'coach', 'M12 4a2 2 0 1 0 0 .01M4 20c3-1 5-4 8-4s5 3 8 4M7 11l5 2 5-2'], ['box', 'Boxing pads 1:1', 45, 'coach', 'M7 6h7a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4H9a2 2 0 0 1-2-2zM7 10H5v4h2'],
  ['diet', 'Dietitian consult', 30, 'diet', 'M12 21c-4-2-7-6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4-3 8-7 10zM12 8c0-2 1-4 3-5'], ['doc', 'Fitness doctor consult', 30, 'doc', 'M12 5v14M5 12h14'],
];
const VAPPS = [['wa', 'WhatsApp video'], ['meet', 'Google Meet'], ['zoom', 'Zoom']];
const VSLOTS = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '13:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00'];
let VB = { type: 'pt', day: 0, slot: '', app: 'wa', note: '' };
const vAt = (day, slot) => { const d = addDays(new Date(), day), [h, m] = slot.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const vFmtT = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), vFmtD = d => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const vTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } };
function vMsg(b, kind = 'book') {
  const t = VTYPES.find(x => x[0] === b.type), d = new Date(b.at), app = VAPPS.find(a => a[0] === b.app)[1], p = S.profile || {};
  if (kind === 'cancel') return `Hi FitMe AI! I need to cancel my ${t[1]} video session on ${vFmtD(d)} at ${vFmtT(d)}. Sorry for the change.`;
  if (kind === 'join') return `Hi FitMe AI! I'm ready for my ${t[1]} video session now (${vFmtT(d)}).`;
  return `Hi FitMe AI! I'd like to book a live video session.\n• Session: ${t[1]} (${t[2]} min)\n• Date: ${vFmtD(d)}\n• Time: ${vFmtT(d)} (${vTz()})\n• Call on: ${app}\n• Name: ${p.name || ''}${p.goal && GOALS[p.goal] ? '\n• Goal: ' + GOALS[p.goal].n : ''}${b.note ? '\n• Note: ' + b.note : ''}\nPlease confirm. Thank you!`;
}
const vWa = txt => `https://wa.me/${WA_COACH}?text=${encodeURIComponent(txt)}`;
function videoBook() {
  const now = new Date(), list = (S.vbook || []).filter(b => b.at + 60 * 60000 > Date.now()).sort((a, b) => a.at - b.at);
  const up = list.map(b => {
    const t = VTYPES.find(x => x[0] === b.type), d = new Date(b.at), mins = Math.round((b.at - Date.now()) / 60000), live = mins <= 10;
    return `<div class="vsess ${live ? 'live' : ''}"><div class="row between" style="align-items:flex-start"><div><span class="tag" style="background:${live ? 'var(--lime)' : '#222'};color:${live ? '#0a0a0a' : '#fff'}">${live ? '● Starting now' : 'Requested'}</span><h3 style="margin:8px 0 2px">${t[1]}</h3><p class="small muted">${vFmtD(d)} · ${vFmtT(d)} · ${t[2]} min · ${VAPPS.find(a => a[0] === b.app)[1]}</p></div><div class="vcount num">${mins > 1440 ? Math.floor(mins / 1440) + 'd ' + Math.floor(mins % 1440 / 60) + 'h' : mins > 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : Math.max(0, mins) + 'm'}<small>${mins > 0 ? 'to go' : 'live'}</small></div></div>
      <div class="row" style="gap:8px;margin-top:10px">${live ? `<a class="btn sm wa-btn" href="${vWa(vMsg(b, 'join'))}" target="_blank" rel="noopener">${WA_ICON} Join: I’m ready</a>` : `<button class="btn ghost sm" data-vcal="${b.at}">${icon('M7 3v3M17 3v3M4 8h16M5 5h14v15H5z')} Add to calendar</button>`}<a class="btn ghost sm" href="${vWa('Hi FitMe AI! About my session on ' + vFmtD(d) + ' at ' + vFmtT(d) + ': ')}" target="_blank" rel="noopener">Message</a><button class="btn ghost sm" data-vcancel="${b.at}" style="color:var(--coral)">Cancel</button></div></div>`;
  }).join('');
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i));
  return `${up ? `<div class="card stack"><h3>Your video sessions</h3>${up}<p class="small muted">Your coach confirms on WhatsApp and calls you, or sends the ${'Meet or Zoom'} link, at the time you picked.</p></div>` : ''}
  <div class="card stack vbook"><div class="vhead" style="${bgph('tLive', 900)}"><span class="glass">● Live video</span><h2>Book a live video session</h2><p>Train face to face with a real coach, from home or the gym.</p></div>
    <label class="f">1. Choose a session</label><div class="vtypes">${VTYPES.map(([id, n, m, , ic]) => `<button class="vtype ${VB.type === id ? 'on' : ''}" data-vtype="${id}"><span>${icon(ic)}</span><b>${n}</b><small>${m} min</small></button>`).join('')}</div>
    <label class="f">2. Pick a day</label><div class="vdays">${days.map((d, i) => `<button class="vday ${VB.day === i ? 'on' : ''}" data-vday="${i}"><small>${i === 0 ? 'Today' : i === 1 ? 'Tmrw' : d.toLocaleDateString(undefined, { weekday: 'short' })}</small><b class="num">${d.getDate()}</b><small>${d.toLocaleDateString(undefined, { month: 'short' })}</small></button>`).join('')}</div>
    <label class="f">3. Pick a time <span class="muted small">(${vTz()})</span></label><div class="vslots">${VSLOTS.map(sl => { const at = vAt(VB.day, sl), past = at.getTime() < Date.now() + 30 * 60000, taken = (S.vbook || []).some(b => b.at === at.getTime()); return `<button class="chip ${VB.slot === sl ? 'on' : ''}" data-vslot="${sl}" ${past || taken ? 'disabled' : ''}>${vFmtT(at)}</button>`; }).join('')}</div>
    <label class="f">4. Call on</label><div class="seg">${VAPPS.map(([id, n]) => `<button class="${VB.app === id ? 'on' : ''}" data-vapp="${id}">${n}</button>`).join('')}</div>
    <input class="in" id="vNote" placeholder="Anything your coach should know? (optional)" value="${esc(VB.note)}" maxlength="140">
    <a class="btn block wa-btn ${VB.slot ? '' : 'dis'}" id="vGo" href="#" target="_blank" rel="noopener">${WA_ICON} ${VB.slot ? `Request ${vFmtD(vAt(VB.day, VB.slot))}, ${vFmtT(vAt(VB.day, VB.slot))}` : 'Pick a time to continue'}</a>
    <p class="small muted">Opens WhatsApp with your booking details ready to send to your coach (+971 52 962 0546).</p></div>`;
}
function bindVideoBook() {
  const r = () => render();
  document.querySelectorAll('[data-vtype]').forEach(b => b.onclick = () => { VB.type = b.dataset.vtype; r(); });
  document.querySelectorAll('[data-vday]').forEach(b => b.onclick = () => { VB.day = +b.dataset.vday; VB.slot = ''; r(); });
  document.querySelectorAll('[data-vslot]').forEach(b => b.onclick = () => { VB.slot = b.dataset.vslot; r(); });
  document.querySelectorAll('[data-vapp]').forEach(b => b.onclick = () => { VB.app = b.dataset.vapp; r(); });
  $('#vNote')?.addEventListener('input', e => { VB.note = e.target.value; });
  const go = $('#vGo'); if (go) go.onclick = e => {
    if (!VB.slot) { e.preventDefault(); toast('Pick a time first'); return; }
    const b = { type: VB.type, at: vAt(VB.day, VB.slot).getTime(), app: VB.app, note: VB.note.trim() };
    go.href = vWa(vMsg(b)); (S.vbook ||= []).push(b); save(); VB = { ...VB, slot: '', note: '' };
    setTimeout(() => { render(); toast('Request sent to WhatsApp. Your coach will confirm.'); }, 600);
  };
  document.querySelectorAll('[data-vcancel]').forEach(b => b.onclick = () => {
    const at = +b.dataset.vcancel, bk = (S.vbook || []).find(x => x.at === at); if (!bk) return;
    if (!b.dataset.c) { b.dataset.c = 1; b.textContent = 'Tap to confirm'; return; }
    S.vbook = S.vbook.filter(x => x.at !== at); save(); window.open(vWa(vMsg(bk, 'cancel')), '_blank'); render();
  });
  document.querySelectorAll('[data-vcal]').forEach(b => b.onclick = () => {
    const bk = (S.vbook || []).find(x => x.at === +b.dataset.vcal), t = VTYPES.find(x => x[0] === bk.type), f = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//FitMe//Live//EN\r\nBEGIN:VEVENT\r\nUID:fitme-live-${bk.at}@fitme\r\nDTSTAMP:${f(new Date())}\r\nDTSTART:${f(new Date(bk.at))}\r\nDTEND:${f(new Date(bk.at + t[2] * 60000))}\r\nSUMMARY:FitMe AI live: ${t[1]}\r\nDESCRIPTION:Video session with your FitMe AI coach on ${VAPPS.find(a => a[0] === bk.app)[1]}. WhatsApp +971 52 962 0546\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:FitMe AI live session in 15 minutes\r\nTRIGGER:-PT15M\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'FitMe-live-session.ics'; document.body.appendChild(a); a.click(); a.remove(); toast('Calendar file ready');
  });
}
// heads-up 10 minutes before a booked video session
setInterval(() => {
  const b = (S.vbook || []).find(x => { const m = (x.at - Date.now()) / 60000; return m <= 10 && m > 9; }); if (!b || S.vFired === b.at) return;
  S.vFired = b.at; save(); const t = VTYPES.find(x => x[0] === b.type); toast(`Your ${t[1]} starts in 10 minutes`); say(`Your ${t[1]} video session starts in 10 minutes.`, true);
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Live session in 10 minutes', { body: t[1] + ' with your FitMe AI coach', icon: 'apple-touch-icon.png' }); } catch (e) {}
}, 30000);

/* ---------- Body weight ---------- */
const wIm = () => S.profile?.units === 'imperial', wFmt = (kg, d = 1) => kg == null ? '--' : (wIm() ? (kg * 2.2046).toFixed(d) + ' lb' : (+kg).toFixed(d) + ' kg'), wU = () => wIm() ? 'lb' : 'kg', wV = kg => wIm() ? r1(kg * 2.2046) : r1(kg);
let wRange = 90;
function wStats() {
  const L = S.logs.weights.slice().sort((a, b) => a.d < b.d ? -1 : 1), p = S.profile, cur = L.length ? L[L.length - 1].kg : p.wkg, start = L.length ? L[0].kg : p.wkg;
  // weekly rate from a least-squares fit over the last 28 days
  const cut = dkey(addDays(new Date(), -28)), R = L.filter(w => w.d >= cut); let rate = null;
  if (R.length >= 3) { const t0 = new Date(R[0].d).getTime(), xs = R.map(w => (new Date(w.d).getTime() - t0) / 864e5), ys = R.map(w => w.kg), n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n, den = xs.reduce((a, x) => a + (x - mx) ** 2, 0); if (den > 0) rate = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / den * 7; }
  const tg = +p.target || null, togo = tg ? r1(cur - tg) : null, prog = tg && start !== tg ? Math.max(0, Math.min(1, (start - cur) / (start - tg))) : null;
  let eta = null; if (tg && rate && Math.sign(rate) === -Math.sign(togo) && Math.abs(togo) > .2) eta = addDays(new Date(), Math.round(Math.abs(togo / rate) * 7));
  return { L, cur, start, rate, tg, togo, prog, eta, bmi: r1(cur / (p.hcm / 100) ** 2) };
}
function wChart(L, tg, mt) {
  const W = 340, H = 190, pts = L.filter(w => wRange === 0 || w.d >= dkey(addDays(new Date(), -wRange)));
  if (pts.length < 2) return `<div class="wempty">${icon('M4 19h16M6 15l4-4 3 3 5-6')}<p class="small muted">Log your weight on a few days to see your trend line.</p></div>`;
  const ma = pts.map((w, i) => { const a = pts.slice(Math.max(0, i - 6), i + 1); return a.reduce((s, x) => s + x.kg, 0) / a.length; });
  const ys = pts.map(p => p.kg).concat(tg ? [tg] : []), lo = Math.min(...ys, mt.healthyHi + 50) - 1, hi = Math.max(...ys) + 1, lo2 = Math.min(...ys) - 1;
  const t0 = new Date(pts[0].d).getTime(), t1 = new Date(pts[pts.length - 1].d).getTime() || t0 + 1, X = d => 36 + (new Date(d).getTime() - t0) / Math.max(1, t1 - t0) * (W - 48), Y = v => 12 + (hi - v) / (hi - lo2) * (H - 36);
  let s = `<defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4ff3a" stop-opacity=".35"/><stop offset="1" stop-color="#d4ff3a" stop-opacity="0"/></linearGradient></defs>`;
  const hb = [Math.max(lo2, mt.healthyLo), Math.min(hi, mt.healthyHi)]; if (hb[1] > hb[0]) s += `<rect x="36" width="${W - 48}" y="${Y(hb[1])}" height="${Y(hb[0]) - Y(hb[1])}" fill="#d4ff3a" opacity=".06"/><text x="${W - 14}" y="${Y(hb[1]) + 12}" text-anchor="end" font-size="10" fill="#d4ff3a" opacity=".7">healthy range</text>`;
  for (let k = 0; k < 4; k++) { const v = lo2 + (hi - lo2) * k / 3; s += `<line x1="36" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="#fff" opacity=".07"/><text x="30" y="${Y(v) + 4}" text-anchor="end" font-size="10" fill="#8a8a8a">${Math.round(wV(v))}</text>`; }
  if (tg) s += `<line x1="36" x2="${W - 12}" y1="${Y(tg)}" y2="${Y(tg)}" stroke="var(--orange)" stroke-dasharray="4 4"/><text x="40" y="${Y(tg) - 5}" font-size="10" fill="var(--orange)">Goal ${wFmt(tg)}</text>`;
  const line = pts.map(p => X(p.d).toFixed(1) + ',' + Y(p.kg).toFixed(1)).join(' ');
  s += `<polygon fill="url(#wg)" points="${X(pts[0].d)},${H - 24} ${line} ${X(pts[pts.length - 1].d)},${H - 24}"/>`;
  s += `<polyline class="wline" fill="none" stroke="#d4ff3a" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${line}"/>`;
  s += `<polyline fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 3" opacity=".55" points="${pts.map((p, i) => X(p.d).toFixed(1) + ',' + Y(ma[i]).toFixed(1)).join(' ')}"/>`;
  s += pts.map((p, i) => i === pts.length - 1 ? `<circle cx="${X(p.d)}" cy="${Y(p.kg)}" r="6" fill="#d4ff3a" stroke="#050505" stroke-width="3" style="filter:drop-shadow(0 0 6px #d4ff3a)"/>` : pts.length < 40 ? `<circle cx="${X(p.d)}" cy="${Y(p.kg)}" r="2.5" fill="#d4ff3a"/>` : '').join('');
  const fd = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  s += `<text x="36" y="${H - 6}" font-size="10" fill="#8a8a8a">${fd(pts[0].d)}</text><text x="${W - 12}" y="${H - 6}" text-anchor="end" font-size="10" fill="#8a8a8a">${fd(pts[pts.length - 1].d)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="wsvg" role="img" aria-label="Weight trend chart">${s}</svg><div class="row small muted" style="gap:14px"><span><i class="lgd" style="background:#d4ff3a"></i>Daily weight</span><span><i class="lgd" style="background:#fff;opacity:.6"></i>7-day average</span></div>`;
}
function vWeight() {
  const p = S.profile, mt = metrics(p), w = wStats(), today = S.logs.weights.find(x => x.d === dkey());
  const ch = w.L.length > 1 ? w.cur - w.start : 0, dn = ch < 0, wantDown = w.tg ? w.tg < w.start : p.goal === 'fat';
  const good = ch === 0 ? null : dn === wantDown;
  const rateTxt = w.rate == null ? 'Log 3+ times in 4 weeks' : (w.rate > 0 ? '+' : '') + wV(w.rate) + ' ' + wU() + ' / week';
  const safe = w.rate != null && Math.abs(w.rate) > p.wkg * .01 ? '<p class="small" style="color:var(--orange)">That is faster than 1% of body weight per week. A slower pace protects muscle and is easier to keep off.</p>' : '';
  const hist = w.L.slice().reverse().slice(0, 14);
  return `<section class="stack"><div class="row between"><h1>Body weight</h1><button class="btn ghost sm" data-tab="today">Done</button></div>
    <div class="card whero"><div class="row between" style="align-items:flex-start"><div><span class="small muted">Current</span><div class="big num wbig">${wV(w.cur)}<small> ${wU()}</small></div>
      ${w.L.length > 1 ? `<span class="tag num" style="background:${good == null ? '#2a2a2a' : good ? 'var(--lime)' : 'var(--orange)'};color:${good == null ? '#fff' : '#0a0a0a'}">${dn ? '▼' : ch > 0 ? '▲' : '•'} ${wV(Math.abs(ch))} ${wU()} since start</span>` : '<span class="small muted">Your starting point</span>'}</div>
      <div class="wbmi">${bmiDial(w.bmi)}</div></div>
      ${w.tg ? `<div style="margin-top:14px"><div class="row between small"><span class="muted">Start ${wFmt(w.start)}</span><b>${Math.abs(w.togo) <= .2 ? '🎉 Goal reached' : wV(Math.abs(w.togo)) + ' ' + wU() + ' to go'}</b><span class="muted">Goal ${wFmt(w.tg)}</span></div><div class="bar wbar"><i style="width:${Math.round((w.prog || 0) * 100)}%"></i></div></div>` : `<button class="btn ghost sm" id="wGoalBtn" style="margin-top:12px">Set a goal weight</button>`}
      <div class="grid g3 wstats"><div><span class="small muted">Weekly pace</span><b class="num">${rateTxt}</b></div><div><span class="small muted">Goal date</span><b class="num">${w.eta ? w.eta.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }) : '--'}</b></div><div><span class="small muted">Healthy range</span><b class="num">${wV(mt.healthyLo)}–${wV(mt.healthyHi)} ${wU()}</b></div></div>${safe}</div>
    <div class="card stack"><h3>${today ? 'Update today’s weigh-in' : 'Log today’s weigh-in'}</h3>
      <div class="wstep"><button class="wpm" data-wstep="-1" aria-label="Decrease">−</button><label class="wval"><input id="wLog" type="number" inputmode="decimal" step="0.1" value="${wV(today ? today.kg : w.cur)}" aria-label="Weight in ${wU()}"><span>${wU()}</span></label><button class="wpm" data-wstep="1" aria-label="Increase">+</button></div>
      <button class="btn block" id="wSave">${today ? 'Update weight' : 'Save weight'}</button>
      <p class="small muted">Best practice: weigh yourself in the morning, after the bathroom and before eating, 2 to 4 times a week. Daily weight jumps up and down with water; follow the 7-day average.</p></div>
    <div class="card stack"><div class="row between"><h3>Trend</h3><div class="row" style="gap:6px">${[[30, '1M'], [90, '3M'], [365, '1Y'], [0, 'All']].map(([d, l]) => `<button class="chip ${wRange === d ? 'on' : ''}" data-wr="${d}">${l}</button>`).join('')}</div></div>${wChart(w.L, w.tg, mt)}</div>
    <div class="card stack"><h3>Goal weight</h3><div class="row" style="flex-wrap:nowrap;gap:8px"><input class="in" id="wGoal" type="number" inputmode="decimal" step="0.1" placeholder="Goal in ${wU()}" value="${w.tg ? wV(w.tg) : ''}"><button class="btn sm" id="wGoalSave">Save</button></div><p class="small muted">A healthy goal for your height is ${wFmt(mt.healthyLo)} to ${wFmt(mt.healthyHi)} (BMI 18.5 to 24.9).</p></div>
    ${hist.length ? `<div class="card"><h3>History</h3><div class="list" style="margin-top:6px">${hist.map((x, i) => { const prev = hist[i + 1], d = prev ? x.kg - prev.kg : 0; return `<div><span class="grow"><b class="num">${wFmt(x.kg)}</b><br><span class="small muted">${new Date(x.d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></span>${prev ? `<span class="tag num" style="color:${Math.abs(d) < .05 ? 'var(--mute)' : (d < 0) === wantDown ? 'var(--lime)' : 'var(--orange)'}">${d > 0 ? '+' : ''}${wV(d)}</span>` : ''}<button class="btn ghost sm" data-wdel="${x.d}" aria-label="Delete this entry">✕</button></div>`; }).join('')}</div></div>` : ''}
  </section>`;
}
after.weight = () => {
  bindCommon();
  const inp = $('#wLog');
  document.querySelectorAll('[data-wstep]').forEach(b => b.addEventListener('click', () => { inp.value = r1(+inp.value + .1 * +b.dataset.wstep); }));
  $('#wSave').addEventListener('click', () => { const v = +inp.value, kg = toKg(v); if (!v || kg < 25 || kg > 350) return toast('Please enter a realistic weight'); const k = dkey(); S.logs.weights = S.logs.weights.filter(w => w.d !== k); S.logs.weights.push({ d: k, kg }); S.logs.weights.sort((a, b) => a.d < b.d ? -1 : 1); S.profile.wkg = kg; save(); render(); toast('Weight saved · BMI ' + r1(kg / (S.profile.hcm / 100) ** 2)); });
  const sg = () => { const v = +$('#wGoal').value; if (!v) { S.profile.target = null; } else { const kg = toKg(v); if (kg < 30 || kg > 300) return toast('Please enter a realistic goal'); S.profile.target = kg; } save(); render(); toast('Goal saved'); };
  $('#wGoalSave').addEventListener('click', sg); $('#wGoalBtn')?.addEventListener('click', () => $('#wGoal').focus());
  document.querySelectorAll('[data-wr]').forEach(b => b.addEventListener('click', () => { wRange = +b.dataset.wr; render(); }));
  document.querySelectorAll('[data-wdel]').forEach(b => b.addEventListener('click', () => { if (b.dataset.c) { S.logs.weights = S.logs.weights.filter(w => w.d !== b.dataset.wdel); const l = S.logs.weights[S.logs.weights.length - 1]; if (l) S.profile.wkg = l.kg; save(); render(); } else { b.dataset.c = 1; b.textContent = 'Delete?'; } }));
};

/* ---------- Experts ---------- */
function vExperts() {
  return `<section class="stack"><div class="row between"><h1>Talk to an expert</h1><button class="btn ghost sm" data-tab="today">Done</button></div>
    <div class="hero" style="${bgph('tExpert', 900)};min-height:230px"><span class="top2"><span class="glass">1:1 on WhatsApp</span></span><h2>Real people behind your plan</h2><span class="small muted">A personal coach, a dietitian and a sports doctor, one tap away.</span></div>
    ${expertsCard('Choose who to talk to', 'Tap one to open WhatsApp. Your age, goal, diet and health notes are filled in for you, so you just press send.')}
    <div class="card"><h3>When to see the doctor first</h3><p class="small muted">Chest pain, dizziness or fainting during exercise, a heart condition, very high blood pressure, pregnancy, or a recent injury or surgery. For an emergency, call your local emergency number instead.</p></div></section>`;
}
after.experts = () => bindCommon();

/* ---------- Water reminders ---------- */
const getWr = () => (S.waterRem ||= { on: true, every: 60, from: '08:00', to: '22:00' });
// clear hammered-glass pitcher, water level 0..1
function pitcher(id, lvl, wid, to) {
  const body = 'M8 30L22 26L86 24C88 34 90 40 94 50C104 74 110 100 108 126C106 146 96 154 80 154L36 154C20 154 10 146 10 126C8 100 14 74 24 54C28 46 26 38 20 34Z';
  return `<svg class="pitcher" viewBox="0 0 132 160" aria-hidden="true"><defs><clipPath id="${id}c"><path d="${body}"/></clipPath>
    <pattern id="${id}h" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="3.2" fill="none" stroke="#fff" stroke-opacity=".1"/></pattern>
    <linearGradient id="${id}w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8fdcff" stop-opacity=".75"/><stop offset="1" stop-color="#2b9be8" stop-opacity=".85"/></linearGradient>
    <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".25" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="M92 48C122 44 130 58 125 94C122 114 114 122 104 124" fill="none" stroke="#cfefff" stroke-opacity=".55" stroke-width="10" stroke-linecap="round"/>
    <path d="M92 48C122 44 130 58 125 94C122 114 114 122 104 124" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>
    <path d="${body}" fill="#ffffff0c"/>
    <g clip-path="url(#${id}c)"><g class="pw" ${wid ? `id="${wid}" data-to="${to}"` : ''} style="transform:translateY(${(1 - lvl) * 112}px)"><path d="M-40 42q8-5 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0V170H-40z" fill="url(#${id}w)" class="pwv"/><rect x="34" y="60" width="16" height="16" rx="3" fill="#fff" fill-opacity=".22" transform="rotate(14 42 68)"/><rect x="60" y="72" width="14" height="14" rx="3" fill="#fff" fill-opacity=".18" transform="rotate(-10 67 79)"/></g>
      <rect width="132" height="160" fill="url(#${id}h)"/><rect width="132" height="160" fill="url(#${id}s)"/></g>
    <path d="${body}" fill="none" stroke="#cfefff" stroke-opacity=".85" stroke-width="3" stroke-linejoin="round"/>
    <path d="M24 44H92" stroke="#cfefff" stroke-opacity=".5" stroke-width="2"/>
    <path d="M22 26C30 12 78 10 86 24Z" fill="#ffffff14" stroke="#cfefff" stroke-opacity=".8" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="47" y="6" width="14" height="10" rx="3" fill="#ffffff1a" stroke="#cfefff" stroke-opacity=".8" stroke-width="2"/></svg>`;
}
const tumbler = id => `<svg viewBox="0 0 60 80"><defs><clipPath id="${id}"><path d="M8 6h44l-5 68H13z"/></clipPath><pattern id="${id}h" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="2.4" fill="none" stroke="#fff" stroke-opacity=".12"/></pattern></defs><g clip-path="url(#${id})"><rect class="pf-w" x="0" y="0" width="60" height="80"/><path class="pf-wave" d="M-60 0q7.5-5 15 0t15 0 15 0 15 0 15 0 15 0 15 0 15 0 15 0V20h-120z"/><rect width="60" height="80" fill="url(#${id}h)"/></g><path d="M8 6h44l-5 68H13z" fill="#ffffff0a" stroke="#cfefff" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 14l3 52" stroke="#fff" stroke-opacity=".3" stroke-width="2.5" stroke-linecap="round"/><path d="M13 74h34" stroke="#cfefff" stroke-width="4" stroke-opacity=".5"/></svg>`;
function pourFx(n) {
  // the pitcher lifts up, tilts and pours into the glass, then goes back down
  const e = document.createElement('div'); e.className = 'pourfx'; e.setAttribute('aria-hidden', 'true');
  e.innerHTML = `<div class="pf-stage"><div class="pf-glass">${tumbler('pfc')}</div><span class="pf-stream"></span><div class="pf-jar">${pitcher('pj', .8)}</div></div><b class="num">+${n * 250} ml</b>`;
  document.body.appendChild(e); setTimeout(() => e.remove(), 2700);
}
function waterRemCard() {
  const w = getWr(), lg = S.logs.food[dkey(new Date())] || {}, nx = nextDrinkAt();
  const timeIn = (id, v, l) => `<label class="tbox" for="${id}"><span class="small muted">${l}</span><input type="time" id="${id}" value="${v}"></label>`;
  return `<div class="card stack"><div class="row between"><h3>Drink reminders</h3>${w.on && nx ? `<span class="tag num">Next ${nx.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>` : ''}</div>
    <label class="row" style="gap:10px;cursor:pointer;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="wrOn" ${w.on ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--sky)"><span><b>Remind me to drink water</b><br><span class="small muted">If you haven’t logged a glass for a while, a small glass appears at the bottom of the screen. Tap it when you’ve had a drink.</span></span></label>
    ${w.on ? `<label class="f">Remind me every</label><div class="row">${[30, 45, 60, 90, 120].map(m => `<button class="chip ${w.every === m ? 'on' : ''}" data-wre="${m}">${m < 60 ? m + ' min' : m / 60 + ' h'}</button>`).join('')}</div>
    <div class="grid g2">${timeIn('wrFrom', w.from, 'From')}${timeIn('wrTo', w.to, 'Until')}</div>
    <button class="btn ghost block" id="wrTest">Show a reminder now</button>
    <button class="btn ghost block" id="wrCal">${icon('M7 3v3M17 3v3M4 8h16M5 5h14v15H5z')} Add reminders to my phone calendar</button>
    <p class="small muted">In-app reminders work while FitMe AI is open. The calendar option alerts you even when the app is closed.</p>` : ''}</div>`;
}
const APP_T = Date.now();
function nextDrinkAt() {
  const w = getWr(), d = new Date(), lg = S.logs.food[dkey(d)] || {}, at = t => { const [h, m] = t.split(':').map(Number), x = new Date(d); x.setHours(h, m, 0, 0); return x; };
  const from = at(w.from), to = at(w.to), n = new Date(Math.max(Math.max(lg.last || 0, from.getTime(), APP_T) + w.every * 60000, S.wrSnooze || 0));
  return n > to ? null : n;
}
function bindWaterRem() {
  const w = getWr(), r = () => { save(); render(); };
  $('#wrOn')?.addEventListener('change', async e => { w.on = e.target.checked; if (w.on && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (er) {} } toast(w.on ? 'Water reminders on' : 'Water reminders off'); r(); });
  document.querySelectorAll('[data-wre]').forEach(b => b.addEventListener('click', () => { w.every = +b.dataset.wre; r(); }));
  [['wrFrom', 'from'], ['wrTo', 'to']].forEach(([id, k]) => $('#' + id)?.addEventListener('change', e => { if (e.target.value) { w[k] = e.target.value; r(); } }));
  $('#wrTest')?.addEventListener('click', () => drinkPrompt(true));
  $('#wrCal')?.addEventListener('click', () => {
    const p = n => String(n).padStart(2, '0'), d = new Date(), ds = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`, [fh, fm] = w.from.split(':').map(Number), [th, tm] = w.to.split(':').map(Number);
    const ev = []; for (let m = fh * 60 + fm; m <= th * 60 + tm; m += w.every) { const t = `${p(Math.floor(m / 60))}${p(m % 60)}00`; ev.push(`BEGIN:VEVENT\r\nUID:fitme-water-${t}@fitme\r\nDTSTAMP:${ds}T000000\r\nDTSTART:${ds}T${t}\r\nDURATION:PT5M\r\nRRULE:FREQ=DAILY\r\nSUMMARY:💧 Drink a glass of water\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Drink a glass of water\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT`); }
    const b = new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//FitMe//Water//EN\r\n${ev.join('\r\n')}\r\nEND:VCALENDAR\r\n`], { type: 'text/calendar' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'FitMe-water-reminders.ics'; document.body.appendChild(a); a.click(); a.remove(); toast(`${ev.length} daily reminders ready: open the file to add them`);
  });
}
function drinkPrompt(test) {
  if ($('.sipnudge')) return;
  const mt = metrics(S.profile), k = dkey(new Date()), lg = (S.logs.food[k] ||= { eaten: [], water: 0 }), g = Math.round(mt.water / .25);
  const e = document.createElement('div'); e.className = 'sipnudge'; e.setAttribute('role', 'status');
  e.innerHTML = `<button class="sn-main" aria-label="I drank a glass of water"><span class="sn-glass">${tumbler('snc')}<i class="sn-drop"></i></span><span class="sn-txt"><b>Time to sip 💧</b><span>${lg.water} of ${g} glasses · tap when done</span></span></button><button class="sn-x" aria-label="Remind me in 15 minutes">✕</button>`;
  document.body.appendChild(e);
  const close = () => { e.classList.add('out'); setTimeout(() => e.remove(), 350); };
  e.querySelector('.sn-main').addEventListener('click', () => { WP[k] = lg.water; lg.water++; lg.last = Date.now(); S.wrSnooze = 0; save(); close(); if (location.hash.slice(1) === 'food' && foodOff === 0) render(); else { delete WP[k]; pourFx(1); } toast('Nice! ' + lg.water + ' of ' + g + ' glasses'); });
  e.querySelector('.sn-x').addEventListener('click', () => { S.wrSnooze = Date.now() + 15 * 60000; save(); close(); });
  if (!test) { try { navigator.vibrate?.(60); if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Time for a glass of water 💧', { body: `You’ve had ${lg.water} of ${g} glasses today.`, icon: 'apple-touch-icon.png' }); } catch (er) {} }
}
setInterval(() => {
  if (!S.profile || !S.waterRem?.on) return;
  const mt = metrics(S.profile), lg = S.logs.food[dkey(new Date())] || {}, n = nextDrinkAt();
  if ((lg.water || 0) >= Math.round(mt.water / .25) || !n || Date.now() < n.getTime()) return;
  S.wrSnooze = Date.now() + S.waterRem.every * 60000; save(); drinkPrompt(false);
}, 30000);

/* ---------- Devices ---------- */
const DEV = [
  ['Apple Watch','Apple Health',['On your iPhone, open the Health app and tap your profile picture.','Tap Export All Health Data, then Export.','Save export.zip to Files (or AirDrop it to your computer).','Upload the zip here. Big exports can take a minute.'],'.zip,.xml'],
  ['Fitbit','Fitbit / Google',['Go to Google Takeout (takeout.google.com) and select only Fitbit, or use Data export in Fitbit settings.','Download and unzip the archive.','Upload the zip, or the steps, resting_heart_rate and sleep JSON files from the Global Export Data folder.'],'.zip,.json,.csv'],
  ['WHOOP','WHOOP',['In the WHOOP app, open Profile, then App Settings, then Data Export.','WHOOP emails you a zip.','Upload the zip or physiological_cycles.csv. FitMe AI uses your recovery, HRV, resting HR, sleep and strain.'],'.zip,.csv'],
  ['Garmin','Garmin Connect',['On connect.garmin.com open Reports, pick Steps, Sleep, Resting Heart Rate or HRV Status.','Choose a 4-week range and tap Export to CSV.','Upload one or more CSV files.'],'.csv,.zip'],
  ['Oura','Oura',['Sign in at the Oura web dashboard and open Data Export.','Download the CSV of your daily data.','Upload it. Readiness, sleep, HRV and resting HR are used.'],'.csv,.zip'],
  ['Mi Band / Amazfit','Zepp / Mi Fitness',['In the Zepp or Mi Fitness app, open Profile, then Settings, then Export data (or request it from your account privacy page).','Download the zip.','Upload the zip or its activity and sleep CSV files.'],'.zip,.csv'],
  ['Samsung Galaxy Watch','Samsung Health',['In Samsung Health, open Settings and choose Download personal data.','Copy the folder to your computer.','Upload the step, sleep and heart-rate CSV files.'],'.csv,.zip'],
  ['Any other band','Spreadsheet',['Export a CSV with a date column plus any of: steps, sleep hours, resting heart rate, HRV, recovery, active calories, weight.','Upload it; FitMe AI matches the columns by name.'],'.csv'],
];
function spark(k, label, unit, fmt) {
  const pts = WEAR.series(S.wear.days, k, 14), vals = pts.map(p => p.v).filter(v => isFinite(v));
  if (!vals.length) return '';
  const mx = Math.max(...vals), mn = Math.min(...vals) * (k === 'steps' || k === 'active' ? 0 : 0.85), last = vals[vals.length - 1];
  return `<div class="card"><div class="row between"><b>${label}</b><span class="num">${fmt ? fmt(last) : last}${unit}</span></div>
    <div class="bars" style="height:70px;gap:3px;margin-top:8px">${pts.map(p => `<div title="${p.d}"><i class="${isFinite(p.v) ? '' : 'z'}" style="height:${isFinite(p.v) ? Math.max(6, (p.v - mn) / ((mx - mn) || 1) * 100) : 4}%"></i></div>`).join('')}</div><p class="small muted">Last 14 days</p></div>`;
}
function vDevices() {
  const rd = readiness(), srcs = S.wear.sources, n = Object.keys(S.wear.days).length, td = S.wear.days[dkey()] || {};
  return `<section class="stack"><h1>Watches and bands</h1><p class="muted">FitMe AI reads your sleep, resting heart rate, HRV, steps, recovery and active calories, works out a daily readiness score, and adjusts your workout and food to match.</p>
    ${rd ? readyCard(rd, false) : ''}
    ${n ? `<div class="grid g2">${spark('sleep', 'Sleep', ' h')}${spark('rhr', 'Resting heart rate', ' bpm')}${spark('hrv', 'HRV', ' ms')}${spark('steps', 'Steps', '', v => Math.round(v).toLocaleString())}${spark('rec', 'Recovery', '%')}${spark('active', 'Active energy', ' kcal', v => Math.round(v))}</div>` : ''}
    <div class="card stack"><h3>Today’s check-in</h3><p class="small muted">No watch, or it didn’t sync? Enter what you know; even just sleep and how you feel is enough.</p>
      <form id="ci2" class="grid g3">${[['sleep','Sleep (hours)',td.sleep,'.1'],['rhr','Resting HR (bpm)',td.rhr,'1'],['hrv','HRV (ms)',td.hrv,'1'],['steps','Steps',td.steps,'1'],['energy','Energy 1 to 5',td.energy,'1'],['sore','Soreness 1 to 5',td.sore,'1']].map(([k, l, v, st]) => `<div><label class="f" for="w_${k}">${l}</label><input class="in" id="w_${k}" name="${k}" type="number" inputmode="decimal" step="${st}" min="0" value="${v ?? ''}"></div>`).join('')}
      <button class="btn" style="grid-column:1/-1">Save check-in</button></form></div>
    <h2>Connect a device</h2>
    <p class="small muted">Upload your device’s data export and FitMe AI reads it on your device. Re-import any time to refresh.</p>
    <p class="small" id="impMsg" role="status"></p>
    <div class="grid g2">${DEV.map(([nm, via, steps, acc], i) => { const s2 = srcs.filter(s => s.n === via || s.n === nm).slice(-1)[0]; return `<div class="card stack"><div class="row between"><h3>${nm}</h3>${s2 ? '<span class="tag lime">Imported</span>' : `<span class="tag">${via}</span>`}</div>
      <details><summary class="small">How to export</summary><ol class="steps small">${steps.map(x => `<li>${x}</li>`).join('')}</ol></details>
      <label class="btn ${s2 ? 'ghost' : ''} sm" for="imp${i}" style="cursor:pointer">${s2 ? 'Import newer data' : 'Upload export'}</label><input class="hide" type="file" id="imp${i}" data-imp="${esc(via)}" multiple accept="${acc}"></div>`; }).join('')}</div>
    ${srcs.length ? `<div class="card"><h3>Imported</h3><div class="list" style="margin-top:6px">${srcs.slice(-6).reverse().map(s => `<div><span class="grow"><b>${esc(s.n)}</b><br><span class="small muted">${esc(s.at)} · ${s.c} days</span></span></div>`).join('')}</div><button class="btn ghost sm" id="wClear" style="margin-top:8px">Delete all watch data</button></div>` : ''}
    <div class="card"><h3>About live sync</h3><p class="small muted">Right now FitMe AI works from your exports and daily check-ins. Automatic background syncing from Apple Watch needs a native iPhone app, and Fitbit, WHOOP, Garmin and Oura need a sign-in link to their services. Both can be added in a later version.</p></div></section>`;
}
after.devices = () => {
  bindActs();
  $('#ci2').addEventListener('submit', e => { e.preventDefault(); const o = {}; new FormData(e.target).forEach((v, k) => { if (v !== '') o[k] = +v; }); if (o.energy) o.energy = Math.min(5, Math.max(1, o.energy)); if (o.sore) o.sore = Math.min(5, Math.max(1, o.sore)); const k = dkey(); S.wear.days[k] = Object.assign(S.wear.days[k] || {}, o); if (!S.wear.sources.some(s => s.n === 'Daily check-in')) S.wear.sources.push({ n: 'Daily check-in', at: k, c: 1 }); save(); render(); toast('Check-in saved'); });
  $('#wClear')?.addEventListener('click', e => { if (!e.target.dataset.c) { e.target.dataset.c = 1; e.target.textContent = 'Tap again to delete'; return; } S.wear = { days: {}, sources: [] }; save(); render(); });
  document.querySelectorAll('[data-imp]').forEach(inp => inp.addEventListener('change', async () => {
    const files = [...inp.files]; if (!files.length) return; const msg = $('#impMsg'); msg.style.color = '';
    try {
      const r = await WEAR.importFiles(files, t => { msg.textContent = t; });
      if (!r.count) { msg.textContent = 'No daily health data found in that file. Check the export steps for your device and try again.'; msg.style.color = 'var(--coral)'; return; }
      WEAR.merge(S.wear.days, r.days);
      const keys = Object.keys(S.wear.days).sort(); while (keys.length > 120) delete S.wear.days[keys.shift()];
      const nm = r.source === 'Imported file' ? inp.dataset.imp : r.source;
      S.wear.sources.push({ n: nm, at: dkey(), c: r.count }); if (S.wear.sources.length > 20) S.wear.sources = S.wear.sources.slice(-20);
      save(); render(); toast(`Imported ${r.count} days from ${nm}`);
    } catch (er) { msg.textContent = 'Import failed: ' + (er.message || er); msg.style.color = 'var(--coral)'; }
  }));
};

/* ---------- Train ---------- */
function vTrain() {
  const segs = [['plan','My plan'],['programs','Home programs'],['muscles','By muscle'],['boxing','Boxing'],['yoga','Yoga'],['classes','Classes'],['library','Exercise library']];
  let body = '';
  if (trainSeg === 'plan') {
    const now = new Date(), start = addDays(now, -now.getDay());
    const sd = addDays(start, selDay), d = dayPlan(sd);
    body = `<div class="week">${Array.from({ length: 7 }, (_, i) => { const x = addDays(start, i), pl = buildPlan(S.profile)[i]; return `<button class="${i === selDay ? 'on' : ''}" data-day="${i}" aria-label="${DOW[i]}">${DOW[i]}<b>${x.getDate()}</b><span class="dot ${pl.kind === 'rest' ? 'r' : ''}"></span></button>`; }).join('')}</div>
    <div class="hero" style="${bgph(photoFor(d), 900)};min-height:240px"><div class="top2"><span class="glass">${DOW[selDay]} ${sd.getDate()}</span>${d.kind !== 'rest' ? `<span class="glass num">⏱ ${dayMinutes(d)} min</span>` : ''}</div><h2>${esc(d.title)}</h2><p class="muted">${esc(d.focus)}</p>${d.kind !== 'rest' ? `<button class="play" id="startSel" style="margin-top:14px">Start workout ${PLAYI}</button>` : ''}</div>
    <div class="card stack">
      ${d.items ? `<div class="list">${d.items.map(it => { const e = exById(it.id); return `<button data-ex="${e.id}" style="background:none;border:0;border-top:1px solid var(--line);text-align:left;width:100%"><span class="thumb" style="color:var(--limeInk)">${fig(figKey(e.id, e.p))}</span><span class="grow"><b>${esc(e.n)}</b><br><span class="small muted">${esc(e.m)}${it.rpe ? ' · ' + esc(it.rpe) : ''}</span></span><span class="tag num">${rxText(it)}</span></button>`; }).join('')}</div>
        <p class="small muted">Includes a 5-minute warm-up and 4-minute cool-down. Rest ${d.items[0].rest}s between sets on the first exercise.</p>` : ''}
      ${d.kind === 'yoga' ? flowList(d.flow) : ''}${d.kind === 'class' ? classList(d.cls) : ''}${d.kind === 'rest' ? `<p>Recovery is when you get fitter. Walk, stretch and sleep ${S.profile.sleep < 7 ? 'a little more than your current ' + S.profile.sleep + ' hours' : 'well'}.</p><div class="row"><button class="btn ghost" data-flow="bedtime">Bedtime yoga</button><button class="btn ghost" data-cls="mobility">Mobility reset</button></div>` : ''}
    </div>
    <p class="small muted">Plan built for: ${esc(GOALS[S.profile.goal].n)}, ${esc(LEVELS[S.profile.lvl].n.toLowerCase())}, ${esc(WHERE[S.profile.where].n.toLowerCase())}, ${S.profile.days} days a week. <a href="#onboard" style="color:inherit" id="redo">Change answers</a></p>`;
  }
  if (trainSeg === 'programs') body = progTrain();
  if (trainSeg === 'muscles') {
    const m = D.muscles.find(x => x.id === selMus) || D.muscles[0], w = muscleWorkout([m.id], S.profile), p = S.profile;
    const techs = [...new Set(m.ex.map(x => x[4]).filter(Boolean))];
    body = `<div class="grid wide2"><div class="card"><div class="row between"><h3>Tap a muscle</h3><span class="small muted">Front · Back</span></div>${bodyMap(m.id)}
      <div class="row" style="gap:6px;margin-top:8px">${D.muscles.map(x => `<button class="chip ${x.id === m.id ? 'on' : ''}" data-mus="${x.id}">${x.n}</button>`).join('')}</div></div>
      <div class="card stack"><div class="row between"><div><span class="tag lime">Advanced</span><h2 style="margin-top:6px">${m.title}</h2><p class="muted small">${m.note} · about ${dayMinutes(w)} min</p></div><button class="btn" id="startMus">Start</button></div>
      ${p.lvl < 3 ? `<p class="small" style="color:var(--coral)">${p.lvl === 1 ? 'You’re a beginner, so FitMe AI trims sets, removes intensity techniques and leaves out the hardest moves. Build up for 3 to 6 months first.' : 'Intermediate: intensity techniques are switched off. Hit the rep ranges with 1 to 2 reps in reserve.'}</p>` : ''}
      ${p.where !== 'g' ? '<p class="small muted">Some moves need a gym, so the home version is shorter.</p>' : ''}
      <div class="list">${w.items.map(it => { const e = exById(it.id); return `<button data-ex="${e.id}" style="background:none;border:0;border-top:1px solid var(--line);text-align:left;width:100%"><span class="thumb" style="color:var(--limeInk)">${fig(figKey(e.id, e.p))}</span><span class="grow"><b>${esc(e.n)}</b><br><span class="small muted">${it.rest}s rest${it.tech ? ' · <b style="color:var(--limeInk)">' + D.techniques[it.tech][0] + '</b>' : ''}</span></span><span class="tag num">${it.sets} × ${esc(it.reps)}</span></button>`; }).join('') || '<p class="muted">No exercises fit your equipment and health answers for this muscle.</p>'}</div></div></div>
      ${techs.length && p.lvl === 3 ? `<div class="card"><h3>Intensity techniques in this workout</h3><div class="list">${techs.map(t => `<div><span class="grow"><b>${D.techniques[t][0]}</b><br><span class="small">${D.techniques[t][1]}</span></span></div>`).join('')}</div></div>` : ''}
      <div class="card stack"><h3>Body-part split</h3><p class="small muted">Train each muscle once a week with high volume, the classic bodybuilding approach. ${p.days < 4 ? 'Needs 4 or more training days; change your schedule in your answers.' : p.where !== 'g' ? 'Works best with a gym.' : ''}</p>
        ${p.days >= 4 ? `<div class="list">${D.splits[p.days].map((d, i) => `<div><b style="width:42px">${DOW[DAYSETS[p.days][i]]}</b><span class="grow">${d.map(id => D.muscles.find(x => x.id === id).n).join(' + ')}</span></div>`).join('')}</div>
        <button class="btn ${p.split === 'bodypart' ? 'ghost' : ''}" id="splitBtn">${p.split === 'bodypart' ? 'Switch back to my standard plan' : 'Use this split as my weekly plan'}</button>` : ''}</div>`;
  }
  if (trainSeg === 'yoga') {
    const av = avoidSet(S.profile, metrics(S.profile));
    body = `<div class="grid g2">${D.flows.map(f => { const min = Math.round(f.seq.reduce((a, x) => a + x[1], 0) / 60); return `<div class="card stack"><div class="cph" style="${bgph(FLOWPH[f.id] || 'yoga', 600)}"></div><div class="row between"><span class="tag">${f.lvl}</span><span class="tag num">${min} min</span></div><div class="row" style="flex-wrap:nowrap"><div class="grow"><h3>${f.n}</h3><p class="small muted">${f.mood} · ${f.seq.length} poses</p></div><span class="thumb" style="color:var(--limeInk)">${fig(figFor[f.seq[2][0]])}</span></div><button class="btn sm" data-flow="${f.id}">Start flow</button></div>`; }).join('')}</div>
    <div class="card stack"><h3>Box breathing</h3><p class="small muted">Breathe in 4, hold 4, out 4, hold 4. Calms your heart rate before bed or a heavy lift.</p><div style="display:grid;place-items:center;height:200px"><div id="breath" style="width:160px;height:160px;border-radius:50%;background:radial-gradient(circle,var(--lime),color-mix(in srgb,var(--lime) 30%,transparent));display:grid;place-items:center;font-weight:800;color:#0d1408;transform:scale(.6);transition:transform 4s ease-in-out">Ready</div></div><button class="btn ghost" id="breathBtn">Start breathing</button></div>
    <h3>Pose guide</h3><div class="grid g2">${D.yoga.map(y => `<details class="card"><summary><span class="row" style="flex-wrap:nowrap;display:inline-flex"><span class="thumb" style="color:var(--limeInk)">${fig(figFor[y.id])}</span><span><b>${y.n}</b><br><span class="small muted">${y.sk}</span></span></span></summary><ol class="steps">${y.steps.map(s => `<li>${s}</li>`).join('')}</ol><p class="small"><b>Benefit:</b> ${y.benefit}</p>${y.avoid.some(a => av.has(a) || S.profile.cond.includes(a)) ? '<p class="small" style="color:var(--coral)"><b>Take care:</b> modify or skip this one given your health answers.</p>' : ''}</details>`).join('')}</div>`;
  }
  if (trainSeg === 'boxing') {
    const av = avoidSet(S.profile, metrics(S.profile)), bxs = D.classes.filter(c => c.box);
    body = `<div class="hero" style="${bgph('boxHero', 900)};min-height:230px"><div class="top2"><span class="glass">Boxing</span><span class="glass">${bxs.length} programs</span></div><h2>Box like a fighter</h2><p class="muted">Technique, bag rounds and fight conditioning with a voice coach calling your combos.</p></div>
    <div class="card"><h3>Punch numbers</h3><p class="small muted">Your coach calls combos by number. Learn these and you can follow any round.</p>
      <div class="pnum">${D.boxTech.filter(t => t.num).map(t => `<button data-bt="${t.id}"><b>${t.num}</b><span>${t.n}</span></button>`).join('')}</div></div>
    <div class="sectionh"><h3>Programs</h3><span class="small muted">Voice combo caller: turn on Voice in the player</span></div>
    <div class="grid meals">${bxs.map(c => { const bad = c.hi && (av.has('hi') || av.has('impact')); return `<div class="card stack"><div class="cph" style="${bgph(CLSPH[c.id] || 'box', 600)}"></div><div class="row between"><span class="tag lime">${c.lvl}</span><span class="tag num">${c.min} min</span></div><h3>${c.n}</h3><p class="small muted">${esc(c.gear)} · ${c.block.filter(x => /^Round/.test(x[0])).length ? c.block.filter(x => /^Round/.test(x[0])).length + ' rounds' : c.rounds + ' circuits of ' + c.block.length + ' moves'}</p>${bad ? '<p class="small" style="color:var(--coral)">High intensity: not advised with your health answers. Start with Boxing fundamentals.</p>' : ''}<button class="btn sm ${bad ? 'ghost' : ''}" data-cls="${c.id}">Start</button></div>`; }).join('')}</div>
    <div class="sectionh"><h3>Technique guide</h3></div>
    <div class="grid meals">${D.boxTech.map(t => `<details class="card" id="bt_${t.id}"><summary><span class="row" style="flex-wrap:nowrap;display:inline-flex"><span class="thumb" style="color:var(--limeInk)">${fig(t.fig)}</span><span><b>${t.num ? t.num + ' · ' : ''}${t.n}</b><br><span class="small muted">${esc(t.cue)}</span></span></span></summary><ol class="steps">${t.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="small" style="color:var(--coral)"><b>Avoid:</b> ${esc(t.mistake)}</p></details>`).join('')}</div>
    <div class="card"><h3>Gear and safety</h3><ul class="steps small">${D.boxSafety.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${S.profile.cond.includes('shoulder') ? '<p class="small" style="color:var(--coral)">You noted a shoulder issue: keep punches at 60% power, skip hooks if they hurt, and stop on any sharp pain.</p>' : ''}</div>`;
  }
  if (trainSeg === 'classes') {
    const av = avoidSet(S.profile, metrics(S.profile));
    body = `<div class="card row between"><div class="grow"><h3>Want a real coach?</h3><p class="small muted">Join live video classes or book a private 1:1.</p></div><button class="btn sm" data-tab="live">See live sessions</button></div><p class="muted">Follow-along sessions led by your coach, with timers and voice cues. Turn on voice in the player.</p><div class="grid g2">${D.classes.map(c => { const bad = c.hi && (av.has('hi') || av.has('impact')); return `<div class="card stack"><div class="cph" style="${bgph(CLSPH[c.id] || 'home', 600)}"></div><div class="row between"><span class="tag lime">${c.tag}</span><span class="tag num">${c.min} min</span></div><div class="row" style="flex-wrap:nowrap"><div class="grow"><h3>${c.n}</h3><p class="small muted">${c.lvl} · ${c.rounds} round${c.rounds > 1 ? 's' : ''} of ${c.block.length} moves</p></div><span class="thumb" style="color:var(--limeInk)">${fig(c.box ? { box_fund: 'guard', box_bag: 'cross', box_hiit: 'hook', box_fight: 'upper' }[c.id] : moveFig(c.block[0][0]))}</span></div>${bad ? '<p class="small" style="color:var(--coral)">High-impact: not in your plan for safety. Try Low-impact cardio instead.</p>' : ''}<button class="btn sm ${bad ? 'ghost' : ''}" data-cls="${c.id}">Join class</button></div>`; }).join('')}</div>`;
  }
  if (trainSeg === 'library') {
    const pats = [['all','All'],['squat','Squat'],['hinge','Hinge'],['lunge','Lunge'],['hpush','Push'],['vpush','Press'],['hpull','Row'],['vpull','Pull-down'],['bi','Biceps'],['tri','Triceps'],['core','Core'],['cardio','Cardio']];
    const q = libQ.toLowerCase();
    const list = D.ex.filter(e => (libP === 'all' || e.p === libP || (libP === 'hpush' && e.p === 'hpush2') || (libP === 'vpush' && e.p === 'delt') || (libP === 'hpull' && e.p === 'rear') || (libP === 'squat' && e.p === 'quad')) && (!q || (e.n + ' ' + e.m).toLowerCase().includes(q)));
    body = `<input class="in" id="libQ" type="search" placeholder="Search ${D.ex.length} exercises" value="${esc(libQ)}"><div class="seg" style="margin-top:10px">${pats.map(([k, n]) => `<button class="${libP === k ? 'on' : ''}" data-libp="${k}">${n}</button>`).join('')}</div>
    <div class="card"><div class="list">${list.map(e => `<button data-ex="${e.id}" style="background:none;border:0;border-top:1px solid var(--line);text-align:left;width:100%"><span class="thumb" style="color:var(--limeInk)">${fig(figKey(e.id, e.p))}</span><span class="grow"><b>${esc(e.n)}</b><br><span class="small muted">${esc(e.m)} · ${LEVELS[e.lvl].n}</span></span>${e.track ? '<span class="tag lime">AI form</span>' : ''}</button>`).join('') || '<p class="muted">No exercises match.</p>'}</div></div>`;
  }
  return `<section class="stack"><h1>Train</h1><div class="seg">${segs.map(([k, n]) => `<button class="${trainSeg === k ? 'on' : ''}" data-seg="${k}">${n}</button>`).join('')}</div>${body}</section>`;
}
function bodyMap(sel) {
  const E2 = (id, cx, cy, rx, ry) => `<ellipse data-mus="${id}" tabindex="0" role="button" aria-label="${id}" class="mz ${sel === id ? 'on' : ''}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
  const sil = ox => `<g transform="translate(${ox} 0)" class="sil"><circle cx="60" cy="30" r="14"/><rect x="40" y="46" width="40" height="88" rx="16"/><rect x="18" y="54" width="16" height="72" rx="8"/><rect x="86" y="54" width="16" height="72" rx="8"/><rect x="40" y="126" width="18" height="110" rx="9"/><rect x="62" y="126" width="18" height="110" rx="9"/></g>`;
  const front = `<g>${E2('shoulders',40,60,9,8)}${E2('shoulders',80,60,9,8)}${E2('chest',51,72,10,8)}${E2('chest',69,72,10,8)}${E2('biceps',26,82,6,12)}${E2('biceps',94,82,6,12)}${E2('forearms',26,110,6,13)}${E2('forearms',94,110,6,13)}<rect data-mus="abs" tabindex="0" role="button" aria-label="abs" class="mz ${sel === 'abs' ? 'on' : ''}" x="51" y="84" width="18" height="40" rx="6"/>${E2('quads',49,160,8,24)}${E2('quads',71,160,8,24)}${E2('calves',49,208,6,16)}${E2('calves',71,208,6,16)}</g>`;
  const back = `<g transform="translate(130 0)">${E2('traps',60,54,14,6)}${E2('shoulders',40,62,8,7)}${E2('shoulders',80,62,8,7)}${E2('back',50,86,9,20)}${E2('back',70,86,9,20)}${E2('triceps',26,84,6,12)}${E2('triceps',94,84,6,12)}${E2('glutes',50,134,9,9)}${E2('glutes',70,134,9,9)}${E2('hams',49,168,8,20)}${E2('hams',71,168,8,20)}${E2('calves',49,208,6,16)}${E2('calves',71,208,6,16)}</g>`;
  return `<svg class="bodymap" viewBox="0 0 250 245" role="group" aria-label="Body map">${sil(0)}${sil(130)}${front}${back}</svg>`;
}
function flowList(id) { const f = D.flows.find(f => f.id === id); return `<div class="list">${f.seq.map(([pid, s]) => { const y = D.yoga.find(y => y.id === pid); return `<div><span class="thumb" style="color:var(--limeInk)">${fig(figFor[pid])}</span><span class="grow"><b>${y.n}</b><br><span class="small muted">${y.sk}</span></span><span class="tag num">${s}s</span></div>`; }).join('')}</div><button class="btn block" data-flow="${id}">Start flow</button>`; }
function classList(id) { const c = D.classes.find(c => c.id === id); return `<div class="list">${c.block.map(([n, s]) => `<div><span class="thumb" style="color:var(--limeInk)">${fig(moveFig(n))}</span><b class="grow">${n}</b><span class="tag num">${s}s</span></div>`).join('')}</div><p class="small muted">${c.box ? `${esc(c.gear)}. Rest is shown after each round.` : `${c.rounds} round${c.rounds > 1 ? 's' : ''}, ${c.rest}s rest between moves.`}</p>`; }
after.train = () => {
  bindCommon();
  document.querySelectorAll('[data-seg]').forEach(b => b.addEventListener('click', () => { trainSeg = b.dataset.seg; render(); }));
  document.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => { selDay = +b.dataset.day; render(); }));
  document.querySelectorAll('[data-bt]').forEach(b => b.addEventListener('click', () => { const d2 = $('#bt_' + b.dataset.bt); if (d2) { d2.open = true; d2.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }));
  $('#startSel')?.addEventListener('click', () => { const now = new Date(); startDay(dayPlan(addDays(now, selDay - now.getDay()))); });
  document.querySelectorAll('[data-mus]').forEach(b => { b.addEventListener('click', () => { selMus = b.dataset.mus; render(); }); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selMus = b.dataset.mus; render(); } }); });
  $('#startMus')?.addEventListener('click', () => { const w = muscleWorkout([selMus], S.profile); if (w.items.length) startDay(w); });
  $('#splitBtn')?.addEventListener('click', () => { S.profile.split = S.profile.split === 'bodypart' ? '' : 'bodypart'; save(); toast(S.profile.split ? 'Body-part split is now your plan' : 'Back to your standard plan'); trainSeg = 'plan'; render(); });
  $('#redo')?.addEventListener('click', e => { e.preventDefault(); obInit(); go('onboard'); });
  document.querySelectorAll('[data-libp]').forEach(b => b.addEventListener('click', () => { libP = b.dataset.libp; render(); }));
  const lq = $('#libQ'); if (lq) lq.addEventListener('input', () => { libQ = lq.value; const pos = lq.selectionStart; render(); const n = $('#libQ'); n.focus(); n.setSelectionRange(pos, pos); });
  const bb = $('#breathBtn'); if (bb) { let t = 0, on = false; bb.addEventListener('click', () => {
    const el = $('#breath'); on = !on; bb.textContent = on ? 'Stop' : 'Start breathing'; clearInterval(t);
    if (!on) { el.style.transform = 'scale(.6)'; el.textContent = 'Ready'; return; }
    let ph = 0; const step = () => { const P2 = [['Breathe in', 1], ['Hold', 1], ['Breathe out', .6], ['Hold', .6]][ph % 4]; el.textContent = P2[0]; el.style.transform = `scale(${P2[1]})`; say(P2[0]); ph++; };
    step(); t = setInterval(() => { if (!document.body.contains(el)) { clearInterval(t); return; } step(); }, 4000); }); }
};
function showEx(id) {
  const e = exById(id), ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<div class="in2 stack"><div class="ovbar"><button class="backbtn" data-x aria-label="Back">${icon('M15 5l-7 7 7 7')}<span>Back</span></button><h2>${esc(e.n)}</h2></div>
    ${exStage(e)}
    <div class="row"><span class="tag">${esc(e.m)}</span><span class="tag">${LEVELS[e.lvl].n}</span><span class="tag">${[...e.eq].map(c => ({ g: 'Gym', d: 'Dumbbells', b: 'Bodyweight' })[c]).join(' · ')}</span></div>
    <div class="card"><h3>How to do it</h3><ol class="steps">${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
    <div class="grid g2"><div class="card"><h3>Coaching cues</h3><ul class="steps">${e.cues.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div><div class="card"><h3>Common mistakes</h3><ul class="steps">${e.mistakes.map(s => `<li>${esc(s)}</li>`).join('') || '<li>Rushing the reps</li>'}</ul></div></div>
    ${e.avoid.some(a => S.profile.cond.includes(a)) ? '<div class="card warn"><p>Given your health answers, keep this light and pain-free, or swap it for an easier option.</p></div>' : ''}
    ${e.track ? `<button class="btn block" data-form="${e.track}">Check my form with AI</button>` : ''}</div>`;
  document.body.appendChild(ov);
  window.FMMedia && FMMedia.wire(ov, fig(figKey(e.id, e.p), 'fig'));
  ov.querySelector('[data-x]').onclick = () => ov.remove();
  ov.querySelector('[data-form]')?.addEventListener('click', ev => { formEx = ev.target.dataset.form; ov.remove(); go('form'); });
}

/* ---------- Player (workouts, yoga, classes) ---------- */
let PL = null;
function stepsForDay(d) {
  if (d.kind === 'yoga') return flowSteps(d.flow);
  if (d.kind === 'class') return classSteps(d.cls);
  const st = [];
  D.warmup.forEach(([n, s]) => st.push({ type: 'time', name: n, sec: s, fig: moveFig(n), group: 'Warm-up' }));
  d.items.forEach((it, xi) => {
    const e = exById(it.id);
    for (let s = 1; s <= it.sets; s++) {
      st.push({ type: it.time ? 'time' : 'reps', name: e.n, sec: it.time, reps: it.reps, set: s, sets: it.sets, ex: e, fig: figKey(e.id, e.p), group: `Exercise ${xi + 1} of ${d.items.length}`, rpe: it.tech ? (s === it.sets ? 'Last set: ' + D.techniques[it.tech][1] : 'RPE 8 to 9') : it.rpe });
      const last = s === it.sets && xi === d.items.length - 1;
      if (!last) st.push({ type: 'rest', name: s === it.sets ? 'Rest, next: ' + exById(d.items[xi + 1].id).n : 'Rest', sec: s === it.sets ? Math.max(it.rest, 60) : it.rest, fig: 'breathe', group: 'Rest' });
    }
  });
  D.cooldown.forEach(([n, s]) => st.push({ type: 'time', name: n, sec: s, fig: moveFig(n), group: 'Cool-down' }));
  return st;
}
function flowSteps(id) { const f = D.flows.find(f => f.id === id); return f.seq.map(([pid, s], i) => { const y = D.yoga.find(y => y.id === pid); return { type: 'time', name: y.n, sub: y.sk, sec: s, fig: figFor[pid], group: `Pose ${i + 1} of ${f.seq.length}`, tips: y.steps }; }); }
function classSteps(id) {
  const c = D.classes.find(c => c.id === id), st = [];
  for (let r = 1; r <= c.rounds; r++) c.block.forEach((x, i) => {
    const [n, sec, rst, calls, tip] = x, last = r === c.rounds && i === c.block.length - 1;
    st.push({ type: 'time', name: n, sec, fig: moveFig(n), group: c.rounds > 1 ? `Round ${r} of ${c.rounds}` : c.box ? 'Boxing' : c.tag, calls: calls || null, tips: tip ? [tip] : null });
    const rs = rst ?? c.rest;
    if (rs && !last) st.push({ type: 'rest', name: 'Rest, next: ' + (c.block[i + 1] || c.block[0])[0], sec: rs, fig: 'breathe', group: 'Rest' });
  });
  return st;
}
function startDay(d) { if (!d || d.kind === 'rest') return; openPlayer(d.title, stepsForDay(d)); }
function startFlow(id) { openPlayer(D.flows.find(f => f.id === id).n, flowSteps(id)); }
function startClass(id) { openPlayer(D.classes.find(c => c.id === id).n, classSteps(id)); }
function openPlayer(title, steps) {
  PL = { title, steps, i: 0, t0: Date.now(), end: 0, paused: false, left: 0, log: [] };
  if (window.FMMedia) { FMMedia.keepAwake(true); FMMedia.set('workout', { active: true, paused: false, title, steps: steps.length, step: 1 }); }
  const ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'player'; document.body.appendChild(ov);
  plStep(0);
}
function plStep(i) {
  clearInterval(PL.tick);
  if (i >= PL.steps.length) return plFinish();
  PL.i = Math.max(0, i);
  const s = PL.steps[PL.i], ov = $('#player'), nxt = PL.steps[PL.i + 1];
  const pct = PL.i / PL.steps.length * 100;
  ov.innerHTML = `<div class="in2 stack">
    <div class="row between"><button class="btn ghost sm" id="plX">End</button><b>${esc(PL.title)}</b><button class="btn ghost sm" id="plV" aria-pressed="${voiceOn}">${voiceOn ? 'Voice on' : 'Voice off'}</button></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row between small muted"><span>${esc(s.group)}</span><span class="num">${PL.i + 1} / ${PL.steps.length}</span></div>
    <div class="row between small muted plstat"><span>Done <b class="num">${plDoneCount()}</b> of ${plWorkCount()} moves</span><span class="num">${mmss(plLeft())} left of ${mmss(plTotal())}</span></div>
    ${plStage(s, nxt)}
    ${plMediaBar()}
    <div id="plMini" class="plmini"></div>
    <div style="text-align:center"><h1>${esc(s.name)}</h1>${s.sub ? `<p class="muted">${esc(s.sub)}</p>` : ''}${s.set ? `<p class="muted">Set ${s.set} of ${s.sets}${s.rpe ? ' · ' + esc(s.rpe) : ''}</p>` : ''}${s.type === 'reps' && s.set === 1 && s.ex && overloadHint(s.ex.id, s.reps) ? `<p class="small" style="color:var(--lime)"><b>Coach:</b> ${esc(overloadHint(s.ex.id, s.reps))}</p>` : ''}</div>
    ${s.type === 'reps' ? `<div class="timer">${esc(s.reps)}<span style="font-size:24px"> reps</span></div>
      <div class="grid g2"><div><label class="f" for="lr">Reps done</label><input class="in" id="lr" type="number" inputmode="numeric" value="${parseInt(s.reps) || ''}"></div>${S.profile.where !== 'b' ? `<div><label class="f" for="lw">Weight (${S.profile.units === 'imperial' ? 'lb' : 'kg'})</label><input class="in" id="lw" type="number" inputmode="decimal" value="${esc(lastWeight(s.ex.id))}"></div>` : ''}</div>
      <button class="btn block" id="plDone">Set done</button>`
      : `${s.calls ? `<div id="plCall" class="call">${esc(s.calls[0])}</div>` : ''}<div class="timer" id="plT">${mmss(s.sec)}</div><div class="row" style="justify-content:center"><button class="btn ghost" id="plP">Pause</button><button class="btn ghost" id="plR" aria-label="Restart this exercise">Restart</button>${s.type === 'rest' ? '<button class="btn ghost" id="plAdd">+15s</button>' : ''}<button class="btn" id="plSkip">${s.type === 'rest' ? 'Skip rest' : 'Next'}</button></div>`}
    <div class="row between"><button class="btn ghost sm" id="plPrev" ${PL.i ? '' : 'disabled'}>Previous</button>${nxt ? `<span class="small muted">Next: ${esc(nxt.name)}</span>` : '<span class="small muted">Last one!</span>'}</div>
    ${s.ex ? `<details class="card"><summary>How to do it</summary><ol class="steps">${s.ex.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="small"><b>Cues:</b> ${s.ex.cues.map(esc).join(' · ')}</p>${s.ex.track ? `<button class="btn ghost sm" data-form2="${s.ex.track}">AI form check for this move</button>` : ''}</details>` : ''}
    ${s.tips ? `<div class="card"><ol class="steps">${s.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
  </div>`;
  plAfter(s);
  $('#plX').onclick = () => { if (PL.log.length || Date.now() - PL.t0 > 120000) plFinish(true); else { clearInterval(PL.tick); ov.remove(); PL = null; window.PROG_RUN = null; plSave(); window.FMMedia && (FMMedia.set('workout', { active: false }), FMMedia.keepAwake(false)); } };
  $('#plV').onclick = () => { voiceOn = !voiceOn; if (voiceOn) say(s.name); plStep(PL.i); };
  $('#plPrev').onclick = () => plStep(PL.i - 1);
  ov.querySelector('[data-form2]')?.addEventListener('click', ev => { formEx = ev.target.dataset.form2; plFinish(true); go('form'); });
  if (s.type === 'reps') {
    say(`${s.name}. Set ${s.set} of ${s.sets}. ${s.reps} reps.`);
    $('#plDone').onclick = () => { PL.log.push({ ex: s.ex.id, reps: +$('#lr').value || 0, kg: $('#lw') ? toKg(+$('#lw').value || 0) : 0 }); plStep(PL.i + 1); };
  } else {
    say(s.type === 'rest' ? `Rest. ${s.sec} seconds.` : `${s.name}. ${s.sec} seconds. Go!`);
    PL.end = Date.now() + s.sec * 1000; PL.paused = false; PL.ci = -1; let warned = false; if (window.FMMedia) FMMedia.set('workout', s.type === 'rest' ? { rest: { endsAt: PL.end, seconds: s.sec }, timer: null } : { timer: { endsAt: PL.end, seconds: s.sec }, rest: null });
    PL.tick = setInterval(() => {
      if (PL.paused) return;
      const left = (PL.end - Date.now()) / 1000; const el = $('#plT'); if (!el) { clearInterval(PL.tick); return; }
      el.textContent = mmss(Math.ceil(left));
      if (s.calls) { const k = Math.floor((s.sec - left) / 5); if (k !== PL.ci) { PL.ci = k; const c = k === 0 ? s.calls[0] : s.calls[(Math.random() * s.calls.length) | 0], el2 = $('#plCall'); if (el2) { el2.textContent = c; el2.classList.remove('pop'); void el2.offsetWidth; el2.classList.add('pop'); } if (k > 0 && left > 4) say(c); } }
      if (!warned && left <= 3.5 && s.sec > 8) { warned = true; say(s.type === 'rest' ? 'Get ready' : 'Three, two, one'); }
      if (left <= 0) { clearInterval(PL.tick); plStep(PL.i + 1); }
    }, 200);
    $('#plP').onclick = () => { PL.paused = !PL.paused; if (PL.paused) PL.left = PL.end - Date.now(); else PL.end = Date.now() + PL.left; $('#plP').textContent = PL.paused ? 'Resume' : 'Pause'; const v = ov.querySelector('video.exvid'); if (v) PL.paused ? v.pause() : v.play().catch(() => {}); plSave(); window.FMMedia && FMMedia.set('workout', { paused: PL.paused }); };
    $('#plSkip').onclick = () => plStep(PL.i + 1);
    $('#plR').onclick = () => { PL.end = Date.now() + s.sec * 1000; PL.left = s.sec * 1000; warned = false; const v = ov.querySelector('video.exvid'); if (v) { v.currentTime = 0; v.play().catch(() => {}); } };
    $('#plAdd') && ($('#plAdd').onclick = () => { PL.end += 15000; });
  }
}
const toKg = v => S.profile.units === 'imperial' ? r1(v / 2.2046) : v;
function overloadHint(id, reps) {
  let best = null;
  for (let i = S.logs.workouts.length - 1; i >= 0 && !best; i--) { const ss = (S.logs.workouts[i].sets || []).filter(x => x.ex === id && x.kg); if (ss.length) best = ss.reduce((a, x) => (x.kg > a.kg || (x.kg === a.kg && x.reps > a.reps)) ? x : a); }
  if (!best) return '';
  const top = Math.max(...String(reps).split(/[^0-9]+/).filter(Boolean).map(Number)), im = S.profile.units === 'imperial';
  const w = im ? Math.round(best.kg * 2.2046) + ' lb' : best.kg + ' kg', up = im ? '5 lb' : '2.5 kg';
  return best.reps >= top ? `Last time: ${w} × ${best.reps}. You hit the top of the range, so add ${up} today.` : `Last time: ${w} × ${best.reps}. Same weight, aim for ${best.reps + 1} reps.`;
}
function lastWeight(id) { for (let i = S.logs.workouts.length - 1; i >= 0; i--) { const s = (S.logs.workouts[i].sets || []).filter(x => x.ex === id && x.kg); if (s.length) { const k = s[s.length - 1].kg; return S.profile.units === 'imperial' ? Math.round(k * 2.2046) : k; } } return ''; }
function plFinish(early) {
  clearInterval(PL.tick); const _pl = PL; PL = null; plSave(); PL = _pl;
  if (window.FMMedia) { FMMedia.set('workout', { active: false }); FMMedia.keepAwake(false); }
  const min = Math.max(1, Math.round((Date.now() - PL.t0) / 60000)), vol = Math.round(PL.log.reduce((a, x) => a + x.reps * x.kg, 0));
  const kcal = Math.round(min * (S.profile.wkg * 0.075));
  S.logs.workouts.push({ d: dkey(), t: PL.title, min, sets: PL.log, vol, done: !early });
  if (!early && window.PROG_RUN) progDone(); else window.PROG_RUN = null;
  save();
  say(early ? 'Session saved.' : 'Workout complete. Great job!');
  $('#player').innerHTML = `<div class="in2 stack" style="text-align:center;padding-top:6vh"><div style="width:160px;margin:0 auto;color:var(--limeInk)">${fig('star')}</div>
    <h1>${early ? 'Session saved' : 'Workout complete!'}</h1><p class="muted">${esc(PL.title)}</p>
    <div class="grid g3"><div class="card"><div class="big num" style="font-size:34px">${min}</div><div class="small muted">minutes</div></div><div class="card"><div class="big num" style="font-size:34px">${PL.log.length}</div><div class="small muted">sets logged</div></div><div class="card"><div class="big num" style="font-size:34px">~${kcal}</div><div class="small muted">kcal burned (est.)</div></div></div>
    ${vol ? `<p>Total volume lifted: <b class="num">${vol.toLocaleString()} kg</b></p>` : ''}
    <button class="btn block" id="plClose">Done</button></div>`;
  $('#plClose').onclick = () => { $('#player').remove(); PL = null; render(); };
}

/* ---------- AI form check ---------- */
let formEx = 'squat', poseMod = null;
const FORMS = { squat: 'Squat', pushup: 'Push-up', lunge: 'Lunge', curl: 'Biceps curl', press: 'Shoulder press', jack: 'Jumping jacks', plank: 'Plank hold' };
const SETUP = { squat: 'Side-on to the camera, whole body in frame, about 2 to 3 m away.', pushup: 'Side-on, camera at floor height, whole body in frame.', lunge: 'Side-on, whole body in frame.', curl: 'Side-on or facing the camera, upper body in frame.', press: 'Facing the camera, arms and head in frame.', jack: 'Facing the camera, whole body in frame.', plank: 'Side-on, camera at floor height.' };
function vForm() {
  return `<section class="stack"><h1>AI form check</h1><p class="muted">FitMe AI’s on-device AI tracks 33 body points, counts your reps and flags form problems. Video stays on your device.</p>
    <div class="seg">${Object.entries(FORMS).map(([k, n]) => `<button class="${formEx === k ? 'on' : ''}" data-fx="${k}">${n}</button>`).join('')}</div>
    <div class="grid wide2"><div class="cam" id="cam"><video id="vid" playsinline muted></video><canvas id="cv"></canvas>
      <div class="hud"><div class="reps"><span id="repN">0</span><small id="repL">${formEx === 'plank' ? 'SECONDS' : 'REPS'}</small></div><div class="fb" id="fb"></div></div>
      <div class="empty formhero" id="camEmpty" style="background-image:url('img/aiform.jpg')"><div class="fh-txt"><b>${FORMS[formEx]}</b><br><span class="small">${SETUP[formEx]}</span></div></div></div>
      <div class="stack"><div class="card stack"><h3>Start</h3>
        <button class="btn block" id="camBtn">Use live camera</button>
        <label class="btn ghost block" for="vidFile" style="cursor:pointer">Upload a video of your set</label><input type="file" id="vidFile" accept="video/*" class="hide">
        <p class="small muted" id="camMsg">Tip: record a short clip on your phone camera, then upload it here.</p></div>
        <div class="card stack" id="sumCard"><h3>Set summary</h3><div class="grid g2"><div><div class="big num" style="font-size:34px" id="sGood">0</div><div class="small muted">good reps</div></div><div><div class="big num" style="font-size:34px" id="sScore">--</div><div class="small muted">form score</div></div></div><ul class="steps small" id="sTips"><li>Your form notes appear here as you move.</li></ul></div></div></div></section>`;
}
after.form = () => {
  document.querySelectorAll('[data-fx]').forEach(b => b.addEventListener('click', () => { stopPose(); formEx = b.dataset.fx; render(); }));
  $('#camBtn').addEventListener('click', async () => {
    const msg = $('#camMsg');
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 960 } , audio: false });
      const v = $('#vid'); v.srcObject = st; await v.play(); runPose(v, true);
    } catch (e) { msg.textContent = 'Camera access was blocked. Allow camera access for this site in your browser settings, or upload a video of your set instead.'; msg.style.color = 'var(--coral)'; }
  });
  $('#vidFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const v = $('#vid'); v.srcObject = null; v.src = URL.createObjectURL(f); v.loop = false; v.onloadeddata = () => { v.play(); runPose(v, false); }; });
};
async function runPose(video, live) {
  $('#camEmpty').classList.add('hide');
  const msg = $('#camMsg'); msg.style.color = ''; msg.textContent = 'Loading the AI pose model…';
  try { poseMod = poseMod || await import('./pose.js'); await poseMod.start(video, $('#cv'), formEx, live, onPose, t => { msg.textContent = t; }); }
  catch (e) { msg.textContent = 'The AI model could not load here (' + (e.message || e) + '). You can still use the timer and rep logging in workouts.'; msg.style.color = 'var(--coral)'; }
}
function stopPose() { try { poseMod?.stop(); } catch (e) {} const v = $('#vid'); if (v?.srcObject) v.srcObject.getTracks().forEach(t => t.stop()); }
function onPose(st) {
  const n = $('#repN'); if (!n) return;
  n.textContent = formEx === 'plank' ? Math.floor(st.hold) : st.reps;
  $('#fb').innerHTML = st.live.map(([t, good]) => `<span class="${good ? 'good' : ''}">${esc(t)}</span>`).join('');
  $('#sGood').textContent = formEx === 'plank' ? Math.floor(st.goodHold) + 's' : st.good;
  $('#sScore').textContent = st.score == null ? '--' : st.score + '%';
  const tips = Object.entries(st.issues).sort((a, b) => b[1] - a[1]);
  $('#sTips').innerHTML = tips.length ? tips.map(([t, c]) => `<li>${esc(t)} <span class="muted">(${c}×)</span></li>`).join('') : `<li>${st.reps || st.hold > 3 ? 'Clean form so far. Keep it up!' : 'Start moving; the AI is watching.'}</li>`;
}

/* ---------- Food ---------- */
const WP = {}; const wPrev = (k, cur) => WP[k] ?? cur;
function vFood() {
  const p = S.profile, mt0 = metrics(p), rd = foodOff === 0 ? readiness() : null, mt = { ...mt0, kcal: kcalTarget(mt0, rd) }, date = addDays(new Date(), foodOff), k = dkey(date), ms = dayMeals(date), log = S.logs.food[k] || { eaten: [], water: 0 };
  const eaten = ms.filter(x => log.eaten.includes(x.i)), sum = f => eaten.reduce((a, x) => a + x[f], 0), plan = f => ms.reduce((a, x) => a + x[f], 0);
  const kc = sum('kcal'), R = 64, C = 2 * Math.PI * R;
  const label = foodOff === 0 ? 'Today' : foodOff === 1 ? 'Tomorrow' : foodOff === -1 ? 'Yesterday' : date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  const glasses = Math.round(mt.water / 0.25), left = n => Math.max(0, 100 - n * .25 / mt.water * 100), wprev = wPrev(k, log.water);
  const proteinGap = mt.protein - plan('p');
  const groceries = {}; for (let i = 0; i < 7; i++) dayMeals(addDays(new Date(), i)).forEach(x => x.m.ing.forEach(g => { groceries[g] = (groceries[g] || 0) + 1; }));
  return `<section class="stack"><div class="row between"><h1>Food</h1><div class="row"><button class="btn ghost sm" data-fo="-1" aria-label="Previous day">‹</button><b>${label}</b><button class="btn ghost sm" data-fo="1" aria-label="Next day">›</button></div></div>
    <div class="grid wide2"><div class="card row" style="flex-wrap:nowrap;gap:18px"><div class="ring" style="width:150px;flex:none"><svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="${R}" stroke="#ff8a1f2e" stroke-width="14" fill="none"/><circle cx="75" cy="75" r="${R}" stroke="var(--orange)" stroke-width="14" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, kc / mt.kcal))}" style="filter:drop-shadow(0 0 6px var(--orange))"/></svg><div class="c"><div class="num" style="font-size:30px;font-weight:900">${kc}</div><div class="small muted">of ${mt.kcal} kcal</div></div></div>
      <div class="grow stack">${[['Protein', 'p', mt.protein, 'var(--lime)'], ['Carbs', 'c', mt.carbs, 'var(--sky)'], ['Fat', 'fat', mt.fat, 'var(--violet)']].map(([n, f, t, c]) => `<div><div class="row between small"><b>${n}</b><span class="num muted">${sum(f)} / ${t} g</span></div><div class="bar"><i style="width:${Math.min(100, sum(f) / t * 100)}%;background:${c}"></i></div></div>`).join('')}</div></div>
      <div class="card stack watercard"><div class="row between"><h3>Water</h3><span class="num muted small">Goal ${mt.water} L</span></div>
        <div class="row" style="flex-wrap:nowrap;gap:18px;align-items:center">
          <div class="jar2" aria-label="${Math.max(0, r1(mt.water - log.water * .25))} litres left to drink">${pitcher('fj', left(wPrev(k, log.water)) / 100, 'wLevel', left(log.water) / 100)}<div class="jar-left num">${Math.max(0, r1(mt.water - log.water * .25))} L<small>left</small></div></div>
          <div class="grow stack" style="gap:8px"><div><div class="big num" style="font-size:40px">${r1(log.water * .25)}<small style="font-size:18px;color:var(--mute)"> L</small></div><div class="small muted">${log.water} of ${glasses} glasses · the jar empties as you drink</div></div>
            <button class="btn block drink" data-wadd="1">${icon('M7 3h10l-1.5 18h-7zM7.4 8h9.2')} Drink a glass</button>
            <div class="row" style="gap:8px"><button class="btn ghost sm" data-wadd="-1" ${log.water ? '' : 'disabled'} aria-label="Remove a glass">− Undo</button><button class="btn ghost sm" data-wadd="2">+ Bottle 500 ml</button></div></div></div>
        <div class="glasses">${Array.from({ length: glasses }, (_, i) => `<button class="gl ${i < Math.min(wprev, log.water) ? 'on' : ''}" ${i >= wprev && i < log.water ? `data-fillin="${i - wprev}"` : ''} data-w="${i + 1}" aria-label="${i + 1} glasses"><svg viewBox="0 0 24 30"><path class="gw" d="M4.4 9H19.6L18.6 27.5H5.4z"/><path d="M6 12v13" stroke="#fff" stroke-width="1.2" opacity=".35"/><path d="M3 2h18l-2.3 26H5.3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg></button>`).join('')}</div>
        <p class="small muted">Each glass is 250 ml. ${log.water >= glasses ? '🎉 Goal reached, great job!' : 'Tap a glass to set the count.'}</p></div>
    ${foodOff === 0 ? waterRemCard() : ''}
    ${rd?.kcalAdj ? `<div class="card"><p class="small"><b>${rd.kcalAdj > 0 ? '+' : ''}${rd.kcalAdj} kcal</b> added to today’s target from your watch’s activity data.</p></div>` : ''}
    ${foodOff === 0 ? expertsCard('Consult a dietitian', 'Get your meal plan checked by a real dietitian, or see a sports doctor for medical questions. Books on WhatsApp with your details filled in.', ['diet', 'doc']) : ''}
    ${proteinGap > 15 ? `<div class="card warn"><p class="small">This day’s menu is about ${proteinGap} g short of your protein goal. Add a ${p.diet === 'vegan' ? 'soy protein smoothie or extra tofu' : p.allergies.includes('dairy') ? 'portion of eggs, tofu or lean meat' : 'whey shake, Greek yogurt or extra eggs'} to close the gap.</p></div>` : ''}
    <div class="grid meals">${ms.map(x => { const on = log.eaten.includes(x.i); return `<div class="card stack"><div class="row between"><span class="tag">${x.slot[0].toUpperCase() + x.slot.slice(1)}</span><span class="num small muted">${x.kcal} kcal</span></div>
      <div class="row" style="flex-wrap:nowrap;align-items:flex-start"><button class="check ${on ? 'on' : ''}" data-eat="${x.i}" aria-pressed="${on}" aria-label="Mark as eaten">${on ? '✓' : ''}</button><div class="grow"><h3>${esc(x.m.n)}</h3><p class="small muted">${x.f !== 1 ? `Portion ×${x.f} · ` : ''}P ${x.p}g · C ${x.c}g · F ${x.fat}g</p></div></div>
      <details><summary class="small">Ingredients</summary><ul class="steps small">${x.m.ing.map(g => `<li>${esc(g)}${x.f !== 1 ? ` <span class="muted">(×${x.f})</span>` : ''}</li>`).join('')}</ul></details>
      <button class="btn ghost sm" data-swap="${x.i}">Swap meal</button></div>`; }).join('')}</div>
    <details class="card"><summary>Grocery list for the next 7 days</summary><ul class="steps small" style="columns:2">${Object.entries(groceries).sort().map(([g, n]) => `<li>${esc(g)}${n > 1 ? ` <span class="muted">×${n}</span>` : ''}</li>`).join('')}</ul></details>
    <p class="small muted">Menu built for ${esc(DIETS[p.diet].toLowerCase())}${p.allergies.length ? ', no ' + p.allergies.map(a => ALLERG[a].toLowerCase()).join(', ') : ''}. ${p.diet === 'halal' ? 'Choose halal-certified meat. ' : ''}${p.cond.includes('diabetes') ? 'Pair carbs with protein and fibre and check portions with your doctor or dietitian. ' : ''}Calorie values are estimates.</p></section>`;
}
after.food = () => {
  const k = dkey(addDays(new Date(), foodOff)), L = () => (S.logs.food[k] ||= { eaten: [], water: 0 }), log0 = () => S.logs.food[k]?.water || 0;
  document.querySelectorAll('[data-fo]').forEach(b => b.addEventListener('click', () => { foodOff = Math.max(-7, Math.min(7, foodOff + +b.dataset.fo)); render(); }));
  document.querySelectorAll('[data-eat]').forEach(b => b.addEventListener('click', () => { const l = L(), i = +b.dataset.eat, j = l.eaten.indexOf(i); j < 0 ? l.eaten.push(i) : l.eaten.splice(j, 1); save(); render(); }));
  document.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => { const l = L(), n = +b.dataset.w; WP[k] = l.water; l.water = l.water === n ? n - 1 : n; if (l.water > WP[k]) l.last = Date.now(); save(); render(); }));
  document.querySelectorAll('[data-wadd]').forEach(b => b.addEventListener('click', () => { const l = L(); WP[k] = l.water; l.water = Math.max(0, (l.water || 0) + +b.dataset.wadd); if (+b.dataset.wadd > 0) l.last = Date.now(); save(); render(); if (+b.dataset.wadd > 0) { try { navigator.vibrate?.(30); } catch (e) {} } }));
  const wl = $('#wLevel'), poured = (WP[k] ?? log0()) < log0(); if (wl) requestAnimationFrame(() => requestAnimationFrame(() => { wl.style.transform = `translateY(${(1 - +wl.dataset.to) * 112}px)`; document.querySelectorAll('[data-fillin]').forEach(g => setTimeout(() => g.classList.add('on', 'pour'), 250 + 280 * +g.dataset.fillin)); })); if (poured) pourFx(log0() - WP[k]); delete WP[k];
  bindWaterRem();
  document.querySelectorAll('[data-swap]').forEach(b => b.addEventListener('click', () => { const key = k + ':' + b.dataset.swap; S.swaps[key] = (S.swaps[key] || 0) + 1; const l = L(), j = l.eaten.indexOf(+b.dataset.swap); if (j >= 0) l.eaten.splice(j, 1); save(); render(); }));
};

/* ---------- Coach chat ---------- */
let sampler, sampleTried = false, chatBusy = false, chatFile = null;
const SHEET_IC = `<i class="fic">${icon('M4 3h11l5 5v13H4zM14 3v6h6M8 13h8M8 17h8M12 11v8')}</i>`;
const withFile = m => m.file && m.file.text ? `${m.content}\n\n[The user attached the spreadsheet "${m.file.name}". Its contents, tab-separated:]\n${m.file.text}` : m.content;
async function getSampler() { if (!sampleTried) { sampleTried = true; try { sampler = window.claude?.use ? await claude.use('sample') : null; } catch (e) { sampler = null; } } return sampler; }
function vCoach() {
  return `<section class="stack"><h1>Your coach</h1><p class="muted">Ask anything: swap an exercise, adjust today, what to eat, how to fix your squat.</p>
    <div class="chat" id="chat">${(S.chat.length ? S.chat : [{ role: 'assistant', content: `Hi ${S.profile.name}! I know your goal (${GOALS[S.profile.goal].n.toLowerCase()}), your schedule and your health notes. How are you feeling today? You can also attach an Excel or CSV sheet, like a workout log or diet plan.` }]).map(m => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}">${m.file ? `<span class="fchip in-msg">${SHEET_IC}<span><b>${esc(m.file.name)}</b><small>${esc(m.file.info)}</small></span></span>` : ''}${esc(m.content)}</div>`).join('')}</div>
    <div class="row">${['I feel tired today','Quick 15-minute session','Make today harder','Swap an exercise, my shoulder hurts','High-protein breakfast ideas'].map(q => `<button class="chip" data-ask2="${esc(q)}">${q}</button>`).join('')}</div>
    ${chatFile ? `<div class="fchip pend">${SHEET_IC}<span><b>${esc(chatFile.name)}</b><small>${esc(chatFile.info)}</small></span><button type="button" class="fx" id="cfx" aria-label="Remove attachment">✕</button></div>` : ''}
    <form class="composer" id="cf"><label class="btn ghost attach" aria-label="Attach Excel or CSV" title="Attach Excel or CSV">${icon('M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9')}<input type="file" id="cfile" accept=".xlsx,.xlsm,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden></label><input class="in" id="ci" placeholder="${chatFile ? 'What should I do with this sheet?' : 'Ask your coach…'}" autocomplete="off"><button class="btn" ${chatBusy ? 'disabled' : ''}>Send</button></form>
    ${S.chat.length ? '<button class="btn ghost sm" id="clr">Clear chat</button>' : ''}</section>`;
}
after.coach = () => {
  $('#cf').addEventListener('submit', e => { e.preventDefault(); const v = $('#ci').value.trim(); if (v || chatFile) sendChat(v || 'Please look at my spreadsheet and tell me what you see.'); });
  $('#cfile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const book = await FMSheets.read(f), sum = FMSheets.summary(book), rows = sum.reduce((a, x) => a + x.rows, 0);
      chatFile = { name: f.name, text: FMSheets.toText(book), sum, info: `${book.sheets.length > 1 ? book.sheets.length + ' sheets · ' : ''}${rows} row${rows === 1 ? '' : 's'}${sum[0] && sum[0].cols.length ? ' · ' + sum[0].cols.length + ' columns' : ''}` };
      render(); $('#ci')?.focus();
    } catch (err) { toast(err.message || 'Could not read that file'); }
  });
  $('#cfx')?.addEventListener('click', () => { chatFile = null; render(); });
  document.querySelectorAll('[data-ask2]').forEach(b => b.addEventListener('click', () => sendChat(b.dataset.ask2)));
  $('#clr')?.addEventListener('click', () => { S.chat = []; save(); render(); });
  const c = $('#chat'); c.lastElementChild?.scrollIntoView({ block: 'nearest' });
};
function context() {
  const p = S.profile, mt = metrics(p), d = dayPlan(new Date());
  return `You are FitMe AI Coach, a friendly certified-trainer-style AI coach inside a fitness app. Be concise (under 120 words unless asked), practical, encouraging. Never diagnose; for pain, chest symptoms or medical issues advise seeing a professional. Use plain text, no markdown headings.
User: ${p.name}, ${p.age}y, ${p.sex === 'f' ? 'female' : 'male'}, ${p.hcm} cm, ${p.wkg} kg (BMI ${mt.bmi}, ${mt.cat[0]}), target ${p.target || 'none'} kg.
Goal: ${GOALS[p.goal].n}. Level: ${LEVELS[p.lvl].n}. Trains at: ${WHERE[p.where].n}, ${p.days} days/week, ${p.mins} min.
Health: ${p.cond.map(c => COND[c]).join(', ') || 'none reported'}${p.parq === 'yes' ? '; flagged for medical clearance' : ''}. Sleep ${p.sleep}h.
Nutrition: ${mt.kcal} kcal, protein ${mt.protein} g, carbs ${mt.carbs} g, fat ${mt.fat} g. Diet ${DIETS[p.diet]}, avoid ${p.allergies.map(a => ALLERG[a]).join(', ') || 'nothing'}, likes ${p.cuisine.map(c => CUIS[c]).join(', ')} food.
Today (${DOW[new Date().getDay()]}): ${d.title} — ${d.items ? d.items.map(it => exById(it.id).n + ' ' + rxText(it)).join('; ') : d.focus}.
${(() => { const r = readiness(); return r ? `Wearable data (${r.latestKey}): readiness ${r.score ?? 'n/a'} (${r.zone || 'n/a'}); sleep ${r.L.sleep ?? '?'} h, resting HR ${r.L.rhr ?? '?'} (baseline ${isFinite(r.base.rhr) ? Math.round(r.base.rhr) : '?'}), HRV ${r.L.hrv ?? '?'} ms (baseline ${isFinite(r.base.hrv) ? Math.round(r.base.hrv) : '?'}), steps ${r.L.steps ?? '?'}, device recovery ${r.L.rec ?? 'n/a'}. Use this to personalise advice.\n` : ''; })()}If the user wants today's session changed (tired, sore, short on time, wants more), call adjust_today with mode recovery, lighter, harder or normal, then tell them what changed.`;
}
async function sendChat(text) {
  if (chatBusy) return;
  const um = { role: 'user', content: text }; if (chatFile) { um.file = chatFile; chatFile = null; }
  S.chat.push(um); chatBusy = true; render();
  const box = $('#chat'); const out = document.createElement('div'); out.className = 'msg ai'; out.textContent = 'Thinking…'; box?.appendChild(out); out.scrollIntoView({ block: 'nearest' });
  const smp = await getSampler(); let reply = '';
  if (smp) {
    try {
      const msgs = S.chat.slice(-12).map((m, i, a) => ({ role: m.role, content: i >= a.length - 6 ? withFile(m) : m.content }));
      msgs[0] = { role: msgs[0].role, content: msgs[0].role === 'user' ? context() + '\n\nUser says: ' + msgs[0].content : msgs[0].content };
      if (msgs[0].role !== 'user') msgs.unshift({ role: 'user', content: context() + '\n\n(Conversation so far follows.)' }), msgs.splice(1, 0, { role: 'assistant', content: 'Understood.' });
      const r = await smp(msgs, { cache: false, onText: ({ text }) => { out.textContent = text; },
        tools: [{ name: 'adjust_today', description: "Change today's workout intensity. mode: recovery (swap to mobility), lighter (one set fewer), harder (one set more), normal (reset).", inputSchema: { type: 'object', properties: { mode: { type: 'string', enum: ['recovery', 'lighter', 'harder', 'normal'] } }, required: ['mode'] },
          execute: ({ mode }) => { if (mode === 'normal') delete S.mode[dkey()]; else S.mode[dkey()] = mode; save(); return { ok: true, today: dayPlan(new Date()).title }; } }] });
      reply = r.text;
    } catch (e) { reply = e?.code === 'rate_limited' ? 'I’m getting a lot of questions right now. Try again in a minute.' : (um.file ? sheetReply(um.file) : offline(text)); }
  } else reply = um.file ? sheetReply(um.file) : offline(text);
  S.chat.push({ role: 'assistant', content: reply || offline(text) }); chatBusy = false; save();
  if (tab === 'coach') render();
}
// Without the AI connection the coach still reads the sheet on the device and summarises it.
function sheetReply(f) {
  const parts = (f.sum || []).map(x => {
    if (!x.rows) return `Sheet "${x.sheet}" is empty.`;
    const st = x.stats.slice(0, 6).map(c => `${c.col}: ${c.first} → ${c.last} (average ${c.avg}, range ${c.min}–${c.max})`).join('; ');
    return `Sheet "${x.sheet}": ${x.rows} row${x.rows === 1 ? '' : 's'} with columns ${x.cols.slice(0, 8).join(', ')}${x.cols.length > 8 ? '…' : ''}.${st ? ' Numbers: ' + st + '.' : ''}`;
  });
  const w = (f.sum || []).flatMap(x => x.stats).find(c => /weight|kg|lb/i.test(c.col));
  const trend = w ? ` Your ${w.col.toLowerCase()} went from ${w.first} to ${w.last}${w.last < w.first ? ', nice progress' : ''}.` : '';
  return `I opened ${f.name}. ${parts.join(' ')}${trend} When the full AI coach is switched on I can go through it line by line and adjust your plan from it.`;
}
function offline(t) {
  const s = t.toLowerCase(), p = S.profile;
  if (/tired|sore|exhaust|sleep/.test(s)) { S.mode[dkey()] = 'recovery'; save(); return 'No problem. I’ve switched today to a 12-minute Mobility reset so you recover and stay consistent. Drink water, get to bed a bit earlier, and we’ll go again tomorrow.'; }
  if (/harder|more|intense/.test(s)) { S.mode[dkey()] = 'harder'; save(); return 'Love it. I added one extra set to every exercise today. Keep the last reps hard but clean.'; }
  if (/quick|short|15|busy/.test(s)) { S.mode[dkey()] = 'lighter'; save(); return 'Short on time? I trimmed one set from each exercise today. Keep rests short and you’ll be done fast.'; }
  if (/knee|back|shoulder|hurt|pain/.test(s)) return 'Sorry to hear that. Skip anything that causes sharp pain. Update your health answers in Profile and I’ll rebuild your plan with joint-friendly swaps. If pain lasts more than a few days, see a physio or doctor.';
  if (/eat|food|protein|breakfast|meal/.test(s)) return `Aim for about ${metrics(p).protein} g of protein a day, split across meals. After training, have protein plus carbs within a couple of hours, for example ${p.diet === 'vegan' ? 'tofu and rice, or a soy smoothie with a banana' : p.diet === 'veg' ? 'paneer or Greek yogurt with fruit' : 'eggs, chicken or fish with rice or roti'}. Your Food tab has a full menu for today.`;
  return 'The full AI coach isn’t available in this view, but I can still adjust today: try “I feel tired”, “Make today harder” or “Quick session”.';
}

/* ---------- Me / progress ---------- */
function vMe() {
  const p = S.profile, mt = metrics(p), fl = flags(p, mt), im = p.units === 'imperial';
  const hist = S.logs.workouts.slice(-8).reverse();
  return `<section class="stack"><div><h1>${esc(p.name)}</h1>${p.phone ? `<p class="muted num">${esc((p.cc || '') + ' ' + p.phone)}</p>` : `<p><button class="btn ghost sm" id="addPh">Add your mobile number</button></p>`}</div>
    <div class="grid g3"><div class="card"><div class="small muted">Weight</div><div class="big num" style="font-size:32px">${im ? Math.round(p.wkg * 2.2046) + ' lb' : p.wkg + ' kg'}</div></div><div class="card"><div class="small muted">BMI</div><div class="big num" style="font-size:32px">${mt.bmi}</div><span class="small">${mt.cat[0]}</span></div><div class="card" data-tab="progress" style="cursor:pointer"><div class="small muted">Workouts ›</div><div class="big num" style="font-size:32px">${S.logs.workouts.length}</div><span class="small">${streak()} day streak</span></div></div>
    <div class="card stack"><div class="row between"><h3>Weight trend</h3><button type="button" class="btn ghost sm" data-tab="weight">Open tracker</button></div><div class="row between"><span class="small muted">Quick log</span><form class="row" id="wf"><input class="in" id="wIn" type="number" step=".1" inputmode="decimal" placeholder="${im ? 'lb' : 'kg'}" style="width:110px;min-height:44px"><button class="btn sm">Log</button></form></div><div class="fig" id="wchart"><svg></svg></div></div>
    <div class="card"><h3>Recent sessions</h3><div class="list" style="margin-top:6px">${hist.map(w => `<div><span class="grow"><b>${esc(w.t)}</b><br><span class="small muted">${esc(w.d)}</span></span><span class="tag num">${w.min} min</span>${w.vol ? `<span class="tag num">${w.vol} kg</span>` : ''}</div>`).join('') || '<p class="muted">No sessions yet. Your first one is waiting on the Today tab.</p>'}</div></div>
    <div class="card stack"><h3>Your numbers</h3><div class="grid g2 small"><div>Maintenance <b class="num">${mt.tdee} kcal</b></div><div>BMR <b class="num">${mt.bmr} kcal</b></div><div>Target <b class="num">${mt.kcal} kcal</b></div><div>Healthy weight <b class="num">${mt.healthyLo}–${mt.healthyHi} kg</b></div></div>
      <p class="small muted">Goal: ${GOALS[p.goal].n} · ${LEVELS[p.lvl].n} · ${WHERE[p.where].n} · ${p.days}×${p.mins} min · Health: ${p.cond.map(c => COND[c]).join(', ') || 'none'}</p>
      <div class="row"><button class="btn ghost" data-tab="devices">Watches and bands</button><button class="btn" id="edit">Edit answers and rebuild plan</button><button class="btn ghost" id="units">Use ${im ? 'kg and cm' : 'lb and ft'}</button></div></div>
    ${fl.map(([t, d]) => `<div class="card warn"><h3>${esc(t)}</h3><p class="small">${esc(d)}</p></div>`).join('')}${fl.length ? `<a class="btn block" href="${waLink('doc')}" target="_blank" rel="noopener" style="text-decoration:none">${WA_ICON} Consult a sports doctor on WhatsApp</a>` : ''}
    ${sleepMini()}
    <div class="card stack"><h3>Coach voice</h3><p class="small muted">Pick the voice that counts your sets, calls your combos and cheers you on. Tap a voice to hear it.</p>
      <div class="vgrid">${VOICES.map(v => `<button class="vcard ${curVoice().id === v.id ? 'on' : ''}" data-voice="${v.id}" aria-pressed="${curVoice().id === v.id}"><span class="vorb" style="--c1:${v.c[0]};--c2:${v.c[1]}"><i></i><i></i><i></i><i></i></span><b>${v.n}</b><small>${v.d}</small></button>`).join('')}</div>
      <button class="btn ghost sm" id="vTest" style="align-self:flex-start">▶ Test voice</button><p class="small muted">Tip: on iPhone, download an Enhanced or Premium English voice in Settings, Accessibility, Spoken Content, Voices for the most natural sound.</p></div>
    ${expertsCard()}
    <div class="card stack about"><div class="row" style="gap:12px;flex-wrap:nowrap"><span class="logo"><i style="width:48px;height:48px">${window.FITME_LOGO || ''}</i></span><div><h3>About FitMe AI</h3><p class="small muted">AI fitness coach for gym, yoga, boxing and diet</p></div></div>
      <p class="small">Designed and developed by <b>Basheer Mankadakuzhi</b>.</p><p class="small muted">Version 1.0 · Coach on WhatsApp: +971 52 962 0546</p></div>
    ${window.FITME_LOGOUT ? '<button class="btn ghost" id="logout">Log out</button>' : ''}
    <details class="card"><summary>Reset all data</summary><p class="small">Deletes your profile, logs and chat from this app.</p><button class="btn ghost sm" id="reset" style="color:var(--coral);border-color:var(--coral)">Delete everything</button></details>
    <p class="small muted">FitMe AI gives general fitness guidance, not medical advice. Your data is saved to your FitMe AI account.</p></section>`;
}
after.me = () => {
  $('#edit').onclick = () => { obInit(); go('onboard'); };
  $('#logout')?.addEventListener('click', () => window.FITME_LOGOUT());
  document.querySelectorAll('.vcard[data-voice]').forEach(b => b.addEventListener('click', () => { S.voice = b.dataset.voice; save(); document.querySelectorAll('.vcard').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); }); const P = curVoice(); VOICE_TRY = P; say(P.line, true); VOICE_TRY = null; }));
  document.querySelectorAll('.never-match').forEach(b => b.addEventListener('click', () => { say(S.voice === 'male' ? 'Hi, I am your FitMe AI coach. Let’s get to work.' : 'Hi, I am your FitMe AI coach. Let’s get to work.', true); }));
  $('#vTest')?.addEventListener('click', () => say('Squat. Set one of three. Ten reps. Chest up, push the floor away.', true));
  $('#addPh')?.addEventListener('click', () => { obInit(); go('onboard'); });
  $('#units').onclick = () => { S.profile.units = S.profile.units === 'imperial' ? 'metric' : 'imperial'; save(); render(); };
  $('#reset').onclick = e => { if (e.target.dataset.c) { S = { profile: null, logs: { workouts: [], weights: [], food: {} }, mode: {}, swaps: {}, chat: [], updated: 0 }; save(); obInit(); render(); } else { e.target.dataset.c = 1; e.target.textContent = 'Tap again to confirm'; } };
  $('#wf').addEventListener('submit', e => { e.preventDefault(); const v = +$('#wIn').value; if (!v) return; const kg = toKg(v); if (kg < 25 || kg > 350) return toast('Please enter a realistic weight'); const k = dkey(); S.logs.weights = S.logs.weights.filter(w => w.d !== k); S.logs.weights.push({ d: k, kg }); S.profile.wkg = kg; save(); render(); toast('Weight logged'); });
  const box = $('#wchart'), svg = box.querySelector('svg'), pts = S.logs.weights.slice(-30);
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    if (pts.length < 2) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="currentColor" opacity=".6" font-size="14">Log your weight a few times to see your trend</text>`; return; }
    const tg = S.profile.target, ys = pts.map(p => p.kg).concat(tg ? [tg] : []), lo = Math.min(...ys) - 1, hi = Math.max(...ys) + 1;
    const X = i => 40 + i / (pts.length - 1) * (W - 56), Y = v => 14 + (hi - v) / (hi - lo) * (H - 40);
    let s = '';
    for (let k = 0; k < 4; k++) { const v = lo + (hi - lo) * k / 3; s += `<line x1="40" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".12"/><text x="34" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${Math.round(v)}</text>`; }
    if (tg) s += `<line x1="40" x2="${W - 10}" y1="${Y(tg)}" y2="${Y(tg)}" stroke="var(--coral)" stroke-dasharray="5 5"/><text x="${W - 12}" y="${Y(tg) - 6}" text-anchor="end" font-size="12" fill="var(--coral)">Goal ${tg} kg</text>`;
    s += `<polyline fill="none" stroke="var(--limeInk)" stroke-width="3" stroke-linejoin="round" points="${pts.map((p, i) => X(i) + ',' + Y(p.kg)).join(' ')}"/>`;
    s += pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.kg)}" r="4" fill="var(--limeInk)"/>`).join('');
    if (W > 520) { s += `<text x="40" y="${H - 6}" font-size="12" fill="currentColor" opacity=".6">${esc(pts[0].d)}</text><text x="${W - 10}" y="${H - 6}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${esc(pts[pts.length - 1].d)}</text>`; }
    svg.innerHTML = s;
  };
  const ro = new ResizeObserver(draw); ro.observe(box); draw();
};


/* ---------- Live online coaching (shared data: coaches, sessions, bookings, chats) ---------- */
const LV = { ready: false, err: '', db: null, user: null, uid: null, coach: false, coaches: [], sessions: [], bookings: {}, myChat: null, chats: [], members: {}, names: {}, seg: 'member', openChat: null, started: false };
const uidGen = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtT = iso => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const fmtTime = iso => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const safeLink = u => /^https:\/\//i.test(u || '') ? u : '';
function lvRender() { if (tab !== 'live') return; const keep = {}; document.querySelectorAll('#app input[id],#app textarea[id],#app select[id]').forEach(i => { if (i.type !== 'file') keep[i.id] = i.value; }); const f = document.activeElement?.id; render(); for (const [k, v] of Object.entries(keep)) { const el = document.getElementById(k); if (!el || el.type === 'file') continue; if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === v && v)) continue; el.value = v; } if (f) document.getElementById(f)?.focus(); }
async function lvStart() {
  if (LV.started) return; LV.started = true;
  const fail = m => { LV.err = m; LV.ready = true; lvRender(); };
  const timer = setTimeout(() => { if (!LV.ready) fail('Live coaching couldn’t connect. Check your connection and reopen this tab.'); }, 12000);
  try {
    if (!window.claude?.use) { clearTimeout(timer); return fail('Live coaching needs a connection to the FitMe AI server.'); }
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) { clearTimeout(timer); return fail('Please log in again to book live sessions.'); }
    LV.db = db; LV.user = user; LV.uid = await user.id(); LV.coach = !!(await user.canEdit());
    if (LV.coach) LV.seg = 'coach';
    const docs = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
    db.collection('coaches').onSnapshot(s => { LV.coaches = docs(s); LV.ready = true; clearTimeout(timer); lvRender(); }, e => fail('Couldn’t load coaches.'));
    db.collection('sessions').onSnapshot(s => { LV.sessions = docs(s).sort((a, b) => a.start < b.start ? -1 : 1); LV.ready = true; clearTimeout(timer); lvNames(); lvRender(); }, () => {});
    db.collection('bookings').onSnapshot(s => { LV.bookings = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); lvNames(); lvRender(); }, () => {});
    db.collection('chats').doc(LV.uid).onSnapshot(s => { LV.myChat = s.exists ? s.data() : null; lvRender(); updBadge(); }, () => {});
    if (LV.coach) {
      db.collection('chats').onSnapshot(s => { LV.chats = docs(s).sort((a, b) => (b.updated || 0) - (a.updated || 0)); lvNames(); lvRender(); updBadge(); }, () => {});
      db.collection('members').onSnapshot(s => { LV.members = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); lvRender(); }, () => {});
    }
  } catch (e) { clearTimeout(timer); fail('Live coaching is unavailable right now.'); }
}
async function lvNames() {
  if (!LV.user || !LV.coach) return;
  const ids = new Set([...Object.keys(LV.bookings), ...LV.chats.map(c => c.id)].filter(i => !(i in LV.names)));
  if (!ids.size) return;
  try { const ps = await LV.user.profiles([...ids]); ids.forEach(i => { LV.names[i] = ps[i]?.name || 'Member'; }); lvRender(); } catch (e) {}
}
const nameOf = id => id === LV.uid ? 'You' : LV.names[id] || 'Member';
function updBadge() { const b = document.querySelector('[data-tab="live"]'); if (!b) return; const n = LV.coach ? LV.chats.filter(c => c.unreadCoach).length : LV.myChat?.unreadMember ? 1 : 0; b.dataset.badge = n || ''; }
const booked = sid => Object.entries(LV.bookings).filter(([, b]) => (b.ids || []).includes(sid)).map(([u]) => u);
const mine = () => LV.bookings[LV.uid]?.ids || [];

function vLive() {
  if (!LV.started) lvStart();
  if (!LV.ready) return `<section class="stack"><h1>Live coaching</h1><p class="muted">Connecting…</p></section>`;
  if (LV.err) return `<section class="stack"><h1>Live coaching</h1>${videoBook()}${expertsCard('More experts', 'Need advice beyond training? Book a dietitian or a sports doctor on WhatsApp.', ['diet', 'doc'])}<p class="small muted">Group classes and in-app coach chat open here soon.</p></section>`;
  const segs = LV.coach ? `<div class="seg"><button class="${LV.seg === 'member' ? 'on' : ''}" data-lseg="member">Member view</button><button class="${LV.seg === 'coach' ? 'on' : ''}" data-lseg="coach">Coach dashboard${LV.chats.some(c => c.unreadCoach) ? ' •' : ''}</button></div>` : '';
  return `<section class="stack"><h1>Live coaching</h1><p class="muted">Train live with a real coach over video: group classes, private 1:1 sessions and direct chat.</p>${segs}${LV.seg === 'coach' && LV.coach ? vCoachDash() : vMemberLive()}</section>`;
}
function sessCard(s, coachView) {
  const c = LV.coaches.find(c => c.id === s.coachId), who = booked(s.id), left = Math.max(0, (s.cap || 1) - who.length), isMine = mine().includes(s.id);
  const st = new Date(s.start), now = Date.now(), live = now >= st - 10 * 60000 && now <= +st + (s.mins || 45) * 60000, link = safeLink(s.link);
  return `<div class="card stack"><div class="row between"><span class="tag ${s.kind === '1:1' ? '' : 'lime'}">${s.kind === '1:1' ? 'Private 1:1' : 'Group class'}</span><span class="num small muted">${fmtT(s.start)} · ${s.mins || 45} min</span></div>
    <div><h3>${esc(s.title)}</h3><p class="small muted">${c ? 'with ' + esc(c.name) : 'Coach to be confirmed'}${s.sample ? ' · sample' : ''}</p>${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}</div>
    ${coachView ? `<p class="small"><b>${who.length}/${s.cap || 1} booked</b>${who.length ? ': ' + who.map(u => esc(nameOf(u))).join(', ') : ''}</p>${link ? `<a class="small" style="color:inherit" href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a>` : '<p class="small" style="color:var(--coral)">No video link yet</p>'}<div class="row"><button class="btn ghost sm" data-ldel="${esc(s.id)}">Delete</button></div>`
    : `<div class="row">${isMine ? (live && link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Join video call</a>` : `<span class="tag lime">Booked</span>`) + `<button class="btn ghost sm" data-lcancel="${esc(s.id)}">Cancel</button>` : left ? `<button class="btn sm" data-lbook="${esc(s.id)}">${s.kind === '1:1' ? 'Book this slot' : 'Book a spot'}</button><span class="small muted">${s.kind === '1:1' ? 'Available' : left + ' spots left'}</span>` : '<span class="tag">Full</span>'}</div>
      ${isMine && !live ? `<p class="small muted">${link ? 'The Join button appears 10 minutes before start.' : 'Your coach will add the video link before the session.'}</p>` : ''}`}</div>`;
}
function vMemberLive() {
  const now = Date.now(), up = LV.sessions.filter(s => +new Date(s.start) + (s.mins || 45) * 60000 > now && +new Date(s.start) < now + 21 * 864e5);
  const my = up.filter(s => mine().includes(s.id)), open = up.filter(s => !mine().includes(s.id));
  const chat = LV.myChat?.msgs || [], shared = !!S.liveShare;
  return `${my.length ? `<h2>Your booked sessions</h2><div class="grid meals">${my.map(s => sessCard(s)).join('')}</div>` : ''}
    <h2>Upcoming live sessions</h2>${open.length ? `<div class="grid meals">${open.map(s => sessCard(s)).join('')}</div>` : '<div class="card"><p class="muted">No open sessions in the next 3 weeks. Message your coach below to request a time.</p></div>'}
    <h2>Coaches</h2>${LV.coaches.length ? `<div class="grid meals">${LV.coaches.map(c => `<div class="card stack"><div class="row" style="flex-wrap:nowrap"><span class="av" style="width:52px;height:52px;font-size:20px">${esc((c.name || '?').replace(/^coach\s+/i, '')[0] || '?')}</span><div class="grow"><h3>${esc(c.name)}</h3><p class="small muted">${esc(c.title || '')}${c.sample ? ' · sample' : ''}</p></div></div>${c.bio ? `<p class="small">${esc(c.bio)}</p>` : ''}<div class="row">${(c.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}${c.langs ? `<span class="tag">${esc(c.langs)}</span>` : ''}</div></div>`).join('')}</div>` : '<p class="muted">Coaches will appear here once added.</p>'}
    <div class="card stack"><div class="row between"><h3>Chat with your coach</h3><label class="row small" style="gap:6px"><input type="checkbox" id="lshare" ${shared ? 'checked' : ''} style="width:20px;height:20px"> Share my plan and progress</label></div>
      <p class="small muted">${shared ? 'Your coach can see your goal, BMI, health notes, readiness and recent workouts.' : 'Turn on sharing so your coach can see your goal, health notes and progress.'}</p>
      <div class="chat" style="min-height:120px">${chat.length ? chat.slice(-40).map(m => `<div class="msg ${m.from === 'member' ? 'me' : 'ai'}">${esc(m.t)}<div class="small" style="opacity:.6;margin-top:4px">${fmtT(new Date(m.at).toISOString())}</div></div>`).join('') : '<p class="small muted">Say hi, ask a question or request a 1:1 time.</p>'}</div>
      <form class="row" id="lmf" style="flex-wrap:nowrap"><input class="in" id="lmi" placeholder="Message your coach…" autocomplete="off"><button class="btn">Send</button></form></div>`;
}
function vCoachDash() {
  const now = Date.now(), up = LV.sessions.filter(s => +new Date(s.start) + (s.mins || 45) * 60000 > now), oc = LV.openChat && LV.chats.find(c => c.id === LV.openChat);
  const hasSample = LV.sessions.some(s => s.sample) || LV.coaches.some(c => c.sample);
  const dflt = addDays(new Date(), 1);
  return `${hasSample ? '<div class="card warn"><p class="small">The sessions and coaches marked “sample” are placeholders so you can see how it works. Delete them and add your real coaches and times.</p><button class="btn ghost sm" id="lclrs">Delete all samples</button></div>' : ''}
    
    <div class="grid wide2"><div class="card stack"><h3>Schedule a session</h3><form id="lsf" class="grid g2">
      <div style="grid-column:1/-1"><label class="f" for="ls_t">Title</label><input class="in" id="ls_t" required placeholder="e.g. Strength class, Form review 1:1"></div>
      <div><label class="f" for="ls_k">Type</label><select class="in" id="ls_k"><option value="group">Group class</option><option value="1:1">Private 1:1</option></select></div>
      <div><label class="f" for="ls_c">Coach</label><select class="in" id="ls_c">${LV.coaches.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('') || '<option value="">Add a coach first</option>'}</select></div>
      <div><label class="f" for="ls_d">Date</label><input class="in" id="ls_d" type="date" value="${dkey(dflt)}" required></div>
      <div><label class="f" for="ls_h">Start time</label><input class="in" id="ls_h" type="time" value="19:00" required></div>
      <div><label class="f" for="ls_m">Minutes</label><input class="in" id="ls_m" type="number" value="45" min="10" max="180"></div>
      <div><label class="f" for="ls_cap">Spots</label><input class="in" id="ls_cap" type="number" value="10" min="1" max="200"></div>
      <div><label class="f" for="ls_r">Repeat weekly</label><select class="in" id="ls_r">${[1,2,4,8].map(n => `<option value="${n}">${n === 1 ? 'No' : n + ' weeks'}</option>`).join('')}</select></div>
      <div style="grid-column:1/-1"><label class="f" for="ls_l">Video call link (Google Meet, Zoom, WhatsApp, Teams)</label><input class="in" id="ls_l" type="url" placeholder="https://meet.google.com/…"></div>
      <div style="grid-column:1/-1"><label class="f" for="ls_n">Notes for members</label><input class="in" id="ls_n" placeholder="Bring dumbbells and a mat"></div>
      <button class="btn" style="grid-column:1/-1">Add to schedule</button><p class="small" id="lsMsg" style="grid-column:1/-1"></p></form></div>
    <div class="card stack"><h3>Coaches</h3><div class="list">${LV.coaches.map(c => `<div><span class="grow"><b>${esc(c.name)}</b><br><span class="small muted">${esc(c.title || '')}</span></span><button class="btn ghost sm" data-lcdel="${esc(c.id)}">Remove</button></div>`).join('') || '<p class="small muted">No coaches yet.</p>'}</div>
      <form id="lcf" class="stack"><input class="in" id="lc_n" placeholder="Coach name" required><input class="in" id="lc_t" placeholder="Speciality, e.g. Bodybuilding and nutrition"><input class="in" id="lc_l" placeholder="Languages, e.g. English, Malayalam, Arabic"><textarea class="in" id="lc_b" placeholder="Short bio and certifications"></textarea><button class="btn ghost">Add coach</button></form></div></div>
    <h2>Member messages</h2><div class="grid wide2"><div class="card"><div class="list">${LV.chats.map(c => { const last = (c.msgs || []).slice(-1)[0]; return `<button data-lopen="${esc(c.id)}" style="background:${LV.openChat === c.id ? 'var(--card2)' : 'none'};border:0;border-top:1px solid var(--line);text-align:left;width:100%;border-radius:12px;padding:10px"><span class="grow"><b>${esc(nameOf(c.id))}</b>${c.unreadCoach ? ' <span class="tag coral">New</span>' : ''}<br><span class="small muted">${esc((last?.t || '').slice(0, 70))}</span></span></button>`; }).join('') || '<p class="small muted">No messages yet.</p>'}</div></div>
      <div class="card stack">${oc ? lvThread(oc) : '<p class="muted">Pick a member to read and reply.</p>'}</div></div>
    <h2>Upcoming sessions</h2>${up.length ? `<div class="grid meals">${up.map(s => sessCard(s, true)).join('')}</div>` : '<p class="muted">Nothing scheduled.</p>'}`;
}
function lvThread(c) {
  const m = LV.members[c.id];
  return `<div class="row between"><h3>${esc(nameOf(c.id))}</h3></div>
    ${m ? `<div class="card" style="background:var(--card2)"><p class="small">${m.phone ? `Mobile: <b class="num">${esc(m.phone)}</b><br>` : ''}<b>${esc(m.goal)}</b> · ${esc(m.level)} · ${esc(m.where)} · ${esc(String(m.days))} days/week<br>BMI ${esc(String(m.bmi))} · ${esc(String(m.wkg))} kg${m.target ? ' → ' + esc(String(m.target)) + ' kg' : ''} · ${esc(String(m.kcal))} kcal/day<br>Health: ${esc(m.health || 'none')}${m.ready != null ? '<br>Readiness today: ' + esc(String(m.ready)) : ''}<br>Recent: ${esc((m.recent || []).join(' · ') || 'no workouts yet')}</p><p class="small muted">Shared ${esc(m.at || '')}</p></div>` : '<p class="small muted">This member hasn’t shared their plan yet.</p>'}
    <div class="chat" style="min-height:120px;max-height:50vh;overflow:auto">${(c.msgs || []).slice(-60).map(x => `<div class="msg ${x.from === 'coach' ? 'me' : 'ai'}">${esc(x.t)}<div class="small" style="opacity:.6;margin-top:4px">${fmtT(new Date(x.at).toISOString())}</div></div>`).join('')}</div>
    <form class="row" id="lrf" style="flex-wrap:nowrap"><input class="in" id="lri" placeholder="Reply…" autocomplete="off"><button class="btn">Send</button></form>`;
}
async function lvSend(uid, from, text) {
  const ref = LV.db.collection('chats').doc(uid);
  const snap = await ref.get(); const cur = snap.exists ? JSON.parse(JSON.stringify(snap.data())) : { msgs: [] };
  cur.msgs = (cur.msgs || []).concat([{ from, t: text.slice(0, 2000), at: Date.now() }]).slice(-200);
  cur.updated = Date.now(); if (from === 'member') cur.unreadCoach = true, cur.unreadMember = false; else cur.unreadMember = true, cur.unreadCoach = false;
  await ref.set(cur);
}
function memberSummary() {
  const p = S.profile, mt = metrics(p), rd = readiness();
  return { phone: p.phone ? (p.cc || '') + ' ' + p.phone : '', goal: GOALS[p.goal].n, level: LEVELS[p.lvl].n, where: WHERE[p.where].n, days: p.days, bmi: mt.bmi, wkg: p.wkg, target: p.target || 0, kcal: mt.kcal, health: p.cond.map(c => COND[c]).join(', '), ready: rd?.score ?? null, recent: S.logs.workouts.slice(-5).reverse().map(w => `${w.d} ${w.t} ${w.min}m`), at: dkey() };
}
after.live = () => {
  bindVideoBook();
  updBadge();
  document.querySelectorAll('[data-lseg]').forEach(b => b.onclick = () => { LV.seg = b.dataset.lseg; render(); });
  const err = e => toast(e?.code === 'permission_denied' || /permission|denied/i.test(e?.message || '') ? 'You need Contributor access to do that. Ask the app owner.' : 'Couldn’t save. Try again.');
  document.querySelectorAll('[data-lbook]').forEach(b => b.onclick = async () => { b.disabled = true; try { const ids = [...new Set(mine().concat(b.dataset.lbook))]; await LV.db.collection('bookings').doc(LV.uid).set({ ids, updated: Date.now() }); toast('Booked! See you there.'); } catch (e) { err(e); b.disabled = false; } });
  document.querySelectorAll('[data-lcancel]').forEach(b => b.onclick = async () => { try { await LV.db.collection('bookings').doc(LV.uid).set({ ids: mine().filter(i => i !== b.dataset.lcancel), updated: Date.now() }); toast('Booking cancelled'); } catch (e) { err(e); } });
  $('#lmf')?.addEventListener('submit', async e => { e.preventDefault(); const v = $('#lmi').value.trim(); if (!v) return; $('#lmi').value = ''; try { await lvSend(LV.uid, 'member', v); if (S.liveShare) LV.db.collection('members').doc(LV.uid).set(memberSummary()).catch(() => {}); } catch (er) { err(er); } });
  $('#lshare')?.addEventListener('change', async e => { S.liveShare = e.target.checked; save(); try { const ref = LV.db.collection('members').doc(LV.uid); if (S.liveShare) await ref.set(memberSummary()); else await ref.delete(); toast(S.liveShare ? 'Shared with your coach' : 'Sharing turned off'); } catch (er) { err(er); } render(); });
  if (LV.myChat?.unreadMember && LV.seg === 'member') LV.db.collection('chats').doc(LV.uid).update({ unreadMember: false }).catch(() => {});
  // coach
  $('#lcf')?.addEventListener('submit', async e => { e.preventDefault(); const name = $('#lc_n').value.trim(); if (!name) return; try { await LV.db.collection('coaches').doc(uidGen()).set({ name, title: $('#lc_t').value.trim(), langs: $('#lc_l').value.trim(), bio: $('#lc_b').value.trim(), tags: [], created: Date.now() }); ['lc_n','lc_t','lc_l','lc_b'].forEach(i => $('#' + i).value = ''); toast('Coach added'); } catch (er) { err(er); } });
  document.querySelectorAll('[data-lcdel]').forEach(b => b.onclick = async () => { if (!b.dataset.c) { b.dataset.c = 1; b.textContent = 'Tap to confirm'; return; } try { await LV.db.collection('coaches').doc(b.dataset.lcdel).delete(); } catch (er) { err(er); } });
  document.querySelectorAll('[data-ldel]').forEach(b => b.onclick = async () => { if (!b.dataset.c) { b.dataset.c = 1; b.textContent = 'Tap to confirm'; return; } try { await LV.db.collection('sessions').doc(b.dataset.ldel).delete(); } catch (er) { err(er); } });
  $('#lclrs')?.addEventListener('click', async () => { try { for (const s of LV.sessions.filter(s => s.sample)) await LV.db.collection('sessions').doc(s.id).delete(); for (const c of LV.coaches.filter(c => c.sample)) await LV.db.collection('coaches').doc(c.id).delete(); toast('Samples deleted'); } catch (er) { err(er); } });
  $('#lsf')?.addEventListener('submit', async e => {
    e.preventDefault(); const msg = $('#lsMsg'), link = $('#ls_l').value.trim();
    if (link && !safeLink(link)) { msg.textContent = 'The video link must start with https://'; msg.style.color = 'var(--coral)'; return; }
    const base = new Date(`${$('#ls_d').value}T${$('#ls_h').value}`); if (isNaN(base)) { msg.textContent = 'Pick a date and time.'; return; }
    const kind = $('#ls_k').value, n = +$('#ls_r').value;
    try { for (let i = 0; i < n; i++) { const st = addDays(base, i * 7); await LV.db.collection('sessions').doc(uidGen()).set({ title: $('#ls_t').value.trim(), kind, coachId: $('#ls_c').value || LV.coaches[0]?.id || '', start: st.toISOString(), mins: +$('#ls_m').value || 45, cap: kind === '1:1' ? 1 : Math.max(1, +$('#ls_cap').value || 10), link, note: $('#ls_n').value.trim() }); }
      ['ls_t','ls_l','ls_n'].forEach(i => $('#' + i).value = ''); msg.style.color = ''; msg.textContent = n > 1 ? `Added ${n} weekly sessions.` : 'Session added.'; } catch (er) { err(er); }
  });
  document.querySelectorAll('[data-lopen]').forEach(b => b.onclick = () => { LV.openChat = b.dataset.lopen; const c = LV.chats.find(c => c.id === LV.openChat); if (c?.unreadCoach) LV.db.collection('chats').doc(c.id).update({ unreadCoach: false }).catch(() => {}); render(); });
  $('#lrf')?.addEventListener('submit', async e => { e.preventDefault(); const v = $('#lri').value.trim(); if (!v || !LV.openChat) return; $('#lri').value = ''; try { await lvSend(LV.openChat, 'coach', v); } catch (er) { err(er); } });
  document.querySelectorAll('#app .chat').forEach(c => { c.scrollTop = c.scrollHeight; });
};

/* FitMe AI home programs (30-day style), streak and progress charts */
const PROGS = [
  { id: 'chair', n: 'Chair yoga', days: 30, min: 15, ph: 'catChair', sub: 'Gentle, seated, joint friendly', lvl: 'All levels',
    warm: [['Seated breathing', 40, 'breathe'], ['Neck circles', 40, 'neck']], cool: [['Seated forward fold', 45, 'fold'], ['Seated breathing', 45, 'breathe']],
    pool: [['Arm circles', 40, 'armcircle'], ['Seated twist', 45, 'twist'], ['Seated knee lifts', 40, 'x_marching'], ['Chair sit-to-stand', 40, 'x_bwsquat'], ['Seated side stretch', 40, 'mountain'], ['Seated cat-cow', 45, 'table'], ['Calf raises holding the chair', 40, 'x_calfraise'], ['Seated butterfly', 45, 'butterfly'], ['Chair pose with support', 30, 'chair'], ['Hip circles', 40, 'hipcircle']] },
  { id: 'taichi', n: 'Tai chi', days: 21, min: 12, ph: 'catTaichi', sub: 'Slow flowing balance and calm', lvl: 'All levels',
    warm: [['Opening breath', 45, 'mountain'], ['Arm circles', 40, 'armcircle']], cool: [['Closing breath', 60, 'breathe']],
    pool: [['Horse stance hold', 40, 'squat'], ['Wave hands like clouds', 50, 'warrior2'], ['Golden rooster balance', 30, 'tree'], ['Brush knee and push', 45, 'lunge'], ['Hip circles', 40, 'hipcircle'], ['Part the horse’s mane', 50, 'warrior'], ['Slow squat and rise', 40, 'x_bwsquat'], ['Neck circles', 30, 'neck']] },
  { id: 'pilates', n: 'Pilates', days: 28, min: 20, ph: 'catPilates', sub: 'Core, posture and control', lvl: 'Beginner to intermediate',
    warm: [['Cat-cow', 45, 'table'], ['Glute bridges', 40, 'x_bridge']], cool: [['Swan stretch', 40, 'cobra'], ['Child’s pose', 50, 'child']],
    pool: [['The hundred', 40, 'boat'], ['Dead bug', 40, 'x_deadbug'], ['Bird dog', 40, 'x_birddog'], ['Side plank left', 30, 'x_sideplank'], ['Side plank right', 30, 'x_sideplank'], ['Leg raises', 40, 'x_legraise'], ['Plank', 40, 'x_plank'], ['Criss-cross', 40, 'x_bicycle'], ['Single-leg bridge', 35, 'bridge'], ['Teaser hold', 30, 'boat']] },
  { id: 'cali', n: 'Calisthenics', days: 30, min: 20, ph: 'catCali', sub: 'Bodyweight strength, push and pull', lvl: 'Beginner to advanced',
    warm: [['Jumping jacks', 40, 'x_jacks'], ['Arm circles', 30, 'armcircle']], cool: [['Child’s pose', 45, 'child'], ['Low lunge stretch', 45, 'lowlunge']],
    pool: [['Push-ups', 40, 'x_pushup'], ['Bodyweight squats', 45, 'x_bwsquat'], ['Reverse lunges', 45, 'x_revlunge'], ['Pike push-ups', 35, 'x_pikepush'], ['Plank', 40, 'x_plank'], ['Glute bridges', 40, 'x_bridge'], ['Mountain climbers', 35, 'x_climbers'], ['Leg raises', 35, 'x_legraise'], ['Jump squats', 30, 'x_jumpsquat'], ['Burpees', 30, 'x_burpee']] },
  { id: 'bed', n: 'In-bed workouts', days: 14, min: 10, ph: 'yRest', sub: 'Gentle moves without leaving your bed', lvl: 'Lazy days and recovery',
    warm: [['Deep breathing', 40, 'breathe'], ['Knee hugs', 40, 'happy']], cool: [['Lying twist', 45, 'twist'], ['Relax and breathe', 60, 'corpse']],
    pool: [['Glute bridges', 40, 'x_bridge'], ['Dead bug', 40, 'x_deadbug'], ['Leg raises', 35, 'x_legraise'], ['Lying bicycle', 35, 'x_bicycle'], ['Legs up stretch', 45, 'legsup'], ['Happy baby', 40, 'happy'], ['Butterfly', 40, 'butterfly'], ['Child’s pose', 45, 'child'], ['Cobra', 30, 'cobra'], ['Single-leg bridge', 35, 'bridge']] },
  { id: 'wall', n: 'Wall pilates', days: 14, min: 15, ph: 'yoga2', sub: 'Toned legs and glutes at home', lvl: 'All levels',
    warm: [['March in place', 40, 'x_marching'], ['Hip circles', 30, 'hipcircle']], cool: [['Legs up the wall', 60, 'legsup']],
    pool: [['Wall sit', 40, 'x_wallsit'], ['Wall glute bridge', 40, 'x_bridge'], ['Wall push-ups', 40, 'x_inclinepush'], ['Calf raises', 40, 'x_calfraise'], ['Dead bug', 40, 'x_deadbug'], ['Reverse lunges', 40, 'x_revlunge'], ['Plank', 35, 'x_plank'], ['Wall chair pose', 30, 'chair']] },
];
const RESTDAY = [['Neck circles', 40, 'neck'], ['Cat-cow', 50, 'table'], ['Hip circles', 40, 'hipcircle'], ['Low lunge stretch', 50, 'lowlunge'], ['Child’s pose', 60, 'child'], ['Breathing', 60, 'breathe']];
let progId = 'chair';
window.PROG_RUN = null;
const progState = id => { S.prog = S.prog || {}; return S.prog[id] = S.prog[id] || { done: {} }; };
const progNext = p => { const st = progState(p.id); for (let d = 1; d <= p.days; d++) if (!st.done[d]) return d; return p.days + 1; };
function progDay(p, d) {
  const w = Math.ceil(d / 7), recov = d % 7 === 0;
  if (recov) return { recov, moves: RESTDAY.map(x => [...x]), rounds: 1, rest: 10 };
  const k = 5, start = ((d - 1) * 3) % p.pool.length, moves = [];
  for (let i = 0; i < k; i++) moves.push(p.pool[(start + i) % p.pool.length]);
  const add = Math.min(15, (w - 1) * 5);
  return { recov, rounds: w >= 3 ? 3 : 2, rest: 15, moves: moves.map(([n, s, f]) => [n, s + add, f]) };
}
function progSteps(p, d) {
  const x = progDay(p, d), st = [];
  if (!x.recov) p.warm.forEach(([n, s, f]) => st.push({ type: 'time', name: n, sec: s, fig: f, group: 'Warm-up' }));
  for (let r = 1; r <= x.rounds; r++) x.moves.forEach(([n, s, f], i) => {
    st.push({ type: 'time', name: n, sec: s, fig: f, group: x.recov ? 'Recovery day' : `Round ${r} of ${x.rounds}` });
    const last = r === x.rounds && i === x.moves.length - 1;
    if (!last) st.push({ type: 'rest', name: 'Rest, next: ' + (x.moves[i + 1] || x.moves[0])[0], sec: x.rest, fig: 'breathe', group: 'Rest' });
  });
  if (!x.recov) p.cool.forEach(([n, s, f]) => st.push({ type: 'time', name: n, sec: s, fig: f, group: 'Cool-down' }));
  return st;
}
const progMin = (p, d) => Math.max(5, Math.round(progSteps(p, d).reduce((a, s) => a + s.sec, 0) / 60));
function progStart(id, d) { const p = PROGS.find(x => x.id === id); window.PROG_RUN = { id, d }; openPlayer(`${p.n}: Day ${d}`, progSteps(p, d)); }
function progDone() { const r = window.PROG_RUN; window.PROG_RUN = null; if (!r) return; progState(r.id).done[r.d] = dkey(); save(); }
function progCards() {
  return PROGS.map(p => { const nx = progNext(p), done = Math.min(p.days, nx - 1); return `<button class="pcat" data-prog="${p.id}" style="${bgph(p.ph, 500)}"><em>${done ? `Day ${Math.min(nx, p.days)} of ${p.days}` : p.days + ' days'}</em><div><b>${p.n}</b><span>${p.sub}</span>${done ? `<i class="pbar"><u style="width:${done / p.days * 100}%"></u></i>` : ''}</div></button>`; }).join('');
}
const QUICK = [
  { id: 'abs', n: 'Abs', ic: 'x_plank', moves: [['Crunch hold', 'boat'], ['Bicycle crunches', 'x_bicycle'], ['Plank', 'x_plank'], ['Leg raises', 'x_legraise'], ['Mountain climbers', 'x_climbers'], ['Dead bug', 'x_deadbug'], ['Side plank left', 'x_sideplank'], ['Side plank right', 'x_sideplank']] },
  { id: 'chest', n: 'Chest', ic: 'x_pushup', moves: [['Push-ups', 'x_pushup'], ['Knee push-ups', 'x_kneepush'], ['Wide push-ups', 'x_pushup'], ['Incline push-ups', 'x_inclinepush'], ['Diamond push-ups', 'x_diamond'], ['Plank', 'x_plank'], ['Chair dips', 'x_benchdip'], ['Push-up hold', 'x_plank']] },
  { id: 'legs', n: 'Legs', ic: 'x_bwsquat', moves: [['Bodyweight squats', 'x_bwsquat'], ['Reverse lunges', 'x_revlunge'], ['Wall sit', 'x_wallsit'], ['Jump squats', 'x_jumpsquat'], ['Calf raises', 'x_calfraise'], ['Split squats', 'x_splitsquat'], ['Glute bridges', 'x_bridge'], ['Squat pulses', 'squat']] },
  { id: 'arms', n: 'Arms', ic: 'x_pikepush', moves: [['Arm circles', 'armcircle'], ['Chair dips', 'x_benchdip'], ['Pike push-ups', 'x_pikepush'], ['Diamond push-ups', 'x_diamond'], ['Plank shoulder taps', 'x_plank'], ['Knee push-ups', 'x_kneepush'], ['Shadow boxing', 'x_shadowbox'], ['Plank up-downs', 'x_plank']] },
  { id: 'butt', n: 'Butt', ic: 'x_bridge', moves: [['Glute bridges', 'x_bridge'], ['Single-leg bridge', 'bridge'], ['Reverse lunges', 'x_revlunge'], ['Bird dog', 'x_birddog'], ['Sumo squats', 'x_bwsquat'], ['Donkey kicks', 'table'], ['Wall sit', 'x_wallsit'], ['Squat pulses', 'squat']] },
];
function quickSteps(q) {
  const st = [{ type: 'time', name: 'Jumping jacks', sec: 40, fig: 'x_jacks', group: 'Warm-up' }];
  q.moves.forEach(([n, f], i) => { st.push({ type: 'time', name: n, sec: 45, fig: f, group: `${q.n} · ${i + 1} of ${q.moves.length}` }); if (i < q.moves.length - 1) st.push({ type: 'rest', name: 'Rest, next: ' + q.moves[i + 1][0], sec: 15, fig: 'breathe', group: 'Rest' }); });
  st.push({ type: 'time', name: 'Stretch and breathe', sec: 45, fig: 'child', group: 'Cool-down' });
  return st;
}
function progTrain() { return `<h3 style="margin-top:4px">10-minute workouts</h3><p class="small muted">Short, no-equipment sessions for one body area.</p><div class="qk">${QUICK.map(q => `<button class="qkc" data-quick="${q.id}"><span class="qkf">${fig(q.ic)}</span><b>${q.n}</b><small>10 min</small></button>`).join('')}</div>
  <h3 style="margin-top:18px">Day-by-day programs</h3><p class="small muted">No equipment. Beginner friendly. For men and women. One short session a day, and it gets a little harder every week.</p>${progCards()}`; }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-quick]'); if (!b) return; const q = QUICK.find(x => x.id === b.dataset.quick); openPlayer(`${q.n} in 10 minutes`, quickSteps(q)); });
const DAYCK = '<span class="ck"><svg viewBox="0 0 16 16"><path d="M3 8l3 3 7-7" stroke="#000" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg></span>';
function vProgram() {
  const p = PROGS.find(x => x.id === progId) || PROGS[0], st = progState(p.id), nx = progNext(p), done = Object.keys(st.done).length, pct = Math.round(done / p.days * 100), fin = nx > p.days;
  const cells = Array.from({ length: p.days }, (_, i) => { const d = i + 1, isD = !!st.done[d], cur = d === nx, lock = d > nx, x = progDay(p, d), f = x.recov ? 'breathe' : x.moves[0][2];
    return `<button class="pd ${isD ? 'done' : ''} ${cur ? 'today' : ''} ${lock ? 'lock' : ''}" data-pday="${d}" ${lock ? 'disabled' : ''}>${isD ? DAYCK : ''}<span class="pf">${fig(f)}</span>DAY ${d}</button>`; }).join('');
  const x = fin ? null : progDay(p, nx);
  return `<section class="stack"><button class="btn ghost sm" data-tab="train" style="align-self:flex-start">‹ Programs</button>
    <div class="phero" style="${bgph(p.ph, 900)}"><span class="eb">${p.days}-DAY PROGRAM</span><h1>${p.n}</h1><span class="muted">About ${p.min} min a day · ${p.lvl}</span></div>
    <div><div class="row between"><b>${fin ? 'Program complete 🎉' : `Day ${nx} of ${p.days}`}</b><b class="lime">${pct}%</b></div><div class="pbar big"><u style="width:${pct}%"></u></div><span class="small muted">${done ? `${done} day${done > 1 ? 's' : ''} done. ${fin ? 'Amazing work. Start again or pick another program.' : 'Keep going, you’re on a roll.'}` : 'Day 1 starts easy. Tap it to begin.'}</span></div>
    ${x ? `<div class="card pnext"><div class="row between"><div><span class="small muted">${x.recov ? 'Recovery day' : 'Today’s session'}</span><h3>${x.moves.slice(0, 3).map(m => m[0]).join(', ')}${x.moves.length > 3 ? ' and more' : ''}</h3></div><span class="tag num">${progMin(p, nx)} min</span></div><button class="play" id="pGo">Start Day ${nx} ${PLAYI}</button></div>` : `<button class="btn block" id="pReset">Start the program again</button>`}
    <div class="pdays">${cells}</div></section>`;
}
after.program = () => {
  bindCommon?.();
  document.querySelectorAll('[data-pday]').forEach(b => b.addEventListener('click', () => progStart(progId, +b.dataset.pday)));
  $('#pGo')?.addEventListener('click', () => progStart(progId, progNext(PROGS.find(x => x.id === progId))));
  $('#pReset')?.addEventListener('click', () => { S.prog[progId] = { done: {} }; save(); render(); });
};
document.addEventListener('click', e => { const b = e.target.closest?.('[data-prog]'); if (!b) return; progId = b.dataset.prog; go('program'); });

/* ---- streak and progress ---- */
function bestStreak() { const ds = [...new Set(S.logs.workouts.map(w => w.d))].sort(); let best = 0, run = 0, prev = null; ds.forEach(k => { const d = new Date(k + 'T12:00'); run = prev && Math.round((d - prev) / 864e5) <= 2 ? run + 1 : 1; best = Math.max(best, run); prev = d; }); return best; }
function streakCard(link) {
  const n = streak(), wk = [], t = new Date(), done = new Set(S.logs.workouts.map(w => w.d));
  for (let i = 6; i >= 0; i--) { const d = addDays(t, -i); wk.push(`<span class="${done.has(dkey(d)) ? 'y' : ''} ${i === 0 ? 't' : ''}">${'SMTWTFS'[d.getDay()]}</span>`); }
  return `<${link ? 'button data-tab="progress"' : 'div'} class="streak"><svg class="flame" viewBox="0 0 66 76"><defs><linearGradient id="flg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd24a"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient></defs><path d="M33 2C36 18 52 26 54 44 56 62 45 74 33 74 19 74 10 64 10 50 10 38 18 32 20 22 26 30 26 36 30 38 31 26 28 14 33 2Z" fill="url(#flg)"/><text x="33" y="60" text-anchor="middle" font-family="Outfit,system-ui" font-weight="800" font-size="24" fill="#fff">${n}</text></svg>
    <div class="grow"><b>${n} day streak</b><p>${done.has(dkey(t)) ? 'Done for today. See you tomorrow!' : n ? 'Work out today to keep it going.' : 'Do any workout today to start a streak.'}</p><div class="wk">${wk.join('')}</div></div>${link ? '<span class="sarr">›</span>' : ''}</${link ? 'button' : 'div'}>`;
}
let progRange = 'week';
function barChart(vals, labels, mx, grad, avg, unit, today) {
  const top = Math.max(mx, 1);
  return `<div class="bars2">${vals.map((v, i) => `<div><i class="${v ? '' : 'z'}" style="height:${v ? Math.max(4, v / top * 100) : 4}%;${v ? `background:${grad}` : ''}" title="${v} ${unit}"></i></div>`).join('')}${avg ? `<span class="avg" style="bottom:${avg / top * 100}%"><em>avg ${avg}</em></span>` : ''}</div><div class="blbl">${labels.map((l, i) => `<span class="${i === today ? 't' : ''}">${l}</span>`).join('')}</div>`;
}
function vProgress() {
  const W = S.logs.workouts, kc = m => Math.round(m * S.profile.wkg * 0.075), t = new Date();
  let keys = [], labels = [];
  if (progRange === 'week') for (let i = 6; i >= 0; i--) { const d = addDays(t, -i); keys.push([dkey(d)]); labels.push('SMTWTFS'[d.getDay()]); }
  else for (let w = 3; w >= 0; w--) { const ks = []; for (let i = 6; i >= 0; i--) ks.push(dkey(addDays(t, -(w * 7 + i)))); keys.push(ks); labels.push(w === 0 ? 'This wk' : w === 1 ? 'Last wk' : w + 'w ago'); }
  const mins = keys.map(ks => W.filter(w => ks.includes(w.d)).reduce((a, w) => a + (w.min || 0), 0)), cal = mins.map(kc);
  const act = mins.filter(Boolean), avgM = act.length ? Math.round(act.reduce((a, b) => a + b, 0) / act.length) : 0, cals = cal.filter(Boolean), avgC = cals.length ? Math.round(cals.reduce((a, b) => a + b, 0) / cals.length) : 0;
  const tot = mins.reduce((a, b) => a + b, 0), totC = cal.reduce((a, b) => a + b, 0), sess = keys.flat().reduce((a, k) => a + W.filter(w => w.d === k).length, 0);
  const seg = `<div class="seg2"><button class="${progRange === 'week' ? 'on' : ''}" data-rng="week">Week</button><button class="${progRange === 'month' ? 'on' : ''}" data-rng="month">Month</button></div>`;
  const prs = PROGS.filter(p => Object.keys(progState(p.id).done).length);
  return `<section class="stack"><h1>Your progress</h1>${streakCard(false)}
    <div class="grid g3"><div class="card"><div class="big num" style="font-size:30px">${sess}</div><div class="small muted">sessions</div></div><div class="card"><div class="big num" style="font-size:30px">${tot}</div><div class="small muted">minutes</div></div><div class="card"><div class="big num" style="font-size:30px">${bestStreak()}</div><div class="small muted">best streak</div></div></div>
    <div class="card ch"><div class="chh"><div><small>ACTIVE TIME</small><b>${avgM} <u>min avg</u></b></div>${seg}</div>${barChart(mins, labels, Math.max(...mins, 30), 'linear-gradient(180deg,#e9ff6a,#2ee6a6)', avgM, 'min', progRange === 'week' ? 6 : 3)}</div>
    <div class="card ch"><div class="chh"><div><small>CALORIES BURNED</small><b>${totC.toLocaleString()} <u>kcal ${progRange === 'week' ? 'this week' : 'in 4 weeks'}</u></b></div>${seg}</div>${barChart(cal, labels, Math.max(...cal, 200), 'linear-gradient(180deg,#ffb23e,#ff3d6e)', avgC, 'kcal', progRange === 'week' ? 6 : 3)}<p class="small muted" style="margin-top:8px">Estimated from your workout time and body weight.</p></div>
    ${prs.length ? `<div class="card"><h3>Your programs</h3><div class="list" style="margin-top:6px">${prs.map(p => { const d = Object.keys(progState(p.id).done).length; return `<div data-prog="${p.id}" style="cursor:pointer"><div class="grow"><b>${p.n}</b><div class="pbar"><u style="width:${d / p.days * 100}%"></u></div></div><span class="tag num">${d}/${p.days}</span></div>`; }).join('')}</div></div>` : `<div class="card row between"><div class="grow"><h3>Try a 30-day program</h3><p class="small muted">Chair yoga, tai chi, pilates and calisthenics at home.</p></div><button class="btn sm" data-gotrain="programs">See programs</button></div>`}
    <button class="btn ghost" data-tab="weight">Body weight tracker</button></section>`;
}
after.progress = () => {
  bindCommon?.();
  document.querySelectorAll('[data-rng]').forEach(b => b.addEventListener('click', () => { progRange = b.dataset.rng; render(); }));
  document.querySelectorAll('[data-gotrain]').forEach(b => b.addEventListener('click', () => { trainSeg = b.dataset.gotrain; go('train'); }));
};

/* ---------- Workouts tab: light catalogue of guided workouts ---------- */
Object.assign(PH, { wc01: 1, wc02: 1, wc04: 1, wc05: 1, wc06: 1, wc07: 1, wc08: 1, wc09: 1, wc11: 1, wc12: 1, wc15: 1, wc19: 1, wc20: 1, wc22: 1, wc25: 1, wc27: 1, wc33: 1 });
const GWNEED = { mat: ['Mat', 'M3 15h18v3H3zM5 15c0-3 2-5 5-5h9'], chair: ['Chair', 'M7 3v9h10V3M6 12h12M7 12v9M17 12v9'], db: ['Dumbbells', 'M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12'], band: ['Resistance band', 'M5 12c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7'], wall: ['A wall', 'M4 3h16v18H4zM4 9h16M4 15h16M10 3v6M14 9v6M10 15v6'], none: ['Nothing, just you', 'M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M8 21l2-7-2-4h8l-2 4 2 7'] };
const GWTGT = { butt: ['Butt', 'wc33'], abs: ['Abs', 'wc20'], full: ['Full body', 'wc25'], legs: ['Legs', 'wc07'], arms: ['Arms', 'wc08'] };
const GWCAT = [
  { id: 'chair', n: 'Chair yoga', ph: 'catChair', b: 'NEW', met: 2.5 }, { id: 'senior', n: 'Fit at 60+', ph: 'wc02', b: 'POPULAR', met: 3 },
  { id: 'cali', n: 'Calisthenics', ph: 'catCali', b: 'NEW', met: 6 }, { id: 'taichi', n: 'Tai chi', ph: 'catTaichi', met: 3 },
  { id: 'wall', n: 'Wall pilates', ph: 'wc19', met: 3.5 }, { id: 'walk', n: 'Indoor walking', ph: 'wc04', met: 4 },
  { id: 'pilates', n: 'Pilates', ph: 'catPilates', met: 3.5 }, { id: 'yoga', n: 'Yoga', ph: 'wc05', met: 2.8 },
  { id: 'stretch', n: 'Stretch and recover', ph: 'wc06', met: 2.3 }, { id: 'db', n: 'Dumbbells', ph: 'wc08', met: 5 },
  { id: 'band', n: 'Resistance band', ph: 'wc11', met: 4 }, { id: 'lazy', n: 'Lazy days', ph: 'wc15', met: 2.2 },
  { id: 'hiit', n: 'HIIT burn', ph: 'wc07', b: 'POPULAR', met: 8 }, { id: 'unwind', n: 'Unwind and recharge', ph: 'wc12', met: 2 },
  { id: 'gentle', n: 'Gentle days', ph: 'wc22', met: 2.5 }, { id: 'tone', n: 'Tone up', ph: 'wc27', met: 4.5 },
];
const WM = (n, s, f) => [n, s, f];
const WKS = [
  // chair yoga
  { id: 'ch1', cat: 'chair', n: 'Morning chair flow', lvl: 1, need: ['chair'], tgt: ['full'], d: 'Wake up stiff joints without getting on the floor. Slow breathing, gentle twists and easy leg lifts.', sets: [[1, [WM('Seated breathing', 40, 'breathe'), WM('Neck circles', 40, 'neck'), WM('Arm circles', 40, 'armcircle')]], [2, [WM('Seated twist', 40, 'twist'), WM('Seated knee lifts', 40, 'x_marching'), WM('Seated side stretch', 40, 'mountain')]]] },
  { id: 'ch2', cat: 'chair', n: 'Chair strength', lvl: 1, need: ['chair'], tgt: ['legs'], d: 'Build stronger legs for stairs and getting up, using a chair for support.', sets: [[2, [WM('Chair sit-to-stand', 40, 'x_bwsquat'), WM('Calf raises holding the chair', 40, 'x_calfraise'), WM('Chair pose with support', 30, 'chair'), WM('Seated knee lifts', 40, 'x_marching')]]] },
  { id: 'ch3', cat: 'chair', n: 'Desk break stretch', lvl: 1, need: ['chair'], tgt: ['full'], d: 'Five minutes to undo hours of sitting. Neck, back and hips.', sets: [[1, [WM('Neck circles', 40, 'neck'), WM('Seated cat-cow', 45, 'table'), WM('Seated twist', 40, 'twist'), WM('Seated forward fold', 45, 'fold'), WM('Hip circles', 40, 'hipcircle')]]] },
  // 60+
  { id: 'sn1', cat: 'senior', n: 'Balance and steadiness', lvl: 1, need: ['chair'], tgt: ['legs'], d: 'Practise the balance that keeps you steady on your feet, with a chair close by.', sets: [[2, [WM('March in place', 40, 'x_marching'), WM('Tree pose holding the chair', 30, 'tree'), WM('Calf raises', 40, 'x_calfraise'), WM('Slow squat and rise', 40, 'x_bwsquat')]]] },
  { id: 'sn2', cat: 'senior', n: 'Easy full-body moves', lvl: 1, need: ['none'], tgt: ['full'], d: 'Light, joint-friendly movement for every major muscle.', sets: [[2, [WM('Arm circles', 40, 'armcircle'), WM('Wall push-ups', 40, 'x_inclinepush'), WM('Step jacks', 40, 'x_stepjacks'), WM('Hip circles', 40, 'hipcircle')]]] },
  // calisthenics
  { id: 'cl1', cat: 'cali', n: 'Push-up starter', lvl: 1, need: ['mat'], tgt: ['arms'], d: 'Work up to your first full push-up with easier versions first.', sets: [[3, [WM('Wall push-ups', 40, 'x_inclinepush'), WM('Knee push-ups', 35, 'x_kneepush'), WM('Plank', 30, 'x_plank')]]] },
  { id: 'cl2', cat: 'cali', n: 'Bodyweight strength', lvl: 2, need: ['mat'], tgt: ['full'], d: 'Push, squat and brace. A classic calisthenics circuit you can do anywhere.', sets: [[3, [WM('Push-ups', 40, 'x_pushup'), WM('Bodyweight squats', 45, 'x_bwsquat'), WM('Reverse lunges', 45, 'x_revlunge'), WM('Pike push-ups', 35, 'x_pikepush'), WM('V-sit leg raises', 35, 'boat')]]] },
  { id: 'cl3', cat: 'cali', n: 'Athlete circuit', lvl: 3, need: ['mat'], tgt: ['full'], d: 'Explosive moves and hard holds for experienced exercisers.', sets: [[3, [WM('Burpees', 40, 'x_burpee'), WM('Jump squats', 40, 'x_jumpsquat'), WM('Diamond push-ups', 40, 'x_diamond'), WM('Mountain climbers', 40, 'x_climbers'), WM('Plank', 45, 'x_plank')]]] },
  // tai chi
  { id: 'tc1', cat: 'taichi', n: 'Tai chi for calm', lvl: 1, need: ['none'], tgt: ['full'], d: 'Slow, flowing moves to settle your breath and loosen your body.', sets: [[2, [WM('Opening breath', 45, 'mountain'), WM('Wave hands like clouds', 50, 'warrior2'), WM('Part the horse’s mane', 50, 'warrior'), WM('Closing breath', 45, 'breathe')]]] },
  { id: 'tc2', cat: 'taichi', n: 'Balance flow', lvl: 2, need: ['none'], tgt: ['legs'], d: 'Single-leg holds and deep stances to build balance and leg strength.', sets: [[2, [WM('Horse stance hold', 40, 'squat'), WM('Golden rooster balance', 30, 'tree'), WM('Brush knee and push', 45, 'lunge'), WM('Slow squat and rise', 40, 'x_bwsquat')]]] },
  // wall pilates
  { id: 'wp1', cat: 'wall', n: 'Wall pilates legs', lvl: 1, need: ['wall', 'mat'], tgt: ['legs', 'butt'], d: 'Use the wall to sculpt legs and glutes with control.', sets: [[2, [WM('Wall sit', 40, 'x_wallsit'), WM('Wall glute bridge', 40, 'x_bridge'), WM('Calf raises', 40, 'x_calfraise'), WM('Wall chair pose', 30, 'chair')]]] },
  { id: 'wp2', cat: 'wall', n: 'Wall pilates core', lvl: 2, need: ['wall', 'mat'], tgt: ['abs'], d: 'Core control with your feet on the wall.', sets: [[2, [WM('Dead bug', 40, 'x_deadbug'), WM('Wall glute bridge', 40, 'x_bridge'), WM('Wall push-ups', 40, 'x_inclinepush'), WM('Plank', 35, 'x_plank')]]] },
  // walking
  { id: 'wl1', cat: 'walk', n: '15-minute walk at home', lvl: 1, need: ['none'], tgt: ['full'], d: 'Brisk indoor walking with arm moves. No treadmill needed.', sets: [[1, [WM('March in place', 120, 'x_marching'), WM('Brisk walk', 180, 'x_brisk'), WM('High knees, easy', 60, 'x_highknees'), WM('Step jacks', 120, 'x_stepjacks'), WM('Brisk walk', 180, 'x_brisk'), WM('March and breathe', 120, 'x_marching')]]] },
  { id: 'wl2', cat: 'walk', n: 'Power walk intervals', lvl: 2, need: ['none'], tgt: ['legs'], d: 'Alternate brisk walking with short faster bursts.', sets: [[4, [WM('Brisk walk', 90, 'x_brisk'), WM('High knees', 30, 'x_highknees'), WM('Step jacks', 45, 'x_stepjacks')]]] },
  // pilates
  { id: 'pl1', cat: 'pilates', n: 'Pilates core basics', lvl: 1, need: ['mat'], tgt: ['abs'], d: 'The key mat pilates moves for a strong, flat core.', sets: [[2, [WM('The hundred', 40, 'boat'), WM('Dead bug', 40, 'x_deadbug'), WM('Bird dog', 40, 'x_birddog'), WM('Glute bridges', 40, 'x_bridge')]]] },
  { id: 'pl2', cat: 'pilates', n: 'Pilates sculpt', lvl: 2, need: ['mat'], tgt: ['abs', 'butt'], d: 'Slow, controlled moves that target your core and glutes.', sets: [[2, [WM('Criss-cross', 40, 'x_bicycle'), WM('Side plank left', 30, 'x_sideplank'), WM('Side plank right', 30, 'x_sideplank'), WM('Single-leg bridge', 35, 'bridge'), WM('Teaser hold', 30, 'boat')]]] },
  // yoga
  { id: 'yg1', cat: 'yoga', n: 'Sun-up yoga', lvl: 1, need: ['mat'], tgt: ['full'], d: 'A gentle flow to start the day feeling open and awake.', sets: [[1, [WM('Mountain pose', 40, 'mountain'), WM('Forward fold', 40, 'standfold'), WM('Downward dog', 45, 'downdog'), WM('Cobra', 35, 'cobra'), WM('Child’s pose', 45, 'child'), WM('Warrior I', 40, 'warrior'), WM('Warrior II', 40, 'warrior2')]]] },
  { id: 'yg2', cat: 'yoga', n: 'Strong yoga flow', lvl: 2, need: ['mat'], tgt: ['legs', 'abs'], d: 'Standing poses and holds that build strength and balance.', sets: [[2, [WM('Chair pose', 35, 'chair'), WM('Warrior II', 40, 'warrior2'), WM('Triangle', 40, 'triangle'), WM('Tree pose', 30, 'tree'), WM('Boat pose', 30, 'boat')]]] },
  // stretch
  { id: 'st1', cat: 'stretch', n: 'Full-body stretch', lvl: 1, need: ['mat'], tgt: ['full'], d: 'Loosen tight hips, hamstrings and shoulders after a workout or a long day.', sets: [[1, [WM('Neck circles', 40, 'neck'), WM('Cat-cow', 45, 'table'), WM('Low lunge stretch', 45, 'lowlunge'), WM('Pigeon stretch', 45, 'pigeon'), WM('Seated forward fold', 45, 'fold'), WM('Lying twist', 45, 'twist'), WM('Child’s pose', 50, 'child')]]] },
  { id: 'st2', cat: 'stretch', n: 'Hip opener', lvl: 1, need: ['mat'], tgt: ['legs'], d: 'Release tight hips from sitting.', sets: [[1, [WM('Hip circles', 40, 'hipcircle'), WM('Low lunge stretch', 50, 'lowlunge'), WM('Butterfly', 45, 'butterfly'), WM('Pigeon stretch', 50, 'pigeon'), WM('Happy baby', 45, 'happy')]]] },
  // dumbbells
  { id: 'db1', cat: 'db', n: 'Dumbbell full body', lvl: 2, need: ['db'], tgt: ['full'], d: 'One pair of dumbbells, every major muscle.', sets: [[3, [WM('Goblet squat', 40, 'x_goblet'), WM('Dumbbell row', 40, 'x_dbrow'), WM('Shoulder press', 40, 'x_dbpress'), WM('Romanian deadlift', 40, 'x_rdl'), WM('Biceps curl', 40, 'x_dbcurl')]]] },
  { id: 'db2', cat: 'db', n: 'Toned arms', lvl: 1, need: ['db'], tgt: ['arms'], d: 'Light dumbbells for shoulders, biceps and triceps.', sets: [[3, [WM('Biceps curl', 40, 'x_dbcurl'), WM('Hammer curl', 40, 'x_hammer'), WM('Lateral raise', 35, 'x_latraise'), WM('Overhead triceps extension', 40, 'x_ohext')]]] },
  // band
  { id: 'bd1', cat: 'band', n: 'Band booty burn', lvl: 1, need: ['band', 'mat'], tgt: ['butt'], d: 'Glute work with a mini band. Feel the burn on the sides of your hips.', sets: [[3, [WM('Banded glute bridge', 40, 'x_bridge'), WM('Banded squat', 40, 'x_bwsquat'), WM('Donkey kicks', 40, 'table'), WM('Band pull-apart', 35, 'x_bandpull')]]] },
  { id: 'bd2', cat: 'band', n: 'Band upper body', lvl: 2, need: ['band'], tgt: ['arms'], d: 'Back, shoulders and arms with a long band.', sets: [[3, [WM('Band pull-apart', 40, 'x_bandpull'), WM('Band row', 40, 'x_dbrow'), WM('Band shoulder press', 40, 'x_dbpress'), WM('Band curl', 40, 'x_dbcurl')]]] },
  // lazy
  { id: 'lz1', cat: 'lazy', n: 'In-bed toning', lvl: 1, need: ['none'], tgt: ['abs', 'butt'], d: 'Easy moves you can do lying down. Perfect for slow mornings.', sets: [[2, [WM('Glute bridges', 40, 'x_bridge'), WM('Dead bug', 40, 'x_deadbug'), WM('V-sit leg raises', 35, 'boat'), WM('Knee hugs', 40, 'happy')]]] },
  { id: 'lz2', cat: 'lazy', n: 'Couch-side workout', lvl: 1, need: ['chair'], tgt: ['full'], d: 'Get moving in front of the TV. No getting changed needed.', sets: [[2, [WM('Sit-to-stand', 40, 'x_bwsquat'), WM('Seated knee lifts', 40, 'x_marching'), WM('Chair dips', 35, 'x_benchdip'), WM('Arm circles', 40, 'armcircle')]]] },
  // hiit
  { id: 'ht1', cat: 'hiit', n: 'Fat-burn HIIT', lvl: 2, need: ['none'], tgt: ['full'], d: 'Short, hard bursts to raise your heart rate fast.', sets: [[3, [WM('Jumping jacks', 40, 'x_jacks'), WM('Squat jumps', 30, 'x_jumpsquat'), WM('Mountain climbers', 35, 'x_climbers'), WM('High knees', 35, 'x_highknees'), WM('Skaters', 35, 'x_skaters')]]] },
  { id: 'ht2', cat: 'hiit', n: 'Burpee blast', lvl: 3, need: ['mat'], tgt: ['full'], d: 'For experienced exercisers. Push your limits.', sets: [[4, [WM('Burpees', 40, 'x_burpee'), WM('Jump squats', 40, 'x_jumpsquat'), WM('Push-ups', 40, 'x_pushup'), WM('Mountain climbers', 40, 'x_climbers')]]] },
  // unwind
  { id: 'uw1', cat: 'unwind', n: 'Evening wind-down', lvl: 1, need: ['mat'], tgt: ['full'], d: 'Slow stretches and breathing to switch off before bed.', sets: [[1, [WM('Deep breathing', 60, 'breathe'), WM('Cat-cow', 45, 'table'), WM('Child’s pose', 60, 'child'), WM('Legs up stretch', 60, 'legsup'), WM('Relax and breathe', 90, 'corpse')]]] },
  { id: 'uw2', cat: 'unwind', n: 'Stress release', lvl: 1, need: ['mat'], tgt: ['full'], d: 'Ease tension in your neck, shoulders and back.', sets: [[1, [WM('Neck circles', 45, 'neck'), WM('Arm circles', 40, 'armcircle'), WM('Seated twist', 45, 'twist'), WM('Forward fold', 45, 'standfold'), WM('Breathing', 60, 'breathe')]]] },
  // gentle days
  { id: 'gd1', cat: 'gentle', n: 'Period-friendly flow', lvl: 1, need: ['mat'], tgt: ['full'], d: 'Soft movement that can ease cramps and low energy. Stop if anything hurts.', sets: [[1, [WM('Deep breathing', 60, 'breathe'), WM('Cat-cow', 50, 'table'), WM('Child’s pose', 60, 'child'), WM('Butterfly', 50, 'butterfly'), WM('Lying twist', 50, 'twist'), WM('Legs up stretch', 60, 'legsup')]]] },
  { id: 'gd2', cat: 'gentle', n: 'Low-energy toning', lvl: 1, need: ['mat'], tgt: ['butt'], d: 'Gentle strength when you want to move but not push hard.', sets: [[2, [WM('Glute bridges', 40, 'x_bridge'), WM('Bird dog', 40, 'x_birddog'), WM('Side-lying leg lift', 40, 'x_sideplank'), WM('Child’s pose', 40, 'child')]]] },
  // tone
  { id: 'tn1', cat: 'tone', n: 'Total body tone', lvl: 2, need: ['mat'], tgt: ['full'], d: 'Squats, lunges and planks to firm up from head to toe.', sets: [[3, [WM('Bodyweight squats', 45, 'x_bwsquat'), WM('Reverse lunges', 45, 'x_revlunge'), WM('Push-ups', 35, 'x_pushup'), WM('Glute bridges', 40, 'x_bridge'), WM('Plank', 40, 'x_plank')]]] },
  { id: 'tn2', cat: 'tone', n: 'Booty and legs', lvl: 2, need: ['mat'], tgt: ['butt', 'legs'], d: 'Shape and lift your glutes and legs.', sets: [[3, [WM('Sumo squats', 45, 'x_bwsquat'), WM('Single-leg bridge', 35, 'bridge'), WM('Split squats', 40, 'x_splitsquat'), WM('Donkey kicks', 40, 'table'), WM('Wall sit', 40, 'x_wallsit')]]] },
  { id: 'tn3', cat: 'tone', n: 'Flat belly', lvl: 1, need: ['mat'], tgt: ['abs'], d: 'A focused core session with easy-to-follow moves.', sets: [[2, [WM('Crunch hold', 35, 'boat'), WM('Bicycle crunches', 40, 'x_bicycle'), WM('V-sit leg raises', 35, 'boat'), WM('Plank', 35, 'x_plank'), WM('Dead bug', 40, 'x_deadbug')]]] },
];
const GWREST = 10, GWLVL = ['', 'Beginner', 'Intermediate', 'Advanced'];
const gWkSec = w => w.sets.reduce((a, [r, ms]) => a + r * (ms.reduce((b, m) => b + m[1], 0) + GWREST * ms.length), 0);
const gWkMin = w => Math.max(3, Math.round(gWkSec(w) / 60));
const gWkCat = w => GWCAT.find(c => c.id === w.cat);
const gWkKcal = w => Math.round(gWkCat(w).met * 3.5 * ((S.profile && S.profile.wkg) || 70) / 200 * gWkMin(w));
const gWkFig = w => w.sets[0][1][0][2];
let gWkF = { dur: '', tgt: '', lvl: 0 }, gWkCatId = 'chair', gWkId = 'ch1', gWkHero = 0;
const GWFEAT = ['tn2', 'ht1', 'pl1', 'db1', 'yg1'];
const gWkDurOk = w => { const m = gWkMin(w); return !gWkF.dur || (gWkF.dur === 's' ? m <= 10 : gWkF.dur === 'm' ? m > 10 && m <= 20 : m > 20); };
const gWkList = () => WKS.filter(w => gWkDurOk(w) && (!gWkF.tgt || w.tgt.includes(gWkF.tgt)) && (!gWkF.lvl || w.lvl === gWkF.lvl));
const gWkMeta = w => `<span class="wkm">${icon('M12 8v5l3 2M9 2h6M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18')}${gWkMin(w)} min</span><span class="wkm">${icon('M12 2c3 4 6 7 6 11a6 6 0 0 1-12 0c0-2 1-4 3-6 0 2 1 3 2 3 0-3 1-6 1-8z')}${gWkKcal(w)} kcal</span>`;
const gWkRow = w => `<button class="wkrow" data-wk="${w.id}"><span class="wkph" style="${bgph(gWkCat(w).ph, 500)}"></span><span class="grow"><b>${esc(w.n)}</b><span class="small mute2">${gWkMin(w)} min · ${gWkKcal(w)} kcal · ${GWLVL[w.lvl]}</span></span>${icon('M9 6l6 6-6 6')}</button>`;
function gVWorkouts() {
  const feat = GWFEAT.map(id => WKS.find(w => w.id === id)), list = gWkList(), anyF = gWkF.dur || gWkF.tgt || gWkF.lvl;
  const chip = (k, v, n) => `<button class="wkchip ${gWkF[k] === v ? 'on' : ''}" data-wkf="${k}:${v}">${n}</button>`;
  return `<section class="wk stack">
    <div class="wkhero" id="gWkHero">${feat.map((w, i) => `<div class="wkslide"><div class="stage wk3d"><svg class="fig" viewBox="0 0 100 100" data-k="${gWkFig(w)}"></svg></div><span class="wkbadge">${i === 0 ? 'POPULAR' : i === 1 ? 'TRENDING' : 'FEATURED'}</span><h2>${esc(w.n)}</h2><div class="wkmeta">${gWkMeta(w)}</div><button class="wkgo" data-wks="${w.id}">Start</button></div>`).join('')}</div>
    <div class="wkdots">${feat.map((_, i) => `<i class="${i === gWkHero ? 'on' : ''}"></i>`).join('')}</div>
    <h4 class="wkh">Duration</h4><div class="wkchips">${chip('dur', 's', '5 - 10 min')}${chip('dur', 'm', '10 - 20 min')}${chip('dur', 'l', '20+ min')}</div>
    <h4 class="wkh">Target areas</h4><div class="wktg">${Object.entries(GWTGT).map(([k, [n, p]]) => `<button class="wkt ${gWkF.tgt === k ? 'on' : ''}" data-wkf="tgt:${k}" style="${bgph(p, 500)}"><b>${n}</b></button>`).join('')}</div>
    <h4 class="wkh">Level</h4><div class="wkchips">${chip('lvl', 1, 'Beginner')}${chip('lvl', 2, 'Intermediate')}${chip('lvl', 3, 'Advanced')}</div>
    ${anyF ? `<div class="wkres"><div class="row between"><h4 class="wkh" style="margin:0">${list.length} workout${list.length === 1 ? '' : 's'}</h4><button class="wkclr" data-wkf="clear:1">Clear</button></div>${list.map(gWkRow).join('') || '<p class="small mute2">Nothing matches. Try another filter.</p>'}</div>` : ''}
    <h4 class="wkh">Categories</h4><div class="wkcats">${GWCAT.map(c => `<button class="wkc" data-wcat="${c.id}" style="${bgph(c.ph, 500)}">${c.b ? `<span class="wkbad">${c.b}</span>` : ''}<b>${c.n}</b></button>`).join('')}</div>
  </section>`;
}
function gVWCat() {
  const c = GWCAT.find(x => x.id === gWkCatId) || GWCAT[0], ws = WKS.filter(w => w.cat === c.id);
  return `<section class="wk stack"><button class="wkback" data-tab="workouts">${icon('M15 5l-7 7 7 7')}</button>
    <div class="wkcathero" style="${bgph(c.ph, 900)}"><h1>${c.n}</h1><span>${ws.length} workouts</span></div>
    <div class="wkres">${ws.map(gWkRow).join('')}</div></section>`;
}
function gVWk() {
  const w = WKS.find(x => x.id === gWkId) || WKS[0], c = gWkCat(w), fav = (S.wkFav || {})[w.id];
  return `<section class="wk wkd stack"><button class="wkback" data-wcat="${c.id}">${icon('M15 5l-7 7 7 7')}</button>
    <div class="wkdph" style="${bgph(c.ph, 900)}"></div>
    <div class="wkdbody stack">
      <div class="row between"><h1>${esc(w.n)} <span class="mute2">| ${gWkMin(w)} min</span></h1><button class="wkfav ${fav ? 'on' : ''}" id="wkFav" aria-label="Save">${icon('M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z')}</button></div>
      <div class="wkmeta">${gWkMeta(w).split('</span>')[1]}</span><span class="wkm">${icon('M4 20v-4M10 20v-8M16 20V8')}${GWLVL[w.lvl]}</span></div>
      <p class="mute2">${esc(w.d)}</p>
      <hr><h4 class="wkh">What you need</h4><div class="wkneed">${w.need.map(k => `<div class="wkn"><span>${icon(GWNEED[k][1])}</span>${GWNEED[k][0]}</div>`).join('')}</div>
      <hr><h4 class="wkh">Target areas</h4><div class="wkneed">${w.tgt.map(k => `<div class="wkn"><span class="wktgi" style="${bgph(GWTGT[k][1], 500)}"></span>${GWTGT[k][0]}</div>`).join('')}</div>
      <hr><div class="wkcoach"><span class="wkcl">${typeof FITME_LOGO !== 'undefined' ? FITME_LOGO : ''}</span><span class="grow"><b>Train with FitMe AI Coach</b><span class="small mute2">Animated demos and voice cues for every move</span></span></div>
      ${w.sets.map(([r, ms], i) => `<h4 class="wkh">Set ${i + 1}${r > 1 ? ` · <em>Repeat ${r} times</em>` : ''}</h4><div class="wksets">${ms.map(([n, s, f]) => `<div class="wkmv"><span class="wkth">${wkThumb(n, f)}</span><span class="grow"><b>${esc(n)}</b><span class="small mute2">${s} sec</span></span></div>`).join('')}</div>`).join('')}
    </div>
    <div class="wkcta"><button class="wkstart" data-wks="${w.id}">Start workout ${icon('M7 4l13 8-13 8z')}</button></div></section>`;
}
function gWkStart(id) {
  const w = WKS.find(x => x.id === id); if (!w) return; const st = [];
  w.sets.forEach(([r, ms], si) => { for (let k = 1; k <= r; k++) ms.forEach(([n, s, f], i) => {
    st.push({ type: 'time', name: n, sec: s, fig: f, group: `Set ${si + 1}${r > 1 ? ` · round ${k} of ${r}` : ''}` });
    const nx = ms[i + 1] || (k < r ? ms[0] : (w.sets[si + 1] || [0, [null]])[1][0]);
    if (nx) st.push({ type: 'rest', name: 'Rest, next: ' + nx[0], sec: GWREST, fig: 'breathe', group: 'Rest' }); }); });
  openPlayer(w.n, st);
}
document.addEventListener('click', e => {
  const t = e.target.closest?.('[data-wcat],[data-wk],[data-wks],[data-wkf]'); if (!t) return;
  if (t.dataset.wks) return gWkStart(t.dataset.wks);
  if (t.dataset.wk) { gWkId = t.dataset.wk; return go('wk'); }
  if (t.dataset.wcat) { gWkCatId = t.dataset.wcat; return go('wcat'); }
  const [k, v] = t.dataset.wkf.split(':');
  if (k === 'clear') gWkF = { dur: '', tgt: '', lvl: 0 }; else { const val = k === 'lvl' ? +v : v; gWkF[k] = gWkF[k] === val ? (k === 'lvl' ? 0 : '') : val; }
  const y = scrollY; render(); scrollTo(0, y);
});
after.workouts = () => { const h = $('#gWkHero'); if (h) { h.scrollLeft = gWkHero * h.clientWidth; h.addEventListener('scroll', () => { const i = Math.round(h.scrollLeft / h.clientWidth); if (i !== gWkHero) { gWkHero = i; document.querySelectorAll('.wkdots i').forEach((d, j) => d.classList.toggle('on', j === i)); } }, { passive: true }); } };
after.wk = () => { $('#wkFav')?.addEventListener('click', () => { S.wkFav = S.wkFav || {}; S.wkFav[gWkId] = !S.wkFav[gWkId]; save(); $('#wkFav').classList.toggle('on', !!S.wkFav[gWkId]); }); };

/* ---------- Trainer videos, media bar, music and TV (uses js/media.js) ---------- */
const FMM = () => window.FMMedia;
function wkThumb(n, f) { const m = FMM(), v = m && m.videoFor(null, n); return v ? `<img src="${esc(v.thumbnail)}" alt="" loading="lazy">` : fig(f); }
window.addEventListener('fm:lib', () => { if (['wk', 'workouts', 'wcat'].includes(tab)) render(); });
function vidFor(s) { const m = FMM(); return m ? m.videoFor(s.ex ? s.ex.id : null, s.name) : null; }
function plStage(s, nxt) {
  const m = FMM();
  if (s.type === 'rest') {
    const nv = nxt && nxt.type !== 'rest' && vidFor(nxt);
    return nv ? `<div class="stage vstage rest"><span class="vlab">Up next: ${esc(nxt.name)}</span>${m.videoHTML(nv, { credit: false })}</div>` : `<div class="stage" style="color:var(--sky)">${fig(s.fig, 'fig')}</div>`;
  }
  const v = vidFor(s);
  return v ? `<div class="stage vstage" id="plStage">${m.videoHTML(v)}</div>` : `<div class="stage" id="plStage" style="color:var(--limeInk)">${fig(s.fig, 'fig')}</div>`;
}
function exStage(e) { const m = FMM(), v = m && m.videoFor(e.id, e.n); return v ? `<div class="stage vstage" id="exStage">${m.videoHTML(v)}</div>` : `<div class="stage" style="color:var(--limeInk)">${fig(figKey(e.id, e.p), 'fig')}</div>`; }
function plMediaBar() {
  const m = FMM(); if (!m) return '';
  const q = m.state.video.quality, c = m.state.output;
  return `<div class="mbar" role="toolbar" aria-label="Video and music controls">
    <button class="mb" id="plFs" aria-label="Full screen">${icon('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}<span>Full screen</span></button>
    <button class="mb" id="plCC" aria-pressed="${m.captionsOn()}">${icon('M3 5h18v14H3zM7 12h3M14 12h3M7 15h10')}<span>Captions</span></button>
    <label class="mb">${icon('M4 6h16M4 12h10M4 18h6')}<select id="plQ" aria-label="Video quality"><option value="auto"${q === 'auto' ? ' selected' : ''}>Auto</option><option value="720"${q === '720' ? ' selected' : ''}>720p</option><option value="480"${q === '480' ? ' selected' : ''}>480p</option></select></label>
    <button class="mb${c.casting ? ' on' : ''}" id="plTV">${icon('M3 5h18v12H3zM8 21h8')}<span>${c.casting ? esc(c.name || 'TV') : 'TV'}</span></button>
    <button class="mb${m.state.music.provider ? ' on' : ''}" id="plMu">${icon('M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z')}<span>Music</span></button>
  </div>`;
}
const plWork = () => PL.steps.filter(x => x.type !== 'rest');
const plWorkCount = () => plWork().length;
const plDoneCount = () => PL.steps.slice(0, PL.i).filter(x => x.type !== 'rest').length;
const plSec = x => x.type === 'reps' ? 45 : (x.sec || 0);
const plTotal = () => PL.steps.reduce((a, x) => a + plSec(x), 0);
const plLeft = () => PL.steps.slice(PL.i).reduce((a, x) => a + plSec(x), 0);
function plAfter(s) {
  const ov = $('#player'), m = FMM(); plSave(); if (!m) return;
  m.wire(ov, fig(s.fig, 'fig'));
  m.set('workout', { active: true, step: PL.i + 1, steps: PL.steps.length, title: PL.title, exercise: s.type === 'rest' ? null : { name: s.name, id: s.ex ? s.ex.id : null, video: (vidFor(s) || {}).id || null }, timer: s.type === 'time' ? { endsAt: PL.end, seconds: s.sec } : null, rest: s.type === 'rest' ? { endsAt: PL.end, seconds: s.sec } : null });
  m.mediaSession(s.name, PL.title, { pause: () => $('#plP') && !PL.paused && $('#plP').click(), play: () => $('#plP') && PL.paused && $('#plP').click(), nexttrack: () => plStep(PL.i + 1), previoustrack: () => PL.i && plStep(PL.i - 1) });
  $('#plFs') && ($('#plFs').onclick = () => m.fullscreen($('#plStage') || ov));
  $('#plCC') && ($('#plCC').onclick = e => e.currentTarget.setAttribute('aria-pressed', m.toggleCaptions()));
  $('#plQ') && ($('#plQ').onchange = e => m.setQuality(e.target.value));
  $('#plTV') && ($('#plTV').onclick = () => openDevices());
  $('#plMu') && ($('#plMu').onclick = () => openMusic());
  musicMini();
}
// Survive a reload, a call or the app being killed: the player state is saved on every step.
function plSave() { try { if (!PL) return localStorage.removeItem('fm_pl'); localStorage.setItem('fm_pl', JSON.stringify({ title: PL.title, i: PL.i, t0: PL.t0, log: PL.log, at: Date.now(), left: PL.paused ? PL.left : Math.max(0, PL.end - Date.now()), prog: window.PROG_RUN || null, steps: PL.steps.map(x => Object.assign({}, x, { ex: x.ex ? x.ex.id : undefined })) })); } catch (e) {} }
function plRestoreOffer() {
  let d; try { d = JSON.parse(localStorage.getItem('fm_pl') || 'null'); } catch (e) {}
  if (!d || PL || Date.now() - d.at > 6 * 3600e3 || !S.profile) { if (d && !PL) localStorage.removeItem('fm_pl'); return; }
  const b = document.createElement('div'); b.className = 'resume';
  b.innerHTML = `<div><b>Resume your workout?</b><span>${esc(d.title)} · step ${d.i + 1} of ${d.steps.length}</span></div><button class="btn sm" id="rsY">Resume</button><button class="btn ghost sm" id="rsN" aria-label="Discard">✕</button>`;
  document.body.appendChild(b);
  b.querySelector('#rsN').onclick = () => { localStorage.removeItem('fm_pl'); b.remove(); };
  b.querySelector('#rsY').onclick = () => {
    b.remove(); const steps = d.steps.map(x => Object.assign({}, x, { ex: x.ex ? exById(x.ex) : undefined }));
    openPlayer(d.title, steps); PL.t0 = d.t0; PL.log = d.log || []; window.PROG_RUN = d.prog; plStep(d.i);
    if (PL.steps[d.i].type !== 'reps' && d.left > 0) PL.end = Date.now() + d.left;
  };
}

function sheet(id, title, body) {
  $('#' + id)?.remove();
  const ov = document.createElement('div'); ov.className = 'ov sheetov'; ov.id = id;
  ov.innerHTML = `<div class="in2 stack"><div class="ovbar"><button class="backbtn" data-x aria-label="Close">${icon('M15 5l-7 7 7 7')}<span>Back</span></button><h2>${esc(title)}</h2></div>${body}</div>`;
  document.body.appendChild(ov); ov.querySelector('[data-x]').onclick = () => ov.remove(); return ov;
}
function openDevices() {
  const m = FMM(), c = m.caps, o = m.state.output, hasVid = !!document.querySelector('video.exvid');
  const row = (t, d, btn) => `<div class="card dev"><div><h3>${t}</h3><p class="small muted">${d}</p></div>${btn || ''}</div>`;
  const ov = sheet('devices', 'Play on another screen', `
    ${o.casting ? `<div class="card ok"><b>Casting to ${esc(o.name || 'your TV')}</b><p class="small">The trainer video plays on the TV. Timer and controls stay on this phone.</p><button class="btn ghost sm" id="dvStop">Stop casting</button></div>` : ''}
    ${!hasVid ? '<p class="small muted">Open a workout or exercise with a trainer video first, then pick a screen.</p>' : ''}
    ${row('Chromecast and Google TV', c.castSdk ? 'Sends the trainer video to a Chromecast or a TV with Chromecast built in, on the same Wi-Fi.' : 'Needs Chrome on Android or a computer. Not available in this browser.', c.castSdk ? `<button class="btn sm" id="dvCast" ${hasVid ? '' : 'disabled'}>Cast</button>` : '<span class="tag">Unavailable</span>')}
    ${row('AirPlay (Apple TV, AirPlay TVs)', c.airplay ? 'Opens the AirPlay picker for the trainer video.' : 'Works in Safari on iPhone, iPad and Mac. Not available in this browser.', c.airplay ? `<button class="btn sm" id="dvAir" ${hasVid ? '' : 'disabled'}>AirPlay</button>` : '<span class="tag">Unavailable</span>')}
    ${c.remotePlayback && !c.airplay ? row('Other screens', 'Lets the browser offer any screen it can reach for this video. What appears depends on your browser and TV.', `<button class="btn ghost sm" id="dvRemote" ${hasVid ? '' : 'disabled'}>Find screen</button>`) : ''}
    ${row('Bluetooth headphones and speakers', 'Pair them in your phone or computer settings. FitMe voice cues and music then play through them automatically. A web page cannot list or connect Bluetooth audio devices itself.')}
    ${row('Smart TV browser', 'On a TV with a web browser, open fitmeai.github.io/fitme and sign in. Not every TV browser plays video well.')}`);
  ov.querySelector('#dvCast')?.addEventListener('click', () => m.castStart().then(() => { ov.remove(); toast('Casting'); }).catch(e => toast(e.message || 'Cast cancelled')));
  ov.querySelector('#dvAir')?.addEventListener('click', () => m.airplay());
  ov.querySelector('#dvRemote')?.addEventListener('click', () => m.remotePrompt().then(ok => ok || toast('No screen found')));
  ov.querySelector('#dvStop')?.addEventListener('click', () => { m.castStop(); ov.remove(); });
}
const MUSIC_CATS = [['motiv', 'Motivational', 'motivational workout'], ['hi', 'High intensity', 'hiit workout'], ['cardio', 'Cardio', 'cardio running'], ['str', 'Strength training', 'gym strength training'], ['yoga', 'Yoga', 'yoga'], ['med', 'Meditation', 'meditation'], ['relax', 'Relaxation', 'relaxing chill']];
function openMusic(cat, query) {
  const m = FMM(), st = m.state.music, c = m.caps; cat = cat || localStorage.getItem('fm_mcat') || 'motiv';
  const p = st.provider, api = p && m.providers[p], conn = !!(api && api.connected()), catName = MUSIC_CATS.find(x => x[0] === cat)[1];
  const prov = (id, name, ok, note) => { const on = p === id, cn = m.providers[id].connected(); return `<button class="card prov${on ? ' on' : ''}" data-prov="${id}" ${ok ? '' : 'aria-disabled="true"'}><b>${name}</b><span class="small ${cn && id !== 'youtube' ? 'okt' : 'muted'}">${!ok ? 'Not set up yet' : id === 'youtube' ? 'Open or embed' : cn ? 'Connected' : 'Not connected'}</span><span class="small muted">${note}</span></button>`; };
  const ov = sheet('music', 'Workout music', `
    <div class="grid g3">${prov('apple', 'Apple Music', c.appleMusic, 'Plays inside FitMe')}${prov('spotify', 'Spotify', c.spotify, 'Remote for your Spotify app')}${prov('youtube', 'YouTube Music', true, 'Opens YouTube Music')}</div>
    <div id="muNow"></div>
    <div class="seg" role="tablist" aria-label="Music categories">${MUSIC_CATS.map(([k, n]) => `<button class="chip${k === cat && !query ? ' on' : ''}" data-mcat="${k}">${n}</button>`).join('')}</div>
    <form class="row" id="muSearch"><input class="in" id="muQ" type="search" placeholder="Search playlists" value="${esc(query || '')}" aria-label="Search music"><button class="btn ghost sm">Search</button></form>
    <div id="muBody"></div>
    <label class="row small"><input type="checkbox" id="muDuck" ${st.duck ? 'checked' : ''}> Lower music while the coach speaks (Apple Music in FitMe only)</label>
    <p class="small muted">Categories are labels for finding music in your own account, not a FitMe music catalogue. FitMe never downloads or records music, and Spotify audio is never mixed into FitMe videos.</p>`);
  const body = ov.querySelector('#muBody'), q = query || MUSIC_CATS.find(x => x[0] === cat)[2];
  ov.querySelectorAll('[data-mcat]').forEach(b => b.onclick = () => { localStorage.setItem('fm_mcat', b.dataset.mcat); openMusic(b.dataset.mcat); });
  ov.querySelector('#muSearch').onsubmit = e => { e.preventDefault(); const v = ov.querySelector('#muQ').value.trim(); if (v) openMusic(cat, v); };
  ov.querySelector('#muDuck').onchange = e => { m.set('music', { duck: e.target.checked }); localStorage.setItem('fm_duck', e.target.checked); musicPrefSync(); };
  ov.querySelectorAll('[data-prov]').forEach(b => b.onclick = () => {
    const id = b.dataset.prov; if (b.getAttribute('aria-disabled')) return toast(id === 'apple' ? 'Apple Music needs an Apple Developer MusicKit key first' : 'Spotify needs a Client ID first');
    m.selectProvider(id); musicPrefSync(); openMusic(cat, query);
  });
  if (!p) { body.innerHTML = '<p class="muted">Pick a music service above.</p>'; return; }
  if (p === 'youtube') {
    body.innerHTML = `<a class="btn block" href="${m.youtube.url(q + ' music')}" target="_blank" rel="noopener">Open “${esc(query || catName)}” in YouTube Music</a>
      <div class="card"><h3>Play a YouTube video here</h3><p class="small muted">Paste a YouTube video or playlist link. It plays in YouTube’s own player with its controls. This is a YouTube video, not YouTube Music, and some owners block playback outside YouTube.</p>
      <form class="row" id="ytF"><input class="in" id="ytL" placeholder="https://www.youtube.com/watch?v=…" aria-label="YouTube link"><button class="btn sm">Load</button></form><div id="ytBox" class="ytbox"></div></div>
      <p class="small muted">YouTube Music has no official API for other apps to sign in, search or control playback, so FitMe can only hand off to it.</p>`;
    body.querySelector('#ytF').onsubmit = e => { e.preventDefault(); const box = document.createElement('div'); body.querySelector('#ytBox').replaceChildren(box); m.youtube.embed(box, body.querySelector('#ytL').value).then(() => musicMini()).catch(err => toast(err.message)); };
    return;
  }
  if (!conn) { body.innerHTML = `<button class="btn block" id="muLogin">Connect ${api.name}</button><p class="small muted">${p === 'spotify' ? 'Spotify Premium is needed to control playback. Music plays in your Spotify app or on a Spotify Connect speaker, alongside FitMe.' : 'An Apple Music subscription is needed for full songs.'}</p>`; body.querySelector('#muLogin').onclick = () => api.connect().then(() => openMusic(cat, query)).catch(e => toast(e.message)); return; }
  body.innerHTML = `<div class="row between"><b>${esc(query ? 'Results for “' + query + '”' : catName)}</b><button class="btn ghost sm" id="muMine">My playlists</button></div><div class="stack" id="muList"><p class="muted small">Loading playlists…</p></div><div class="row" style="justify-content:space-between"><span id="muCaps" class="small muted"></span><button class="btn ghost sm" id="muOut">Disconnect ${api.name}</button></div>`;
  body.querySelector('#muOut').onclick = () => api.disconnect().then(() => { musicPrefSync(); openMusic(cat); });
  api.getCapabilities().then(cp => { const el = $('#muCaps'); if (el) el.textContent = cp.note + (cp.premium === false ? ' Your account is not Premium, so controls are off.' : ''); });
  const show = ls => { const el = $('#muList'); if (!el) return; el.innerHTML = ls.map(x => `<button class="card pl" data-pl="${esc(x.id)}">${x.art ? `<img src="${esc(x.art)}" alt="">` : '<i class="plart"></i>'}<span><b>${esc(x.name)}</b><span class="small muted">${esc(x.by || '')}</span></span></button>`).join('') || '<p class="muted small">No playlists found.</p>'; el.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => api.play(b.dataset.pl).then(() => { toast('Playing'); setTimeout(musicMini, 1200); }).catch(e => toast(e.message))); };
  const fail = e => { const el = $('#muList'); if (el) el.innerHTML = `<p class="small">${esc(e.message)}</p>`; };
  api.search(q).then(show).catch(fail);
  body.querySelector('#muMine').onclick = () => api.getPlaylists().then(show).catch(fail);
  musicMini();
}
// Now-playing card (inside the panel) and a mini-player in the workout player. Both read the provider; neither touches the video.
function musicMini() {
  const m = FMM(), api = m && m.provider(); if (!api || !api.connected()) return;
  api.getCurrentTrack().then(t => {
    const html = t ? `<div class="card mnow">${t.art ? `<img src="${esc(t.art)}" alt="">` : '<i class="plart"></i>'}<div class="mt"><b>${esc(t.name)}</b><span class="small muted">${esc(t.by || '')}${t.device ? ' · on ' + esc(t.device) : ''}</span></div>
      <div class="row mctl"><button class="btn ghost sm" data-mc="previous" aria-label="Previous">${icon('M19 20 9 12l10-8zM5 19V5')}</button><button class="btn sm" data-mc="${m.state.music.playing ? 'pause' : 'resume'}" aria-label="${m.state.music.playing ? 'Pause' : 'Play'}">${m.state.music.playing ? icon('M6 4h4v16H6zM14 4h4v16h-4z') : icon('M6 4l14 8-14 8z')}</button><button class="btn ghost sm" data-mc="next" aria-label="Next">${icon('M5 4l10 8-10 8zM19 5v14')}</button><button class="btn ghost sm" data-mute aria-pressed="${!!m.state.music.muted}" aria-label="Mute">${icon(m.state.music.muted ? 'M11 5 6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6' : 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7')}</button><input type="range" min="0" max="100" value="70" data-vol aria-label="Music volume"></div></div>` : `<p class="small muted">${m.state.music.provider === 'spotify' ? 'Nothing playing. Open Spotify on a phone, computer or speaker, then pick a playlist.' : 'Pick a playlist to start.'}</p>`;
    document.querySelectorAll('#muNow, #plMini').forEach(el => { el.innerHTML = html; el.querySelectorAll('[data-mc]').forEach(b => b.onclick = () => api[b.dataset.mc]().then(() => setTimeout(musicMini, 600)).catch(e => toast(e.message))); el.querySelector('[data-mute]')?.addEventListener('click', () => m.mute(!m.state.music.muted).then(musicMini).catch(e => toast(e.message))); el.querySelector('[data-vol]')?.addEventListener('change', e => api.setVolume(+e.target.value).catch(e2 => toast(e2.message))); });
  }).catch(() => {});
}
// Preferences follow the account when Supabase is set up (table user_media_preferences); otherwise stay on this device.
function musicPrefSync() {
  const sb = window.FITME_SB, m = FMM(); if (!sb || !m) return;
  sb.auth.getUser().then(({ data }) => { const u = data && data.user; if (!u) return; sb.from('user_media_preferences').upsert({ user_id: u.id, preferred_provider: m.state.music.provider, preferred_category: localStorage.getItem('fm_mcat'), music_enabled: !!m.state.music.provider, duck_music: m.state.music.duck, video_quality: m.state.video.quality, captions: m.captionsOn(), updated_at: new Date().toISOString() }, { onConflict: 'user_id' }).then(() => {}, () => {}); }).catch(() => {});
}
setTimeout(plRestoreOffer, 1200);
// A call, Siri, or headphones unplugged pauses the workout timer (never the music, which the provider manages).
window.addEventListener('fm:interrupt', e => { if (PL && !PL.paused && (e.detail === 'began' || e.detail === 'deviceDisconnected') && $('#plP')) { $('#plP').click(); toast(e.detail === 'began' ? 'Paused for the interruption' : 'Headphones disconnected, workout paused'); } });

render();
setTimeout(() => { if (S.profile) lvStart(); }, 1500);
}
