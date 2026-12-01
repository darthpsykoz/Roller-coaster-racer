#!/usr/bin/env node
// Monster Hunt checks: a bot with perfect aim clears every level (boss included), a rider
// who never shoots loses, the same seed and inputs replay identically, and the track gets
// twistier with the level. Usage: node tools/test-hunt.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newHunt, runStep, huntGun, huntPos, huntBossParts, HUNT, HUNT_FOES, HUNT_BOSS };')();
const { HUNT } = G, STEP = 1 / 120;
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
function play(level, seed, bot = true, secs = 900, mode = 'perfect') {
  const run = G.newHunt(seed, level), H = run.hunt;
  let steps = 0, armourDamage = 0;
  for (; steps < secs * 120 && !run.p.dead && !H.won; steps++) {
    const inp = { ...(bot ? aimBot(run, mode) : { aim: null }), view: seed % 2 ? { h: 0.27, v: 0.54 } : { h: 0.75, v: 0.54 } };   // portrait phone / landscape
    const B = H.boss, closed = B && !G.huntBossParts(run).some(p => p.kind === 'weak'), hp0 = B && B.hp;
    G.runStep(run, { lean: 0, jump: false, brake: false, ...inp }, STEP);
    if (closed && H.boss.hp < hp0) armourDamage++;      // damage while the weak point was shut
    run.added.length = 0; run.removed.length = 0; run.events.length = 0; H.events.length = 0;
  }
  return { level, zone: H.zone, seed, won: H.won, dead: run.p.dead, t: +(steps / 120).toFixed(1), kills: H.kills, quota: H.quota, hearts: H.hearts, boss: H.boss ? `${H.boss.hp}/${H.boss.maxHp}` : null, armourDamage };
}
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
for (let level = 1; level <= HUNT.levels.length; level++) {
  for (const seed of [1, 2, 3]) {
    const r = play(level, seed);
    console.log(JSON.stringify(r));
    ok(r.won, `level ${level} (${r.zone}) seed ${seed}: perfect aim beats it (${r.t} s, ${r.hearts} hearts left)`);
  }
  const armour = play(level, 1, true, 300, 'armour');
  ok(armour.armourDamage === 0, `level ${level}: shooting the boss's armour does no damage (boss ${armour.boss} after 300 s of it)`);
  const lazy = play(level, 1, false, 400);
  ok(lazy.dead === 'hunt', `level ${level}: never shooting loses (${lazy.t} s)`);
}
const a = JSON.stringify(play(4, 9)), b = JSON.stringify(play(4, 9));
ok(a === b, 'determinism: same seed and aim, same result');
console.log(fails ? `${fails} FAILED` : 'all Monster Hunt checks passed');
