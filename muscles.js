// Which muscle groups an exercise trains, worked out from its name, because neither export says so.
// The first rule that matches counts: [name, main group, groups that help]. An empty main group: no single group fits.
(function (root) {
  const GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'lowerBack', 'quads', 'hams', 'glutes', 'adductors', 'calves'];
  const ALWAYS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs', 'quads', 'hams', 'glutes', 'calves']; // shown even without sets
  const RULES = [
    // names that would match a later rule by accident
    [/\bclean\b|snatch|thruster|burpee|kettlebell swing|farmer|squat row|jump shrug|overhead squat|mountain climber|deadlift high pull|front lever|press under|wall ball|turkish|\bsled\b|\bneck\b|landmine squat and press|rowing machine|stretch|pilates|muscle.?up/, ''],
    [/spider ?curl/, 'biceps'],
    [/leg raise parallel|(hanging|lying|captain).*(leg|knee) ?raise|toes to bar/, 'abs'],
    [/lateral leg raise|clam ?shell|lateral band walk|bird dog|frog pump/, 'glutes'],
    [/cable pull ?through|reverse hyper/, 'glutes', 'hams lowerBack'],
    [/calf|calves/, 'calves'],
    [/wrist/, 'forearms'], [/reverse curl/, 'biceps', 'forearms'],
    [/leg curl|hamstring curl/, 'hams'], [/nordic|glute.?ham|\bghr\b/, 'hams', 'glutes'],
    [/leg extension/, 'quads'],
    [/adduct/, 'adductors'], [/abduct/, 'glutes'],
    // back of the body
    [/romanian|\brdl\b|stiff|straight leg deadlift/, 'hams', 'glutes lowerBack back'], [/good ?morning/, 'hams', 'glutes lowerBack back'],
    [/rack pull/, 'back', 'glutes hams lowerBack'], [/sumo deadlift/, 'glutes', 'hams quads adductors lowerBack back'],
    [/dead ?lift/, 'glutes', 'hams quads lowerBack back'],
    [/hip thrust/, 'glutes', 'hams quads adductors'], [/glute bridge|hip bridge/, 'glutes', 'hams quads'], [/glute|donkey kick/, 'glutes', 'hams'],
    [/back extension|hyperextension|superman/, 'lowerBack', 'hams glutes'],
    // legs
    [/overhead.*lunge/, 'quads', 'hams glutes back shoulders triceps'],
    [/lateral lunge/, 'quads', 'hams glutes'], [/squat|leg press|lunge|step.?up|wall sit|(box|frog) jump/, 'quads', 'hams glutes'], [/single leg extension/, 'quads'],
    // shoulders, before the rows, presses and flyes they are named after
    [/upright row/, 'shoulders', 'back biceps forearms'], [/face pull/, 'shoulders', 'biceps'],
    [/rear delt|reverse fly|pull.?apart|reverse pec/, 'shoulders', 'back'],
    [/(front|lateral|side|shoulder).*raise|\by.?raise/, 'shoulders'], [/(pike|handstand) push|shoulder tap/, 'shoulders', 'triceps chest'], [/\bhalo\b/, 'shoulders', 'back'], [/kettlebell around the world/, 'shoulders'],
    [/shoulder press|overhead press|arnold|military|push press|landmine press|standing press/, 'shoulders', 'triceps'],
    // triceps
    [/chest dip|ring dip/, 'chest', 'shoulders triceps'], [/\bdips?\b/, 'triceps', 'chest shoulders'],
    [/close.?grip.*(bench|push.?up)|bench.*close.?grip|jm press/, 'triceps', 'chest shoulders'],
    [/triceps?|skull ?crusher|push ?down|press ?down/, 'triceps'],
    // chest
    [/bench press|chest press|floor press|plate press|hex press|svend|push.?ups?\b/, 'chest', 'shoulders triceps'], [/around the world|butterfly|pec deck|crossover|(chest|cable|dumbbell|incline|decline|low|high).*fly/, 'chest'],
    // back
    [/shrug/, 'back'], [/dead hang/, 'back', 'forearms'], [/straight arm|pull ?over/, 'back', 'triceps'],
    [/pull.?ups?\b|chin.?ups?\b|pull ?down|vertical traction|\brows?\b/, 'back', 'biceps forearms'],
    // arms and trunk
    [/hammer|pinwheel|plate curl/, 'biceps', 'forearms'], [/curl/, 'biceps'],
    [/crunch|plank|sit.?up|twist|ab wheel|roll.?out|woodchop|dragon ?fl|heel taps|spiderman|\babs?\b|knee raise|leg raise|side bend|dead bug|pallof|elbow to knee|l.?sit|torso rotation|toe touch|flutter|v.?up|hollow|jack ?knife|landmine 180/, 'abs'],
  ];
  function groupsOf(name, own = {}) {
    if (Object.hasOwn(own, name)) return { main: own[name], help: [], own: true };
    const s = String(name).toLowerCase(), hit = RULES.find(([re]) => re.test(s));
    return { main: hit ? hit[1] : '', help: hit && hit[2] ? hit[2].split(' ') : [], own: false };
  }

  // Working sets per muscle group for each week: a set counts whole for the main group, half for a group that helps.
  function weeklySets(list, weeks, monday, own) {
    const at = new Map(weeks.map((t, i) => [t, i])), sets = Object.fromEntries(GROUPS.map(g => [g, weeks.map(() => 0)])), names = new Map();
    for (const s of list) {
      const i = at.get(monday(s.start)); if (i === undefined || s.kind !== 'strength') continue;
      for (const e of s.ex) {
        const n = e.sets.filter(x => !x.warm && (x.r || x.s)).length; if (!n) continue;
        const g = groupsOf(e.name, own); names.set(e.name, { ...g, sets: (names.get(e.name)?.sets || 0) + n });
        if (g.main) sets[g.main][i] += n;
        for (const h of g.help) sets[h][i] += n / 2;
      }
    }
    return { rows: GROUPS.filter(g => ALWAYS.includes(g) || sets[g].some(Boolean)).map(g => ({ group: g, sets: sets[g] })),
      names: [...names].map(([name, x]) => ({ name, ...x })).sort((a, b) => !!a.main - !!b.main || b.sets - a.sets || a.name.localeCompare(b.name)) };
  }

  const api = { GROUPS, groupsOf, weeklySets };
  if (typeof module !== 'undefined') module.exports = api; else root.Muscles = api;
})(typeof self !== 'undefined' ? self : this);
