{
  const $ = id => document.getElementById(id), T = Train, KINDS = ['strength', 'run', 'other'], KEY = 'training-overview';
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k !== null && k !== undefined && k !== '')); return n; };
  const now = () => T.wall(Date.now());
  let store = {}; try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { }
  const prefs = { lang: 'nl', period: 26, off: [], exercise: '', ...store.prefs };
  let raw = null; // { hevy: [], strava: [] } from files; live data is never stored
  let isLive = false, mcp = null, busy = false, all = [], shown = 25, notes = [], t = TEXT[prefs.lang] || TEXT.nl;
  let ready = false; // stored exports are loaded after the update check, see updater.js
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ prefs, data: isLive || !ready ? store.data : raw })); } catch { } };

  /* ---- formats ---- */
  const loc = () => prefs.lang === 'nl' ? 'nl-NL' : 'en-GB';
  const n0 = (v, d = 0) => v.toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d });
  const kg = v => v.toLocaleString(loc(), { maximumFractionDigits: 1 });
  const date = (ms, o = { day: 'numeric', month: 'short' }) => new Date(ms).toLocaleDateString(loc(), { ...o, timeZone: 'UTC' });
  const dur = min => { const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} ${t.hour} ${String(m % 60).padStart(2, '0')}`; };
  const pace = p => { const s = Math.round(p * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const sport = s => t.sports[s] || s.replace(/([a-z])([A-Z])/g, '$1 $2');

  /* ---- tooltip ---- */
  const tip = (text, x, y) => { const b = $('tip'); b.hidden = !text; if (!text) return; b.textContent = text;
    b.style.transform = `translate(${Math.max(8, Math.min(x + 14, innerWidth - b.offsetWidth - 8))}px,${Math.max(8, y - b.offsetHeight - 12)}px)`; };
  const hover = (node, text) => { node.onpointermove = e => tip(text, e.clientX, e.clientY); node.onpointerleave = node.onblur = () => tip('');
    node.onfocus = () => { const r = node.getBoundingClientRect(); tip(text, r.left, r.top + 40); }; };

  /* ---- drawing ---- */
  function slice() {
    const to = now(), weeks = +prefs.period, first = all.length ? all[all.length - 1].start : to;
    const from = weeks ? T.monday(to) - (weeks - 1) * 7 * T.DAY : T.monday(first);
    return { from, to, list: all.filter(s => s.start >= from && !prefs.off.includes(s.kind)) };
  }
  function draw() {
    t = TEXT[prefs.lang] || TEXT.nl; document.documentElement.lang = prefs.lang;
    document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t[n.dataset.t]; });
    document.title = t.name; $('lang').textContent = t.lang; Updater.render(t);
    const data = raw || Example(now());
    all = T.merge(data.hevy || [], data.strava || []);
    const { from, to, list } = slice(), counted = list.filter(s => !s.double);
    $('live').hidden = !mcp; $('live').disabled = busy; $('clear').hidden = !raw || isLive;
    $('period').replaceChildren(...[12, 26, 52, 0].map(p => el('option', { value: p, textContent: t['p' + p], selected: +prefs.period === p })));
    $('kinds').replaceChildren(...KINDS.map(k => { const b = el('button', { onclick: () => { prefs.off = prefs.off.includes(k) ? prefs.off.filter(x => x !== k) : [...prefs.off, k]; save(); draw(); $('kinds').children[KINDS.indexOf(k)].focus(); } }, el('i', { className: k }), t[k]);
      b.setAttribute('aria-pressed', !prefs.off.includes(k)); return b; }));
    header(data, counted, from, to); weeks(counted, from, to); strength(counted); running(counted); log(list);
  }
  function header(data, list, from, to) {
    $('title').textContent = `${list.length ? list.length + ' ' + (list.length === 1 ? t.session : t.sessions) : t.none} ${t['in' + prefs.period]}`;
    const h = (data.hevy || []).length, s = (data.strava || []).length;
    const line = busy ? t.loading : !ready && store.data ? t.updateBusy : !raw ? (mcp ? t.exampleLive : t.example) : h && s ? t.got(h, s, all.filter(x => x.src === 'both').length) : h ? t.only.hevy(h) : t.only.strava(s);
    $('status').textContent = [line, ...notes.map(f => f())].join(' ');
    const sum = (k, f) => list.filter(x => !k || x.kind === k).reduce((a, x) => a + (f(x) || 0), 0);
    const weeksHit = new Set(list.map(x => T.monday(x.start))).size, weeksAll = Math.round((T.monday(to) - T.monday(from)) / (7 * T.DAY)) + 1;
    const last = list.length ? Math.floor(to / T.DAY) - Math.floor(list[0].start / T.DAY) : null;
    $('figures').replaceChildren(...[
      [t.fStrength, n0(sum('strength', () => 1))], [t.fRun, n0(sum('run', x => x.km), 1) + ' km'], [t.fTime, dur(sum('', x => x.min))],
      [t.fWeeks, `${weeksHit} ${t.of} ${weeksAll}`], [t.fLast, last === null ? '–' : last <= 0 ? t.today : last === 1 ? t.yesterday : t.daysAgo(last)],
    ].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
  }
  function weeks(list, from, to) {
    const { byMonth, list: bs } = T.buckets(list, from, to), total = b => b.strength + b.run + b.other;
    $('chartTitle').textContent = byMonth ? t.perMonth : t.perWeek;
    const maxH = Math.max(1, ...bs.map(total).map(m => m / 60)), step = [0.5, 1, 2, 5, 10, 20, 50, 100].find(s => maxH / s <= 4) || 200, top = Math.ceil(maxH / step) * step;
    const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
    $('yaxis').replaceChildren(...ticks.map(v => { const s = el('span', { textContent: n0(v, step < 1 ? 1 : 0) }); s.style.bottom = v / top * 100 + '%'; return s; }));
    $('cols').replaceChildren(...ticks.slice(1).map(v => { const h = el('hr', {}); h.style.bottom = v / top * 100 + '%'; return h; }), ...bs.map(b => {
      const parts = KINDS.filter(k => b[k] > 0), when = byMonth ? date(b.t, { month: 'long', year: 'numeric' }) : `${t.week} ${date(b.t)}`;
      const text = [when, ...(parts.length ? parts.map(k => `${t[k]}: ${dur(b[k])}`) : [t.none])].join('\n');
      const c = el('button', { type: 'button' }, ...parts.map(k => { const s = el('b', { className: k }); s.style.height = b[k] / 60 / top * 100 + '%'; return s; }));
      c.setAttribute('aria-label', text.replace(/\n/g, ', ')); hover(c, text); return c; }));
    const every = Math.ceil(bs.length / Math.max(3, Math.floor(($('cols').clientWidth || 600) / 80)));
    $('xaxis').replaceChildren(...bs.map((b, i) => el('span', {}, i % every || bs.length - i < every * 0.6 ? '' : el('em', { textContent: byMonth ? date(b.t, { month: 'short', year: '2-digit' }) : date(b.t) }))));
  }
  const NS = 'http://www.w3.org/2000/svg';
  // One line of dots over time. points: { t, v, tip }; flip puts the lowest value on top.
  function line(svg, points, color, flip, fmt, label) {
    svg.replaceChildren(); svg.style.display = points.length ? '' : 'none'; if (!points.length) return;
    const W = svg.clientWidth || 400, H = 220, L = 44, R = 18, B = 26, Tp = 12, s = (n, a, text) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; svg.append(e); return e; };
    svg.setAttribute('aria-label', `${label}: ${points.map(p => p.tip.replace(/\n/g, ' ')).join('; ')}`);
    let lo = Math.min(...points.map(p => p.v)), hi = Math.max(...points.map(p => p.v));
    const step = (flip ? [1 / 12, 1 / 6, 0.25, 0.5, 1, 2, 5] : [1, 2, 5, 10, 20, 50, 100]).find(x => (hi - lo) / x <= 3.5) || (hi - lo) / 3;
    lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step; if (hi === lo) { hi += step; lo -= step; }
    const t0 = points[0].t, t1 = points[points.length - 1].t, X = v => t1 === t0 ? (L + W - R) / 2 : L + (v - t0) / (t1 - t0) * (W - L - R);
    const Y = v => { const f = (v - lo) / (hi - lo); return Tp + (flip ? f : 1 - f) * (H - Tp - B); };
    for (let v = lo; v <= hi + step / 2; v += step) { s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--rule)' }); s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, fmt(v)); }
    if (t1 === t0) s('text', { x: X(t0), y: H - 5, 'text-anchor': 'middle' }, date(t0));
    else { s('text', { x: L, y: H - 5 }, date(t0)); s('text', { x: W - R, y: H - 5, 'text-anchor': 'end' }, date(t1)); }
    s('polyline', { points: points.map(p => `${X(p.t)},${Y(p.v)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    const dots = points.map(p => s('circle', { cx: X(p.t), cy: Y(p.v), r: 4.5, fill: color, stroke: 'var(--wash)', 'stroke-width': 2 }));
    svg.onpointermove = e => { const x = e.clientX - svg.getBoundingClientRect().left; let i = 0; points.forEach((p, j) => { if (Math.abs(X(p.t) - x) < Math.abs(X(points[i].t) - x)) i = j; });
      dots.forEach((d, j) => d.setAttribute('r', j === i ? 7 : 4.5)); tip(points[i].tip, e.clientX, e.clientY); };
    svg.onpointerleave = () => { dots.forEach(d => d.setAttribute('r', 4.5)); tip(''); };
  }
  function strength(list) {
    const ex = T.exercises(list), cur = ex.find(e => e.name === prefs.exercise) || ex[0], pick = $('exercise');
    pick.hidden = !ex.length; pick.setAttribute('aria-label', t.exercise);
    pick.replaceChildren(...ex.map(e => el('option', { value: e.name, textContent: `${e.name} (${e.points.length})`, selected: e === cur })));
    const p = cur ? cur.points : [];
    $('exText').textContent = !p.length ? t.exNone : p.length === 1 ? t.exOne(kg(p[0].v)) : t.exText(kg(p[0].v), kg(p[p.length - 1].v));
    line($('exChart'), p.map(x => ({ ...x, tip: `${kg(x.v)} kg\n${kg(x.w)} kg × ${x.r}\n${date(x.t)}` })), 'var(--strength)', false, v => n0(v), cur ? cur.name : '');
  }
  function running(list) {
    const runs = list.filter(s => s.kind === 'run' && s.km > 0.2 && s.min).reverse(), km = runs.reduce((a, s) => a + s.km, 0);
    $('paceText').textContent = runs.length ? t.paceText(n0(km, 1), pace(runs.reduce((a, s) => a + s.min, 0) / km)) : t.paceNone;
    line($('paceChart'), runs.map(s => ({ t: s.start, v: s.min / s.km, tip: `${pace(s.min / s.km)} /km\n${n0(s.km, 1)} km, ${dur(s.min)}\n${date(s.start)}` })), 'var(--run)', true, pace, t.paceTitle);
  }
  const setText = x => [x.w ? `${kg(x.w)} kg` : '', x.r ? (x.w ? `× ${x.r}` : `${x.r} ${t.reps}`) : '', x.km ? `${kg(x.km)} km` : '', x.s ? dur(x.s / 60) : ''].filter(Boolean).join(' ') + (x.warm ? ` (${t.warm})` : '');
  function log(list) {
    const out = []; let month = '';
    for (const s of list.slice(0, shown)) {
      const m = date(s.start, { month: 'long', year: 'numeric' }), vol = T.volume(s);
      if (m !== month) out.push(el('h3', { textContent: month = m }));
      const facts = [[t.volume, vol && n0(vol) + ' kg'], [t.climb, s.up && n0(s.up) + ' m'], [t.hr, s.hr && n0(s.hr)], [t.kcal, s.kcal && n0(s.kcal)], [t.effort, s.effort && n0(s.effort)]].filter(f => f[1]).map(f => f.join(': '));
      out.push(el('details', { className: s.double ? 'no' : '' },
        el('summary', {}, el('i', { className: s.kind }), el('span', { className: 'd dim', textContent: date(s.start, { weekday: 'short', day: 'numeric', month: 'short' }) }),
          el('b', { textContent: s.title || sport(s.sport) }), el('span', { className: 'v', textContent: [s.km ? n0(s.km, 1) + ' km' : '', dur(s.min)].filter(Boolean).join(', ') })),
        el('div', { className: 'in small' }, el('p', { textContent: `${sport(s.sport)}, ${new Date(s.start).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })}. ${t.from[s.src]}.` }),
          s.double ? el('p', { textContent: t.double }) : null, facts.length ? el('p', { textContent: facts.join(' · ') }) : null,
          s.ex.length ? el('ul', {}, ...s.ex.map(e => el('li', {}, el('strong', { textContent: e.name + ': ' }), e.sets.map(setText).filter(Boolean).join(', ')))) : null)));
    }
    $('log').replaceChildren(...(out.length ? out : [el('p', { className: 'dim', textContent: t.none })])); $('more').hidden = list.length <= shown;
  }

  /* ---- loading ---- */
  async function openFiles(files) {
    await loaded; Updater.seal();
    const next = isLive || !raw ? {} : { ...raw }; notes = []; let ok = false;
    for (const f of files) try { const r = T.readFile(await f.text()); next[r.source] = r.sessions; ok = true; }
      catch (e) { const k = e.message === 'empty' ? 'empty' : 'unknown', name = f.name; notes.push(() => t[k](name)); }
    if (ok) { raw = next; isLive = false; shown = 25; save(); }
    draw();
  }
  const body = r => { if (r?.payload && typeof r.payload === 'object') return r.payload;
    const text = typeof r?.payload === 'string' ? r.payload : (r?.content || r?.result?.content || []).find(c => c.type === 'text')?.text; return JSON.parse(text); };
  async function pages(server, app, step) { // step(cursor) -> [tool, input]; returns every page's payload
    const got = []; let cur = null;
    try {
      for (let i = 0; i < 60; i++) {
        const [tool, input] = step(cur), r = await mcp.callTool(server, tool, input), p = body(r?.result || r);
        got.push(p);
        cur = app === 'Hevy' ? ((p.page || i + 1) < (p.page_count || 0) ? (p.page || i + 1) + 1 : null) : (p.has_next_page ? p.end_cursor : null);
        if (!cur) return got;
      }
      notes.push(() => t.fail(app, t.partial) + '.');
    } catch (e) {
      const c = String(e?.code || ''), why = got.length ? 'partial' : /not_connected|unavailable/.test(c) ? 'notConnected' : /denied|consent|authz|forbidden/.test(c) ? 'denied' : 'failed';
      notes.push(() => t.fail(app, t[why]) + '.');
    }
    return got;
  }
  async function loadLive() {
    if (!mcp || busy) return; busy = true; notes = []; draw();
    const [h, s] = await Promise.all([
      pages('Hevy', 'Hevy', c => ['get_user_workouts', { page: c || 1, pageSize: 10 }]),
      pages('Strava', 'Strava', c => ['list_activities', c ? { first: 100, after: c } : { first: 100 }])]);
    busy = false;
    const next = { hevy: T.fromHevyApi(h.flatMap(p => p.workouts || [])), strava: T.fromStravaApi(s.flatMap(p => p.activities || [])) };
    if (next.hevy.length || next.strava.length) { raw = next; isLive = true; }
    draw();
  }

  $('file').onchange = e => { openFiles([...e.target.files]); e.target.value = ''; };
  $('live').onclick = loadLive;
  $('clear').onclick = () => { raw = null; store.data = null; notes = []; save(); draw(); };
  $('lang').onclick = () => { prefs.lang = prefs.lang === 'nl' ? 'en' : 'nl'; save(); draw(); };
  $('period').onchange = e => { prefs.period = +e.target.value; shown = 25; save(); draw(); };
  $('exercise').onchange = e => { prefs.exercise = e.target.value; save(); draw(); };
  $('more').onclick = () => { shown += 50; draw(); };
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); });
  let width = 0; const resize = new ResizeObserver(() => { if (Math.abs(innerWidth - width) > 1) { width = innerWidth; draw(); } }); resize.observe(document.body);
  const loaded = Updater.start(t).then(() => { ready = true; if (store.data) { Updater.seal(); raw = store.data; } draw(); });
  draw();
  if (window.claude?.use) window.claude.use('mcp').then(m => { mcp = m; if (m) loadLive(); }).catch(() => { });
}
