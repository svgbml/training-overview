// Rest and sleep before a workout, next to how that workout went. No DOM here, so node can test it.
(function (root) {
  const T = typeof module !== 'undefined' ? require('./train.js') : root.Train, HOUR = 36e5, DAY = T.DAY;
  const GROUPS = { rest: 4, sleep: 4 }, ENOUGH = 12;
  const median = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

  /* ---- sleep files ---- */
  function hours(v) {
    const s = String(v ?? '').trim(), m = /^(\d\d?):(\d\d)(?::\d\d)?$/.exec(s) || /^(\d\d?) ?(?:u|h|uur)\w* ?(\d\d?)?/i.exec(s);
    const n = m ? +m[1] + (m[2] || 0) / 60 : /^\d\d?([.,]\d+)?$/.test(s) ? +s.replace(',', '.') : NaN;
    return n > 0 && n <= 24 ? n : null;
  }
  const when = s => { const m = /^(\d\d?)[-/.](\d\d?)[-/.](\d{4})(.*)$/.exec(String(s ?? '').trim()); return T.parseWhen(m ? `${m[3]}-${m[2]}-${m[1]}${m[4]}` : s); };
  // Samsung Health's sleep file (times in UTC with an offset), or a table with a date and hours. Returns null for any other file.
  // Every piece of sleep is { end, h }: when it ended, on the local clock, and how long it was.
  function readSleep(text) {
    const first = String(text).split(/\r?\n/, 1)[0];
    let rows = T.parseCSV(!first.includes(',') && first.includes(';') ? String(text).replace(/,/g, '.').replace(/;/g, ',') : text);
    if (/^com\.samsung\.\w+\.sleep$/.test(rows[0]?.[0] || '')) rows = rows.slice(1);
    if (!rows.length) return null;
    const head = rows[0].map(h => h.trim().toLowerCase().split('.').pop()), col = (...names) => head.findIndex(h => names.includes(h));
    const samsung = rows[0].some(h => /samsung\.health\.sleep\./.test(h)), from = col('start_time'), till = col('end_time'), shift = col('time_offset');
    const date = col('date', 'datum'), long = col('hours', 'uren', 'sleep', 'slaap'), out = [];
    if (samsung && from >= 0 && till >= 0) {
      const time = (v, off) => { const ms = /^\d{12,}$/.test(v) ? +v : T.parseWhen(v), m = /([+-])(\d\d):?(\d\d)/.exec(off); return m ? ms + (m[1] + '1') * (m[2] * 60 + +m[3]) * 60e3 : T.wall(ms); };
      const parts = rows.slice(1).map(r => [time(r[from], r[shift] || ''), time(r[till], r[shift] || '')]).filter(([a, b]) => b > a && b - a <= DAY).sort((a, b) => a[0] - b[0]);
      let open = null; // a watch and a phone may both have recorded the same night
      for (const [a, b] of parts) if (open && a < open[1]) open[1] = Math.max(open[1], b); else out.push(open = [a, b]);
      return out.map(([a, b]) => ({ end: b, h: (b - a) / HOUR }));
    }
    if (date < 0 || long < 0) return null;
    for (const r of rows.slice(1)) { const end = when(r[date]), h = hours(r[long]); if (Number.isFinite(end) && h) out.push({ end: Math.floor(end / DAY) * DAY, h }); }
    return out;
  }

  /* ---- workouts ---- */
  // Walking and yoga leave a day a rest day.
  const training = s => !s.double && !/^(Walk|Yoga)$/.test(s.sport);
  // Compares each workout with the three before it: the same exercise for strength, any run for running.
  // Runs of different lengths compare through Riegel's formula, which fits up to a half marathon.
  const LOOKBACK = 42 * DAY;
  function results(all, sleep) {
    const past = new Map(), out = []; let last = null;
    const night = new Map(); for (const n of sleep || []) { const d = Math.floor(n.end / DAY); night.set(d, [...(night.get(d) || []), n]); }
    for (const s of [...all].filter(training).sort((a, b) => a.start - b.start)) {
      const day = Math.floor(s.start / DAY), values = new Map();
      if (s.kind === 'strength') for (const e of T.exercises([s])) values.set(e.name, e.points[0].v);
      if (s.kind === 'run' && s.km >= 1 && s.km <= 21.2 && s.min) values.set('', 1 / (s.min * (5 / s.km) ** 1.06));
      const diffs = [];
      for (const [name, v] of values) {
        const key = s.kind + name, before = (past.get(key) || []).filter(p => s.start - p.t <= LOOKBACK).slice(-3);
        if (before.length >= 2) diffs.push((v / mean(before.map(p => p.v)) - 1) * 100);
        past.set(key, [...before, { t: s.start, v }]);
      }
      const slept = (night.get(day) || []).filter(n => n.end <= s.start).reduce((a, n) => a + n.h, 0);
      if (diffs.length) out.push({ id: s.id, kind: s.kind, t: s.start, title: s.title, change: mean(diffs), rest: last === null ? null : Math.max(0, day - last - 1), sleep: slept >= 2 ? slept : null });
      last = day;
    }
    return out;
  }
  const groupOf = { rest: v => v === null || v > 7 ? -1 : Math.min(v, 3), sleep: v => v === null ? -1 : v <= 6 ? 0 : v <= 7 ? 1 : v <= 8 ? 2 : 3 };

  /* ---- is there a pattern? ---- */
  const ranks = a => { const s = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), out = [];
    for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j][0] === s[i][0]) j++; for (let k = i; k < j; k++) out[s[k][1]] = (i + j - 1) / 2; i = j; } return out; };
  function rho(x, y) { const a = mean(x), b = mean(y); let xy = 0, xx = 0, yy = 0; x.forEach((v, i) => { xy += (v - a) * (y[i] - b); xx += (v - a) ** 2; yy += (y[i] - b) ** 2; }); return xx && yy ? xy / Math.sqrt(xx * yy) : 0; }
  // Spearman's rank correlation; p is the share of 4000 random orders that gives one at least as strong.
  function link(xs, ys) {
    const x = ranks(xs), y = ranks(ys), r = rho(x, y); let seed = 11, hit = 1;
    for (let n = 0; n < 4000; n++) {
      for (let i = y.length - 1; i > 0; i--) { seed = seed * 16807 % 2147483647; const j = seed % (i + 1); [y[i], y[j]] = [y[j], y[i]]; }
      if (Math.abs(rho(x, y)) >= Math.abs(r) - 1e-9) hit++;
    }
    return { r, p: hit / 4001 };
  }
  // by: 'rest' or 'sleep'. verdict: 'few', 'none', 'better' or 'worse' (with more rest or sleep).
  function compare(points, by) {
    const used = points.map(p => ({ ...p, group: groupOf[by](p[by]) })).filter(p => p.group >= 0);
    const groups = Array.from({ length: GROUPS[by] }, (_, i) => { const g = used.filter(p => p.group === i).map(p => p.change); return { n: g.length, median: g.length ? median(g) : null }; });
    if (used.length < ENOUGH || groups.filter(g => g.n >= 3).length < 2) return { points: used, groups, verdict: 'few', enough: ENOUGH };
    const { r, p } = link(used.map(x => x[by]), used.map(x => x.change));
    return { points: used, groups, r, p, enough: ENOUGH, verdict: p >= 0.05 ? 'none' : r > 0 ? 'better' : 'worse' };
  }

  const api = { readSleep, results, compare, link };
  if (typeof module !== 'undefined') module.exports = api; else root.Recovery = api;
})(typeof self !== 'undefined' ? self : this);
