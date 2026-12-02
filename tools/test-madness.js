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
const G = new Function(src + 'return { newMadness, madStep, madAt, madWrap, madPlayerPos, MAD };')();
const { MAD } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const quiet = m => { m.spawnT = 1e9; return m; };
const ride = (m, secs, inp = {}, until) => { for (let k = 0; k < secs * 120 && !m.p.dead; k++) { G.madStep(m, { lean: 0, jump: false, brake: false, ...(typeof inp === 'function' ? inp(m) : inp) }, STEP); m.events.length = 0; if (until && until(m)) return true; } return false; };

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
ok(tops.length === 2, `two vertical loops (tops at ${tops.map(s => s.toFixed(0)).join(', ')})`);

{ const m = quiet(G.newMadness(1)); const alive = !ride(m, 300, {}, mm => !!mm.p.dead);
  ok(alive && !m.p.dead, 'hands-off, the motor carries you round for 5 minutes (loops included)'); }

{ const m = quiet(G.newMadness(1)); m.p.s = 800 * MAD.scale * 0 + 100; m.p.v = 200;   // the flat start of straight 1
  ride(m, 4, { brake: true });
  ok(m.p.on && m.p.v < -60, `holding Brake stops you and then drives you backwards (speed ${m.p.v.toFixed(0)})`); }

// too slow into a loop: you come off at the top
{ const m = quiet(G.newMadness(1)); m.p.s = tops[0] - 600; m.p.v = 150;   // ~210 is needed to get round
  const before = ride(m, 6, {}, mm => !mm.p.on);
  ok(before && !m.p.on, 'too slow at the top of a loop: you fall off the track'); }

// jump at a loop top: you drop onto the track below, going the other way
let landBack = null;
{ const m = quiet(G.newMadness(1)); m.p.s = tops[1] - 600; m.p.v = 245; let jumped = false;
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
{ const m = quiet(G.newMadness(1)); m.p.s = 20; m.p.v = 120;
  ride(m, 4, mm => ({ jump: mm.time < 0.01 }), mm => { const l = mm.time > 0.1 && mm.p.on; if (l) flatLand = mm.p.s; return l; }); }
const stompTest = (size, fromLoop) => {
  const m = quiet(G.newMadness(1));
  let target;
  if (fromLoop) { m.p.s = tops[1] - 600; m.p.v = 245; target = landBack.s; }
  else { m.p.s = 20; m.p.v = 120; target = flatLand; }                 // a normal jump on the flat
  m.foes.push({ id: 99, size, s: target, v: 0, t: 0 });
  let jumped = false;
  for (let k = 0; k < 120 * 8 && !m.p.dead; k++) {
    const jump = !jumped && m.p.on && (fromLoop ? Math.abs(m.p.s - tops[1]) < 4 : true);
    if (jump) jumped = true;
    m.foes.forEach(f => { f.v = 0; });
    G.madStep(m, { lean: 0, jump, brake: false }, STEP); m.events.length = 0;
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

// jumping over: a small one right ahead, jump in time = clear; big = hit
const overTest = size => {
  const m = quiet(G.newMadness(1)); m.p.s = 200; m.p.v = 200;
  m.foes.push({ id: 98, size, s: 200 + 100, v: 0, t: 0 });
  let jumped = false;
  for (let k = 0; k < 120 * 3 && !m.p.dead; k++) {
    m.foes.forEach(f => { f.v = 0; });
    const jump = !jumped && m.p.on && m.foes[0] && m.foes[0].s - m.p.s < 100; if (jump) jumped = true;
    G.madStep(m, { lean: 0, jump, brake: false }, STEP); m.events.length = 0;
  }
  return m.p.dead;
};
ok(!overTest('small'), 'a small monster car can be jumped over');
// a small one catching up from behind: ride on and it runs into you; jump as it reaches you and it passes under
const behindTest = hop => {
  const m = quiet(G.newMadness(1)); m.p.s = 3700; m.p.lastS = 3700; m.p.v = 250;  // on the big flat left turn
  m.foes.push({ id: 96, size: 'small', s: 3700 - 160, v: 330, t: 0, dir: 1 });
  let jumped = false;
  ride(m, 4, mm => { const f = mm.foes[0], j = hop && !jumped && f && G.madWrap(mm.T, mm.p.s - f.s) < 75; if (j) jumped = true; return { jump: j }; });
  return { dead: m.p.dead, ahead: m.foes[0] && G.madWrap(m.T, m.foes[0].s - m.p.s) < 3000 };
};
{ const a = behindTest(false), b = behindTest(true);
  ok(a.dead === 'small', 'a small monster car catching up from behind runs into you');
  ok(!b.dead && b.ahead, 'jump as it reaches you and it passes underneath, then drives on ahead'); }
ok(overTest('big') === 'big', 'a big monster car can\'t be jumped over');
{ const m = quiet(G.newMadness(1)); m.p.s = 200; m.p.v = 0;
  m.foes.push({ id: 97, size: 'small', s: 260, v: 0, t: 0 });
  ride(m, 2, {}); ok(m.p.dead === 'small', 'running into a monster car on the track: you lose'); }

// a hop on a bend comes back down on the bend (the car keeps turning as the track did)
{ const m = quiet(G.newMadness(1)); m.p.s = 1700 * MAD.scale + 600; m.p.v = 240; let jumped = false, landed = false;
  ride(m, 4, mm => { const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j }; }, mm => { landed = jumped && mm.p.on && mm.time > 0.2; return landed; });
  ok(landed && !m.p.dead, `a jump on a bend lands back on the track (${m.p.dead || 'landed'})`); }
// leaning hard off a jump on a big turn: you miss the track and fall to the ground
{ const m = quiet(G.newMadness(1)); m.p.s = 1700 * MAD.scale + 600; m.p.v = 240; let jumped = false;
  ride(m, 8, mm => { const j = !jumped && mm.p.on; if (j) jumped = true; return { jump: j, lean: mm.p.on ? 0 : 1 }; });
  ok(m.p.dead === 'fell', `jumping off a bend and steering away: you fall and lose (${m.p.dead})`); }

// monster cars chase you and the same inputs replay the same run
const play = seed => { const m = G.newMadness(seed); let k = 0;
  ride(m, 90, mm => ({ jump: (k++ % 600) === 0 }));
  return JSON.stringify({ dead: m.p.dead, t: m.time.toFixed(2), score: m.score, foes: m.foes.length, s: m.p.s.toFixed(3) }); };
{ const a = play(3), b = play(3); ok(a === b, 'determinism: same seed and inputs, same run ' + a); }
console.log(fails ? `${fails} FAILED` : 'all Roller Madness checks passed');
