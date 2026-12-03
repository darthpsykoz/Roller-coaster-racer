#!/usr/bin/env node
// Race checks: every map's course (4 lanes that never touch, the same coins and obstacles on every lane, side
// coins only between tracks 1-2 and 3-4, glide gaps with updrafts), the glide (no updraft = you fall and are
// carried across slowly; updrafts get you over; the two tracks after it fork back into four as you lean; a dive
// onto a coaster below smashes it and takes its coins), lean and bars, the side-coin shove, being stuck behind a
// coaster, coins over blocks, balance over many races, and the same seed and inputs replaying identically.
// Usage: node tools/test-race.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newRace, raceStep, raceOrder, raceTrackFor, raceMult, raceAI, raceLaneLat, raceLaneLatAt, raceSect, raceTrackZ, racePairLat, raceUse, RACE };')();
const { RACE } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const quiet = r => { for (const c of r.racers) if (c.ai) { c.ai = null; c.s = -1e6; c.v = 0; c.fin = 0; } };   // rivals out of the way
// a whole race: 'never' does nothing, 'perfect' plays the rivals' own moves without mistakes
function ride(map, seed, how) {
  const r = G.newRace(seed, map), me = r.racers[RACE.you];
  for (let k = 0; k < 120 * 400 && me.fin === null; k++) {
    G.raceStep(r, how === 'perfect' ? G.raceAI(r, me, 1) : { jump: false, lean: 0, dive: false }, STEP); r.events.length = 0;
  }
  return { r, me, place: G.raceOrder(r).indexOf(me) + 1 };
}
for (let map = 1; map <= RACE.maps.length; map++) {
  const T = G.raceTrackFor(map), four = it => G.raceSect(T, it.s).kind === 'four';
  const counts = T.lanes.map(l => ['coin', 'block', 'beam', 'box'].map(k => l.items.filter(i => i.kind === k && four(i)).length).join('/'));
  let minGap = 1e9;
  for (let a = 0; a < RACE.lanes - 1; a++) {
    const A = T.lanes[a].edge.pts, B = T.lanes[a + 1].edge.pts;
    for (let i = 0; i < A.length; i += 10) { if (G.raceSect(T, i * 3).kind !== 'four') continue; for (let j = Math.max(0, i - 60); j < Math.min(B.length, i + 60); j += 3) minGap = Math.min(minGap, Math.hypot(A[i].x - B[j].x, A[i].y - B[j].y)); }
  }
  const inGap = T.lanes.some(l => l.items.some(it => T.gapList.some(g => it.s > g.s0 - 10 && it.s < g.s1 + 10)));
  const drop = T.gapList.map(g => (T.zAt(g.s0) - T.zAt(g.s1 + 4)).toFixed(0));
  ok(minGap > RACE.gap * 0.85 && new Set(counts).size === 1 && !inGap && T.gapList.length === RACE.glide.gaps[map - 1] && T.gapList.every(g => g.drafts.length >= 2 && g.air.length > 0) && drop.every(d => d > 150),
     `map ${map} (${T.zone}): ${T.finish} long, lanes ≥ ${minGap.toFixed(0)} apart, every lane ${counts[0]} coins/blocks/bars/power boxes, ${T.gapList.length} glide gaps (${T.gapList.map(g => Math.round(g.s1 - g.s0)).join(', ')} long, ${T.gapList.map(g => g.drafts.length).join('/')} updrafts, far side ${drop.join('/')} lower)`);
  ok(T.gaps.length === 2 && T.gaps[0].a === 0 && T.gaps[0].b === 1 && T.gaps[1].a === 2 && T.gaps[1].b === 3 && T.gaps[0].items.length === T.gaps[1].items.length && T.gaps[0].items.length > 0,
     `map ${map}: side coins only between tracks 1-2 and 3-4, the same in both (${T.gaps[0].items.length})`);
}
// a glide gap: holding off the updrafts you fall and are carried across slowly; riding them you get over
{ const glide = steer => {
    const r = G.newRace(4, 3), me = r.racers[RACE.you], g = r.T.gapList[0]; quiet(r);
    me.s = g.s0 - 100; me.v = 260; me.points = 600; me.coins = 60; me.next = r.T.lanes[me.lane].items.findIndex(i => i.s > me.s);
    const ev = []; let fellWith = null;
    for (let k = 0; k < 120 * 25 && me.s < g.s1 + 1500 && !ev.includes('land'); k++) {
      let lean = 0;
      if (me.air) { const d = g.drafts.find(d => d.s1 > me.s + 30); const want = steer === 'drafts' ? (d ? d.lat : 0) : RACE.glide.wide; lean = Math.abs(want - me.air.lat) > 4 ? Math.sign(want - me.air.lat) : 0; }
      G.raceStep(r, { jump: false, lean, dive: !!me.air && me.s > g.s1 }, STEP);
      for (const e of r.events) if (e.who === me.id) { ev.push(e.type); if (e.type === 'fall') fellWith = me.coins; } r.events.length = 0;
    }
    return { ev, v: me.v, coins: fellWith };
  };
  const off = glide('away'), on = glide('drafts');
  ok(off.ev.includes('fall') && off.ev.includes('back') && !off.ev.includes('land') && off.coins === 30, `away from the updrafts you fall into the gap, lose half your coins (60 → ${off.coins}) and are carried across (${off.ev.join(' → ')})`);
  ok(on.ev.includes('land') && !on.ev.includes('fall'), `riding the updrafts you get across and land (${on.ev.join(' → ')})`); }
// holding Jump off the cliff edge (and the whole way across) doesn't dive you into the gap
{ const r = G.newRace(4, 3), me = r.racers[RACE.you], g = r.T.gapList[0]; quiet(r);
  me.s = g.s0 - 60; me.v = 260; me.points = 600; me.next = r.T.lanes[me.lane].items.findIndex(i => i.s > me.s);
  let fell = false, minVz = 0;
  for (let k = 0; k < 120 * 3; k++) { G.raceStep(r, { jump: true, lean: 0, dive: true }, STEP); if (me.air) minVz = Math.min(minVz, me.air.vz); for (const e of r.events) if (e.type === 'fall' && e.you) fell = true; r.events.length = 0; }
  ok(minVz > -RACE.glide.sink - 1 && !fell, `holding Jump off the cliff doesn't dive you into the gap (sinking at most ${(-minVz).toFixed(0)}/s)`); }
// after a gap: two tracks, then a fork back to four: leaning right takes the right branch
{ const fork = lean => { const r = G.newRace(5, 2), me = r.racers[RACE.you], g = r.T.gapList[0]; quiet(r);
    me.s = g.s1 + 100; me.lane = 0; me.v = 200; me.next = r.T.lanes[0].items.findIndex(i => i.s > me.s);
    for (let k = 0; k < 120 * 12 && me.s < g.f1 + 100; k++) { G.raceStep(r, { jump: false, lean, dive: false }, STEP); r.events.length = 0; }
    return me.lane; };
  ok(fork(1) === 1 && fork(-1) === 0, `after a gap the two tracks fork back into four: your lean picks the branch (right → track ${fork(1) + 1}, left → track ${fork(-1) + 1})`); }
// a dive onto a coaster on the track below: it's slowed right down and you take its coins
{ const r = G.newRace(6, 2), me = r.racers[RACE.you], ruby = r.racers[0], g = r.T.gapList[0];
  for (const c of r.racers) if (c !== me && c !== ruby) { c.ai = null; c.s = -1e6; c.fin = 0; }
  ruby.ai = null; ruby.lane = 0; ruby.s = g.s1 + 200; ruby.v = 200; ruby.coins = 20; ruby.points = 200; ruby.next = r.T.lanes[0].items.findIndex(i => i.s > ruby.s);
  me.s = ruby.s - 50; me.v = 250; me.coins = 10; me.points = 100;
  me.air = { h: 0, vz: -60, lat: G.racePairLat(0), z: G.raceTrackZ(r.T, me.s) + 120, diveOk: true };
  let stomp = null;
  for (let k = 0; k < 120 * 3 && !stomp; k++) {
    const dive = !!me.air;                                                          // right over it: dive
    G.raceStep(r, { jump: false, lean: 0, dive }, STEP);
    ruby.v = 200;
    for (const e of r.events) if (e.type === 'stomp') stomp = e; r.events.length = 0;
  }
  ok(stomp && stomp.victim === 0 && stomp.got === Math.floor((ruby.coins + stomp.got) * RACE.glide.steal) && stomp.got >= 6 && ruby.bump > 0, `a dive onto Ruby on the track below smashes her and takes ${stomp && stomp.got} of her ${stomp && ruby.coins + stomp.got} coins (30%)`); }
// catching up from above: a coaster lands ahead of you (and slows on landing); diving swoops you forward onto it
{ const r = G.newRace(9, 2), me = r.racers[RACE.you], ruby = r.racers[0], g = r.T.gapList[0];
  for (const c of r.racers) if (c !== me && c !== ruby) { c.ai = null; c.s = -1e6; c.fin = 0; }
  ruby.ai = null; ruby.s = g.s1 + 450; ruby.v = 300; ruby.coins = 20; ruby.points = 200;
  ruby.air = { h: 2, vz: -200, lat: G.racePairLat(0), z: G.raceTrackZ(r.T, ruby.s) + 2 };     // just about to land
  me.s = ruby.s - 160; me.v = 300; me.coins = 10; me.points = 100;
  me.air = { h: 0, vz: -60, lat: G.racePairLat(0), z: G.raceTrackZ(r.T, me.s) + 170, diveOk: true };
  let stomp = null;
  for (let k = 0; k < 120 * 3 && !stomp; k++) {
    G.raceStep(r, { jump: false, lean: 0, dive: !!me.air }, STEP);
    for (const e of r.events) if (e.type === 'stomp') stomp = e; r.events.length = 0;
  }
  ok(stomp && stomp.victim === 0, `a coaster lands 160 ahead of you: diving swoops you down onto it (${stomp ? 'smashed, +' + stomp.got + ' coins' : 'missed'})`); }
// a bar: hits unless you lean away from its side
{ const hit = lean => { const r = G.newRace(5, 2), me = r.racers[RACE.you], it = r.T.lanes[me.lane].items.find(i => i.kind === 'beam'); quiet(r);
    me.s = it.s - 40; me.v = 200; me.next = r.T.lanes[me.lane].items.indexOf(it); me.tilt = lean * -it.side;
    let b = false; for (let k = 0; k < 40; k++) { G.raceStep(r, { jump: false, lean: lean * -it.side }, STEP); for (const e of r.events) if (e.type === 'bump' && e.you) b = true; r.events.length = 0; } return b; };
  ok(hit(0) && !hit(1), 'a bar across one side hits you unless you lean away from it'); }
// coins over a block: a jump over it collects them, riding under them doesn't
{ const arc = jump => { const r = G.newRace(8, 1), me = r.racers[RACE.you], items = r.T.lanes[me.lane].items, i0 = items.findIndex(i => i.kind === 'coin' && i.h > 20); quiet(r);
    const blk = items.find(i => i.kind === 'block' && Math.abs(i.s - items[i0].s) < 60);
    me.s = blk.s - 160; me.v = 220; me.next = items.findIndex(i => i.s > me.s);
    for (let k = 0; k < 120 * 1.5; k++) { G.raceStep(r, { jump: jump && (blk.s - me.s) / me.v < 0.32 && (blk.s - me.s) > 0, lean: 0 }, STEP); r.events.length = 0; }
    return me.coins; };
  ok(arc(true) >= 3 && arc(false) === 0, `coins over a block: jumping it collects them (${arc(true)}), riding under doesn't (${arc(false)})`); }
// side coins: two alongside leaning into the same gap: the first one in holds it for about a second, then the
// other shoves it out
{ const r = G.newRace(6, 3), you = r.racers[1], ruby = r.racers[0], row = r.T.gaps[0].items[0];
  for (const c of r.racers) { if (c !== you && c !== ruby) { c.ai = null; c.s = -1e6; c.fin = 0; } }
  for (const c of [you, ruby]) { c.s = row.s - 400; c.v = 150; c.points = 0; c.next = r.T.lanes[c.lane].items.findIndex(i => i.s > c.s); }
  ruby.ai = null;
  let owners = [], shoves = 0;
  for (let k = 0; k < 120 * 3.5; k++) {
    const t = k / 120; ruby.lean = 0;
    G.raceStep(r, { jump: false, lean: -1 }, STEP);
    if (t > 0.3) { ruby.tilt = 1; if (ruby.leanSince === 0) ruby.leanSince = r.time; }
    for (const e of r.events) if (e.type === 'shove') shoves++; r.events.length = 0;
    owners.push(r.gaps[0].owner); ruby.s = you.s; ruby.v = you.v;
  }
  ok(owners.find(o => o !== null) === 1 && shoves >= 2 && you.coins + ruby.coins > 0, `side coins: you lean in first and hold the spot, then get shoved out and shove back (${shoves} shoves; coins you ${you.coins}, Ruby ${ruby.coins})`); }
// same track: you can't drive through the coaster ahead
{ const r = G.newRace(8, 1), a = r.racers[0], b = r.racers[1];
  for (const c of r.racers) c.ai = null;
  r.racers[2].s = r.racers[3].s = -1e6; r.racers[2].fin = r.racers[3].fin = 0;
  b.lane = 0; a.s = 1000; b.s = 980; a.v = 120; b.v = 300; b.points = 3000;
  for (let k = 0; k < 120; k++) G.raceStep(r, { jump: false, lean: 0 }, STEP);
  ok(a.s - b.s >= RACE.follow - 0.01, `stuck behind a slower coaster on the same track (${(a.s - b.s).toFixed(0)} behind)`); }
// overtaking (test 6): jump right behind a slower coaster and you're carried over it; not if it's faster
{ const pass = (myPts, itsV) => { const r = G.newRace(8, 1), a = r.racers[0], me = r.racers[RACE.you];
    for (const c of r.racers) c.ai = null;
    r.racers[2].s = r.racers[3].s = -1e6; r.racers[2].fin = r.racers[3].fin = 0;
    me.lane = 0; a.s = 1000; me.s = 1000 - RACE.follow; a.v = itsV; me.v = itsV; me.points = myPts;
    for (const c of [a, me]) c.next = r.T.lanes[0].items.findIndex(i => i.s > c.s);
    const ev = [];
    for (let k = 0; k < 120 * 2; k++) { G.raceStep(r, { jump: k === 10, lean: 0 }, STEP); a.v = itsV; a.bump = 0; me.bump = 0; for (const e of r.events) if (e.who === me.id) ev.push(e.type); r.events.length = 0; }
    return { d: me.s - a.s, ev }; };
  const fast = pass(3000, 150), slow = pass(0, 260);
  ok(fast.d >= RACE.follow - 1 && fast.ev.includes('vault'), `faster than the coaster ahead: a jump carries you over it (${fast.d.toFixed(0)} in front)`);
  ok(slow.d < 0 && slow.ev.includes('noVault'), `slower than it: you land behind it again (${slow.d.toFixed(0)})`); }
// a jump while leaning: sideways onto the next track (and back); not off the edge
{ const hop = (lane, lean) => { const r = G.newRace(8, 1), me = r.racers[RACE.you]; quiet(r);
    me.lane = lane; me.s = 900; me.v = 200; me.next = r.T.lanes[lane].items.findIndex(i => i.s > me.s);
    for (let k = 0; k < 120 * 1.2; k++) { G.raceStep(r, { jump: k === 2, lean }, STEP); r.events.length = 0; }
    return me.lane; };
  ok(hop(1, 1) === 2 && hop(1, -1) === 0 && hop(0, -1) === 0 && hop(3, 1) === 3, `jumping while leaning hops you onto the next track (1 → ${hop(1, 1)} right, ${hop(1, -1)} left; never off the edge)`);
  const r = G.newRace(5, 2), me = r.racers[RACE.you], g = r.T.gapList[0]; quiet(r);
  me.lane = 0; me.s = g.s1 + 200; me.v = 200; me.next = r.T.lanes[0].items.findIndex(i => i.s > me.s);
  for (let k = 0; k < 120 * 1.2; k++) { G.raceStep(r, { jump: k === 2, lean: 1 }, STEP); r.events.length = 0; }
  ok(me.lane === 2, `on the two tracks after a gap, a sideways jump takes you to the other one (lane ${me.lane})`); }
// powers: a rocket hits the coaster ahead unless it jumps; a crate thrown ahead of it bumps it unless it jumps; turbo
{ const shoot = (power, dodge) => { const r = G.newRace(8, 1), me = r.racers[RACE.you], a = r.racers[0];
    for (const c of r.racers) c.ai = null;
    r.racers[2].s = r.racers[3].s = -1e6; r.racers[2].fin = r.racers[3].fin = 0;
    a.lane = 0; a.s = 1400; me.s = 1000; a.v = me.v = 200; a.coins = 20; a.points = 200; me.points = 200;
    for (const c of [a, me]) c.next = r.T.lanes[c.lane].items.findIndex(i => i.s > c.s);
    me.power = power; const ev = [];
    for (let k = 0; k < 120 * 4; k++) {
      let jump = false;
      if (dodge) { const rk = r.rockets[0], k2 = r.crates[0]; if (rk && (a.s - rk.s) / (rk.v - a.v) < 0.25) jump = true; if (k2 && k2.s > a.s && (k2.s - a.s) / a.v < 0.3) jump = true; }
      G.raceStep(r, { use: k === 5, jump: false }, STEP);
      if (jump && a.jump < 0) a.jump = 0;                                    // (Ruby jumps)
      for (const e of r.events) ev.push(e.type); r.events.length = 0;
    }
    return { ev, coins: a.coins }; };
  const hit = shoot('rocket', false), miss = shoot('rocket', true), cr = shoot('crate', false), crj = shoot('crate', true);
  ok(hit.ev.includes('rocket') && hit.coins < 20, `a rocket hits the coaster ahead (${hit.coins} of 20 coins left)`);
  ok(miss.ev.includes('dodge') && !miss.ev.includes('rocket'), 'jumping at the right moment dodges it');
  ok(cr.ev.includes('crateHit') && !crj.ev.includes('crateHit'), 'a crate thrown in front of it bumps it; jumping it clears it');
  const r = G.newRace(8, 1), me = r.racers[RACE.you]; quiet(r); me.s = 900; me.v = 150; me.power = 'turbo';
  for (let k = 0; k < 120 * 2; k++) { G.raceStep(r, { use: k === 1 }, STEP); r.events.length = 0; }
  ok(me.v > RACE.base * 1.3, `turbo: ${me.v.toFixed(0)} with no coins (normally ${RACE.base})`); }
// in whole races the coasters pick up and use powers, overtake by jumping over and across
{ const r = G.newRace(3, 5), n = {};
  for (let k = 0; k < 120 * 400 && r.racers.some(c => c.fin === null); k++) { G.raceStep(r, G.raceAI(r, r.racers[RACE.you], 1), STEP); for (const e of r.events) n[e.type] = (n[e.type] || 0) + 1; r.events.length = 0; }
  ok(n.power > 4 && n.use > 4 && (n.rocket || 0) + (n.crateHit || 0) > 0 && (n.vault || 0) + (n.hop || 0) > 0,
     `a whole race: ${n.power} powers picked up, ${n.use} used (${n.rocket || 0} rocket hits, ${n.dodge || 0} dodged, ${n.crateHit || 0} crate hits), ${n.vault || 0} jumps over and ${n.hop || 0} across`); }
// over many races (6 per map): perfect play places best on average and wins most; doing nothing comes last
{ const stats = { perfect: [], never: [] }, rivalAvg = {};
  let wins = 0;
  for (let map = 1; map <= RACE.maps.length; map++) for (let seed = 1; seed <= 6; seed++) for (const how of ['perfect', 'never']) {
    const x = ride(map, seed, how); stats[how].push(x.place);
    if (how === 'perfect') { if (x.place === 1) wins++; G.raceOrder(x.r).forEach((c, i) => { if (c.ai) (rivalAvg[c.name] ??= []).push(i + 1); }); }
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, rv = Object.entries(rivalAvg).map(([n, a]) => `${n} ${avg(a).toFixed(2)}`);
  ok(Object.values(rivalAvg).every(a => avg(stats.perfect) <= avg(a)) && wins >= 12, `perfect play: average place ${avg(stats.perfect).toFixed(2)} (rivals: ${rv.join(', ')}), wins ${wins} of ${stats.perfect.length}`);
  ok(avg(stats.never) >= 3.5, `doing nothing: average place ${avg(stats.never).toFixed(2)}`); }
// coins speed you up; a block slows you and spills coins
{ const r = G.newRace(3, 1), me = r.racers[RACE.you]; quiet(r);
  ok(G.raceMult(500) > G.raceMult(0) * 1.4, `coins speed you up (×${G.raceMult(0).toFixed(1)} → ×${G.raceMult(500).toFixed(1)} with 50 coins)`);
  me.coins = 20; me.points = 200;
  const blk = r.T.lanes[me.lane].items.find(i => i.kind === 'block');
  me.s = blk.s - 30; me.v = 200; me.next = r.T.lanes[me.lane].items.indexOf(blk);
  let bumped = null;
  for (let k = 0; k < 60; k++) { G.raceStep(r, { jump: false }, STEP); for (const e of r.events) if (e.type === 'bump' && e.you) bumped = e; r.events.length = 0; }
  ok(bumped && bumped.lost >= 6 && bumped.lost <= 7 && me.bump > 0, `bumping a block spills 30% of your coins (${bumped && bumped.lost} of about 20) and slows you`); }
// determinism
{ const a = ride(4, 9, 'perfect'), b = ride(4, 9, 'perfect');
  ok(JSON.stringify(a.r.racers.map(c => [c.s, c.fin, c.coins])) === JSON.stringify(b.r.racers.map(c => [c.s, c.fin, c.coins])), 'determinism: same seed and inputs, same race'); }
console.log(fails ? `${fails} FAILED` : 'all Race checks passed');
