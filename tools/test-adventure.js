#!/usr/bin/env node
// Adventure checks: every area's rides (close tracks, one track, two far tracks; never underground; every wall with a
// free track beside it; one gate per far split, the other branch open; falling things only on one track), the dodges
// (walls need a jump across, blocks a jump, bars a lean away, falling things a brake, gates the right branch), the
// health rules (crashes 50, Bumpers down to 30; shield only stops monsters and holds 10; repairs capped at 2 a second),
// augments (10 slots, levels up to the cap, Mastery to 6, no vampire), double jump, Stomp wave and Brake blast, the shop,
// the arena and the boss ending a segment, the plan of an area, balance (whole runs, tools/adventure-sim.js) and determinism.
// Usage: node tools/test-adventure.js
'use strict';
const S = require('./adventure-sim.js'), G = S.G;
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const X = new Function(src + 'return { blastCarPos, blastCarTop, blastPt, blastLaneLat, blastN, blastLy, blastSpawn, blastHurt, blastCards, blastPick, blastStage, blastKill, blastHeight, advPrice, advUp, BLAST_UP };')();
const { BLAST } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const seg = (zi, k, opt = {}) => G.newBlast(5000 + zi * 13 + k, zi, opt.ch || G.advNewChar(), { seg: k, kind: opt.kind || (k === 5 ? 'boss' : 'arena'), hard: !!opt.hard });
const quiet = b => { b.spawnAcc = -1e9; b.eliteT = 1e9; b.chargeT = 1e9; };
const step = (b, inp, secs, each) => { for (let k = 0; k < secs * 120 && !b.dead && !b.won; k++) { if (b.choice) G.blastPick(b, 0); G.blastStep(b, typeof inp === 'function' ? inp(b) : inp, STEP); if (each) each(b); } };
const none = { jump: false, hop: 0, lean: 0, brake: false };
// ---- courses ----
{
  let kinds = new Set(), minZ = 1e9, wallsOk = true, gatesOk = true, dropsOk = true, sorted = true, rides = 0;
  for (let zi = 0; zi < 7; zi++) for (const k of [0, 3, 5]) for (const hard of [false, true]) {
    const b = seg(zi, k, { hard }), T = b.tracks[0]; rides++;
    T.layouts.forEach(l => kinds.add(l.kind));
    for (let s = 0; s <= T.L; s += 30) for (let j = 0; j < X.blastN(T, s); j++) minZ = Math.min(minZ, X.blastPt(T, s, X.blastLaneLat(T, s, j), 0).z);
    const rows = {};
    for (const o of T.obs) if (o.kind === 'wall') (rows[o.s] = rows[o.s] || []).push(o.lane);
    for (const [s, ls] of Object.entries(rows)) { const n = X.blastN(T, +s); if (!ls.every(j => [j - 1, j + 1].some(q => q >= 0 && q < n && !ls.includes(q)))) wallsOk = false; }
    for (const l of T.layouts.filter(l => l.kind === 'far')) { const g = T.obs.filter(o => o.kind === 'gate' && o.s >= l.s0 && o.s < l.s1); if (g.length !== 1) gatesOk = false; }
    for (const o of T.obs) if (o.kind === 'drop' && X.blastLy(T, o.s).kind !== 'single') dropsOk = false;
    for (let i = 1; i < T.obs.length; i++) if (T.obs[i].s < T.obs[i - 1].s) sorted = false;
    if (!T.layouts.some(l => l.kind === 'single') || !T.layouts.some(l => l.kind === 'far')) kinds.add('MISSING in a ride');
  }
  ok(kinds.has('near') && kinds.has('single') && kinds.has('far') && !kinds.has('MISSING in a ride'), `${rides} rides: close tracks, one track and two far tracks in every ride (${[...kinds].join(', ')})`);
  ok(minZ > 5, `tracks never underground (lowest ${minZ.toFixed(0)})`);
  ok(wallsOk, 'every wall has a free track next to it');
  ok(gatesOk, 'every far split has exactly one gate (the other branch is open)');
  ok(dropsOk && sorted, 'falling things only where there is one track; obstacles in order');
  const plan = G.advPlan(7, 2);
  ok(plan.length === BLAST.segs && plan[5] === 'boss' && plan.slice(0, 5).every(k => BLAST.specials.includes(k)), `an area: 5 segments with a special stage, then the boss (${plan.join(', ')})`);
}
// ---- the dodges ----
const find = (b, kind, pred = () => true) => b.tracks[0].obs.find(o => o.kind === kind && pred(o));
const ride = (b, until, inp) => { quiet(b); for (let k = 0; k < 120 * 120 && b.p.s < until && !b.dead; k++) G.blastStep(b, typeof inp === 'function' ? inp(b) : inp, STEP); };
const hits = (b, why) => b.events.filter(e => e.type === 'hurt' && e.why === why);
{
  // a wall: hit riding into it, missed by jumping across before it
  let b = seg(0, 0); const w = find(b, 'wall', o => X.blastLy(b.tracks[0], o.s).kind === 'near'); b.p.s = w.s - 400; b.p.lane = w.lane; b.p.v = BLAST.v;
  ride(b, w.s + 20, none); const hit = hits(b, 'wall');
  ok(hit.length === 1 && Math.round(hit[0].d) === BLAST.env, `riding into a wall: a crash costing ${hit[0] && Math.round(hit[0].d)}`);
  b = seg(0, 0); b.p.s = w.s - 400; b.p.lane = w.lane; b.p.v = BLAST.v; const walls = b.tracks[0].obs.filter(o => o.kind === 'wall' && o.s === w.s).map(o => o.lane);
  const to = [w.lane - 1, w.lane + 1].find(l => l >= 0 && l < X.blastN(b.tracks[0], w.s) && !walls.includes(l));
  let done = false; ride(b, w.s + 20, bb => { if (!done && w.s - bb.p.s < 140) { done = true; return { ...none, hop: to - w.lane }; } return none; });
  ok(!hits(b, 'wall').length, 'jumping across before it: no crash');
  // a block: hit unless jumped
  b = seg(0, 0); const bl = find(b, 'block'); b.p.s = bl.s - 400; b.p.lane = bl.lane; b.p.v = BLAST.v; ride(b, bl.s + 20, none);
  const b2 = seg(0, 0); b2.p.s = bl.s - 400; b2.p.lane = bl.lane; b2.p.v = BLAST.v; ride(b2, bl.s + 20, bb => ({ ...none, jump: bl.s - bb.p.s < 60 && bl.s - bb.p.s > 40 }));
  ok(hits(b, 'block').length === 1 && !hits(b2, 'block').length, 'a block: a crash unless you jump it');
  // a bar: hit unless you lean away (a jump doesn't help)
  let bar = null, bz = 0; for (let zi = 0; zi < 7 && !bar; zi++) { bar = find(seg(zi, 0), 'beam'); bz = zi; }
  const lean = (l, j) => { const bb = seg(bz, 0); bb.p.s = bar.s - 400; bb.p.lane = 0; bb.p.v = BLAST.v; ride(bb, bar.s + 20, b3 => ({ ...none, lean: l, jump: j && bar.s - b3.p.s < 60 })); return hits(bb, 'beam').length; };
  ok(lean(0) === 1 && lean(-bar.side) === 0 && lean(bar.side) === 1 && lean(0, true) === 1, 'a bar: a crash unless you lean away from it (leaning into it or jumping doesn\'t help)');
  // a falling thing: hits at full speed, missed by braking when it starts to fall
  let dr = null, dz = 0; for (let zi = 0; zi < 7 && !dr; zi++) { dr = find(seg(zi, 1), 'drop'); dz = zi; }
  const drop = brake => { const bb = seg(dz, 1); bb.p.s = dr.s - 700; bb.p.lane = 0; bb.p.v = BLAST.v; ride(bb, dr.s + 60, b3 => ({ ...none, brake: brake && b3.drops.has(dr.id) })); return hits(bb, 'drop').length; };
  ok(drop(false) === 1 && drop(true) === 0, 'a falling rock: hits you at full speed, misses if you brake as it starts to fall');
  // a far split: the gate's branch crashes, leaning the other way is clear
  let gt = null, gz = 0; for (let zi = 0; zi < 7 && !gt; zi++) { gt = find(seg(zi, 0), 'gate'); gz = zi; }
  const split = l => { const bb = seg(gz, 0), sp = bb.tracks[0].trans.find(t => t.split && t.s0 < gt.s && t.s1 > gt.s - 1500); bb.p.s = sp.s0 - 300; bb.p.lane = 0; bb.p.v = BLAST.v; ride(bb, gt.s + 20, { ...none, lean: l }); return hits(bb, 'gate').length; };
  ok(split(gt.lane === 0 ? -1 : 1) === 1 && split(gt.lane === 0 ? 1 : -1) === 0, 'a far split: lean towards the gate and you crash, lean the other way and you\'re clear');
}
// ---- health rules ----
{
  const b = seg(0, 0); quiet(b);
  X.blastHurt(b, 0, 'wall', true); const d1 = 100 - b.c.hp; b.p.inv = 0;
  b.c.aug.bumper = { lvl: 6, val: 99 }; S.G.blastPick; const b2 = seg(0, 0, { ch: b.c }); b2.c.hp = 100; X.blastHurt(b2, 0, 'wall', true);
  ok(d1 === BLAST.env && 100 - b2.c.hp === BLAST.envMin, `a crash costs ${d1}; with Bumpers maxed it costs ${100 - b2.c.hp} (never under ${BLAST.envMin})`);
  const b3 = seg(0, 0); b3.c.shield = 10; X.blastHurt(b3, 6, 'walker'); const sh1 = b3.c.shield, hp1 = b3.c.hp; b3.p.inv = 0; X.blastHurt(b3, 0, 'block', true);
  ok(sh1 < 10 && hp1 === 100 && b3.c.hp === 100 - BLAST.env && b3.c.shield === sh1, 'the shield takes monster damage first, but not crashes');
  const b4 = seg(0, 0, { ch: { ...G.advNewChar(), aug: { shield: { lvl: 3, val: 50 } } } }); quiet(b4);
  for (let i = 0; i < 5; i++) { const f = X.blastSpawn(b4, 'walker', { at: { x: 0, y: 0, z: 0 } }); X.blastKill(b4, f); }
  ok(b4.c.shield === BLAST.shieldMax, `kills add shield, up to ${BLAST.shieldMax}`);
  const b5 = seg(0, 0, { ch: { ...G.advNewChar(), hp: 10, aug: { regen: { lvl: 6, val: 9 } } } }); quiet(b5); step(b5, none, 5);
  ok(Math.abs(b5.c.hp - 10 - 5 * BLAST.regenMax) < 0.5, `Self repair mends at most ${BLAST.regenMax} a second (+${(b5.c.hp - 10).toFixed(1)} in 5 s)`);
  ok(!X.BLAST_UP.leech, 'no vampire augment');
}
// ---- augments: slots, levels, Mastery ----
{
  const b = seg(0, 0), ids = Object.keys(X.BLAST_UP);
  for (const id of ids.slice(0, 10)) b.c.aug[id] = { lvl: 1, val: X.BLAST_UP[id].vals[0] };
  let onlyHave = true; for (let i = 0; i < 40; i++) for (const c of X.blastCards(b)) if (!c.id.startsWith('sp:') && !b.c.aug[c.id]) onlyHave = false;
  ok(onlyHave, `with ${BLAST.slots} augments, the cards only offer those`);
  for (const id of ids.slice(0, 10)) b.c.aug[id].lvl = 3;
  ok(X.blastCards(b).length === 0, 'with all of them at level 3, no cards (coins instead)');
  const c = { ...G.advNewChar(), coins: 1e5 }; let buys = 0; while (G.advBuy(c, 'cap')) buys++;
  ok(buys === 3 && G.blastCap(c) === BLAST.cap.max, `Mastery: bought ${buys} times, augments up to level ${G.blastCap(c)}`);
  b.c.items.cap = 3; ok(X.blastCards(b).length > 0, 'with Mastery the cards come back (levels 4-6)');
  const pr = []; for (let i = 0; i < 3; i++) { pr.push(X.advPrice(c, 'dmg')); G.advBuy(c, 'dmg'); }
  ok(pr.join() === '100,200,300', `an item's upgrades cost ${pr.join(', ')}`);
}
// ---- double jump, Stomp wave, Brake blast ----
{
  const air = aug => { const b = seg(0, 0, { ch: { ...G.advNewChar(), aug } }); quiet(b); b.tracks[0].obs.length = 0; b.p.s = 2000; let t = 0, n = 0;
    for (let k = 0; k < 240; k++) { G.blastStep(b, { ...none, jump: k === 0 || k === 50 }, STEP); if (X.blastHeight(b.p) > 0.5) t += STEP; } return t; };
  const a1 = air({}), a2 = air({ dbljump: { lvl: 1, val: 1 } });
  ok(a2 > a1 + 0.3, `double jump: ${a1.toFixed(2)} s in the air → ${a2.toFixed(2)} s`);
  const shock = (aug, inp) => { const b = seg(0, 0, { ch: { ...G.advNewChar(), aug } }); quiet(b); b.tracks[0].obs.length = 0; b.p.s = 2000; b.p.gunT = 1e9;
    const me = X.blastPt(b.tracks[0], 2000, 0); const f = X.blastSpawn(b, 'walker', { at: { x: me.x + 30, y: me.y, z: 0 } }); f.hp = f.max = 0.5;
    for (let k = 0; k < 120; k++) { b.p.gunT = 1e9; G.blastStep(b, k === 0 ? inp : none, STEP); } return !b.foes.includes(f); };
  ok(!shock({}, { ...none, jump: true }) && shock({ jumpshock: { lvl: 1, val: 2 } }, { ...none, jump: true }), 'Stomp wave: landing a jump hits monsters near you');
  ok(!shock({}, { ...none, brake: true }) && shock({ brakeshock: { lvl: 1, val: 3 } }, { ...none, brake: true }), 'Brake blast: braking hits monsters near you');
}
// ---- the special stage ends the segment ----
{
  const b = seg(0, 0); quiet(b); b.p.s = b.tracks[0].L - 1; G.blastStep(b, none, STEP);
  for (let k = 0; k < 600 && b.p.fly; k++) G.blastStep(b, none, STEP);
  for (const f of b.foes.slice()) X.blastKill(b, f);
  step(b, none, 30);
  ok(b.won && !b.dead, 'an elite arena: kill them all, ride into the updraft, segment cleared');
  const c = seg(0, 5); quiet(c); c.p.s = c.tracks[0].L - 1; G.blastStep(c, none, STEP); for (let k = 0; k < 600 && c.p.fly; k++) G.blastStep(c, none, STEP);
  X.blastKill(c, c.boss); ok(c.won, 'the boss: killing it clears the segment');
}
// ---- the special stages: each kind once or twice an area; hunt, Glide'n'dive arena, maze ----
{
  let ok1 = true; for (let sd = 1; sd < 60; sd++) for (let zi = 0; zi < 7; zi++) { const pl = G.advPlan(sd, zi).slice(0, 5); for (const k of BLAST.specials) { const n = pl.filter(x => x === k).length; if (n < 1 || n > 2) ok1 = false; } }
  ok(ok1, 'every area has each special stage (elite arena, hunt, Glide\'n\'dive arena, maze) once or twice');
  const into = (kind, zi = 0) => { const ch = G.advNewChar(); ch.level = 10; ch.hp = G.advMaxHp(ch); const b = G.newBlast(900 + zi, zi, ch, { seg: 1, kind }); quiet(b); b.p.s = b.tracks[0].L - 1; G.blastStep(b, none, STEP); for (let k = 0; k < 900 && b.p.fly; k++) G.blastStep(b, none, STEP); return b; };
  // hunt: the dog's off (no shots without aiming), a minute to survive, then the way out
  let b = into('hunt'); let shots = 0; for (let k = 0; k < 120 * 3; k++) { G.blastStep(b, none, STEP); shots += b.shots.length; }
  const b2 = into('hunt'); let aimed = 0; for (let k = 0; k < 120 * 3; k++) { G.blastStep(b2, { ...none, aim: { x: 1, y: 0, z: 0 } }, STEP); aimed += b2.shots.filter(x => x.straight).length; }
  ok(shots === 0 && aimed > 0, 'hunt: the dog is knocked off, the gun fires only along your aim');
  b = into('hunt'); b.c.hp = 1e6; for (let k = 0; k < 120 * 70 && !b.won; k++) G.blastStep(b, bb => ({ ...G.blastBot(bb, 1) }), STEP);
  ok(b.exitOpen && b.won, `hunt: survive ${BLAST.hunt.time} s and ride into the updraft (cleared after ${b.time.toFixed(0)} s)`);
  // Glide'n'dive arena: no gun; a car on your track is a crash; a fast dive smashes it; too slow is a failed dive
  b = into('glide'); let gs = 0; for (let k = 0; k < 120 * 2; k++) { G.blastStep(b, none, STEP); gs += b.shots.length; }
  ok(gs === 0 && b.cars.length === BLAST.cars.n(0), `Glide'n'dive arena: ${b.cars.length} monster cars, the gun is off`);
  b = into('glide'); const k0 = b.cars[0]; k0.s = b.p.s + 30; k0.lane = b.p.lane; k0.big = true; b.events.length = 0; for (let k = 0; k < 60; k++) G.blastStep(b, none, STEP);
  ok(b.events.some(e => e.type === 'hurt' && e.why === 'car' && Math.round(e.d) === BLAST.env), 'running into a monster car costs 50');
  const dive = vz => { const bb = into('glide'); const k = bb.cars[0], q = X.blastCarPos(bb, k); bb.p.glide = { x: q.x, y: q.y, z: q.z + X.blastCarTop(k) + 3, h: 0, vz, diveOk: true }; bb.events.length = 0; G.blastStep(bb, { ...none, dive: true }, STEP); return bb; };
  const fast = dive(-200), slow = dive(-40);
  ok(fast.cars.length === BLAST.cars.n(0) - 1 && !slow.events.some(e => e.type === 'carsmash') && slow.events.some(e => e.why === 'dive' && Math.round(e.d) === BLAST.env), 'a fast dive smashes a car; a slow one is a failed dive (50) and bounces');
  b = into('glide'); const lv = b.level, xp0 = b.c.xp; b.cars.length = 0; G.blastStep(b, none, STEP);
  ok(b.exitOpen && (b.level > lv || b.c.xp > xp0), 'smashing them all opens the way out and gives a fixed experience');
  b = into('glide'); for (let k = 0; k < 120 * 240 && !b.won && !b.dead; k++) { if (b.choice) G.blastPick(b, 0); G.blastStep(b, G.blastBot(b, 1), STEP); }
  ok(b.won, `the test bot clears a Glide'n'dive arena (${b.time.toFixed(0)} s)`);
  // maze: the ride hands over to the maze mode; its monsters give no experience and get worse with time
  const m = G.newBlast(901, 0, G.advNewChar(), { seg: 1, kind: 'maze' }); quiet(m); m.p.s = m.tracks[0].L - 1; G.blastStep(m, none, STEP);
  ok(m.mazeDue && !m.won && m.events.some(e => e.type === 'maze'), 'the maze: the ride ends by handing over to the maze mode');
  ok(BLAST.maze.loops(0) === 8 && BLAST.maze.loops(6) === 20, `maze size: ${BLAST.maze.loops(0)} loops in the plains, ${BLAST.maze.loops(6)} in space`);
  const c = G.advNewChar(); c.hp = 1e6; const sw = G.newSwarm(5, 3, false), lvl = c.level, xpm = c.xp; const hits = []; let t = 0;
  for (; t < 120; t += STEP) { G.swarmStep(sw, { x: 0, y: 0, z: 30 }, c, STEP); for (const e of sw.events.splice(0)) if (e.type === 'hurt') hits.push([t, e.d]); }
  const early = hits.filter(h => h[0] < 30), late = hits.filter(h => h[0] > 90), avg = a => a.reduce((x, h) => x + h[1], 0) / Math.max(1, a.length);
  ok(c.level === lvl && c.xp === xpm && late.length > early.length && avg(late) > avg(early) * 1.5, `maze monsters: no experience; more of them and harder later (${early.length} hits of ${avg(early).toFixed(1)} in the first 30 s, ${late.length} of ${avg(late).toFixed(1)} after 90 s)`);
}
// ---- coins: about 300 an area if you take them all ----
{
  let tot = 0;
  for (let k = 0; k < 6; k++) { const b = seg(2, k); tot += b.tracks[0].coins.length; }
  ok(tot >= 200 && tot <= 330, `coins on the rides of an area: ${tot} (plus a few from elites, brutes and the boss)`);
  const b = seg(0, 0); quiet(b); b.c.hp = 20; b.won = true; ok(G.advChar(b).hp === G.advMaxHp(G.advChar(b)), 'a cleared segment ends with full health');
}
// ---- balance: whole runs ----
{
  const n = [1037, 1148, 1222].map(sd => S.campaign(sd, { skill: 0.85, maxTries: 30 })).filter(r => r.done).length;
  ok(n >= 2, `Normal: a bot with 85% of reactions in time finishes ${n} of 3 runs (up to 30 tries per checkpoint)`);
  const idle = seg(0, 0); step(idle, none, 200);
  ok(idle.dead && idle.stage === 0, `doing nothing: out on the first ride (${idle.time.toFixed(0)} s)`);
}
// ---- determinism ----
{
  const go = () => { const b = S.playSeg(4242, 2, 1, G.advNewChar(), false, 0.9, 7); return JSON.stringify([b.time.toFixed(3), b.kills, b.c.hp.toFixed(3), b.c.coins.toFixed(3), b.level, b.dead, b.won]); };
  const a = go(), b = go(); ok(a === b, `determinism: same seed and inputs, same segment ${a}`);
}
console.log(fails ? `${fails} Adventure check(s) failed` : 'all Adventure checks passed');
