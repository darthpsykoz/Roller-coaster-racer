#!/usr/bin/env node
// Race checks: every map's course (4 lanes that never touch, the same coins and blocks on every lane),
// a rider who never jumps comes last, a perfect rider wins most maps, coins speed you up and a block
// spills them, and the same seed and inputs replay identically. Usage: node tools/test-race.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newRace, raceStep, raceOrder, raceTrackFor, raceMult, RACE };')();
const { RACE } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
// a ride: 'never' jumps, 'perfect' jumps every block just in time
function ride(map, seed, how) {
  const r = G.newRace(seed, map), me = r.racers[RACE.you], items = r.T.lanes[me.lane].items, log = [];
  for (let k = 0; k < 120 * 300 && me.fin === null; k++) {
    let jump = false;
    if (how === 'perfect') { const it = items.slice(me.next).find(i => i.kind === 'block'); if (it && (it.s - me.s) / Math.max(me.v, 1) < 0.42) jump = true; }
    G.raceStep(r, { jump }, STEP);
    for (const e of r.events) log.push(e.type); r.events.length = 0;
  }
  return { r, me, place: G.raceOrder(r).indexOf(me) + 1, log };
}
let wins = 0;
for (let map = 1; map <= RACE.maps.length; map++) {
  const T = G.raceTrackFor(map), counts = T.lanes.map(l => ['coin', 'block'].map(k => l.items.filter(i => i.kind === k).length).join('/'));
  let minGap = 1e9;
  for (let a = 0; a < RACE.lanes - 1; a++) {
    const A = T.lanes[a].edge.pts, B = T.lanes[a + 1].edge.pts;
    for (let i = 0; i < A.length; i += 10) for (let j = Math.max(0, i - 60); j < Math.min(B.length, i + 60); j += 3) minGap = Math.min(minGap, Math.hypot(A[i].x - B[j].x, A[i].y - B[j].y));
  }
  ok(minGap > RACE.gap * 0.85 && new Set(counts).size === 1 && T.lanes[0].items.some(i => i.kind === 'block'),
     `map ${map} (${T.zone}): ${T.finish} long, lanes at least ${minGap.toFixed(0)} apart, every lane ${counts[0]} coins/blocks`);
  const lazy = ride(map, 1, 'never'), best = ride(map, 1, 'perfect');
  ok(lazy.place === RACE.lanes, `map ${map}: never jumping, you come last (${lazy.place})`);
  if (best.place === 1) wins++;
  ok(best.place <= 2 && best.me.coins > lazy.me.coins, `map ${map}: jumping every block, ${best.place === 1 ? 'you win' : 'you come ' + best.place} (${best.me.fin.toFixed(1)} s, ${best.me.coins} coins)`);
}
ok(wins >= 5, `a perfect rider wins most maps (${wins} of ${RACE.maps.length}): the rivals are close behind`);
// coins speed you up; a block slows you and spills coins
{ const r = G.newRace(3, 1), me = r.racers[RACE.you];
  ok(G.raceMult(500) > G.raceMult(0) * 1.4, `coins speed you up (×${G.raceMult(0).toFixed(1)} → ×${G.raceMult(500).toFixed(1)} with 50 coins)`);
  me.coins = 20; me.points = 200;
  const blk = r.T.lanes[me.lane].items.find(i => i.kind === 'block');
  me.s = blk.s - 30; me.v = 200; me.next = r.T.lanes[me.lane].items.indexOf(blk);
  let bumped = null;
  for (let k = 0; k < 60; k++) { G.raceStep(r, { jump: false }, STEP); for (const e of r.events) if (e.type === 'bump' && e.you) bumped = e; r.events.length = 0; }
  ok(bumped && bumped.lost === 6 && me.coins === 14 && me.bump > 0, `bumping a block spills coins (${bumped && bumped.lost} of 20) and slows you`); }
// determinism
{ const a = ride(4, 9, 'perfect'), b = ride(4, 9, 'perfect');
  ok(JSON.stringify(a.r.racers.map(c => [c.s, c.fin, c.coins])) === JSON.stringify(b.r.racers.map(c => [c.s, c.fin, c.coins])), 'determinism: same seed and inputs, same race'); }
console.log(fails ? `${fails} FAILED` : 'all Race checks passed');
