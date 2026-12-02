#!/usr/bin/env node
// Monster Hunt checks: a bot with perfect aim clears every level (boss included; levels 5-7 with typical upgrades), a rider
// who never shoots loses, the same seed and inputs replay identically, and the track gets
// twistier with the level. Usage: node tools/test-hunt.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newHunt, runStep, huntGun, huntPos, huntBossParts, huntMaxHearts, HUNT, HUNT_FOES, HUNT_BOSS, RUN };')();
const { HUNT, RUN } = G, STEP = 1 / 120;
// Perfect play: shoot what comes at you (never the 'leave it' throws), and on the boss use its
// mechanic: its weak point when open, otherwise its ice / crane cable / the next shield pod.
// Never shoots the boss's armour. mode 'armour' instead shoots only the boss's body in the boss fight.
function aimBot(run, mode = 'perfect') {
  const H = run.hunt, g = G.huntGun(run);
  const at = (c, v) => { const d = Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z), tt = d / HUNT.bulletV, w = v || { x: 0, y: 0, z: 0 };
    return { dx: c.x + w.x * tt - g.x, dy: c.y + w.y * tt - g.y, dz: c.z + w.z * tt - g.z }; };
  const dist = c => Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z);
  const threats = [...H.shots.filter(s => !s.bad).map(s => ({ c: s, v: { x: s.vx, y: s.vy, z: s.vz } })), ...H.foes.map(m => ({ c: G.huntPos(run, m) }))]
    .filter(t => dist(t.c) < 900).sort((a, b) => dist(a.c) - dist(b.c));
  if (threats.length && dist(threats[0].c) < 520) return { aim: at(threats[0].c, threats[0].v) };
  if (H.boss) {
    if (mode === 'armour') return { aim: at(G.huntPos(run, H.boss)) };
    const parts = G.huntBossParts(run);
    const pick = parts.find(p => p.kind === 'weak') || parts.find(p => p.kind === 'pod' && p.order === H.boss.nextPod) || parts.find(p => p.kind === 'ice' || p.kind === 'cable');
    if (pick) return { aim: at(pick.c) };
  }
  if (threats.length) return { aim: at(threats[0].c, threats[0].v) };
  return { aim: null };
}
// Jump over broken track and up to health packs; brake as soon as something starts to fall
function moves(run) {
  const H = run.hunt, p = run.p, v = Math.max(p.v, 1);
  let jump = false, brake = false;
  for (const hz of H.hazards) {
    if (hz.done) continue;
    const d = hz.cs - p.cs;
    if ((hz.kind === 'gap' || hz.kind === 'pack') && d > 0 && d <= v * RUN.jumpT / 2 + 3 && p.jump < 0 && p.cool <= 0) jump = true;
    if (hz.kind === 'drop' && hz.t0 >= 0 && !hz.landed && p.brakeCool <= 0 && p.brakeT <= 0) brake = true;
  }
  return { jump, brake };
}
function play(level, seed, bot = true, secs = 900, mode = 'perfect', up = {}) {
  const run = G.newHunt(seed, level, up), H = run.hunt;
  let steps = 0, armourDamage = 0, shots = 0;
  for (; steps < secs * 120 && !run.p.dead && !H.won; steps++) {
    const inp = { ...(bot ? aimBot(run, mode) : { aim: null }), view: seed % 2 ? { h: 0.27, v: 0.54 } : { h: 0.75, v: 0.54 } };   // portrait phone / landscape
    const B = H.boss, closed = B && !G.huntBossParts(run).some(p => p.kind === 'weak'), hp0 = B && B.hp;
    G.runStep(run, { lean: 0, jump: false, brake: false, ...(bot ? moves(run) : {}), ...inp }, STEP);
    shots += H.events.filter(e => e.type === 'fire').length;
    if (closed && H.boss.hp < hp0) armourDamage++;      // damage while the weak point was shut
    run.added.length = 0; run.removed.length = 0; run.events.length = 0; H.events.length = 0;
  }
  return { level, zone: H.zone, seed, won: H.won, dead: run.p.dead, t: +(steps / 120).toFixed(1), kills: H.kills, quota: H.quota, hearts: H.hearts, boss: H.boss ? `${H.boss.hp}/${H.boss.maxHp}` : null, armourDamage, shots, maxHearts: H.maxHearts };
}
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
for (let level = 1; level <= HUNT.levels.length; level++) {
  // levels 1-4 without upgrades; later levels with the upgrades you'd have by then (alternating Gun, Life)
  const up = level <= 4 ? {} : { gun: Math.ceil((level - 1) / 2), life: Math.floor((level - 1) / 2) };
  for (const seed of [1, 2, 3]) {
    const r = play(level, seed, true, 900, 'perfect', up);
    console.log(JSON.stringify(r));
    ok(r.won, `level ${level} (${r.zone}) seed ${seed}: perfect aim${up.gun ? ` with Gun ${up.gun}, Life ${up.life}` : ''} beats it (${r.t} s, ${r.hearts}/${r.maxHearts} hearts left)`);
  }
  const armour = play(level, 1, true, 300, 'armour');
  ok(armour.armourDamage === 0, `level ${level}: shooting the boss's armour does no damage (boss ${armour.boss} after 300 s of it)`);
  const lazy = play(level, 1, false, 400);
  ok(lazy.dead === 'hunt', `level ${level}: never shooting loses (${lazy.t} s)`);
}
// hazards: broken track hurts unless you jump; a falling thing hurts unless you brake; a pack heals if you jump
{ const trial = (kind, act) => {
    const run = G.newHunt(5, 2), H = run.hunt; H.hazT = H.spawnT = 1e9;         // nothing else happening
    for (let k = 0; k < 120; k++) G.runStep(run, { lean: 0, jump: false, brake: false, aim: null }, STEP);
    H.hearts = 3;
    H.hazards.push({ id: 999, kind, cs: run.p.cs + 600, style: 'bomb', t0: -1 });
    for (let k = 0; k < 8 * 120; k++) {
      const m = moves(run), inp = { lean: 0, jump: act && m.jump, brake: act && m.brake, aim: null };
      G.runStep(run, inp, STEP); run.added.length = run.removed.length = 0; H.events.length = 0;
    }
    return H.hearts;
  };
  ok(trial('gap', false) === 2 && trial('gap', true) === 3, 'broken track: riding over it costs a heart, jumping over it is safe');
  ok(trial('drop', false) === 2 && trial('drop', true) === 3, 'falling hazard: not braking costs a heart, braking when it falls is safe');
  ok(trial('pack', false) === 3 && trial('pack', true) === 5, 'health pack: riding under it does nothing, jumping into it heals 2'); }
// monsters come slowly at first and faster near the boss
{ const run = G.newHunt(3, 3), H = run.hunt; const gaps = [];
  let last = 0, n = 0;
  for (let k = 0; k < 120 * 300 && !H.boss && !run.p.dead; k++) {
    const before = H.nextId; G.runStep(run, { lean: 0, jump: false, brake: false, ...aimBot(run) }, STEP);
    run.added.length = run.removed.length = 0; H.events.length = 0; H.hearts = 99;
    if (H.foes.some(m => m.id >= before && !m.extra)) { gaps.push({ t: H.time - last, prog: H.kills / H.quota }); last = H.time; }
  }
  const early = gaps.filter(x => x.prog < 0.3), late = gaps.filter(x => x.prog > 0.7), avg = a => a.reduce((s, x) => s + x.t, 0) / a.length;
  ok(avg(early) > 1.35 * avg(late), `spawns speed up towards the boss (${avg(early).toFixed(2)} s apart early, ${avg(late).toFixed(2)} s near the boss)`); }
// monsters come from all sides: some from behind, from the left and the right; flyers above the ground (not in space)
for (const level of [1, 7]) {
  const run = G.newHunt(11, level), H = run.hunt, seen = new Set(), q = { ahead: 0, behind: 0, left: 0, right: 0 };
  let low = 0;
  for (let k = 0; k < 120 * 400 && !H.boss; k++) {
    G.runStep(run, { lean: 0, jump: false, brake: false, ...aimBot(run) }, STEP);
    run.added.length = run.removed.length = 0; H.events.length = 0; H.hearts = 99;
    const g = G.huntGun(run);
    for (const m of H.foes) if (!seen.has(m.id)) {
      seen.add(m.id);
      const c = G.huntPos(run, m), dx = c.x - g.x, dy = c.y - g.y, f = dx * g.hx + dy * g.hy, sd = dx * g.hy - dy * g.hx;
      q[Math.abs(f) > Math.abs(sd) ? (f > 0 ? 'ahead' : 'behind') : (sd > 0 ? 'right' : 'left')]++;
      if (m.move !== 'walk' && H.zone !== 'space' && c.z < 39) low++;
    }
  }
  ok(q.ahead && q.behind && q.left && q.right, `level ${level}: monsters come from all sides (${JSON.stringify(q)})`);
  if (level === 1) ok(low === 0, 'flyers appear above the ground');
}
// before the boss only falling things (you may be looking behind you); broken track only in boss fights
for (const hard of [false, true]) {
  const run = G.newHunt(21, 4, { hard }), H = run.hunt, kinds = { before: new Set(), boss: new Set() };
  for (let k = 0; k < 120 * 600 && !H.won && !run.p.dead; k++) {
    G.runStep(run, { lean: 0, jump: false, brake: false, ...moves(run), ...aimBot(run) }, STEP);
    for (const e of H.events) if (e.type === 'hazard' && e.hz.kind !== 'pack') kinds[H.boss ? 'boss' : 'before'].add(e.hz.kind);
    run.added.length = run.removed.length = 0; H.events.length = 0; H.hearts = 99;
  }
  ok(!kinds.before.has('gap') && kinds.before.has('drop') && kinds.boss.has('gap'), `${hard ? 'Hard' : 'Normal'}: before the boss only falling things (${[...kinds.before]}), broken track in the boss fight (${[...kinds.boss]})`);
}
// testing shortcut straight to the boss; boss fights twist and loop; the T-rex's stomps twist the track ahead;
// the boss walks smoothly (straight across loops, never round them)
for (const level of [1, 2, 4]) {
  const run = G.newHunt(31, level, { bossNow: true }), H = run.hunt;
  let bossAt = null, twists = 0, jump = 0, prev = null; const seen = new Map();
  for (let k = 0; k < 120 * 200 && !H.won && !run.p.dead; k++) {
    G.runStep(run, { lean: 0, jump: false, brake: false, ...moves(run), ...aimBot(run) }, STEP);
    if (H.boss && bossAt === null) bossAt = H.time;
    twists += H.events.filter(e => e.type === 'twist').length;
    if (H.boss) { const c = G.huntPos(run, H.boss); if (prev) jump = Math.max(jump, Math.hypot(c.x - prev.x, c.y - prev.y, c.z - prev.z)); prev = c; }
    for (const pc of run.added) if (H.arenaCs !== undefined && pc.s0 >= H.arenaCs) seen.set(pc.id + ':' + pc.s0, pc.type);
    run.added.length = run.removed.length = 0; H.events.length = 0; H.hearts = 99;
  }
  const shows = [...seen.values()].filter(t => t === 'show').length, all = seen.size;
  ok(bossAt !== null && bossAt < 0.1, `level ${level}: "start at the boss" brings it at once (${bossAt})`);
  ok(shows >= 2, `level ${level}: the boss fight's track twists and loops (${shows}/${all} pieces ahead are loops/twists)`);
  ok(jump < 6, `level ${level}: the boss moves smoothly, also across loops (largest step ${jump.toFixed(1)})`);
  if (level === 1) ok(twists >= 1, `the T-rex's stomps twist the track ahead (${twists} times)`);
  ok(H.won, `level ${level}: the boss fight is still won with perfect play (${H.time.toFixed(0)} s)`);
}
// upgrades: Gun 2 fires twice as often, Life 2 gives 9 hearts
{ const fired = gun => { const run = G.newHunt(4, 1, { gun }); let n = 0;
    for (let k = 0; k < 10 * 120; k++) { G.runStep(run, { lean: 0, jump: false, brake: false, aim: { dx: 1, dy: 0, dz: 0 } }, STEP); n += run.hunt.events.filter(e => e.type === 'fire').length; run.hunt.events.length = 0; run.added.length = run.removed.length = 0; }
    return n; };
  const g0 = fired(0), g2 = fired(2);
  ok(Math.abs(g2 / g0 - 2) < 0.05, `Gun lvl 2 fires twice as often (${g0} → ${g2} shots in 10 s)`);
  const l2 = G.newHunt(1, 1, { life: 2 }).hunt;
  ok(l2.maxHearts === 9 && l2.hearts === 9, `Life lvl 2: ${l2.hearts}/${l2.maxHearts} hearts`);
  const carry = G.newHunt(1, 2, { life: 1, hearts: 3 }).hunt;
  ok(carry.hearts === 3 && carry.maxHearts === 7, 'campaign: hearts carried into the next level'); }
// a whole campaign: hearts carry over; after each level take Life when below half, else Gun
{ const c = { gun: 0, life: 0, hearts: G.huntMaxHearts(0) }, log = [];
  let done = 0;
  for (let level = 1; level <= HUNT.levels.length; level++) {
    const r = play(level, 100 + level, true, 900, 'perfect', c);
    log.push(`L${level}:${r.won ? 'won' : 'LOST'} ♥${r.hearts}/${r.maxHearts}`);
    if (!r.won) break;
    done = level; c.hearts = r.hearts;
    if (c.hearts < G.huntMaxHearts(c.life) / 2) { c.life++; c.hearts = G.huntMaxHearts(c.life); } else c.gun++;
  }
  console.log('campaign: ' + log.join('  ') + `  (ends with Gun ${c.gun}, Life ${c.life})`);
  ok(done === HUNT.levels.length, `a perfect player can finish the campaign (got to level ${done})`); }
const a = JSON.stringify(play(4, 9)), b = JSON.stringify(play(4, 9));
ok(a === b, 'determinism: same seed and aim, same result');
console.log(fails ? `${fails} FAILED` : 'all Monster Hunt checks passed');
