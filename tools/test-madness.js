#!/usr/bin/env node
// Roller Madness checks: the circuit (closed, never runs into itself, never underground), a
// hands-off ride keeps going, braking turns into reversing, too slow at a loop top = you fall
// off, a jump at a loop top lands you on the track below going the other way, small monster
// cars can be jumped over but only smashed from a height, big ones can't be jumped over and are
// smashed from a height, falling to the ground loses, and the same inputs replay identically.
// Usage: node tools/test-madness.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newMadness, madStep, madAt, madWrap, madDiff, madPlayerPos, madJumpTarget, MAD };')();
const { MAD } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const quiet = m => { m.spawnT = 1e9; return m; };
const ride = (m, secs, inp = {}, until) => { for (let k = 0; k < secs * 120 && !m.p.dead; k++) { G.madStep(m, { lean: 0, jump: false, brake: false, ...(typeof inp === 'function' ? inp(m) : inp) }, STEP); m.events.length = 0; if (until && until(m)) return true; } return false; };

// in the air, lean towards the track (near s0 along the circuit, if given) you'll be over in 0.4 s: a player
// leaning into a bend to land on it
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const follow = (mm, s0) => {
  if (mm.p.on) return 0;
  const P = mm.T.edge.pts, C = mm.T.edge.cum, me = mm.p.pos, v = mm.p.vel, ax = me.x + v.x * 0.4, ay = me.y + v.y * 0.4;
  let best = null, bd = 1e9;
  for (let i = 0; i < P.length; i += 2) {
    const q = P[i];
    if (q.z > me.z + 5 || (s0 !== undefined && Math.abs(G.madDiff(mm.T, C[i], s0)) > 900)) continue;
    const d = (q.x - ax) ** 2 + (q.y - ay) ** 2; if (d < bd) { bd = d; best = q; }
  }
  if (!best) return 0;
  const hs = Math.hypot(v.x, v.y) || 1, off = (best.x - ax) * (v.y / hs) + (best.y - ay) * (-v.x / hs);
  return clampN(off / 12, -1, 1);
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
  ok(Math.min(...P.map(q => q.z)) >= 30, 'the track is never underground'); }

// the vertical loops: their tops (most upside down) and the track right under them
const m0 = G.newMadness(1), T0 = m0.T, tops = [];
{ const P = T0.edge.pts;
  let run = null;                                   // each stretch that's upside down: its most upside-down point
  for (let i = 0; i < P.length; i++) {
    if (P[i].uz < -0.7) { if (!run || P[i].uz < P[run].uz) run = run === null ? i : (P[i].uz < P[run].uz ? i : run); }
    else if (run !== null) { tops.push(T0.edge.cum[run]); run = null; }
  } }
ok(tops.length === 3, `three vertical loops (tops at ${tops.map(s => s.toFixed(0)).join(', ')})`);

// places on the circuit: away from loops, as flat as it gets; the most curved; the outermost
const L0 = T0.L, P0 = T0.edge.pts, C0 = T0.edge.cum;
const loopDist = s => Math.min(...tops.map(t => Math.abs(G.madDiff(T0, s, t))));
const spots = [];
for (let s = 0; s < L0; s += 30) {
  if (loopDist(s) < 700) continue;
  let fz = 0; for (let d = -100; d <= 300; d += 20) fz = Math.max(fz, Math.abs(G.madAt(T0, s + d).fz));
  spots.push({ s, fz, kh: Math.abs(P0[Math.round(s / 3)]?.kh || 0), r: Math.hypot(G.madAt(T0, s).x, G.madAt(T0, s).y) });
}
const flat = spots.slice().sort((a, b) => a.fz - b.fz)[0].s;
const bends = spots.filter(p => p.fz < 0.2).sort((a, b) => b.kh - a.kh), bend = bends[Math.floor(bends.length * 0.25)].s;   // a bend sharper than 3 in 4
const outer = spots.filter(p => p.fz < 0.2).sort((a, b) => b.r - a.r)[0].s;

{ const m = quiet(G.newMadness(1)); const alive = !ride(m, 300, {}, mm => !!mm.p.dead);
  ok(alive && !m.p.dead, 'hands-off, the motor carries you round for 5 minutes (loops included)'); }

{ const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = 200;
  ride(m, 7, { brake: true });
  ok(m.p.on && m.p.dir === -1 && m.p.v * m.p.dir > 150, `holding Brake stops you, turns you round and the motor drives you off the other way (speed ${(m.p.v * m.p.dir).toFixed(0)} that way)`); }

// too slow into a loop: you come off at the top
{ const m = quiet(G.newMadness(1)); m.p.s = tops[0] - 500; m.p.lastS = m.p.s; m.p.v = 150;
  const before = ride(m, 6, {}, mm => !mm.p.on);
  ok(before && !m.p.on, 'too slow at the top of a loop: you fall off the track'); }

// jump at a loop top: you drop onto the track below, going the other way
let landBack = null;
{ const m = quiet(G.newMadness(1)); m.p.s = tops[1] - 600; m.p.lastS = m.p.s; m.p.v = 290; let jumped = false;
  for (let k = 0; k < 120 * 8 && !m.p.dead; k++) {
    const jump = !jumped && m.p.on && Math.abs(m.p.s - tops[1]) < 4;
    if (jump) jumped = true;
    G.madStep(m, { lean: 0, jump, brake: false }, STEP);
    for (const e of m.events.splice(0)) if (e.type === 'land' && jumped && landBack === null) landBack = { back: e.back, s: m.p.s, v: m.p.v };
  }
  ok(jumped && landBack && landBack.back, `jump at the top of a loop: you land on the track below, going backwards (speed ${landBack && landBack.v.toFixed(0)})`);
  ride(m, 20, {});
  ok(!m.p.dead && m.p.dir === -1 && m.p.v < -200, `...and then the motor drives you round the circuit that way (speed ${m.p.v.toFixed(0)}, ${m.p.dead || 'alive'})`); }

// a monster car where you'd land: small and big, from the loop top (high) vs a normal jump (low)
let flatLand = null;
{ const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = 150;
  ride(m, 4, mm => ({ jump: mm.time < 0.01, lean: follow(mm, flat) }), mm => { const l = mm.time > 0.1 && mm.p.on; if (l) flatLand = mm.p.s; return l; }); }
const stompTest = (size, fromLoop) => {
  const m = quiet(G.newMadness(1));
  let target;
  if (fromLoop) { m.p.s = tops[1] - 600; m.p.v = 290; target = landBack.s; }
  else { m.p.s = flat; m.p.v = 150; target = flatLand; }                 // a normal jump
  m.p.lastS = m.p.s;
  m.foes.push({ id: 99, size, s: target, v: 0, t: 0 });
  let jumped = false;
  for (let k = 0; k < 120 * 8 && !m.p.dead; k++) {
    const jump = !jumped && m.p.on && (fromLoop ? Math.abs(m.p.s - tops[1]) < 4 : true);
    if (jump) jumped = true;
    m.foes.forEach(f => { f.v = 0; });
    G.madStep(m, { lean: fromLoop ? 0 : follow(m, flat), jump, brake: false }, STEP); m.events.length = 0;
    if (m.kills) break;
  }
  const after = m.kills === 1 && m.p.on && !ride(m, 3, {}, mm => !!mm.p.dead || !mm.p.on);   // back on the rails and riding on
  return { killed: m.kills === 1, dead: m.p.dead, after };
};
{ const a = stompTest('small', true), b = stompTest('small', false), c = stompTest('big', true), d = stompTest('big', false);
  ok(a.killed && !a.dead && a.after, 'a small monster car is smashed by dropping on it from a loop top, and you ride on');
  ok(!b.killed && b.dead === 'small', 'landing on a small one after a normal jump: you lose (not high enough)');
  ok(c.killed && !c.dead && c.after, 'a big monster car is smashed by dropping on it from a loop top, and you ride on');
  ok(!d.killed && d.dead === 'big', 'a big one can\'t be jumped onto from a normal jump'); }

// catching a monster car up (they're slower): jump the small one as you reach it = clear; a truck = hit
const overTest = size => {
  const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = 300;
  m.foes.push({ id: 98, size, s: flat + 300, v: MAD.foes[size].v, t: 0, dir: 1 });
  let jumped = false;
  ride(m, 6, mm => { const f = mm.foes[0], j = !jumped && mm.p.on && f && G.madDiff(mm.T, f.s, mm.p.s) < 22 + (mm.p.v - f.v) * 0.5; if (j) jumped = true; return { jump: j, lean: follow(mm, flat + 300) }; });
  return m.p.dead || (jumped ? null : 'no jump');
};
ok(!overTest('small'), 'catching up a small monster car: jump it and it passes underneath');
ok(overTest('big') === 'big', 'a big monster car can\'t be jumped over');
// a chaser catching you from behind while you're slow: it runs into you; jump as it reaches you and it passes under
const behindTest = hop => {
  const m = quiet(G.newMadness(1)); m.p.s = flat + 200; m.p.lastS = m.p.s; m.p.v = 60;
  m.foes.push({ id: 96, size: 'small', s: m.p.s - 160, v: 230, t: 0, dir: 1 });
  let jumped = false;
  ride(m, 3, mm => { const f = mm.foes[0], j = hop && !jumped && f && G.madDiff(mm.T, mm.p.s, f.s) < 150; if (j) jumped = true; return { jump: j, brake: mm.p.on && mm.p.v > 60, lean: follow(mm, flat + 200) }; });
  return { dead: m.p.dead, ahead: m.foes[0] && G.madDiff(m.T, m.foes[0].s, m.p.s) > 0 };
};
{ const a = behindTest(false), b = behindTest(true);
  ok(a.dead === 'small', 'you\'re faster, but slow down and a monster car chasing you catches you');
  ok(!b.dead && b.ahead, 'jump as it reaches you and it passes underneath'); }
ok(MAD.foes.small.v < MAD.cruise && MAD.foes.big.v < MAD.cruise, 'you are faster than the monster cars');
{ const m = quiet(G.newMadness(1)); m.p.s = flat; m.p.lastS = flat; m.p.v = 0;
  m.foes.push({ id: 97, size: 'small', s: flat + 60, v: 0, t: 0 });
  ride(m, 2, {}); ok(m.p.dead === 'small', 'running into a monster car on the track: you lose'); }

// flights are straight: a hop on a bend without leaning flies off the bend; leaning into it lands you on it
{ const hop = lean => { const m = quiet(G.newMadness(1)); m.p.s = bend; m.p.lastS = bend; m.p.v = 290; let jumped = false;
    ride(m, 5, mm => { const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j, lean: lean ? follow(mm, bend) : 0 }; }, mm => jumped && mm.p.on && mm.time > 0.2);
    return { landed: m.p.on && !m.p.dead, same: Math.abs(G.madDiff(m.T, m.p.s, bend)) < 900, dead: m.p.dead }; };
  const a = hop(false), b = hop(true);
  ok(!(a.landed && a.same), `in the air you keep the speed you took off with: a hop on a bend, not leaning, misses it (${a.dead || 'landed elsewhere'})`);
  ok(b.landed, `lean into the bend and you land on the track (${b.dead || 'landed'})`); }
// lean towards another strand: you can land on it
{ let tried = 0, across = 0;
  for (const sp of spots.filter((p, i) => i % 7 === 0)) {
    tried++;
    for (const lean of [-1, -0.5, 0.5, 1]) {
      const m = quiet(G.newMadness(1)); m.p.s = sp.s; m.p.lastS = sp.s; m.p.v = 280; let jumped = false;
      ride(m, 5, mm => { const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j, lean: mm.p.on ? 0 : lean }; }, mm => jumped && mm.p.on && mm.time > 0.2);
      if (m.p.on && !m.p.dead && Math.abs(G.madDiff(m.T, m.p.s, sp.s)) > 600) { across++; break; }
    }
  }
  ok(across >= tried * 0.1, `jump and lean: from many places you can land on another strand of the braid (${across} of ${tried})`); }
// leaning out off the outside of the braid: nothing there, you fall
{ const m = quiet(G.newMadness(1)); m.p.s = outer; m.p.lastS = outer; m.p.v = 280; let jumped = false;
  ride(m, 8, mm => { const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j, lean: mm.p.on ? 0 : 1 }; });
  ok(m.p.dead === 'fell', `jumping off the outside of the braid: you fall and lose (${m.p.dead})`); }

// aim help: a jump at any loop top, a little early or late, at any speed that gets you round, lands you
{ let tried = 0, landed = 0;
  for (const top of tops) for (const v of [250, 275, 300]) for (const off of [-12, 0, 12]) {
    const m = quiet(G.newMadness(1)); m.p.s = top - 700; m.p.lastS = m.p.s; m.p.v = v; let jumped = false, ok2 = false;
    for (let k = 0; k < 120 * 10 && !m.p.dead; k++) {
      const jump = !jumped && m.p.on && m.p.s > top + off - 3 && m.p.s < top + off + 3;
      if (jump) jumped = true;
      G.madStep(m, { lean: 0, jump, brake: false }, STEP); m.events.length = 0;
      if (jumped && m.p.on && k > 0) { ok2 = Math.abs(G.madDiff(m.T, m.p.s, top)) > 150; break; }
    }
    tried++; if (jumped && ok2 && !m.p.dead) landed++; else console.log('     missed: loop', tops.indexOf(top), 'speed', v, 'offset', off, m.p.dead || (m.p.on ? 'landed near the top' : 'in the air'));
  }
  ok(landed === tried, `a jump at a loop top always lands you on the track below (${landed} of ${tried}: 3 loops, 3 speeds, early/on time/late)`); }
// aim help: when a jump can come down on a monster car below (a lower strand, or ahead on a drop), the HUD
// says JUMP NOW and the car homes in on it and smashes it
{ let found = 0, kills = 0;
  for (const sp of spots.filter((p, i) => i % 2 === 0)) {
    const m = quiet(G.newMadness(1)); m.p.s = sp.s; m.p.lastS = sp.s; m.p.v = 280;
    let at = -1;
    for (let i = 0; i < P0.length && at < 0; i += 25) {
      const dd = Math.abs(G.madDiff(T0, C0[i], sp.s)); if (dd < 300 || dd > 2000) continue;
      m.foes = [{ id: 95, size: 'big', s: C0[i], v: 0, t: 0, dir: 1 }];
      if (G.madJumpTarget(m)) at = i;
    }
    if (at < 0) continue;
    found++;
    let jumped = false;
    ride(m, 6, mm => { mm.foes.forEach(f => { f.v = 0; }); const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j }; }, mm => mm.kills > 0 || (jumped && mm.p.on && mm.time > 0.2));
    if (m.kills === 1 && !m.p.dead) kills++;
    if (found >= 12) break;
  }
  ok(found >= 4 && kills === found, `JUMP NOW: the jump is aimed onto a truck below and smashes it (${kills} of ${found} places round the circuit)`); }
// every monster car drives the same way round the circuit
{ const m = G.newMadness(5); m.spawnT = 0;
  const seen = new Set(); let dirs = new Set();
  for (let k = 0; k < 120 * 120; k++) { G.madStep(m, { lean: 0, jump: false, brake: false }, STEP); m.events.length = 0; if (m.p.dead) { m.p.dead = null; m.p.on = true; } for (const f of m.foes) { seen.add(f.id); dirs.add(f.dir); } }
  ok(seen.size >= 6 && dirs.size === 1 && dirs.has(1), `all monster cars drive the same way round the circuit (${seen.size} seen)`); }

// monster cars chase you and the same inputs replay the same run
const play = seed => { const m = G.newMadness(seed); let k = 0;
  ride(m, 90, mm => ({ jump: (k++ % 600) === 0 }));
  return JSON.stringify({ dead: m.p.dead, t: m.time.toFixed(2), score: m.score, foes: m.foes.length, s: m.p.s.toFixed(3) }); };
{ const a = play(3), b = play(3); ok(a === b, 'determinism: same seed and inputs, same run ' + a); }
console.log(fails ? `${fails} FAILED` : 'all Roller Madness checks passed');
