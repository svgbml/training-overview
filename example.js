// Invented training data, always ending today. Nobody's real workouts.
(function (root) {
  function example(now) {
    const DAY = 864e5, day0 = Math.floor(now / DAY) * DAY, hevy = [], strava = [], sleep = [];
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const STUCK = { 'Seated Row (Machine)': 45 }; // no progress in the last 45 days, to show the warning
    const plans = [
      ['Push', [['Bench Press (Barbell)', 50, 8], ['Shoulder Press (Dumbbell)', 16, 10], ['Triceps Pushdown', 22, 12]]],
      ['Pull', [['Lat Pulldown (Cable)', 48, 10], ['Seated Row (Machine)', 45, 10], ['Hammer Curl (Dumbbell)', 12, 10]]],
      ['Legs', [['Squat (Barbell)', 65, 6], ['Leg Press (Machine)', 110, 10], ['Seated Leg Curl (Machine)', 40, 12]]]];
    let turn = 0, dream = 5; const night = () => 5.2 + 3.6 * ((dream = dream * 16807 % 2147483647) / 2147483647); // hours
    for (let d = 180; d >= 1; d--) {
      const t = day0 - d * DAY, wd = new Date(t).getUTCDay(), gain = 1 + (180 - d) / 180 * 0.35, holiday = d > 92 && d < 108, h = night(), tired = h < 6;
      sleep.push({ end: t + 7 * 36e5, h });
      if ([1, 3, 5].includes(wd) && !holiday && rnd() > 0.25) {
        const [title, list] = plans[turn++ % 3], start = t + (18 * 60 + Math.floor(rnd() * 40)) * 60e3, min = 48 + Math.round(rnd() * 25);
        const ex = list.map(([name, w, r]) => { // first more reps, then more weight
          const goal = w * (1 + r / 30) * (STUCK[name] && d < STUCK[name] ? 1 + (180 - STUCK[name]) / 180 * 0.35 : gain);
          let kg = 2 * Math.floor(goal / (1 + r / 30) / 2); while (Math.floor((goal / kg - 1) * 30) > 12) kg += 2;
          const top = Math.floor((goal / kg - 1) * 30) - tired;
          return { name, sets: [0, 1, 2, 3].map(i => ({ w: i ? kg : Math.round(kg * 0.3) * 2, r: i ? top - (i > 2 && rnd() > 0.5 ? 1 : 0) : 10, km: null, s: null, warm: !i })) };
        });
        const base = { title, start, min, km: null, kind: 'strength', sport: 'WeightTraining' };
        hevy.push({ ...base, id: 'h' + d, src: 'hevy', ex });
        strava.push({ ...base, id: 's' + d, src: 'strava', marked: true, ex: [], kcal: Math.round(min * 5.5) });
      }
      if ([2, 6].includes(wd) && !holiday && rnd() > 0.3) {
        const km = 3.5 + (180 - d) / 40 + rnd() * 2, pace = 6.3 - (180 - d) / 180 * 0.6 + rnd() * 0.35 + tired * 0.25;
        strava.push({ id: 'r' + d, src: 'strava', kind: 'run', sport: 'Run', title: 'Run', start: t + 10 * 36e5, min: km * pace, km, up: Math.round(rnd() * 30), hr: Math.round(148 + rnd() * 14), ex: [] });
      }
      if (wd === 0 && rnd() > 0.6) strava.push({ id: 'b' + d, src: 'strava', kind: 'other', sport: 'Ride', title: 'Ride', start: t + 13 * 36e5, min: 70 + rnd() * 40, km: 24 + rnd() * 14, up: 40, ex: [] });
    }
    return { hevy, strava, sleep };
  }
  if (typeof module !== 'undefined') module.exports = { example }; else root.Example = example;
})(typeof self !== 'undefined' ? self : this);
