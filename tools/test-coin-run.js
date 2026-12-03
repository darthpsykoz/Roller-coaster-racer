#!/usr/bin/env node
// Coin Run checks: a perfect-play bot must survive long runs at every speed (proves every
// obstacle can be avoided in time), runs replay identically, a hands-off rider crashes,
// and the speed rule is right. Usage: node tools/test-coin-run.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const R = new Function(src + 'return { newRun, runStep, runMult, runJumpH, runHeight, runGrant, runZone, runEdge, runLocal, pointAt, runPick, RUN };')();
const STEP = 1 / 120;
// Items ahead along the route the rider will take (current choice), with distance from the rider
function upcoming(run, maxD) {
  const p = run.p, out = [];
  let i = run.pieces.indexOf(p.piece), e = p.edge, off = -p.s;
  while (off < maxD && i < run.pieces.length) {
    for (const it of e.items) { const d = off + it.s; if (d > 0 && d < maxD && !it.taken) out.push({ it, d }); }
    off += e.length;
    const next = run.pieces[++i]; if (!next) break;
    e = R.runPick(run, next);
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
  let lean = 0, jump = false, brake = false;
  // a hazard has started to fall on our route: brake
  if (run.falling.some(it => !it.landed) && p.brakeCool <= 0) brake = true;
  const beam = ahead.find(a => a.it.kind === 'beam' && a.d < v * 0.55 + 20);
  if (beam) lean = -beam.it.side;
  // close tracks: a wall coming on ours: jump across to a track without one (soon enough to be over halfway)
  const pc = p.piece;
  if (pc.multi && !p.hop && p.jump < 0 && p.cool <= 0) {                // (flying too: a jump with a lean is a jump across)
    const wall = ahead.find(a => a.it.kind === 'wall' && a.d < v * (RUN.hopT * 0.7) + 4);   // (over halfway, and still well up, as we pass the row)
    if (wall) {
      const k = pc.edges.indexOf(p.edge), frac = p.s / p.edge.length;
      const clear = [k - 1, k + 1].filter(j => j >= 0 && j < pc.edges.length && !pc.edges[j].items.some(it => it.kind === 'wall' && Math.abs(it.s - frac * pc.edges[j].length) < v * 0.9));
      if (clear.length) return { lean: clear[0] - k, jump: true, brake };
    }
  }
  const hop = ahead.find(a => (a.it.kind === 'block' || a.it.kind === 'critter') && a.d <= v * RUN.jumpT / 2 + 2);
  if (hop && !p.flying && !p.hop) jump = true;          // with the fairy, Jump while flying would land you
  if (jump && pc.multi) lean = 0;                       // (a lean would make it a jump across)
  if (!lean) {                                         // set up the branch for the next split
    const sp = nextSplit(run);
    if (sp && sp.d < 1500) {
      const safe = sp.pc.edges.findIndex(e => !e.items.some(it => it.kind === 'wall' || it.kind === 'monster'));
      const want = safe === 0 ? -1 : 1;
      if (run.choice !== want) lean = want;
    }
  }
  return { lean, jump, brake };
}
const { RUN } = R;
function play(seed, secs, useBot = true, start = 'classic') {
  const run = R.newRun(seed, start);
  let maxMult = 1, maxZ = 0, pieces = 0, types = {}, feats = {}, gifts = 0, end = null, minHd = 0, maxHd = 0, drops = 0;
  const zones = [];
  const check = pc => {
    pieces++; types[pc.type] = (types[pc.type] || 0) + 1;
    if (pc.edges[0].feature) feats[pc.edges[0].feature] = (feats[pc.edges[0].feature] || 0) + 1;
    gifts += pc.edges.reduce((a, e) => a + e.items.filter(it => it.kind === 'gift').length, 0);
    drops += pc.edges.reduce((a, e) => a + e.items.filter(it => it.kind === 'drop').length, 0);
    if (zones[zones.length - 1] !== pc.zone) zones.push(pc.zone);
    const ends = pc.edges.map(e => [e.pts[0], e.pts[e.pts.length - 1]]);
    for (const [a, b] of ends) {
      const prev = run.pieces[run.pieces.indexOf(pc) - 1], pend = prev && prev.edges[0].pts[prev.edges[0].pts.length - 1];
      if (pend && Math.hypot(a.x - pend.x, a.y - pend.y) > 1e-6) throw new Error('piece does not start where the last one ended');
      if (pend && Math.abs(a.z - pend.z) > 1e-6) throw new Error('piece starts at a different height from where the last one ended');
      if (pc.zone !== 'space' && Math.min(...pc.edges.map(e => Math.min(...e.pts.map(q => q.z)))) < 4) throw new Error('track below the ground');
      if (Math.hypot(b.x - ends[0][1].x, b.y - ends[0][1].y) > 1e-6) throw new Error('split branches do not rejoin');
      if (b.x <= a.x) throw new Error('piece does not move forward');
    }
    // city: no track (of any piece kept) runs through a tower
    for (const q of run.pieces) for (const t of [...(pc.towers || []), ...(q === pc ? [] : q.towers || [])]) for (const e of (q === pc ? run.pieces : [pc]).flatMap(x => x.edges)) for (const p of e.pts) {
      const c = Math.cos(t.hd), sn = Math.sin(t.hd), dx = p.x - t.x, dy = p.y - t.y, u = dx * c + dy * sn, v = -dx * sn + dy * c;
      if ((t.round ? Math.hypot(u, v) < t.hx + 6 : Math.abs(u) < t.hx + 2 && Math.abs(v) < t.hy + 6) && p.z < t.top + 8) throw new Error('track runs through a tower');
    }
    end = ends[0][1]; maxZ = Math.max(maxZ, ...pc.edges[0].pts.map(q => q.z));
    const e0 = pc.edges[0], t = e0.pts[e0.pts.length - 1], q = e0.pts[e0.pts.length - 3], hd = Math.atan2(t.y - q.y, t.x - q.x);
    minHd = Math.min(minHd, hd); maxHd = Math.max(maxHd, hd);
    if (Math.abs(hd) > RUN.maxTurn + 0.05) throw new Error('course heads too far sideways: ' + hd.toFixed(2));
  };
  for (const pc of run.added.splice(0)) check(pc);
  for (let k = 0; k < secs * 120 && !run.p.dead; k++) {
    R.runStep(run, useBot ? bot(run) : { lean: 0, jump: false, brake: false }, STEP);
    for (const pc of run.added.splice(0)) check(pc);
    run.removed.length = 0; run.events.length = 0;
    maxMult = Math.max(maxMult, R.runMult(run.score));
  }
  return { seed, dead: run.p.dead, t: +run.time.toFixed(2), score: run.score, coins: run.coins, maxMult: +maxMult.toFixed(1), v: Math.round(run.p.v), dist: Math.round(run.p.dist), kept: run.pieces.length, pieces, types, feats, gifts, drops, zones: zones.join('>'), maxZ: Math.round(maxZ), heading: [+minHd.toFixed(2), +maxHd.toFixed(2)] };
}
// Powers, one at a time, on a fresh run
function powers() {
  const out = [];
  const ahead = (run, kind, d) => { const e = run.p.edge; e.items.push({ kind, s: run.p.s + d }); e.items.sort((a, b) => a.s - b.s); };
  const ride = (run, secs, input = { lean: 0, jump: false }) => { for (let k = 0; k < secs * 120 && !run.p.dead; k++) { R.runStep(run, input, STEP); input = { ...input, jump: false }; } };
  let run = R.newRun(11); R.runGrant(run, 'puncher'); ahead(run, 'wall', 60); ride(run, 1.2);
  out.push(['puncher smashes a wall', !run.p.dead]);
  run = R.newRun(11); R.runGrant(run, 'puncher'); ahead(run, 'monster', 60); ride(run, 1.2);
  out.push(['puncher does not stop a monster', run.p.dead === 'monster']);
  run = R.newRun(11); R.runGrant(run, 'shooter'); ahead(run, 'monster', 200); ride(run, 3);
  out.push(['shooter shoots a monster ahead', !run.p.dead && run.events.some(ev => ev.type === 'shot')]);
  run = R.newRun(11); const sc = run.score; R.runGrant(run, 'jackpot');
  out.push(['jackpot adds 500 points (no coins)', run.score - sc === 500 && run.coins === 0]);
  run = R.newRun(11); R.runGrant(run, 'fairy'); ride(run, 0.1, { lean: 0, jump: true }); ride(run, 2);
  const up = R.runHeight(run.p); ride(run, 12); const still = R.runHeight(run.p); ride(run, 4);
  out.push(['fairy: fly and stay up until it ends, then land', up === RUN.flyH && still === RUN.flyH && R.runHeight(run.p) === 0]);
  run = R.newRun(11); R.runGrant(run, 'fairy'); ride(run, 0.1, { lean: 0, jump: true }); ride(run, 1.5);
  const flying = R.runHeight(run.p); ride(run, 0.1, { lean: 0, jump: true }); ride(run, 1.2);
  const landed = R.runHeight(run.p); ride(run, 0.1, { lean: 0, jump: true }); ride(run, 1.5);
  out.push(['fairy: Jump toggles fly and ground', flying === RUN.flyH && landed === 0 && R.runHeight(run.p) === RUN.flyH]);
  run = R.newRun(11); R.runGrant(run, 'fairy'); ride(run, 0.1, { lean: 0, jump: true }); ride(run, 1); ahead(run, 'block', 40); ahead(run, 'beam', 120); run.p.edge.items.find(it => it.kind === 'beam').side = 1; ride(run, 2.5);
  out.push(['flying clears blocks and beams', !run.p.dead]);
  // falling hazards: not braking is fatal, braking when it starts to fall saves you, at any speed
  for (const mult of [1, 3, 6]) {
    for (const brake of [false, true]) {
      run = R.newRun(11); run.score = RUN.speedPts * (2 ** mult - 2); run.p.v = RUN.base * mult;
      // a long empty straight just for this test (no more course is generated)
      const e = R.runEdge(run, R.runLocal(5000)); e.s0 = 0;
      const pc = { id: -1, type: 'plain', zone: 'volcano', edges: [e], split: false, s0: 0, len: e.length, s1: e.length };
      run.pieces = [pc]; run.genS = 1e12; run.p.piece = pc; run.p.edge = e; run.p.s = 10;
      const bomb = { kind: 'drop', s: run.p.s + RUN.base * mult * RUN.dropFall + 200, style: 'bomb' };
      e.items.push(bomb);
      let braked = false;
      for (let k = 0; k < 8 * 120 && !run.p.dead && !bomb.gone; k++) {
        const now = brake && !braked && run.falling.length > 0;
        if (now) braked = true;
        R.runStep(run, { lean: 0, jump: false, brake: now }, STEP);
      }
      out.push([`x${mult}: falling bomb ${brake ? 'dodged by braking' : 'hits without braking'}`, brake ? !run.p.dead : run.p.dead === 'bomb']);
    }
  }
  return out;
}
let fails = 0;
for (const seed of [1, 2, 3, 42, 777, 2024]) { const r = play(seed, 600); if (r.dead) fails++; console.log(JSON.stringify(r)); }
for (const start of ['space', 'mountains', 'sea', 'city']) { const r = play(5, 400, true, start); if (r.dead) fails++; console.log(JSON.stringify({ start, ...r })); }
console.log(fails ? `BOT DIED in ${fails} runs` : 'bot survived every run (all obstacles avoidable at every speed)');
// close tracks: every row of walls leaves a track open next to each wall, and a jump across dodges a wall
{ const run = R.newRun(9, 'classic'); let multis = 0, rows = 0, bad = 0;
  for (let k = 0; k < 120 * 200; k++) { R.runStep(run, bot(run), STEP); run.events.length = 0; run.removed.length = 0;
    for (const pc of run.added.splice(0)) if (pc.multi) { multis++;
      const byRow = new Map(); pc.edges.forEach((e, j) => e.items.filter(i => i.kind === 'wall').forEach(i => { const u = Math.round(i.s / e.length * pc.len / 5); if (!byRow.has(u)) byRow.set(u, []); byRow.get(u).push(j); }));
      for (const walls of byRow.values()) { rows++; if (walls.length >= pc.edges.length || walls.some(j => ![j - 1, j + 1].some(q => q >= 0 && q < pc.edges.length && !walls.includes(q)))) bad++; } } }
  console.log((multis > 3 && rows > 10 && !bad ? 'ok   ' : 'FAIL ') + `close tracks: ${multis} stretches, ${rows} rows of walls, every wall with an open track beside it`);
  if (!(multis > 3 && !bad)) process.exitCode = 1; }
{ const dodge = hop => { const run = R.newRun(9, 'classic');
    for (let k = 0; k < 120 * 300 && !run.p.dead; k++) {
      const p = run.p, pc = p.piece, w = pc.multi && p.edge.items.find(i => i.kind === 'wall' && i.s > p.s && (i.s - p.s) < p.v * 0.38 + 4);
      let inp = bot(run);
      if (pc.multi) { inp = { lean: 0, jump: false, brake: false }; if (w && hop && !p.hop && p.cool <= 0) { const k2 = pc.edges.indexOf(p.edge); inp = { lean: k2 > 0 ? -1 : 1, jump: true, brake: false }; } }
      R.runStep(run, inp, STEP); run.events.length = 0; run.added.length = 0; run.removed.length = 0;
      if (pc.multi && w && hop) { /* keep going */ }
      if (p.dead) return p.dead;
      if (hop && run.time > 120) return 'alive';
    }
    return run.p.dead || 'alive'; };
  const a = dodge(false), b = dodge(true);
  console.log((a === 'wall' && b !== 'wall' ? 'ok   ' : 'FAIL ') + `on close tracks a wall ends the run unless you jump across (no jump across: ${a}; jumping across: ${b})`);
  if (!(a === 'wall' && b !== 'wall')) process.exitCode = 1; }
if (fails) process.exitCode = 1;
// zones follow the coins
// zones follow the coins, one step at a time (a jackpot can't skip one), at least 3 pieces each
{ const run = R.newRun(3); run.zoneI = 0; run.zonePieces = 0; const seen = [];
  for (const c of [0, 0, 0, 120, 120, 120, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000]) {
    run.coins = c; const z = R.runZone(run); if (seen[seen.length - 1] !== z) seen.push(z); }
  const ok = seen.slice(0, 4).join('>') === 'plains>cave>sea>volcano';
  { const r2 = R.newRun(4, 'space'); r2.zoneI = 0; r2.zonePieces = 0; const z2 = [];
    for (const c of [0, 0, 0, 150, 150, 150, 250, 250, 250, 350, 350, 350]) { r2.coins = c; const z = R.runZone(r2); if (z2[z2.length - 1] !== z) z2.push(z); }
    const ok2 = z2[0] === 'space' && z2.length >= 3 && z2.every((z, i) => i === 0 || z !== z2[i - 1]);
    console.log((ok2 ? 'ok   ' : 'FAIL ') + 'start in space, then a different zone every 100 coins: ' + z2.join('>')); if (!ok2) process.exitCode = 1; }
  console.log((ok ? 'ok   ' : 'FAIL ') + 'zones in order even after a jackpot: ' + seen.join('>')); if (!ok) process.exitCode = 1; }
for (const [name, ok] of powers()) { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; }
const a = play(99, 120), b = play(99, 120);
console.log('determinism', JSON.stringify(a) === JSON.stringify(b) ? 'identical' : 'DIFFERENT');
console.log('no input:', JSON.stringify(play(5, 600, false)));
console.log('speed rule', [0, 250, 500, 1000, 2000, 3000, 7000, 15000, 1e6].map(s => s + ':x' + R.runMult(s).toFixed(2)).join(' '));
