#!/usr/bin/env node
// Race checks: every map's course (4 lanes that never touch, the same coins and blocks on every lane),
// a rider who never jumps comes last, a perfect rider wins most maps, coins speed you up and a block
// spills them, and the same seed and inputs replay identically. Usage: node tools/test-race.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newRace, raceStep, raceOrder, raceTrackFor, raceMult, raceAI, raceLaneLat, RACE };')();
const { RACE } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
// a ride: 'never' jumps, 'perfect' jumps every block just in time
function ride(map, seed, how) {
  const r = G.newRace(seed, map), me = r.racers[RACE.you], log = [];
  for (let k = 0; k < 120 * 300 && me.fin === null; k++) {
    const inp = how === 'perfect' ? G.raceAI(r, me, 1) : { jump: false, lean: 0 };   // perfect: the rivals' own moves, never wrong
    G.raceStep(r, inp, STEP);
    for (const e of r.events) log.push(e.type); r.events.length = 0;
  }
  return { r, me, place: G.raceOrder(r).indexOf(me) + 1, log };
}
for (let map = 1; map <= RACE.maps.length; map++) {
  const T = G.raceTrackFor(map), counts = T.lanes.map(l => ['coin', 'block', 'beam'].map(k => l.items.filter(i => i.kind === k).length).join('/'));
  ok(T.gaps.length === 2 && T.gaps[0].a === 0 && T.gaps[0].b === 1 && T.gaps[1].a === 2 && T.gaps[1].b === 3 && T.gaps[0].items.length === T.gaps[1].items.length && T.gaps[0].items.length > 0 && T.glides.length >= 2,
     `map ${map}: side coins only between tracks 1-2 and 3-4, the same in both (${T.gaps[0].items.length}), ${T.glides.length} glide zones`);
  let minGap = 1e9;
  for (let a = 0; a < RACE.lanes - 1; a++) {
    const A = T.lanes[a].edge.pts, B = T.lanes[a + 1].edge.pts;
    for (let i = 0; i < A.length; i += 10) for (let j = Math.max(0, i - 60); j < Math.min(B.length, i + 60); j += 3) minGap = Math.min(minGap, Math.hypot(A[i].x - B[j].x, A[i].y - B[j].y));
  }
  ok(minGap > RACE.gap * 0.85 && new Set(counts).size === 1 && T.lanes[0].items.some(i => i.kind === 'block'),
     `map ${map} (${T.zone}): ${T.finish} long, lanes at least ${minGap.toFixed(0)} apart, every lane ${counts[0]} coins/blocks/bars`);
}
// over many races (6 per map): perfect play (the rivals' own moves, never wrong) wins most often and places best
// on average; doing nothing comes last on average. Blocking and stealing make any single race open.
{ const stats = { perfect: [], never: [] }, wins = { perfect: 0, rival: 0 }, rivalAvg = {};
  for (let map = 1; map <= RACE.maps.length; map++) for (let seed = 1; seed <= 6; seed++) for (const how of ['perfect', 'never']) {
    const x = ride(map, seed, how); stats[how].push(x.place);
    if (how === 'perfect') { if (x.place === 1) wins.perfect++; G.raceOrder(x.r).forEach((c, i) => { if (c.ai) (rivalAvg[c.name] ??= []).push(i + 1); }); }
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, rv = Object.entries(rivalAvg).map(([n, a]) => `${n} ${avg(a).toFixed(2)}`);
  ok(Object.values(rivalAvg).every(a => avg(stats.perfect) <= avg(a)) && wins.perfect >= 12,
     `perfect play: average place ${avg(stats.perfect).toFixed(2)} (rivals: ${rv.join(', ')}), wins ${wins.perfect} of ${stats.perfect.length}`);
  ok(avg(stats.never) >= 3.5, `doing nothing: average place ${avg(stats.never).toFixed(2)}`); }
// coins speed you up; a block slows you and spills coins
{ const r = G.newRace(3, 1), me = r.racers[RACE.you];
  ok(G.raceMult(500) > G.raceMult(0) * 1.4, `coins speed you up (×${G.raceMult(0).toFixed(1)} → ×${G.raceMult(500).toFixed(1)} with 50 coins)`);
  me.coins = 20; me.points = 200;
  const blk = r.T.lanes[me.lane].items.find(i => i.kind === 'block');
  me.s = blk.s - 30; me.v = 200; me.next = r.T.lanes[me.lane].items.indexOf(blk);
  let bumped = null;
  for (let k = 0; k < 60; k++) { G.raceStep(r, { jump: false }, STEP); for (const e of r.events) if (e.type === 'bump' && e.you) bumped = e; r.events.length = 0; }
  ok(bumped && bumped.lost === 6 && me.coins === 14 && me.bump > 0, `bumping a block spills coins (${bumped && bumped.lost} of 20) and slows you`); }
// a bar: hits unless you lean away from its side
{ const hit = lean => { const r = G.newRace(5, 2), me = r.racers[RACE.you], it = r.T.lanes[me.lane].items.find(i => i.kind === 'beam');
    me.s = it.s - 40; me.v = 200; me.next = r.T.lanes[me.lane].items.indexOf(it); me.tilt = lean * -it.side;
    let b = false; for (let k = 0; k < 40; k++) { G.raceStep(r, { jump: false, lean: lean * -it.side }, STEP); for (const e of r.events) if (e.type === 'bump' && e.you) b = true; r.events.length = 0; } return b; };
  ok(hit(0) && !hit(1), 'a bar across one side hits you unless you lean away from it'); }
// side coins: two alongside leaning into the same gap: the first one in holds it for about a second, then the
// other shoves it out; only those two lanes can reach those coins
{ const r = G.newRace(6, 3), you = r.racers[1], ruby = r.racers[0], row = r.T.gaps[0].items[0];
  for (const c of r.racers) { c.s = row.s - 400; c.v = 150; c.points = 0; }
  ruby.ai = null;                                            // both steered by the test
  let owners = [], shoves = 0, yours = 0, rubys = 0;
  for (let k = 0; k < 120 * 3.5; k++) {
    const t = k / 120, inp = { jump: false, lean: -1 };          // you lean left into gap 0 at once; Ruby leans right 0.3 s later
    ruby.lean = 0;
    G.raceStep(r, inp, STEP);
    if (t > 0.3) { ruby.tilt = 1; if (ruby.leanSince === 0) ruby.leanSince = r.time; }
    for (const e of r.events) if (e.type === 'shove') shoves++; r.events.length = 0;
    owners.push(r.gaps[0].owner); ruby.s = you.s; ruby.v = you.v;
  }
  yours = you.coins; rubys = ruby.coins;
  const firstOwner = owners.find(o => o !== null);
  ok(firstOwner === 1 && shoves >= 2 && yours + rubys > 0, `side coins: you lean in first and hold the spot, then get shoved out and shove back (${shoves} shoves; coins you ${yours}, Ruby ${rubys})`);
}
// gliding: jump in a glide zone, lean across, land on another track; land just ahead of a coaster to block it and take its coins
{ const r = G.newRace(7, 2), me = r.racers[RACE.you], gz = r.T.glides[0], max = r.racers[2];
  me.s = gz.s0 + 10; me.v = 200; me.coins = 10; me.points = 100;
  max.lane = 2; max.ai = null; max.coins = 20; max.points = 200;
  let landed = null, block = null;
  for (let k = 0; k < 120 * 4; k++) {
    const air = me.air;
    G.raceStep(r, { jump: k === 0, lean: air && air.lat < G.raceLaneLat(2) - 3 ? 1 : 0 }, STEP);   // steer over track 3
    if (me.air) { max.s = me.s + 200 * (RACE.glide.t - me.air.t) - 40; max.v = 200; me.v = 200;
                  const it = r.T.lanes[2].items; max.next = 0; while (max.next < it.length && it[max.next].s <= max.s + 300) max.next++; }   // (moved by the test: no driving over things)
    for (const e of r.events) { if (e.type === 'land' && e.you) landed = e.lane; if (e.type === 'block' && e.you) block = e; } r.events.length = 0;
    if (landed !== null && k > 10 && !me.air) break;
  }
  ok(landed === 2 && block && block.victim === 2 && block.got === 5 && max.bump > 0 && me.coins === 15,
     `glide from a glide zone, lean across and land on track 3 just ahead of Max: he's blocked and you take ${block && block.got} of his 20 coins`); }
// same track: you can't drive through the coaster ahead
{ const r = G.newRace(8, 1), a = r.racers[0], b = r.racers[1];
  b.lane = 0; b.ai = null; a.s = 1000; b.s = 980; a.v = 120; b.v = 300; b.points = 3000; a.ai = null;
  for (let k = 0; k < 120; k++) G.raceStep(r, { jump: false, lean: 0 }, STEP);
  ok(a.s - b.s >= RACE.follow - 0.01, `stuck behind a slower coaster on the same track (${(a.s - b.s).toFixed(0)} behind)`); }
// determinism
{ const a = ride(4, 9, 'perfect'), b = ride(4, 9, 'perfect');
  ok(JSON.stringify(a.r.racers.map(c => [c.s, c.fin, c.coins])) === JSON.stringify(b.r.racers.map(c => [c.s, c.fin, c.coins])), 'determinism: same seed and inputs, same race'); }
console.log(fails ? `${fails} FAILED` : 'all Race checks passed');
