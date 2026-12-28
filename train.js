// Reading Hevy and Strava data and merging both into one list of sessions. No DOM here, so node can test it.
// Every start time is "wall clock": the local time of the session, stored as if it were UTC. That way
// Hevy (UTC in the connector, local in the CSV) and Strava (local in the connector, UTC in the CSV) compare.
(function (root) {
  const MIN = 60e3, DAY = 864e5;
  const wall = t => t - new Date(t).getTimezoneOffset() * MIN;
  const num = v => { const n = typeof v === 'string' ? parseFloat(v) : v; return Number.isFinite(n) ? n : null; };
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f.]/g, '').toLowerCase();

  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    const s = String(text).replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Hevy writes month names in the language the app is set to.
  const MONTHS = { mrt: 2, sept: 8 };
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it', 'pt'])
    for (let m = 0; m < 12; m++)
      for (const month of ['short', 'long'])
        MONTHS[plain(new Date(Date.UTC(2024, m, 1)).toLocaleString(lang, { month, timeZone: 'UTC' }))] = m;

  // "23 Dec 2026, 19:12", "2026-12-23 19:12:16" and "Nov 14, 2026, 12:39:54 AM", as written.
  function parseWhen(text) {
    const s = String(text || '').trim();
    let m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[T ](\d\d?):(\d\d)(?::(\d\d))?)?/.exec(s);
    if (m) return Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    let day, name, year, rest;
    if ((m = /^(\d\d?)\.?\s+(\p{L}+)\.?\s+(\d{4}),?\s*(.*)$/u.exec(s))) [, day, name, year, rest] = m;
    else if ((m = /^(\p{L}+)\.?\s+(\d\d?),?\s+(\d{4}),?\s*(.*)$/u.exec(s))) [, name, day, year, rest] = m;
    else return NaN;
    const month = MONTHS[plain(name)];
    if (month === undefined) return NaN;
    const t = /^(\d\d?):(\d\d)(?::(\d\d))?\s*([AP]M)?/i.exec(rest) || [0, 0, 0, 0];
    let h = +t[1];
    if (t[4]) h = h % 12 + (/p/i.test(t[4]) ? 12 : 0);
    return Date.UTC(+year, month, +day, h, +t[2], +(t[3] || 0));
  }

  /* ---- Hevy ---- */
  function hevySession(id, title, start, end, ex) {
    const sets = ex.flatMap(e => e.sets);
    const lifted = sets.some(s => s.r || s.w), km = sets.reduce((a, s) => a + (s.km || 0), 0);
    const kind = lifted || !sets.length ? 'strength' : ex.every(e => /\brun|treadmill/i.test(e.name)) ? 'run' : 'other';
    return { id: 'h' + id, src: 'hevy', kind, sport: kind === 'strength' ? 'WeightTraining' : kind === 'run' ? 'Run' : 'Workout',
      title: title || '', start, min: Math.max(0, (end - start) / MIN) || 0, km: km || null, ex };
  }
  const fromHevyApi = list => (list || []).map(w => hevySession(w.id, w.title, wall(Date.parse(w.start_time)), wall(Date.parse(w.end_time)),
    (w.exercises || []).map(e => ({ name: String(e.title || ''), sets: (e.sets || []).map(s => ({
      w: num(s.weight_kg), r: num(s.reps), km: s.distance_meters ? s.distance_meters / 1000 : null, s: num(s.duration_seconds), warm: s.type === 'warmup' })) }))
  )).filter(s => Number.isFinite(s.start));

  function fromHevyCsv(rows) {
    const col = Object.fromEntries(rows[0].map((h, i) => [h.trim(), i])), by = new Map();
    for (const r of rows.slice(1)) {
      const get = k => r[col[k]] ?? '';
      const start = parseWhen(get('start_time')), end = parseWhen(get('end_time')), key = start + '|' + get('title');
      if (!Number.isFinite(start)) continue;
      if (!by.has(key)) by.set(key, { title: get('title'), start, end, ex: [] });
      const w = by.get(key), name = get('exercise_title'), at = num(get('set_index'));
      let e = w.ex[w.ex.length - 1];
      if (!e || e.name !== name || (at !== null && at <= e.last)) w.ex.push(e = { name, sets: [], last: -1 });
      if (at !== null) e.last = at;
      const lbs = num(get('weight_lbs')), mi = num(get('distance_miles'));
      e.sets.push({ w: lbs !== null ? lbs * 0.45359237 : num(get('weight_kg')), r: num(get('reps')),
        km: mi !== null ? mi * 1.609344 : num(get('distance_km')), s: num(get('duration_seconds')), warm: /warm/i.test(get('set_type')) });
    }
    return [...by].map(([key, w]) => hevySession(key, w.title, w.start, w.end, w.ex.map(({ name, sets }) => ({ name, sets }))));
  }

  /* ---- Strava ---- */
  const sportKey = s => String(s || 'Workout').replace(/[^A-Za-z]/g, '') || 'Workout';
  const kindOf = sport => /^(Run|TrailRun|VirtualRun)$/i.test(sport) ? 'run' : /^(WeightTraining|Crossfit)$/i.test(sport) ? 'strength' : 'other';
  const HEVY_MARK = /logged with hevyapp/i;

  // Hevy writes the whole workout in the Strava description; this reads it back when Hevy itself is not loaded.
  function setsFromText(text) {
    const ex = []; let prev = '';
    for (const line of String(text).split(/\r?\n/).map(l => l.trim())) {
      const m = /^Set \d+: (.*)$/.exec(line);
      if (m) {
        if (prev) { ex.push({ name: prev, sets: [] }); prev = ''; }
        if (!ex.length) continue;
        const w = /([\d.]+) ?(kg|lbs?)/.exec(m[1]), r = /x ?(\d+)|(\d+) reps/.exec(m[1]), km = /([\d.]+) ?km/.exec(m[1]);
        ex[ex.length - 1].sets.push({ w: w ? w[1] * (w[2] === 'kg' ? 1 : 0.45359237) : null, r: r ? +(r[1] || r[2]) : null, km: km ? +km[1] : null, s: null, warm: /\[warm/i.test(m[1]) });
      } else if (line) prev = line;
    }
    return ex;
  }
  function stravaSession(a) {
    const sport = sportKey(a.sport), marked = HEVY_MARK.test(a.text || '');
    return { id: 's' + a.id, src: 'strava', kind: kindOf(sport), sport, title: a.title || '', start: a.start, min: (a.sec || 0) / 60,
      km: a.km || null, up: a.up || null, hr: a.hr || null, kcal: a.kcal || null, effort: a.effort || null, marked, ex: marked ? setsFromText(a.text) : [] };
  }
  const fromStravaApi = list => (list || []).map(a => { const s = a.summary || {};
    return stravaSession({ id: a.id, sport: a.sport_type, title: a.name, text: a.description, start: parseWhen(a.start_local),
      sec: num(s.moving_time) || num(s.elapsed_time), km: (num(s.distance) || 0) / 1000, up: num(s.elevation_gain), hr: num(s.avg_heartrate ?? s.avg_heart_rate),
      kcal: num(s.total_calories ?? s.calories), effort: num(s.relative_effort) });
  }).filter(s => Number.isFinite(s.start));

  function fromStravaCsv(rows) {
    // "Elapsed Time" and "Distance" appear twice: first rounded, later in seconds and metres.
    const head = rows[0].map(h => h.trim()), metres = head.indexOf('Distance') !== head.lastIndexOf('Distance');
    return rows.slice(1).map(r => { const get = k => num(r[head.lastIndexOf(k)]), str = k => r[head.indexOf(k)] || '';
      return stravaSession({ id: str('Activity ID'), sport: str('Activity Type'), title: str('Activity Name'), text: str('Activity Description'),
        start: wall(parseWhen(str('Activity Date'))), sec: get('Moving Time') || get('Elapsed Time'), km: (get('Distance') || 0) / (metres ? 1000 : 1),
        up: get('Elevation Gain'), hr: get('Average Heart Rate'), kcal: get('Calories'), effort: get('Relative Effort') });
    }).filter(s => Number.isFinite(s.start));
  }

  // { source, sessions } for the text of one export file; throws 'unknown' or 'empty'.
  function readFile(text) {
    const rows = parseCSV(text), head = (rows[0] || []).map(h => h.trim()), has = (...k) => k.every(x => head.includes(x));
    const source = has('start_time', 'exercise_title') ? 'hevy' : has('Activity ID', 'Activity Date', 'Activity Type') ? 'strava' : null;
    if (!source) throw new Error('unknown');
    const sessions = source === 'hevy' ? fromHevyCsv(rows) : fromStravaCsv(rows);
    if (!sessions.length) throw new Error('empty');
    return { source, sessions };
  }

  /* ---- merging ---- */
  const endOf = s => s.start + s.min * MIN;
  const overlap = (a, b) => { // share of the shorter one
    const shared = Math.min(endOf(a), endOf(b)) - Math.max(a.start, b.start), short = Math.min(a.min, b.min) * MIN;
    return short > 0 ? shared / short : 0;
  };
  function sameWorkout(h, s) {
    const gap = Math.abs(h.start - s.start) / MIN;
    if (s.marked) { // uploaded by Hevy: same start, or whole hours off when it was logged in another time zone
      const off = gap % 60;
      return gap <= 5 || (gap <= 14 * 60 && Math.min(off, 60 - off) <= 1 && h.title === s.title && Math.abs(h.min - s.min) <= 2);
    }
    // recorded separately, for example with a watch
    const fits = s.kind === h.kind || (h.kind === 'strength' && /^(Workout|HighIntensityIntervalTraining)$/.test(s.sport));
    return fits && overlap(h, s) >= 0.5;
  }
  function merge(hevy, strava) {
    const used = new Set(), out = [];
    for (const h of hevy) {
      const hits = strava.filter(s => !used.has(s.id) && sameWorkout(h, s));
      hits.sort((a, b) => Math.abs(a.start - h.start) - Math.abs(b.start - h.start));
      const m = { ...h };
      for (const s of hits) {
        used.add(s.id); m.src = 'both';
        for (const k of ['km', 'up', 'hr', 'kcal', 'effort']) m[k] = m[k] || s[k];
      }
      out.push(m);
    }
    for (const s of strava) if (!used.has(s.id)) out.push({ ...s });
    out.sort((a, b) => b.start - a.start);
    // The same outing recorded twice: the longest recording counts.
    const byLength = [...out].sort((a, b) => b.min - a.min), kept = [];
    for (const s of byLength) {
      s.double = kept.some(k => k.sport === s.sport && overlap(k, s) >= 0.5);
      if (!s.double) kept.push(s);
    }
    return out;
  }

  /* ---- sums ---- */
  const monday = t => { const d = Math.floor(t / DAY); return (d - (d + 3) % 7) * DAY; };
  function weeks(list, from, to) {
    const out = [], ix = new Map();
    for (let t = monday(from); t <= to; t += 7 * DAY) { const w = { t, strength: 0, run: 0, other: 0 }; ix.set(t, w); out.push(w); }
    for (const s of list) { const w = ix.get(monday(s.start)); if (w && !s.double) w[s.kind] += s.min; }
    return out;
  }
  const assisted = name => /assisted/i.test(name);
  const volume = s => s.ex.reduce((a, e) => assisted(e.name) ? a : a + e.sets.reduce((b, x) => b + (x.warm ? 0 : (x.w || 0) * (x.r || 0)), 0), 0);
  // Epley's estimate; above 12 reps it is too far off to use.
  const oneRep = s => !s.w || !s.r || s.r > 12 ? null : s.r === 1 ? s.w : s.w * (1 + s.r / 30);
  function exercises(list) {
    const by = new Map();
    for (const s of [...list].sort((a, b) => a.start - b.start)) {
      const best = new Map();
      for (const e of s.ex) if (!assisted(e.name)) for (const x of e.sets) {
        const v = x.warm ? null : oneRep(x);
        if (v && v > (best.get(e.name)?.v || 0)) best.set(e.name, { t: s.start, v, w: x.w, r: x.r });
      }
      for (const [name, p] of best) by.set(name, [...(by.get(name) || []), p]);
    }
    return [...by].map(([name, points]) => ({ name, points })).sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
  }

  /* ---- standing still ---- */
  // An exercise stalls when its best estimate has stood for three weeks and at least three later sessions.
  // A break of more than three weeks starts the count again, and an exercise not done for three weeks is left alone.
  const STALL_DAYS = 21, STALL_SESSIONS = 3, dayOf = t => Math.floor(t / DAY);
  function stalls(list, now) {
    const by = new Map();
    for (const s of [...list].sort((a, b) => a.start - b.start)) {
      const sets = new Map();
      for (const e of s.ex) if (!assisted(e.name)) sets.set(e.name, [...(sets.get(e.name) || []), ...e.sets.filter(x => !x.warm && x.w && x.r)]);
      for (const [name, xs] of sets) {
        if (!xs.length) continue;
        let b = by.get(name);
        if (b && dayOf(s.start) - dayOf(b.last) > STALL_DAYS) b = null;
        const top = xs.filter(oneRep).sort((x, y) => oneRep(y) - oneRep(x))[0];
        // Above 12 reps there is no estimate, but more reps with at least the same weight is still progress.
        const more = b && xs.find(x => x.r > 12 && x.w >= b.w && x.r > b.r);
        if (!b) { if (top) by.set(name, { v: oneRep(top), w: top.w, r: top.r, t: s.start, last: s.start, after: 0 }); else by.delete(name); }
        else if (top && oneRep(top) > b.v + 1e-9) Object.assign(b, { v: oneRep(top), w: top.w, r: top.r, t: s.start, last: s.start, after: 0 });
        else if (more) Object.assign(b, { w: more.w, r: more.r, t: s.start, last: s.start, after: 0 });
        else Object.assign(b, { last: s.start, after: b.after + 1 });
      }
    }
    return [...by].filter(([, b]) => b.after >= STALL_SESSIONS && dayOf(b.last) - dayOf(b.t) >= STALL_DAYS && dayOf(now) - dayOf(b.last) <= STALL_DAYS)
      .map(([name, b]) => ({ name, t: b.t, w: b.w, r: b.r, after: b.after, weeks: Math.floor((dayOf(b.last) - dayOf(b.t)) / 7) })).sort((a, b) => b.weeks - a.weeks || a.name.localeCompare(b.name));
  }

  const api = { DAY, wall, parseCSV, parseWhen, fromHevyApi, fromStravaApi, readFile, merge, weeks, exercises, stalls, volume, oneRep, monday, setsFromText };
  if (typeof module !== 'undefined') module.exports = api; else root.Train = api;
})(typeof self !== 'undefined' ? self : this);
