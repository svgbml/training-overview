{
  const $ = id => document.getElementById(id), T = Train, M = Muscles, R = Recovery, KINDS = ['strength', 'run', 'other'], KEY = 'training-overview';
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k !== null && k !== undefined && k !== '')); return n; };
  const now = () => T.wall(Date.now());
  let store = {}; try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { }
  const prefs = { lang: 'nl', period: 26, off: [], muscles: {}, recBy: 'rest', recOf: 'strength', ...store.prefs };
  let raw = null; // { hevy: [], strava: [] } from files; live data is never stored
  let sleep = null; // from a file, kept apart so it also goes with live data
  let isLive = false, mcp = null, busy = false, all = [], shown = 25, notes = [], t = TEXT[prefs.lang] || TEXT.nl;
  let ready = false; // stored exports are loaded after the update check, see updater.js
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ prefs, data: isLive || !ready ? store.data : raw, sleep: ready ? sleep : store.sleep })); } catch { } };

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
  let list = [], from = 0, to = 0, picked = null, allLifts = false;
  function draw() {
    t = TEXT[prefs.lang] || TEXT.nl; document.documentElement.lang = prefs.lang;
    document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t[n.dataset.t]; });
    document.title = t.name; $('lang').textContent = t.lang; Updater.render(t);
    feedback($('feedback'), { ...TOOL, lang: prefs.lang });
    const data = raw || Example(now()), weeksBack = +prefs.period;
    all = T.merge(data.hevy || [], data.strava || []); to = now();
    from = weeksBack ? T.monday(to) - (weeksBack - 1) * 7 * T.DAY : T.monday(all.length ? all[all.length - 1].start : to);
    list = all.filter(s => s.start >= from && !prefs.off.includes(s.kind));
    if (!list.some(s => s.id === picked)) picked = list[0]?.id ?? null;
    $('live').hidden = !mcp; $('live').disabled = busy; $('clear').hidden = !(raw && !isLive) && !sleep;
    toggles($('period'), [12, 26, 52, 0], p => [t['p' + p]], p => weeksBack === p, p => { prefs.period = p; shown = 25; });
    $('period').setAttribute('aria-label', t.period);
    toggles($('kinds'), KINDS, k => [el('i', { className: k }), t[k]], k => !prefs.off.includes(k), k => { prefs.off = prefs.off.includes(k) ? prefs.off.filter(x => x !== k) : [...prefs.off, k]; });
    const counted = list.filter(s => !s.double);
    header(data, counted); calendar(); panel(); strength(counted); muscles(counted); running(counted); recovery(data); $('find').placeholder = t.find; $('find').setAttribute('aria-label', t.find); log();
  }
  function toggles(box, items, label, on, act) {
    box.replaceChildren(...items.map((x, i) => { const b = el('button', { type: 'button', onclick: () => { act(x); save(); draw(); box.children[i].focus(); } }, ...label(x)); b.setAttribute('aria-pressed', on(x)); return b; }));
  }
  const pairs = p => p.map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })));
  function header(data, list) {
    $('title').textContent = `${list.length ? list.length + ' ' + (list.length === 1 ? t.session : t.sessions) : t.none} ${t['in' + prefs.period]}`;
    const h = (data.hevy || []).length, s = (data.strava || []).length;
    const line = busy ? t.loading : !ready && store.data ? t.updateBusy : !raw ? (mcp ? t.exampleLive : t.example) : h && s ? t.got(h, s, all.filter(x => x.src === 'both').length) : h ? t.only.hevy(h) : t.only.strava(s);
    $('status').textContent = [line, ...notes.map(f => f())].join(' ');
    const sum = (k, f) => list.filter(x => !k || x.kind === k).reduce((a, x) => a + (f(x) || 0), 0);
    const hit = new Set(list.map(x => T.monday(x.start))).size, weeks = Math.round((T.monday(to) - T.monday(from)) / (7 * T.DAY)) + 1;
    const last = list.length ? Math.floor(to / T.DAY) - Math.floor(list[0].start / T.DAY) : null;
    $('figures').replaceChildren(...pairs([
      [t.fStrength, n0(sum('strength', () => 1))], [t.fRun, n0(sum('run', x => x.km), 1) + ' km'], [t.fTime, dur(sum('', x => x.min))],
      [t.fWeeks, `${hit} ${t.of} ${weeks}`], [t.fLast, last === null ? '–' : last <= 0 ? t.today : last === 1 ? t.yesterday : t.daysAgo(last)]]));
  }

  // One column per week, one row per day. A mark's area follows the length of the session.
  const HEAD = 24, BARS = 96, BAR = 72;
  function calendar() {
    const ws = T.weeks(list, from, to), grid = $('grid'), box = $('scroll'), first = T.monday(from);
    const w = Math.max(16, Math.floor((box.clientWidth || 600) / ws.length * 100) / 100), h = Math.max(24, Math.min(38, w)), bottom = HEAD + 7 * h;
    $('cal').style.setProperty('--h', h + 'px'); $('cal').style.setProperty('--w', w + 'px'); $('cal').style.setProperty('--n', ws.length);
    const top = Math.max(1, Math.ceil(Math.max(...ws.map(x => (x.strength + x.run + x.other) / 60))));
    $('days').replaceChildren(...Array.from({ length: 7 }, (_, i) => el('span', { textContent: date(first + i * T.DAY, { weekday: 'short' }) })), el('span', { className: 'axis', textContent: `${top} ${t.hour}` }));
    const put = (n, css) => { Object.assign(n.style, css); return n; }, nodes = [];
    let month = -1, room = -99;
    ws.forEach((x, i) => {
      const total = KINDS.filter(k => x[k] > 0), text = [t.weekTotal(date(x.t)), ...(total.length ? total.map(k => `${t[k]}: ${dur(x[k])}`) : [t.none])].join('\n');
      const bar = el('div', { className: 'bar' }, ...total.map(k => put(el('b', { className: k }), { height: Math.max(2, x[k] / 60 / top * BAR) + 'px' })));
      const col = put(el('div', { className: 'wk' }, bar), { left: i * w + 'px' }); hover(col, text); nodes.push(col);
      const d = new Date(x.t), m = d.getUTCMonth();
      if (m !== month && i * w - room > 40) { nodes.push(put(el('span', { className: 'mon', textContent: date(x.t, { month: 'short' }) + (m === 0 || month < 0 ? ` ${d.getUTCFullYear()}` : '') }), { left: i * w + 'px' })); room = i * w + (m === 0 || month < 0 ? 30 : 0); month = m; }
    });
    for (const y of [HEAD, bottom, bottom + BARS - BAR]) nodes.push(put(el('hr', {}), { top: y + 'px' }));
    const byDay = new Map(); for (const s of [...list].reverse()) { const d = Math.floor(s.start / T.DAY); byDay.set(d, [...(byDay.get(d) || []), s]); }
    for (const [d, group] of byDay) {
      const n = Math.ceil(Math.sqrt(group.length)), col = Math.floor((d * T.DAY - first) / (7 * T.DAY)), row = d - first / T.DAY - col * 7, cw = w / n, ch = h / n, rows = Math.ceil(group.length / n);
      group.forEach((s, i) => {
        const size = Math.max(6, (Math.min(cw, ch) - 3) * Math.min(1, Math.max(0.45, Math.sqrt(s.min / 75)))), b = el('button', { type: 'button', className: `mark ${s.kind}${s.double ? ' no' : ''}`, onclick: () => pick(s.id) });
        b.dataset.id = s.id; b.setAttribute('aria-label', `${date(s.start)}: ${name(s)}, ${amount(s)}`); hover(b, `${name(s)}\n${amount(s)}\n${date(s.start, { weekday: 'long', day: 'numeric', month: 'long' })}`);
        nodes.push(put(b, { width: size + 'px', height: size + 'px', left: col * w + cw * (i % n + 0.5) + 'px', top: HEAD + row * h + (h - rows * ch) / 2 + ch * (Math.floor(i / n) + 0.5) + 'px' }));
      });
    }
    const at = box.scrollLeft, wide = grid.scrollWidth; grid.replaceChildren(...nodes); grid.setAttribute('aria-label', t.calendar);
    if (ws.length * w > box.clientWidth + 2) box.scrollLeft = wide === grid.scrollWidth && at ? at : 1e6; // newest weeks in view
    mark();
  }
  const mark = () => $('grid').querySelectorAll('.mark').forEach(b => { const on = b.dataset.id === picked; b.setAttribute('aria-pressed', on); b.tabIndex = on ? 0 : -1; });
  function pick(id, focus) {
    picked = id; mark(); panel();
    const b = [...$('grid').querySelectorAll('.mark')].find(x => x.dataset.id === id), box = $('scroll'); if (!b) return;
    if (focus) b.focus({ preventScroll: true });
    if (b.offsetLeft < box.scrollLeft + 20 || b.offsetLeft > box.scrollLeft + box.clientWidth - 20) box.scrollLeft = b.offsetLeft - box.clientWidth / 2;
  }
  const step = (d, focus) => { const i = list.findIndex(s => s.id === picked) - d; if (list[i]) pick(list[i].id, focus); }; // list runs from new to old

  const name = s => s.title || sport(s.sport), amount = s => [s.km ? n0(s.km, 1) + ' km' : '', dur(s.min)].filter(Boolean).join(', ');
  const setText = x => [x.w ? `${kg(x.w)} kg` : '', x.r ? (x.w ? `× ${x.r}` : `${x.r} ${t.reps}`) : '', x.km ? `${kg(x.km)} km` : '', x.s ? dur(x.s / 60) : ''].filter(Boolean).join(' ');
  function body(s) {
    const vol = T.volume(s), facts = [[t.volume, vol && n0(vol) + ' kg'], [t.climb, s.up && n0(s.up) + ' m'], [t.hr, s.hr && n0(s.hr)], [t.kcal, s.kcal && n0(s.kcal)], [t.effort, s.effort && n0(s.effort)]].filter(f => f[1]);
    return el('div', { className: 'body' }, el('p', { textContent: `${sport(s.sport)}, ${new Date(s.start).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })}. ${t.from[s.src]}.` }),
      s.double ? el('p', { textContent: t.double }) : null, ...facts.map(f => el('p', { textContent: f.join(': ') })),
      s.ex.length ? el('ul', { className: 'sets' }, ...s.ex.map(e => el('li', {}, el('strong', { textContent: e.name }), ...e.sets.filter(setText).map(x => el('span', { className: x.warm ? 'warm' : '', textContent: setText(x) + (x.warm ? ` (${t.warm})` : '') }))))) : null);
  }
  function panel() {
    const i = list.findIndex(s => s.id === picked), s = list[i];
    if (!s) { $('panel').replaceChildren(el('p', { className: 'dim', textContent: t.none })); return; }
    const nav = (d, sign, label, off) => { const b = el('button', { type: 'button', textContent: sign, disabled: off, onclick: () => { step(d); $('panel').querySelectorAll('.nav button')[d < 0 ? 0 : 1].focus(); } }); b.setAttribute('aria-label', label); return b; };
    $('panel').replaceChildren(el('div', { className: 'row between nav' }, el('span', { className: 'dim', textContent: date(s.start, { weekday: 'long', day: 'numeric', month: 'long' }) }), el('div', { className: 'row' }, nav(-1, '‹', t.prev, i === list.length - 1), nav(1, '›', t.next, i === 0))),
      el('h2', { textContent: name(s) }), el('p', { className: 'big', textContent: amount(s) }), body(s));
  }

  const NS = 'http://www.w3.org/2000/svg';
  // One line of dots over time. points: { t, v, tip }; flip puts the lowest value on top; small leaves out the axes.
  function line(svg, points, color, flip, fmt, label, small) {
    svg.replaceChildren(); svg.style.display = points.length ? '' : 'none'; if (!points.length) return;
    const W = svg.clientWidth || 300, H = svg.clientHeight || 96, L = small ? 7 : 44, R = small ? 7 : 14, B = small ? 22 : 26, Tp = small ? 8 : 12;
    const s = (n, a, text) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; svg.append(e); return e; };
    svg.setAttribute('aria-label', `${label}: ${points.map(p => p.tip.replace(/\n/g, ' ')).join('; ')}`);
    let lo = Math.min(...points.map(p => p.v)), hi = Math.max(...points.map(p => p.v));
    const step = (flip ? [1 / 12, 1 / 6, 0.25, 0.5, 1, 2, 5] : [1, 2, 5, 10, 20, 50, 100]).find(x => (hi - lo) / x <= 3.5) || (hi - lo) / 3;
    if (!small) { lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step; }
    if (hi === lo) { hi += step; lo -= step; }
    const t0 = points[0].t, t1 = points[points.length - 1].t, X = v => t1 === t0 ? (L + W - R) / 2 : L + (v - t0) / (t1 - t0) * (W - L - R);
    const Y = v => { const f = (v - lo) / (hi - lo); return Tp + (flip ? f : 1 - f) * (H - Tp - B); };
    if (!small) for (let v = lo; v <= hi + step / 2; v += step) { s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--rule)' }); s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, fmt(v)); }
    if (t1 === t0) s('text', { x: X(t0), y: H - 4, 'text-anchor': 'middle' }, date(t0));
    else { s('text', { x: small ? 0 : L, y: H - 4 }, date(t0)); s('text', { x: small ? W : W - R, y: H - 4, 'text-anchor': 'end' }, date(t1)); }
    s('polyline', { points: points.map(p => `${X(p.t)},${Y(p.v)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    const size = i => small && i < points.length - 1 ? 0 : 4.5, dots = points.map((p, i) => s('circle', { cx: X(p.t), cy: Y(p.v), r: size(i), fill: color }));
    svg.onpointermove = e => { const x = e.clientX - svg.getBoundingClientRect().left; let i = 0; points.forEach((p, j) => { if (Math.abs(X(p.t) - x) < Math.abs(X(points[i].t) - x)) i = j; });
      dots.forEach((d, j) => d.setAttribute('r', j === i ? 7 : size(j))); tip(points[i].tip, e.clientX, e.clientY); };
    svg.onpointerleave = () => { dots.forEach((d, i) => d.setAttribute('r', size(i))); tip(''); };
  }
  function strength(list) {
    const ex = T.exercises(list), show = allLifts ? ex : ex.slice(0, 6), more = $('allLifts');
    $('exText').textContent = ex.length ? t.exText : t.exNone;
    // Judged on everything loaded, so the chosen period doesn't change the outcome.
    const stuck = ex.length ? T.stalls(all.filter(s => !s.double), to) : [], held = new Map(stuck.map(x => [x.name, x]));
    $('stalls').replaceChildren(...(stuck.length ? [el('h3', {}, el('i', { textContent: '!', ariaHidden: 'true' }), t.stallTitle(stuck.length)),
      el('ul', {}, ...stuck.map(x => el('li', {}, el('b', { textContent: x.name + ':' }), ' ' + t.stall(x.weeks, x.after, `${kg(x.w)} kg × ${x.r}`, date(x.t))))), el('p', { className: 'dim small', textContent: t.stallRule })] : []));
    const cards = show.map(({ name, points: p }) => { const d = p[p.length - 1].v - p[0].v, svg = document.createElementNS(NS, 'svg'); svg.setAttribute('role', 'img');
      return el('article', {}, el('h3', { textContent: name }), el('div', { className: 'row between' }, el('span', { className: 'big', textContent: `${kg(p[p.length - 1].v)} kg` }),
        el('span', { className: 'dim', textContent: p.length > 1 ? `${d > 0 ? '+' : d < 0 ? '−' : ''}${kg(Math.abs(d))} kg` : '' })), svg, el('p', { className: 'dim small', textContent: t.times(p.length) }), held.has(name) ? el('p', { className: 'stuck small', textContent: t.stuck(held.get(name).weeks) }) : null); });
    $('lifts').replaceChildren(...cards);
    cards.forEach((c, i) => line(c.querySelector('svg'), show[i].points.map(x => ({ ...x, tip: `${kg(x.v)} kg\n${kg(x.w)} kg × ${x.r}\n${date(x.t)}` })), 'var(--strength)', false, kg, show[i].name, true));
    more.hidden = ex.length <= 6; more.textContent = allLifts ? t.lessLifts : t.allLifts(ex.length);
  }
  function muscles(list) {
    const lifts = list.filter(s => s.kind === 'strength' && s.ex.length), now = T.monday(to), weeks = [];
    // No weeks before the first workout, or the average would be too low.
    if (lifts.length) for (let w = T.monday(lifts[lifts.length - 1].start); w <= now; w += 7 * T.DAY) weeks.push(w);
    const { rows, names } = M.weeklySets(lifts, weeks, T.monday, prefs.muscles), full = weeks.filter(w => w < now).length;
    $('setsText').textContent = names.length ? t.setsText : t.setsNone; $('sets').hidden = !names.length; if (!names.length) return;
    const cell = (tag, text, props) => el(tag, { textContent: text, ...props }), box = $('setsBox'), level = n => n >= 10 ? 'l3' : n >= 5 ? 'l2' : n > 0 ? 'l1' : 'l0';
    $('setsTable').replaceChildren(
      el('thead', {}, el('tr', {}, cell('th', t.group, { scope: 'col' }), ...weeks.map(w => cell('th', w === now ? t.thisWeek : date(w), { scope: 'col' })), cell('th', t.average, { scope: 'col' }))),
      el('tbody', {}, ...rows.map(r => { const mean = full ? r.sets.slice(0, full).reduce((a, b) => a + b, 0) / full : null;
        return el('tr', {}, cell('th', t.groups[r.group], { scope: 'row' }), ...r.sets.map(n => cell('td', kg(n), { className: level(n) })), cell('td', mean === null ? '–' : n0(mean, 1), { className: 'mean' })); })));
    box.setAttribute('aria-label', t.setsTitle); box.scrollLeft = 1e6;
    $('setsKey').replaceChildren(...[['l1', t.key[0]], ['l2', t.key[1]], ['l3', t.key[2]]].map(([c, text]) => el('span', { className: 'row' }, el('i', { className: c }), text)));
    $('whichList').replaceChildren(...names.map(x => {
      const own = Object.hasOwn(prefs.muscles, x.name), auto = M.groupsOf(x.name), pickOne = el('select', { onchange: () => {
        if (pickOne.value === 'auto') delete prefs.muscles[x.name]; else prefs.muscles[x.name] = pickOne.value;
        save(); draw(); [...$('whichList').querySelectorAll('select')].find(s => s.dataset.name === x.name)?.focus(); } },
        el('option', { value: 'auto', textContent: t.auto(auto.main ? t.groups[auto.main] : t.nowhere) }), ...M.GROUPS.map(g => el('option', { value: g, textContent: t.groups[g] })), el('option', { value: '', textContent: t.nowhere }));
      pickOne.dataset.name = x.name; pickOne.value = own ? prefs.muscles[x.name] : 'auto';
      return el('label', { className: x.main ? '' : 'open' }, el('b', { textContent: x.name }), pickOne, el('span', { className: 'dim small', textContent: x.help.length ? t.half(x.help.map(g => t.groups[g].toLowerCase()).join(', ')) : x.main ? '' : t.unplaced }));
    }));
  }
  function running(list) {
    const runs = list.filter(s => s.kind === 'run' && s.km > 0.2 && s.min).reverse(), sum = f => runs.reduce((a, s) => a + f(s), 0), km = sum(s => s.km);
    $('paceText').textContent = runs.length ? t.paceText : t.paceNone; $('running').hidden = !runs.length; if (!runs.length) return;
    $('runFigures').replaceChildren(...pairs([[t.distance, n0(km, 1) + ' km'], [t.longest, n0(Math.max(...runs.map(s => s.km)), 1) + ' km'], [t.avgPace, pace(sum(s => s.min) / km) + ' /km'], [t.bestPace, pace(Math.min(...runs.map(s => s.min / s.km))) + ' /km']]));
    line($('paceChart'), runs.map(s => ({ t: s.start, v: s.min / s.km, tip: `${pace(s.min / s.km)} /km\n${amount(s)}\n${date(s.start)}` })), 'var(--run)', true, pace, t.paceTitle);
  }
  // Workouts in columns by rest or sleep; the bar is the middle one of each column.
  function recovery(data) {
    const nights = raw ? sleep : data.sleep, by = prefs.recBy, of = prefs.recOf, svg = $('recChart');
    const seg = (id, items, key) => toggles($(id), items, k => [t.rec[k]], k => prefs[key] === k, k => { prefs[key] = k; });
    seg('recBy', ['rest', 'sleep'], 'recBy'); seg('recOf', ['strength', 'run'], 'recOf');
    const c = R.compare(R.results(all, nights).filter(p => p.t >= from && p.kind === of), by), noSleep = by === 'sleep' && !nights;
    $('recVerdict').textContent = noSleep ? t.noSleep : c.verdict === 'few' ? t.recFew(c.points.length, c.enough) : t.recVerdict[c.verdict](t.rec[by].toLowerCase());
    $('recNote').textContent = [by === 'rest' ? t.restNote : t.sleepNote, of === 'run' ? t.runNote : by === 'rest' ? t.liftNote : '', c.p === undefined ? '' : t.recTest(kg2(c.r), c.p < 0.001 ? '< 0.001'.replace('.', prefs.lang === 'nl' ? ',' : '.') : '= ' + n0(c.p, 3), c.points.length)].filter(Boolean).join(' ');
    svg.replaceChildren(); svg.style.display = c.points.length ? '' : 'none'; if (!c.points.length) return;
    const W = svg.clientWidth || 600, H = 300, L = 46, top = 34, B = 46, labels = t.recGroups[by], cw = (W - L) / labels.length, colour = `var(--${of})`, pct = v => `${v >= 0.05 ? '+' : v <= -0.05 ? '−' : ''}${n0(Math.abs(v), 1)}%`;
    const s = (n, a, text) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; svg.append(e); return e; };
    // An odd workout far away must not flatten the rest: it is drawn at the edge, its tooltip has the value.
    const size = c.points.map(p => Math.abs(p.change)).sort((a, b) => a - b), lim = Math.max(2, size[Math.floor((size.length - 1) * 0.95)] * 1.1), step = [1, 2, 5, 10, 20, 50].find(x => lim / x <= 3) || 100;
    const Y = v => top + (1 - Math.max(-1, Math.min(1, v / lim))) / 2 * (H - top - B);
    for (let v = -Math.floor(lim / step) * step; v <= lim; v += step) { s('line', { x1: L, x2: W, y1: Y(v), y2: Y(v), stroke: v ? 'var(--rule)' : 'var(--dim)' }); s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v ? pct(v).replace(/[.,]0/, '') : '0%'); }
    labels.forEach((label, i) => { const x = L + (i + 0.5) * cw, g = c.groups[i];
      s('text', { x, y: H - 24, 'text-anchor': 'middle' }, label); s('text', { x, y: H - 6, 'text-anchor': 'middle' }, `n = ${g.n}`);
      const near = c.points.filter(p => p.group === i).sort((a, b) => a.change - b.change), row = [];
      for (const p of near) { // next to each other where they would overlap
        const y = Y(p.change), taken = row.filter(q => Math.abs(q.y - y) < 10).map(q => q.k); let k = 0; while (taken.includes(k)) k++; row.push({ y, k });
        const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 11, dot = s('circle', { cx: x + Math.max(-cw / 2 + 6, Math.min(cw / 2 - 6, off)), cy: y, r: 5, fill: colour, 'fill-opacity': 0.55 });
        hover(dot, [name(p), pct(p.change), date(p.t), p.rest === null ? '' : t.restDays(p.rest), p.sleep === null ? '' : t.slept(dur(p.sleep * 60))].filter(Boolean).join('\n')); }
      if (g.n >= 3) { s('line', { x1: x - Math.min(46, cw * 0.42), x2: x + Math.min(46, cw * 0.42), y1: Y(g.median), y2: Y(g.median), stroke: 'var(--ink)', 'stroke-width': 3, 'pointer-events': 'none' }); }
      s('text', { x, y: 16, 'text-anchor': 'middle', class: 'val' }, g.n >= 3 ? pct(g.median) : '–'); });
    svg.setAttribute('aria-label', `${t.recTitle}: ${labels.map((l, i) => `${l}: ${c.groups[i].n >= 3 ? pct(c.groups[i].median) : '–'} (n = ${c.groups[i].n})`).join('; ')}`);
  }
  const kg2 = v => n0(v, 2).replace('-', '−');
  function log() {
    const q = $('find').value.trim().toLowerCase(), hits = q ? list.filter(s => [name(s), sport(s.sport), ...s.ex.map(e => e.name)].some(x => x.toLowerCase().includes(q))) : list, out = []; let month = '';
    for (const s of hits.slice(0, shown)) {
      const m = date(s.start, { month: 'long', year: 'numeric' });
      if (m !== month) out.push(el('h3', { textContent: month = m }));
      const d = el('details', { className: s.double ? 'no' : '' }, el('summary', {}, el('i', { className: s.kind }), el('span', { className: 'd dim', textContent: date(s.start, { weekday: 'short', day: 'numeric', month: 'short' }) }), el('b', { textContent: name(s) }), el('span', { className: 'v', textContent: amount(s) })));
      d.ontoggle = () => { if (d.open && d.children.length < 2) d.append(body(s)); };
      out.push(d);
    }
    $('log').replaceChildren(...(out.length ? out : [el('p', { className: 'dim', textContent: q ? t.noHits : t.none })])); $('more').hidden = hits.length <= shown;
  }

  /* ---- loading ---- */
  async function openFiles(files) {
    await loaded; Updater.seal();
    const next = isLive || !raw ? {} : { ...raw }; notes = []; let ok = false;
    for (const f of files) try { const text = await f.text(), nights = R.readSleep(text);
      if (nights) { const n = nights.length, name = f.name; if (n) { sleep = nights; notes.push(() => t.nights(n)); save(); } else notes.push(() => t.empty(name)); continue; }
      const r = T.readFile(text); next[r.source] = r.sessions; ok = true; }
      catch (e) { const k = e.message === 'empty' ? 'empty' : 'unknown', name = f.name; notes.push(() => t[k](name)); }
    if (ok) { raw = next; isLive = false; shown = 25; save(); }
    draw();
  }
  const payload = r => { if (r?.payload && typeof r.payload === 'object') return r.payload;
    const text = typeof r?.payload === 'string' ? r.payload : (r?.content || r?.result?.content || []).find(c => c.type === 'text')?.text; return JSON.parse(text); };
  async function pages(server, app, step) { // step(cursor) -> [tool, input]; returns every page's payload
    const got = []; let cur = null;
    try {
      for (let i = 0; i < 60; i++) {
        const [tool, input] = step(cur), r = await mcp.callTool(server, tool, input), p = payload(r?.result || r);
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
  $('clear').onclick = () => { if (!isLive) raw = null; store.data = null; sleep = null; store.sleep = null; prefs.muscles = {}; notes = []; save(); draw(); };
  $('lang').onclick = () => { prefs.lang = prefs.lang === 'nl' ? 'en' : 'nl'; save(); draw(); };
  $('more').onclick = () => { shown += 50; log(); };
  $('find').oninput = () => { shown = 25; log(); };
  $('allLifts').onclick = () => { allLifts = !allLifts; draw(); };
  $('grid').onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); step(d, true); } };
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); });
  let width = 0; const resize = new ResizeObserver(() => { if (Math.abs(innerWidth - width) > 1) { width = innerWidth; draw(); } }); resize.observe(document.body);
  const loaded = Updater.start(t).then(() => { ready = true; if (store.data || store.sleep) Updater.seal(); if (store.data && !isLive) raw = store.data; sleep = store.sleep || null; draw(); });
  draw();
  if (window.claude?.use) window.claude.use('mcp').then(m => { mcp = m; if (m) loadLive(); }).catch(() => { });
}
