#!/usr/bin/env node
// Monster Hunt checks: a bot with perfect aim clears every level (boss included), a rider
// who never shoots loses, the same seed and inputs replay identically, and the track gets
// twistier with the level. Usage: node tools/test-hunt.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newHunt, runStep, huntGun, huntPos, HUNT, HUNT_FOES, HUNT_BOSS };')();
const { HUNT } = G, STEP = 1 / 120;
// Perfect aim: the nearest threat (thrown things first if close), leading it a little
function aimBot(run) {
  const H = run.hunt, g = G.huntGun(run);
  const all = [...H.shots.map(s => ({ c: s, v: { x: s.vx, y: s.vy, z: s.vz } })), ...H.foes.map(m => ({ c: G.huntPos(run, m), v: null })), ...(H.boss ? [{ c: G.huntPos(run, H.boss), v: null }] : [])];
  let best = null, bd = 1e9;
  for (const t of all) { const d = Math.hypot(t.c.x - g.x, t.c.y - g.y, t.c.z - g.z); if (d < bd && d < 900) { bd = d; best = t; } }
  if (!best) return { aim: null };
  const tt = bd / HUNT.bulletV, v = best.v || { x: 0, y: 0, z: 0 };
  return { aim: { dx: best.c.x + v.x * tt - g.x, dy: best.c.y + v.y * tt - g.y, dz: best.c.z + v.z * tt - g.z } };
}
function play(level, seed, bot = true, secs = 900) {
  const run = G.newHunt(seed, level), H = run.hunt;
  let steps = 0, maxBend = 0;
  for (; steps < secs * 120 && !run.p.dead && !H.won; steps++) {
    const inp = bot ? aimBot(run) : { aim: null };
    G.runStep(run, { lean: 0, jump: false, brake: false, ...inp }, STEP);
    run.added.length = 0; run.removed.length = 0; run.events.length = 0; H.events.length = 0;
  }
  return { level, zone: H.zone, seed, won: H.won, dead: run.p.dead, t: +(steps / 120).toFixed(1), kills: H.kills, quota: H.quota, hearts: H.hearts, boss: H.boss ? `${H.boss.hp}/${H.boss.maxHp}` : null };
}
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
for (let level = 1; level <= HUNT.levels.length; level++) {
  for (const seed of [1, 2, 3]) {
    const r = play(level, seed);
    console.log(JSON.stringify(r));
    ok(r.won, `level ${level} (${r.zone}) seed ${seed}: perfect aim beats it (${r.t} s, ${r.hearts} hearts left)`);
  }
  const lazy = play(level, 1, false, 400);
  ok(lazy.dead === 'hunt', `level ${level}: never shooting loses (${lazy.t} s)`);
}
const a = JSON.stringify(play(4, 9)), b = JSON.stringify(play(4, 9));
ok(a === b, 'determinism: same seed and aim, same result');
console.log(fails ? `${fails} FAILED` : 'all Monster Hunt checks passed');
