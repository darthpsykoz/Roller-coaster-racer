#!/usr/bin/env node
// Roller Madness checks: the circuit (closed, never runs into itself, never underground, big hills,
// loops, updrafts), the ride (hands-off, brake → turn round, too slow at a loop top = fall off), the
// glider (sink slowly, dive, turn, updrafts lift you, glide from a hilltop down onto track), monster
// cars (all one way, slower than you, hop the small ones, trucks can't be hopped, smash them by diving
// on them, DIVE NOW), falling to the ground loses, and the same inputs replay identically.
// Usage: node tools/test-madness.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newMadness, madStep, madAt, madWrap, madDiff, madPlayerPos, madDraft, MAD };')();
const { MAD } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const quiet = m => { m.spawnT = 1e9; m.foes = []; return m; };
const ride = (m, secs, inp = {}, until) => { for (let k = 0; k < secs * 120 && !m.p.dead; k++) { G.madStep(m, { lean: 0, jump: false, brake: false, dive: false, ...(typeof inp === 'function' ? inp(m) : inp) }, STEP); m.events.length = 0; if (until && until(m)) return true; } return false; };
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const heading = v => Math.atan2(v.y, v.x);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// a glider pilot: turns to fly along the nearest upright track below it (aiming 150 ahead along it, the
// way it's flying) so it sinks onto it; optionally dives when well above it
const pilot = (mm, diveAbove = 0) => {
  if (mm.p.on) return { lean: 0, dive: false };
  const p = mm.p, P = mm.T.edge.pts;
  let q = null, bd = 1e9;
  for (let i = 0; i < P.length; i += 2) {
    const c = P[i]; if (c.z > p.pos.z - 2 || c.uz < 0.85) continue;
    const d = (c.x - p.pos.x) ** 2 + (c.y - p.pos.y) ** 2; if (d < bd) { bd = d; q = c; }
  }
  if (!q) return { lean: 0, dive: false };
  const sg = Math.sign(p.vel.x * q.tx2 + p.vel.y * q.ty2) || 1;
  const tx = q.x + q.tx2 * sg * 150, ty = q.y + q.ty2 * sg * 150;
  const err = angDiff(Math.atan2(ty - p.pos.y, tx - p.pos.x), heading(p.vel));
  return { lean: clampN(err * 5, -1, 1), dive: diveAbove > 0 && p.pos.z - q.z > diveAbove && bd < 50 * 50 };
};

// the circuit
{ const m = G.newMadness(1), T = m.T, P = T.edge.pts;
  const a = P[0], b = P[P.length - 1];
  ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.5, `the circuit closes (${T.L.toFixed(0)} units round)`);
  let minD = 1e9;
  for (let i = 0; i < P.length; i += 3) for (let j = i + 1; j < P.length; j += 3) {
    const ds = Math.min(T.edge.cum[j] - T.edge.cum[i], T.L - (T.edge.cum[j] - T.edge.cum[i])); if (ds < 400) continue;
    minD = Math.min(minD, Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y, P[i].z - P[j].z)); }
  ok(minD > 28, `the track never runs into itself (closest pass ${minD.toFixed(0)}; a loop's way in and way out run side by side)`);
  const z0 = Math.min(...P.map(q => q.z)), z1 = Math.max(...P.filter(q => q.uz > 0.5).map(q => q.z));
  ok(z0 >= 30, `the track is never underground (lowest ${z0.toFixed(0)})`);
  ok(z1 - z0 > 350, `big hills to glide from (the track's upright parts span ${z0.toFixed(0)}–${z1.toFixed(0)})`);
  ok(T.drafts.length >= 3, `updrafts: ${T.drafts.length}`); }

// the vertical loops: their tops (most upside down)
const m0 = G.newMadness(1), T0 = m0.T, P0 = T0.edge.pts, C0 = T0.edge.cum, L0 = T0.L, tops = [];
{ let run = null;
  for (let i = 0; i < P0.length; i++) {
    if (P0[i].uz < -0.7) { if (run === null || P0[i].uz < P0[run].uz) run = i; }
    else if (run !== null) { tops.push(C0[run]); run = null; }
  } }
ok(tops.length === MAD.levels[m0.level - 1].loops && tops.length >= 2, `vertical loops: ${tops.length} (tops at ${tops.map(s => s.toFixed(0)).join(', ')})`);

// places on the circuit, away from loops: the flattest, and hilltops
const loopDist = s => Math.min(...tops.map(t => Math.abs(G.madDiff(T0, s, t))));
const spots = [];
for (let s = 0; s < L0; s += 30) {
  if (loopDist(s) < 700) continue;
  let fz = 0; for (let d = -700; d <= 700; d += 20) fz = Math.max(fz, Math.abs(G.madAt(T0, s + d).fz));   // flat both ways
  spots.push({ s, fz, z: G.madAt(T0, s).z });
}
const flat = spots.slice().sort((a, b) => a.fz - b.fz)[0].s;
const hills = spots.slice().sort((a, b) => b.z - a.z).filter((p, i, a) => a.slice(0, i).every(q => Math.abs(G.madDiff(T0, q.s, p.s)) > 1200)).slice(0, T0.crests.length);   // the cliff tops

{ const m = quiet(G.newMadness(1)); const alive = !ride(m, 300, {}, mm => !!mm.p.dead);
  ok(alive && !m.p.dead, 'hands-off, the motor carries you round for 5 minutes (loops and hills included)'); }

{ const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = 200;
  ride(m, 7, { brake: true });
  ok(m.p.on && m.p.dir === -1 && m.p.v * m.p.dir > 150, `holding Brake stops you, turns you round and the motor drives you off the other way (speed ${(m.p.v * m.p.dir).toFixed(0)} that way)`); }

{ const m = quiet(G.newMadness(1)); m.p.s = tops[0] - 500; m.p.lastS = m.p.s; m.p.v = 120;
  const before = ride(m, 8, {}, mm => !mm.p.on);
  ok(before && !m.p.on, 'too slow at the top of a loop: you fall off the track'); }

// the glider, in open air high above everything
const fly = (secs, inp, start = {}) => {
  const m = quiet(G.newMadness(1)); Object.assign(m.p, { on: false, airT: 1, nose: 1, diveOk: false, pos: { x: 3000, y: 3000, z: 900 }, vel: { x: 230, y: 0, z: 0 }, ...start });
  ride(m, secs, inp); return m;
};
{ const m = fly(3, {}); ok(Math.abs(m.p.vel.z + MAD.glide.sink) < 2 && Math.abs(Math.hypot(m.p.vel.x, m.p.vel.y) - MAD.glide.speed) < 5, `gliding: you sink slowly (${(-m.p.vel.z).toFixed(0)}/s) at a steady ${Math.hypot(m.p.vel.x, m.p.vel.y).toFixed(0)}`); }
{ const m = fly(1.5, mm => ({ dive: mm.time > 0.2 })); ok(m.p.vel.z < -MAD.glide.dive + 5, `hold Up (Jump) in the air: you dive fast (${(-m.p.vel.z).toFixed(0)}/s down)`); }
{ const m = fly(1.5, { dive: true }); ok(m.p.vel.z > -MAD.glide.sink - 5, 'still holding Jump from the take-off: no dive until you let go and press again'); }
{ const m = fly(4, mm => ({ dive: mm.time > 0.1 && mm.time < 0.5 }));   // a short dive (0.4 s) then let go
  ok(900 - m.p.pos.z > 450, `a short dive keeps dropping you after you let go (pulls out slowly): ${(900 - m.p.pos.z).toFixed(0)} down in 4 s (gliding: ${(MAD.glide.sink * 4).toFixed(0)})`); }
ok(Math.abs(MAD.glide.speed - MAD.foeV) <= 40, `in the air you fly at about the monster cars' speed (${MAD.glide.speed}; they all do ${MAD.foeV}), so you can line up over one`);
{ const m = fly(1, { lean: 1 }); const turned = angDiff(heading(m.p.vel), 0);
  ok(turned > 1.0 && turned < 2.4, `lean right: the glider turns right on screen (${(turned * 180 / Math.PI).toFixed(0)}° anticlockwise in map x/y, which the 3D view mirrors, in 1 s)`); }
{ const d = T0.drafts[0], m = fly(3, {}, { pos: { x: d.x, y: d.y, z: 300 }, vel: { x: 0.1, y: 0, z: 0 } });
  ok(m.p.pos.z > 300 + 120, `glide into an updraft and it lifts you (300 → ${m.p.pos.z.toFixed(0)} in 3 s)`); }
{ const m = fly(30, mm => ({ dive: mm.time > 0.2 }), { pos: { x: 2500, y: 2500, z: 300 } });
  ok(m.p.dead === 'fell', `the ground still ends the run (${m.p.dead})`); }

// jump off a hilltop and glide down onto track (any track): from each big hill
{ let landed = 0;
  for (const h of hills) {
    const m = quiet(G.newMadness(1)); m.p.s = h.s; m.p.lastS = h.s; m.p.v = 150; let jumped = false;
    ride(m, 40, mm => { const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j, ...pilot(mm) }; }, mm => jumped && mm.p.on && mm.time > 0.3);
    if (m.p.on && !m.p.dead) landed++;
  }
  ok(landed === hills.length, `jump off a hilltop, glide and land on the track (${landed} of ${hills.length} hills)`); }

// jump at a loop top and dive: you drop onto the track below, going the other way
let landBack = null;
{ const m = quiet(G.newMadness(1)); m.p.s = tops[1] - 600; m.p.lastS = m.p.s; m.p.v = 300; let jumped = false;
  for (let k = 0; k < 120 * 8 && !m.p.dead; k++) {
    const jump = !jumped && m.p.on && Math.abs(m.p.s - tops[1]) < 4;
    if (jump) jumped = true;
    G.madStep(m, { lean: pilot(m).lean, jump, brake: false, dive: jumped && !jump && m.p.airT > 0.05 }, STEP);
    for (const e of m.events.splice(0)) if (e.type === 'land' && jumped && landBack === null) landBack = { back: e.back, s: m.p.s, v: m.p.v };
  }
  ok(jumped && landBack && landBack.back, `jump at the top of a loop and dive: you land on the track below, going backwards (speed ${landBack && landBack.v.toFixed(0)})`);
  if (landBack) { ride(m, 20, {});
    ok(!m.p.dead && m.p.dir === -1 && m.p.v < -200, `...and then the motor drives you round the circuit that way (speed ${m.p.v.toFixed(0)}, ${m.p.dead || 'alive'})`); } }

// monster cars: the same drop with a car where you land smashes it (dive = falling fast enough); a slow
// glide onto one, or a truck you only hop, loses
const stompTest = (size, how) => {
  const m = quiet(G.newMadness(1));
  m.p.s = how === 'loop' ? tops[1] - 600 : flat; m.p.lastS = m.p.s; m.p.v = how === 'loop' ? 300 : 280;
  const target = how === 'loop' ? landBack.s : flat + 90;
  m.foes.push({ id: 99, size, s: target, v: 0, t: 0, dir: 1 });
  let jumped = false;
  for (let k = 0; k < 120 * 10 && !m.p.dead; k++) {
    const jump = !jumped && m.p.on && (how === 'loop' ? Math.abs(m.p.s - tops[1]) < 4 : true);
    if (jump) jumped = true;
    m.foes.forEach(f => { f.v = 0; });
    G.madStep(m, { lean: pilot(m).lean, jump, brake: false, dive: how === 'loop' && jumped && !jump && m.p.airT > 0.05 }, STEP); m.events.length = 0;
    if (m.kills) break;
  }
  const after = m.kills === 1 && m.p.on && !ride(m, 3, {}, mm => !!mm.p.dead || !mm.p.on);
  return { killed: m.kills === 1, dead: m.p.dead, after };
};
{ const a = stompTest('small', 'loop'), c = stompTest('big', 'loop'), b = stompTest('big', 'hop');
  ok(a.killed && !a.dead && a.after, 'dive from a loop top onto a small monster car: smashed, and you ride on');
  ok(c.killed && !c.dead && c.after, 'dive from a loop top onto a truck: smashed, and you ride on');
  ok(!b.killed && b.dead === 'big', 'a truck can\'t be hopped: just jumping into it loses'); }

// catching a small one up (they're slower): hop it as you reach it and it passes underneath
{ const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = MAD.cruise;
  m.foes.push({ id: 98, size: 'small', s: flat + 150, v: MAD.foeV, t: 0, dir: 1 });
  let jumped = false;
  ride(m, 6, mm => { const f = mm.foes[0], j = !jumped && mm.p.on && f && G.madDiff(mm.T, f.s, mm.p.s) < 22 + (mm.p.v - f.v) * 0.5; if (j) jumped = true;
    return { jump: j, ...pilot(mm), dive: jumped && !mm.p.on && mm.p.airT > 0.9 }; });
  ok(jumped && !m.p.dead && m.p.on, `catching up a small monster car: hop it and it passes underneath (${m.p.dead || 'on the rails'})`); }

// DIVE NOW: gliding above a monster car, the HUD says when a dive would smash it, and that dive does.
// Glide from each hill once, note spots where the track you glide along is well below you, then put a
// truck there and glide again.
{ const cands = [];
  for (const h of hills) {
    const g = quiet(G.newMadness(1)); g.p.s = h.s; g.p.lastS = h.s; g.p.v = 150; let j0 = false, next = 1.2;
    ride(g, 14, mm => { const j = !j0 && mm.p.on; if (j) j0 = true; return { jump: j, ...pilot(mm) }; }, mm => {
      if (!mm.p.on && mm.time > next) {
        next = mm.time + 0.4;
        // the track right under you (the one you're gliding along), well below
        let bi = -1, bd = 1e9; for (let i = 0; i < P0.length; i += 2) { const q = P0[i]; if (q.uz < 0.85 || q.z > mm.p.pos.z) continue; const d = (q.x - mm.p.pos.x) ** 2 + (q.y - mm.p.pos.y) ** 2; if (d < bd) { bd = d; bi = i; } }
        if (bi >= 0 && bd < 15 * 15 && P0[bi].z < mm.p.pos.z - 60 - MAD.foes.big.h) cands.push({ hs: h.s, at: C0[bi] });
      }
      return mm.p.dead || (j0 && mm.p.on && mm.time > 0.3);
    });
  }
  let shown = 0, kills = 0;
  for (const c of cands) {
    const m = quiet(G.newMadness(1)); m.p.s = c.hs; m.p.lastS = c.hs; m.p.v = 150; let j1 = false, saw = false;
    m.foes.push({ id: 97, size: 'big', s: c.at, v: 0, t: 0, dir: 1 });
    ride(m, 14, mm => { mm.foes.forEach(f => { f.v = 0; }); const j = !j1 && mm.p.on; if (j) j1 = true; if (mm.p.diveAt) saw = true;
      return { jump: j, ...(saw ? { lean: mm.p.lean } : pilot(mm)), dive: saw }; }, mm => mm.kills > 0 || (j1 && mm.p.on && mm.time > 0.3));   // dive, holding the lean you have
    if (saw) { shown++; if (m.kills === 1 && !m.p.dead) kills++; }
    if (process.env.DBG && saw) console.log('    dive', c.hs, c.at, 'kills', m.kills, 'dead', m.p.dead, 'on', m.p.on);
  }
  ok(shown >= cands.length * 0.8 && kills >= shown * 0.85, `DIVE NOW shows over a truck below you (${shown} of ${cands.length} spots) and the locked-on dive smashes it (${kills} of ${shown}; a miss just lands you on the track)`); }

{ const m = quiet(G.newMadness(1)), h = hills[0], q0 = G.madAt(T0, h.s + 900);
  // gliding off a hilltop with a truck ahead below: DIVE NOW stays up long enough to react to
  m.p.s = h.s; m.p.lastS = h.s; m.p.v = 150; m.foes.push({ id: 94, size: 'big', s: h.s + 900, v: 0, t: 0, dir: 1 });
  let jumped = false, up = 0, best = 0;
  ride(m, 6, mm => { mm.foes.forEach(f => { f.v = 0; }); const j = !jumped && mm.p.on; if (j) jumped = true; if (mm.p.diveAt) { up += STEP; best = Math.max(best, up); } else up = 0; return { jump: j, ...pilot(mm) }; }, mm => jumped && mm.p.on && mm.time > 0.3);
  ok(best > 0.8, `DIVE NOW stays up while you glide towards a monster car below (${best.toFixed(1)} s at a time)`); }
ok(MAD.foeV < MAD.cruise, 'you are faster than the monster cars');
{ const m = quiet(G.newMadness(1)), q = G.madAt(T0, flat + 400);
  m.foes.push({ id: 95, size: 'big', s: flat + 400, v: 0, t: 0, dir: 1 });
  Object.assign(m.p, { on: false, airT: 1, nose: 1, diveOk: false, pos: { x: q.x, y: q.y, z: q.z + MAD.foes.big.h + 20 }, vel: { x: 0.1, y: 0, z: -MAD.glide.sink } });
  let bonk = false; for (let k = 0; k < 120 && !m.p.dead; k++) { G.madStep(m, { lean: 0, jump: false, brake: false, dive: false }, STEP); if (m.events.some(e => e.type === 'bonk')) bonk = true; m.events.length = 0; }
  ok(bonk && m.p.dead !== 'big' && m.kills === 0, `gliding slowly down onto a truck's roof bounces you off it (${m.p.dead || 'still flying'})`); }
{ const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = 0;
  m.foes.push({ id: 96, size: 'small', s: flat + 60, v: 0, t: 0 });
  ride(m, 2, {}); ok(m.p.dead === 'small', 'running into a monster car on the track: you lose'); }
// campaign: each level a bigger circuit, 2 small + 1 big monster cars on level 1 and one more each level,
// spaced evenly, all at the same speed (so they never bump into each other); smash them all to clear it
{ let lens = [], comp = [], okAll = true;
  for (let lv = 1; lv <= MAD.zones.length; lv++) {
    const m = G.newMadness(1, { mode: 'camp', level: lv });
    lens.push(m.T.L); comp.push(m.foes.map(f => f.size[0]).join(''));
    const want = 2 + lv, ss = m.foes.map(f => f.s).sort((a, b) => a - b), gaps = ss.map((s, i) => (i + 1 < ss.length ? ss[i + 1] : ss[0] + m.T.L) - s);
    if (m.foes.length !== want || m.zone !== MAD.zones[lv - 1] || Math.max(...gaps) - Math.min(...gaps.slice(0, -1)) > m.T.L / (want + 1) + 5 || m.foes.some(f => f.v !== MAD.foeV)) okAll = false;
  }
  ok(okAll && lens.every((L, i) => !i || L > lens[i - 1]), `campaign levels ${MAD.zones.join(', ')}: circuits get longer (${lens.map(L => (L / 1000).toFixed(1) + 'k').join(' ')}), monster cars ${comp.join(' ')}, evenly spaced, all at one speed`); }
{ const m = G.newMadness(1, { mode: 'camp', level: 1 });
  const gaps0 = m.foes.map(f => f.s);
  m.p.on = false; m.p.pos = { x: 0, y: 0, z: 5000 }; m.p.vel = { x: 0.1, y: 0, z: 0 };   // out of the way, gliding high up
  for (let k = 0; k < 120 * 60; k++) { G.madStep(m, { lean: 0, jump: false, brake: false }, STEP); m.events.length = 0; m.p.pos.z = 5000; }
  const d = m.foes.map((f, i) => G.madDiff(m.T, f.s, gaps0[i]));
  ok(d.every(x => Math.abs(x - d[0]) < 1e-6), 'after a minute they are still exactly as far apart (same speed: no bumping)'); }
{ const m = G.newMadness(1, { mode: 'camp', level: 2 }), n = m.foes.length; let won = false;
  // smash them one by one: put a diving car on top of each in turn
  for (let i = 0; i < n && !m.p.dead; i++) {
    const f = m.foes.find(o => !o.dead), q = G.madAt(m.T, f.s);
    Object.assign(m.p, { on: false, airT: 1, pos: { x: q.x, y: q.y, z: q.z + MAD.foes[f.size].h + 3 }, vel: { x: 0.1, y: 0, z: -200 }, diveOk: true });
    G.madStep(m, { lean: 0, jump: false, brake: false, dive: true }, STEP);
    if (m.events.some(e => e.type === 'won')) won = true; m.events.length = 0;
  }
  ok(m.kills === n && m.won && won && !m.p.dead, `smash all ${n} monster cars of a level and it's cleared (${m.kills} smashed)`); }
// free ride: a smashed one comes back; every 5 kills there's one more; every 3rd new one is a truck
{ const m = G.newMadness(1, { mode: 'free', zone: 'volcano' });
  const counts = [], sizes = m.foes.map(f => f.size[0]);
  for (let tries = 0; m.kills < 11 && tries < 40; tries++) {
    const f = m.foes.find(o => G.madAt(m.T, o.s).uz > 0.9);
    if (!f) { for (let k = 0; k < 60; k++) { G.madStep(m, { lean: 0, jump: false, brake: false }, STEP); m.p.pos.z = 5000; m.events.length = 0; } continue; }
    const q = G.madAt(m.T, f.s), k0 = m.kills;
    Object.assign(m.p, { on: false, airT: 1, pos: { x: q.x, y: q.y, z: q.z + MAD.foes[f.size].h + 3 }, vel: { x: 0.1, y: 0, z: -200 }, diveOk: true });
    G.madStep(m, { lean: 0, jump: false, brake: false, dive: true }, STEP);
    Object.assign(m.p, { on: false, airT: 1, pos: { x: 0, y: 0, z: 5000 }, vel: { x: 0.1, y: 0, z: 0 } });
    for (let k = 0; k < 120 * (MAD.respawn + 1); k++) { G.madStep(m, { lean: 0, jump: false, brake: false }, STEP); m.p.pos.z = 5000; for (const e of m.events) if (e.type === 'spawn') sizes.push(e.size[0]); m.events.length = 0; }
    if (m.kills > k0) counts.push(m.foes.length);
  }
  ok(m.zone === 'volcano' && m.kills === 11 && counts.join(',') === '3,3,3,3,4,4,4,4,4,5,5' && sizes.join('').startsWith('ssbssbssbssbss'), `free ride: smashed ones come back, one more every 5 kills (${counts.join(',')}), every 3rd new one a truck (${sizes.join('')})`); }

// the same inputs replay the same run
const play = seed => { const m = G.newMadness(seed); let k = 0;
  ride(m, 90, mm => ({ jump: (k++ % 600) === 0, lean: Math.sin(k / 50), dive: k % 600 > 300 }));
  return JSON.stringify({ dead: m.p.dead, t: m.time.toFixed(2), score: m.score, foes: m.foes.length, s: m.p.s.toFixed(3) }); };
{ const a = play(3), b = play(3); ok(a === b, 'determinism: same seed and inputs, same run ' + a); }
console.log(fails ? `${fails} FAILED` : 'all Roller Madness checks passed');
