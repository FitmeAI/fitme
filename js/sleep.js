/* FitMe sleep schedule: bedtime, wake time, wind-down reminders, calendar alarms */
(() => {
  const pad = n => String(n).padStart(2, '0');
  const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
  const fmt = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60, ap = h < 12 ? 'AM' : 'PM'; return `${(h % 12) || 12}:${pad(mm)} ${ap}`; };
  const hhmm = m => { m = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
  const dur = m => `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
  window.SLEEP = {
    defaults: age => ({ bed: '22:30', wake: '06:30', wind: 30, remind: false, target: age && age < 18 ? 9 : 8, weekend: false, wbed: '23:30', wwake: '08:00' }),
    toMin, fmt, hhmm, dur,
    // length of the night between bed and wake
    length: (bed, wake) => ((toMin(wake) - toMin(bed)) + 1440) % 1440 || 1440,
    // bedtimes that end on a full 90-minute cycle, with 15 min to fall asleep
    cycles: wake => [6, 5].map(c => ({ c, h: c * 1.5, bed: hhmm(toMin(wake) - c * 90 - 15) })),
    // minutes until the next occurrence of a clock time
    until: t => { const n = new Date(), now = n.getHours() * 60 + n.getMinutes(); return (toMin(t) - now + 1440) % 1440; },
    // a repeating calendar event with an alarm, so phones remind even when the app is closed
    ics(sl, name) {
      const d = new Date(), ds = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`, st = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
      const ev = (uid, title, t, desc, alarm, rule) => ['BEGIN:VEVENT', `UID:${uid}-${ds}@fitme`, `DTSTAMP:${st}`, `DTSTART:${ds}T${t.replace(':', '')}00`, 'DURATION:PT10M', `RRULE:FREQ=WEEKLY;BYDAY=${rule}`, `SUMMARY:${title}`, `DESCRIPTION:${desc}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, `TRIGGER:-PT${alarm}M`, 'END:VALARM', 'END:VEVENT'];
      const wk = sl.weekend ? 'MO,TU,WE,TH,SU' : 'MO,TU,WE,TH,FR,SA,SU', we = 'FR,SA';
      const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FitMe//Sleep//EN', 'CALSCALE:GREGORIAN',
        ...ev('fitme-bed', 'FitMe AI: bedtime', sl.bed, `Screens off and lights down${name ? ', ' + name : ''}. Wake at ${fmt(toMin(sl.wake))}.`, sl.wind, wk),
        ...ev('fitme-wake', 'FitMe AI: wake up', sl.wake, 'Good morning! Water first, then daylight.', 0, wk)];
      if (sl.weekend) L.push(...ev('fitme-bed-we', 'FitMe AI: bedtime', sl.wbed, `Weekend bedtime. Wake at ${fmt(toMin(sl.wwake))}.`, sl.wind, we), ...ev('fitme-wake-we', 'FitMe AI: wake up', sl.wwake, 'Good morning!', 0, 'SA,SU'));
      L.push('END:VCALENDAR');
      return L.join('\r\n');
    },
    tips: (sl, p) => {
      const t = [['Same time, every day', 'A steady wake time is the strongest signal for your body clock, even at weekends.'], ['Wind down', `Start ${sl.wind} minutes before bed: dim lights, screens away, a short bedtime yoga flow.`], ['Caffeine curfew', `No coffee or energy drinks after ${fmt(toMin(sl.bed) - 8 * 60)}.`], ['Last big meal', `Finish dinner by ${fmt(toMin(sl.bed) - 150)}. A light protein snack is fine.`], ['Cool and dark', 'About 18 to 20 °C, blackout curtains and your phone face down.']];
      if (p && (p.goal === 'muscle' || p.goal === 'strength')) t.push(['Sleep builds muscle', 'Most growth hormone is released in deep sleep. Under 7 hours slows strength and muscle gains.']);
      if (p && p.goal === 'fat') t.push(['Sleep helps fat loss', 'Short sleep raises hunger hormones. 7+ hours makes your calorie target easier to hit.']);
      return t;
    },
  };
})();
