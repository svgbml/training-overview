process.env.TZ = 'Europe/Amsterdam';
const { test } = require('node:test'), eq = require('node:assert').deepEqual, assert = require('node:assert');
const { isNewer } = require('./updater.js'), TOOL = require('./tool.js'), TEXT = require('./text.js');
const fs = require('node:fs'), { execFileSync } = require('node:child_process');
const M = require('./muscles.js'), R = require('./recovery.js'), T = require('./train.js'), { example } = require('./example.js');
const at = (...a) => Date.UTC(a[0], a[1] - 1, ...a.slice(2));

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push, heavy","5 mrt 2026, 18:00","5 mrt 2026, 19:00","","Bench Press (Barbell)",,"say ""slow""",0,"warmup",20,10,,,
"Push, heavy","5 mrt 2026, 18:00","5 mrt 2026, 19:00","","Bench Press (Barbell)",,"",1,"normal",60,6,,,
"Pull","7 Mar 2026, 18:00","7 Mar 2026, 18:40","","Pull Up (Assisted)",,"",0,"normal",20,10,,,
`;
const STRAVA = `Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Max Heart Rate,Relative Effort,Elapsed Time,Moving Time,Distance,Elevation Gain,Average Heart Rate,Calories
1,"Mar 5, 2026, 5:00:20 PM","Push, heavy",Weight Training,"Logged with hevyapp.com

Bench Press (Barbell)
Set 1: 60 kg x 6",3600,0,,20,3600,3600,0,0,120,300
2,"Mar 8, 2026, 12:30:00 AM",Night Run,Run,,1900,5.01,170,33,1900,1800,5010.5,12,155,380
`;
const hevyFile = () => T.readFile(HEVY).sessions, stravaFile = () => T.readFile(STRAVA).sessions;

test('dates in every notation the exports use', () => {
  eq(T.parseWhen('23 Dec 2026, 19:12'), at(2026, 12, 23, 19, 12));
  eq(T.parseWhen('21 août 2024, 18:00'), at(2024, 8, 21, 18));
  eq(T.parseWhen('Nov 14, 2026, 12:39:54 AM'), at(2026, 11, 14, 0, 39, 54));
  eq(T.parseWhen('2026-11-07T13:40:26'), at(2026, 11, 7, 13, 40, 26));
  assert(Number.isNaN(T.parseWhen('gisteren')));
});
test('Hevy file: sessions, quotes, warm-ups', () => {
  const s = hevyFile();
  eq(s.length, 2); eq(s[0].title, 'Push, heavy'); eq(s[0].min, 60); eq(s[0].start, at(2026, 3, 5, 18));
  eq(s[0].ex[0].sets.map(x => x.warm), [true, false]);
  eq(T.volume(s[0]), 360); // warm-up left out
  eq(T.volume(s[1]), 0);   // assistance is not lifted weight
});
test('Hevy file in pounds and miles', () => {
  const s = T.readFile(HEVY.replace('weight_kg', 'weight_lbs')).sessions[0];
  assert(Math.abs(s.ex[0].sets[1].w - 27.2155) < 0.001);
});
test('Strava file: UTC to local time, metres and moving time', () => {
  const run = stravaFile()[1];
  eq(run.start, at(2026, 3, 8, 1, 30)); eq(run.km, 5.0105); eq(run.min, 30); eq(run.hr, 155); eq(run.kind, 'run');
});
test('a Hevy workout that is also on Strava counts once and keeps the best of both', () => {
  const all = T.merge(hevyFile(), stravaFile());
  eq(all.length, 3);
  const push = all.find(s => s.title === 'Push, heavy');
  eq([push.src, push.hr, push.kcal, push.ex[0].sets.length], ['both', 120, 300, 2]);
});
test('connector data gives the same sessions, winter and summer time', () => {
  for (const [utc, local] of [['2026-12-23T18:12:16+00:00', '2026-12-23T19:12:16'], ['2026-07-01T16:00:00+00:00', '2026-07-01T18:00:00']]) {
    const end = new Date(Date.parse(utc) + 60 * 60e3).toISOString();
    const h = T.fromHevyApi([{ id: 'a', title: 'X', start_time: utc, end_time: end, exercises: [{ title: 'Squat', sets: [{ type: 'normal', weight_kg: 80, reps: 5 }] }] }]);
    const s = T.fromStravaApi([{ id: '9', name: 'X', description: 'Logged with hevyapp.com', sport_type: 'WeightTraining', start_local: local, summary: { moving_time: 3600, distance: 0, total_calories: 250 } }]);
    const all = T.merge(h, s);
    eq([all.length, all[0].src, all[0].kcal], [1, 'both', 250]);
  }
});
test('merged in another time zone, but not two different workouts an hour apart', () => {
  const h = hevyFile()[0], s = stravaFile()[0];
  eq(T.merge([h], [{ ...s, start: h.start + 36e5 }]).length, 1);
  eq(T.merge([h], [{ ...s, start: h.start + 36e5, title: 'Other' }]).length, 2);
});
test('a run during a gym session stays a run; a watch recording of the gym merges', () => {
  const h = hevyFile()[0], base = { ...stravaFile()[1], start: h.start + 6e5 };
  eq(T.merge([h], [base]).length, 2);
  eq(T.merge([h], [{ ...base, kind: 'other', sport: 'Workout' }]).length, 1);
});
test('one outing recorded twice counts once, the longest', () => {
  const r = stravaFile()[1], all = T.merge([], [r, { ...r, id: 's3', min: 20, start: r.start + 3e5 }]);
  eq(all.map(s => [s.id, s.double]).sort(), [['s2', false], ['s3', true]]);
});
test('Strava alone still shows the sets Hevy wrote there', () => {
  eq(T.merge([], stravaFile())[1].ex, [{ name: 'Bench Press (Barbell)', sets: [{ w: 60, r: 6, km: null, s: null, warm: false }] }]);
});
test('unknown and empty files are refused', () => {
  assert.throws(() => T.readFile('a,b\n1,2'), /unknown/); assert.throws(() => T.readFile(''), /unknown/);
  assert.throws(() => T.readFile(HEVY.split('\n')[0]), /empty/);
});
test('weeks start on Monday and skip double recordings', () => {
  eq(T.monday(at(2026, 12, 27, 15)), at(2026, 12, 21)); eq(T.monday(at(2026, 12, 21)), at(2026, 12, 21));
  const r = stravaFile()[1], all = T.merge(hevyFile(), [...stravaFile(), { ...r, id: 's3', min: 20 }]), w = T.weeks(all, at(2026, 3, 4), at(2026, 3, 15, 12));
  eq(w, [{ t: at(2026, 3, 2), strength: 100, run: 30, other: 0 }, { t: at(2026, 3, 9), strength: 0, run: 0, other: 0 }]);
});
test('estimated maximum', () => {
  eq(T.oneRep({ w: 60, r: 6 }), 72); eq(T.oneRep({ w: 100, r: 1 }), 100); eq(T.oneRep({ w: 60, r: 15 }), null);
  eq(T.exercises(hevyFile()), [{ name: 'Bench Press (Barbell)', points: [{ t: at(2026, 3, 5, 18), v: 72, w: 60, r: 6 }] }]);
});
test('muscle groups from the name, also where a name is misleading', () => {
  for (const [name, main, help = []] of [['Bench Press (Barbell)', 'chest', ['shoulders', 'triceps']], ['Bench Press - Close Grip (Barbell)', 'triceps', ['chest', 'shoulders']], ['Leg Press (Machine)', 'quads', ['hams', 'glutes']],
    ['Lying Leg Curl (Machine)', 'hams'], ['Lying Leg Raise', 'abs'], ['Hammer Curl (Dumbbell)', 'biceps', ['forearms']], ['Upright Row (Cable)', 'shoulders', ['back', 'biceps', 'forearms']], ['Triceps Pushdown', 'triceps'],
    ['Calf Press (Machine)', 'calves'], ['Glute Kickback (Machine)', 'glutes', ['hams']], ['Triceps Kickback (Cable)', 'triceps'], ['Rowing Machine', ''], ['Something Else', '']])
    eq(M.groupsOf(name), { main, help, own: false }, name);
  eq(M.groupsOf('Something Else', { 'Something Else': 'back' }), { main: 'back', help: [], own: true });
  eq(M.groupsOf('Bench Press', { 'Bench Press': '' }).main, ''); eq(M.groupsOf('constructor', {}).own, false);
  for (const l of [TEXT.nl, TEXT.en]) eq(Object.keys(l.groups).sort(), [...M.GROUPS].sort());
});
const lift = (start, sets, name = 'Bench Press (Barbell)') => ({ kind: 'strength', start, ex: [{ name, sets: sets.map(([w, r, warm = false]) => ({ w, r, km: null, s: null, warm })) }] });
test('sets per muscle group: whole, half, no warm-ups, right week', () => {
  const w = [at(2026, 3, 2), at(2026, 3, 9)], l = [lift(at(2026, 3, 8, 23), [[20, 10, true], [60, 6], [60, 6], [60, 5]]), lift(at(2026, 3, 9), [[20, 8]], 'Odd One'), lift(at(2026, 3, 16), [[60, 6]])];
  const { rows, names } = M.weeklySets(l, w, T.monday, {}), of = g => rows.find(r => r.group === g)?.sets;
  eq([of('chest'), of('triceps'), of('shoulders'), of('back'), of('forearms')], [[3, 0], [1.5, 0], [1.5, 0], [0, 0], undefined]);
  eq(names.map(n => [n.name, n.main, n.sets]), [['Odd One', '', 1], ['Bench Press (Barbell)', 'chest', 3]]);
  eq(M.weeklySets(l, w, T.monday, { 'Odd One': 'back' }).rows.find(r => r.group === 'back').sets, [0, 1]);
});
test('a stall needs three weeks and three sessions without a new best', () => {
  const day = n => at(2026, 3, 1, 18) + n * T.DAY, on = (days, set, now = days[days.length - 1]) => T.stalls(days.map((d, i) => lift(day(d), [set(i, d)])), day(now)), flat = () => [60, 6];
  eq(on([0, 7, 14, 21], flat), [{ name: 'Bench Press (Barbell)', t: day(0), w: 60, r: 6, after: 3, weeks: 3 }]);
  eq(on([0, 7, 14, 20], flat), []);                        // too short
  eq(on([0, 14, 28], flat), []);                           // too few sessions
  eq(on([0, 7, 14, 21], i => [60 + i, 6]), []);            // heavier
  eq(on([0, 7, 14, 21], i => [60, i === 3 ? 7 : 6]), []);  // one more rep
  eq(on([0, 7, 14, 21], i => [60, 12 + i]), []);           // more reps, above the range of the estimate
  eq(on([0, 7, 14, 21], flat, 43), []);                    // no longer done
  eq(on([0, 7, 14, 36, 43, 50], flat), []);                // starts again after a break
  eq(on([0, 7, 14, 21, 28], i => [i === 1 ? 70 : 60, 6]).map(x => [x.w, x.weeks]), [[70, 3]]);
  eq(T.stalls([0, 7, 14, 21].map(d => lift(day(d), [[20, 10]], 'Pull Up (Assisted)')), day(21)), []);
});
test('sleep files: Samsung Health and a table of your own', () => {
  const samsung = `com.samsung.shealth.sleep,6310049,14
efficiency,com.samsung.health.sleep.start_time,com.samsung.health.sleep.time_offset,com.samsung.health.sleep.end_time,com.samsung.health.sleep.datauuid
90,2026-07-01 21:30:00.000,UTC+0200,2026-07-02 05:00:00.000,a,
90,2026-07-01 22:00:00.000,UTC+0200,2026-07-02 05:30:00.000,b,
90,2026-12-01 23:00:00.000,UTC+0100,2026-12-02 06:00:00.000,c,
`;
  eq(R.readSleep(samsung), [{ end: at(2026, 7, 2, 7, 30), h: 8 }, { end: at(2026, 12, 2, 7), h: 7 }]); // the first two overlap: one night
  const own = [{ end: at(2026, 12, 27), h: 7.5 }];
  for (const f of ['date,hours\n2026-12-27,7.5', 'Datum;Uren\n27-12-2026;7,5\n28-12-2026;', 'datum,slaap\n27-12-2026,7:30', 'date,sleep\n2026-12-27,7h 30m']) eq(R.readSleep(f), own, f);
  eq(R.readSleep(HEVY), null); eq(R.readSleep(STRAVA), null); eq(R.readSleep(''), null);
});
test('rest days, sleep and the change against the last three times', () => {
  const day = n => at(2026, 3, 1, 18) + n * T.DAY, walk = n => ({ kind: 'other', sport: 'Walk', start: day(n), ex: [] });
  const l = [lift(day(0), [[60, 6]]), lift(day(2), [[60, 6]]), walk(3), lift(day(5), [[66, 6]]), lift(day(6), [[62, 6]]), { ...lift(day(6), [[90, 6]]), double: true }];
  const got = R.results(l, [{ end: day(5) - 11 * 36e5, h: 7 }, { end: day(5) - 2 * 36e5, h: 1 }, { end: day(5) + 36e5, h: 3 }, { end: day(6) - 36e5, h: 1 }]);
  eq(got.map(p => [Math.round(p.change * 10) / 10, p.rest, p.sleep]), [[10, 2, 8], [0, 0, null]]); // a nap before counts, one after does not
  const run = (n, km, min) => ({ kind: 'run', sport: 'Run', start: day(n), km, min, ex: [] });
  const runs = R.results([run(0, 5, 30), run(2, 5, 30), run(4, 10, 30 * 2 ** 1.06), run(6, 5, 25), run(8, 42, 300)], null);
  eq(runs.map(p => Math.round(p.change)), [0, 20]);
});
test('a verdict only with enough workouts and a clear pattern', () => {
  const make = (n, change) => Array.from({ length: n }, (_, i) => ({ rest: i % 4, sleep: null, change: change(i) }));
  eq(R.compare(make(11, i => i % 4), 'rest').verdict, 'few'); eq(R.compare(make(40, i => i % 4), 'sleep').verdict, 'few');
  eq(R.compare(make(12, i => i % 4), 'rest').verdict, 'better'); eq(R.compare(make(24, i => -(i % 4)), 'rest').verdict, 'worse');
  eq(R.compare(make(24, () => 1), 'rest').verdict, 'none');
  eq(R.compare([{ rest: 9, sleep: 6, change: 1 }, { rest: 7, sleep: 6.1, change: 3 }], 'rest').groups.map(g => g.n), [0, 0, 0, 1]);
  // Without any pattern a verdict should turn up in about 1 of 20 cases, not more.
  let seed = 3, found = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 200; k++) if (R.compare(make(24, rnd), 'rest').verdict !== 'none') found++;
  assert(found >= 2 && found <= 20, String(found));
});
test('the example merges cleanly', () => {
  const e = example(at(2026, 12, 27, 12)), all = T.merge(e.hevy, e.strava);
  eq(all.filter(s => s.kind === 'strength').length, e.hevy.length); assert(all.every(s => !s.double));
  eq(T.stalls(all, at(2026, 12, 27, 12)).map(x => x.name), ['Seated Row (Machine)']); // the example shows the warning, for one exercise
});
test('versions compare as numbers', () => {
  assert(isNewer('1.10.0', '1.9.3') && !isNewer('1.0.0', '1.0.0') && !isNewer('0.9.9', '1.0.0'));
});
test('Dutch and English have the same texts, and every text on the page exists', () => {
  eq(Object.keys(TEXT.nl).sort(), Object.keys(TEXT.en).sort());
  for (const [, k] of fs.readFileSync(__dirname + '/index.html', 'utf8').matchAll(/data-t="(\w+)"/g)) assert(k in TEXT.nl, k);
  for (const [, k] of fs.readFileSync(__dirname + '/app.js', 'utf8').matchAll(/(?<![\w.])t\.([a-z]\w+)/g)) assert(k in TEXT.nl, k);
});
test('the build is one file that may only reach its own updates', () => {
  execFileSync(process.execPath, [__dirname + '/build.js']);
  const html = fs.readFileSync(`${__dirname}/dist/${TOOL.file}`, 'utf8');
  assert.match(html, /default-src 'none'.*connect-src https:\/\/raw\.githubusercontent\.com\/svgbml\/training-overview\/program\/;/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|url\((?!data:)/);
});
