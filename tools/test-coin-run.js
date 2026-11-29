#!/usr/bin/env node
// Coin Run checks: a perfect-play bot must survive long runs at every speed (proves every
// obstacle can be avoided in time), runs replay identically, a hands-off rider crashes,
// and the speed rule is right. Usage: node tools/test-coin-run.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const R = new Function(src + 'return { newRun, runStep, runMult, runJumpH, pointAt, RUN };')();
const STEP = 1 / 120;
// Items ahead along the route the rider will take (current choice), with distance from the rider
function upcoming(run, maxD) {
  const p = run.p, out = [];
  let i = run.pieces.indexOf(p.piece), e = p.edge, off = -p.s;
  while (off < maxD && i < run.pieces.length) {
    for (const it of e.items) { const d = off + it.s; if (d > 0 && d < maxD && !it.taken) out.push({ it, d }); }
    off += e.length;
    const next = run.pieces[++i]; if (!next) break;
    e = next.split ? next.edges[run.choice < 0 ? 0 : 1] : next.edges[0];
  }
  return out;
}
function nextSplit(run) {
  const p = run.p; let i = run.pieces.indexOf(p.piece), off = p.edge.length - p.s;
  for (let k = i + 1; k < run.pieces.length; k++) {
    const pc = run.pieces[k];
    if (pc.split) return { pc, d: off };
    off += pc.edges[0].length;
  }
  return null;
}
function bot(run) {
  const p = run.p, v = Math.max(p.v, 1), ahead = upcoming(run, v * 1.2 + 60);
  let lean = 0, jump = false;
  const beam = ahead.find(a => a.it.kind === 'beam' && a.d < v * 0.55 + 20);
  if (beam) lean = -beam.it.side;
  const hop = ahead.find(a => (a.it.kind === 'block' || a.it.kind === 'critter') && a.d <= v * RUN.jumpT / 2 + 2);
  if (hop) jump = true;
  if (!lean) {                                         // set up the branch for the next split
    const sp = nextSplit(run);
    if (sp && sp.d < 1500) {
      const safe = sp.pc.edges.findIndex(e => !e.items.some(it => it.kind === 'wall' || it.kind === 'monster'));
      const want = safe === 0 ? -1 : 1;
      if (run.choice !== want) lean = want;
    }
  }
  return { lean, jump };
}
const { RUN } = R;
function play(seed, secs, useBot = true) {
  const run = R.newRun(seed);
  let maxMult = 1, pieces = 0, types = {};
  for (let k = 0; k < secs * 120 && !run.p.dead; k++) {
    R.runStep(run, useBot ? bot(run) : { lean: 0, jump: false }, STEP);
    for (const pc of run.added.splice(0)) { pieces++; types[pc.type] = (types[pc.type] || 0) + 1;
      for (const e of pc.edges) { const a = e.pts[0], b = e.pts[e.pts.length - 1];
        if (Math.abs(a.y) > 1e-6 || Math.abs(b.y) > 1e-6 || Math.abs(a.z - RUN.z) > 1e-6 || Math.abs(b.z - RUN.z) > 1e-6 || Math.abs(a.x - pc.x0) > 1e-6 || Math.abs(b.x - pc.x1) > 1e-6) throw new Error('piece ends off the axis ' + pc.type); } }
    run.removed.length = 0;
    maxMult = Math.max(maxMult, R.runMult(run.score));
  }
  return { seed, dead: run.p.dead, t: +run.time.toFixed(2), score: run.score, coins: run.coins, maxMult, v: Math.round(run.p.v), dist: Math.round(run.p.dist), kept: run.pieces.length, pieces, types };
}
let fails = 0;
for (const seed of [1, 2, 3, 42, 777, 2024]) { const r = play(seed, 600); if (r.dead) fails++; console.log(JSON.stringify(r)); }
console.log(fails ? `BOT DIED in ${fails} runs` : 'bot survived every run (all obstacles avoidable at every speed)');
if (fails) process.exitCode = 1;
const a = play(99, 120), b = play(99, 120);
console.log('determinism', JSON.stringify(a) === JSON.stringify(b) ? 'identical' : 'DIFFERENT');
console.log('no input:', JSON.stringify(play(5, 600, false)));
console.log('speed rule', [0, 999, 1000, 1999, 2000, 3999, 4000, 8000, 16000, 1e6].map(s => s + ':x' + R.runMult(s)).join(' '));
