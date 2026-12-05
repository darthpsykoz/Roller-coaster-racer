#!/usr/bin/env node
// The Adventure's hunt stage (Monster Hunt with the Adventure's numbers, advHuntTune) played for 60 s by Monster Hunt's
// human-like player, with the characters a simulated run has when it reaches each area's hunt: hits taken and the
// damage against max health.  node tools/adventure-hunt.js [reaction seconds, default 0.3]
// (Below: the player from tools/hunt-reaction.js.)
// Monster Hunt with a human-like player: everything it decides (which monster, which throw,
// when a weak spot opens, when to jump or brake) only happens REACTION seconds later. Once aimed, it stays on
// the target the way the game's aim help does. Never shoots 'leave it' throws or boss armour.
//   node tools/hunt-reaction.js [reaction seconds, default 0.3]
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newHunt, runStep, huntGun, huntPos, huntBossParts, huntMaxHearts, HUNT, RUN, newBlast, advHuntTune, advNewChar, advMaxHp, advDmgMul, advWpMul, BLAST };')();
const { HUNT, RUN } = G, STEP = 1 / 120, REACT = +(process.argv[2] || 0.3), DELAY = Math.round(REACT / STEP);
const TRIES = +(process.env.TRIES || 3);
const HARD = !!process.env.HARD;
const BOSSNOW = !!process.env.BOSS;                       // BOSS=1: straight to each boss fight                          // HARD=1: Hard mode
if (process.env.TUNE) Object.assign(HUNT, JSON.parse(process.env.TUNE));   // try balance values without editing the game
const VIEW = { h: 0.27, v: 0.54 };            // a portrait phone
// Free look: the player turns the camera towards its target at most TURN rad/s (a quick drag or
// turn of the phone); the gun shoots at the crosshair, and the aim help takes anything within HELP
// rad of it (about the 90 px touch-screen aim help on a portrait phone)
const TURN = +(process.env.TURN || 2), HELP = +(process.env.HELP || 0.14);
// What the player wants to shoot right now (a reference, so it can be followed later). Like a person,
// it sticks with the monster it's turning towards until it's down, unless another gets much closer
function choose(run, cur) {
  const H = run.hunt, g = G.huntGun(run), dist = c => Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z);
  const threats = [...H.shots.filter(s => !s.bad).map(s => ({ ref: s, pos: () => s })), ...H.foes.map(m => ({ ref: m, pos: () => G.huntPos(run, m) }))]
    .filter(t => dist(t.pos()) < 900).sort((a, b) => dist(a.pos()) - dist(b.pos()));
  if (cur && !cur.part && alive(run, cur)) {
    const d = dist(cur.pos());
    if (d < 900 && !(threats.length && threats[0].ref !== cur.ref && dist(threats[0].pos()) < 0.5 * d)) return cur;
  }
  if (threats.length && dist(threats[0].pos()) < 520) return threats[0];
  if (H.boss) {
    const parts = G.huntBossParts(run);
    const p = parts.find(p => p.kind === 'weak') || parts.find(p => p.kind === 'pod' && p.order === H.boss.nextPod) || parts.find(p => p.kind === 'ice' || p.kind === 'cable');
    if (p) return { ref: p, part: true, pos: () => p.c };
  }
  return threats[0] || null;
}
// Is that target still there to aim at?
function alive(run, t) {
  const H = run.hunt;
  if (!t) return false;
  if (t.part) return !!H.boss && G.huntBossParts(run).includes(t.ref);
  return H.foes.includes(t.ref) || H.shots.includes(t.ref);
}
// Jump over broken track and up to health packs; brake as soon as something starts to fall
function moves(run) {
  const H = run.hunt, p = run.p, v = Math.max(p.v, 1);
  let jump = false, brake = false;
  for (const hz of H.hazards) {
    if (hz.done) continue;
    const d = hz.cs - p.cs;
    if ((hz.kind === 'gap' || hz.kind === 'pack') && d > 0 && d <= v * (REACT + 0.25) && p.jump < 0 && p.cool <= 0) jump = true;   // sees it coming: takes off ~0.25 s before it
    if (hz.kind === 'drop' && hz.t0 >= 0 && !hz.landed && p.brakeCool <= 0 && p.brakeT <= 0) brake = true;
  }
  return { jump, brake };
}
function play(level, seed, up = {}) {
  const run = G.newHunt(seed, level, { ...up, hard: HARD, bossNow: BOSSNOW }), H = run.hunt, queue = [], mq = [];
  let steps = 0, cam = null, last = null;
  for (; steps < 1500 * 120 && !run.p.dead && !H.won; steps++) {
    queue.push(last = choose(run, last)); mq.push(moves(run));
    const t = queue.length > DELAY ? queue.shift() : null;    // what it decided REACTION ago
    const mv = mq.length > DELAY ? mq.shift() : { jump: false, brake: false };
    const g = G.huntGun(run);
    if (!cam) cam = { x: g.tx, y: g.ty, z: 0 };
    if (alive(run, t)) {                                       // turn towards it
      const c = t.pos(), n = Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z) || 1, w = { x: (c.x - g.x) / n, y: (c.y - g.y) / n, z: (c.z - g.z) / n };
      const ang = Math.acos(Math.max(-1, Math.min(1, cam.x * w.x + cam.y * w.y + cam.z * w.z))), k = ang < 1e-6 ? 1 : Math.min(1, TURN * STEP / ang);
      cam = { x: cam.x + (w.x - cam.x) * k, y: cam.y + (w.y - cam.y) * k, z: cam.z + (w.z - cam.z) * k };
      const m = Math.hypot(cam.x, cam.y, cam.z) || 1; cam.x /= m; cam.y /= m; cam.z /= m;
    }
    // the gun shoots at the crosshair, or at whatever is within the aim help of it
    let aim = { dx: cam.x, dy: cam.y, dz: cam.z }, bestA = HELP;
    const cands = [...H.shots.filter(s => !s.bad), ...H.foes.map(m => G.huntPos(run, m))];
    if (H.boss) for (const pt of G.huntBossParts(run)) if (pt.kind !== 'trap' && pt.kind !== 'arm') cands.push(pt.c);
    for (const c of cands) {
      const n = Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z) || 1, a = Math.acos(Math.max(-1, Math.min(1, ((c.x - g.x) * cam.x + (c.y - g.y) * cam.y + (c.z - g.z) * cam.z) / n)));
      if (a < bestA) { bestA = a; aim = { dx: c.x - g.x, dy: c.y - g.y, dz: c.z - g.z }; }
    }
    const h0 = H.hearts;
    G.runStep(run, { lean: 0, jump: mv.jump, brake: mv.brake, aim, view: VIEW }, STEP);
    if (H.hearts < h0) { const ev = H.events.map(e => e.type); const why = ev.includes('crushed') ? 'falling thing' : ev.includes('fellin') ? 'broken track' : H.boss ? 'boss' : 'monster'; LOSS[why] = (LOSS[why] || 0) + h0 - H.hearts; }
    run.added.length = 0; run.removed.length = 0; run.events.length = 0; H.events.length = 0;
  }
  return { won: H.won, t: +(steps / 120).toFixed(0), hearts: H.hearts, max: H.maxHearts, kills: H.kills, quota: H.quota, boss: H.boss ? Math.round(100 * H.boss.hp / H.boss.maxHp) : null };
}

const LOSS = {};
const S = require('./adventure-sim.js'), A = S.G;
// characters as they reach each area's hunt (segment 2), from a simulated run with sensible picks
function chars(seed, hard) {
  const out = []; let cp = { zi: 0, seg: 0, ch: A.advNewChar() }, cur = JSON.parse(JSON.stringify(cp)), luck = seed * 7, tries = 0;
  while (cur.zi < 7 && tries < 200) {
    if (cur.seg === 2 && !out[cur.zi]) out[cur.zi] = JSON.parse(JSON.stringify(cur.ch));
    const b = S.playSeg(seed, cur.zi, cur.seg, cur.ch, hard, 0.9, ++luck);
    if (!b.won) { tries++; cur = JSON.parse(JSON.stringify(cp)); cur.ch.hp = A.advMaxHp(cur.ch); continue; }
    cur.ch = A.advChar(b); S.shop(cur.ch); cur.seg++; if (cur.seg >= 4) { cur.zi++; cur.seg = 0; }
    if (cur.seg === 0 || cur.seg === 3) cp = JSON.parse(JSON.stringify(cur));
  }
  return out;
}
function hunt(zi, ch, hard, seed) {
  const b = G.newBlast(seed, zi, ch, { seg: 2, kind: 'hunt', hard });
  const gun = Math.max(0, Math.min(6, Math.round(ch.items.dmg + (ch.aug.rate ? ch.aug.rate.val : 0) * 5 + (ch.aug.dmg ? ch.aug.dmg.val : 0) * 3)));
  const run = G.newHunt(seed, zi + 1, { gun, life: 0, hearts: 5, hard }), H = run.hunt; H.quota = 1e9; H.adv = G.advHuntTune(b);
  const queue = [], mq = []; let cam = null, last = null, lost = 0, dmg = 0, crash = 0;
  for (let steps = 0; steps < 60 * 120; steps++) {
    queue.push(last = choose(run, last)); mq.push(moves(run));
    const t = queue.length > DELAY ? queue.shift() : null, mv = mq.length > DELAY ? mq.shift() : { jump: false, brake: false };
    const g = G.huntGun(run); if (!cam) cam = { x: g.tx, y: g.ty, z: 0 };
    if (alive(run, t)) { const c = t.pos(), n = Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z) || 1, w = { x: (c.x - g.x) / n, y: (c.y - g.y) / n, z: (c.z - g.z) / n };
      const ang = Math.acos(Math.max(-1, Math.min(1, cam.x * w.x + cam.y * w.y + cam.z * w.z))), k = ang < 1e-6 ? 1 : Math.min(1, TURN * STEP / ang);
      cam = { x: cam.x + (w.x - cam.x) * k, y: cam.y + (w.y - cam.y) * k, z: cam.z + (w.z - cam.z) * k }; const m = Math.hypot(cam.x, cam.y, cam.z) || 1; cam.x /= m; cam.y /= m; cam.z /= m; }
    let aim = { dx: cam.x, dy: cam.y, dz: cam.z }, bestA = HELP;
    for (const c of [...H.shots.filter(s => !s.bad), ...H.foes.map(m => G.huntPos(run, m))]) { const n = Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z) || 1, a = Math.acos(Math.max(-1, Math.min(1, ((c.x - g.x) * cam.x + (c.y - g.y) * cam.y + (c.z - g.z) * cam.z) / n))); if (a < bestA) { bestA = a; aim = { dx: c.x - g.x, dy: c.y - g.y, dz: c.z - g.z }; } }
    G.runStep(run, { lean: 0, jump: mv.jump, brake: mv.brake, aim, view: VIEW }, STEP);
    let cr = false;
    for (const e of H.events) { if (e.type === 'fellin' || e.type === 'crushed') cr = true; else if (e.type === 'hurt') { if (cr) { crash++; dmg += 50; cr = false; } else { lost++; dmg += H.adv.hit * G.advMaxHp(ch) * (1 - Math.min(0.6, (ch.aug.armor ? ch.aug.armor.val : 0))); } } }
    H.hearts = H.maxHearts; if (run.p.dead === 'hunt') run.p.dead = null;
    run.added.length = 0; run.removed.length = 0; run.events.length = 0; H.events.length = 0;
  }
  return { lost, crash, dmg: Math.round(dmg), max: Math.round(G.advMaxHp(ch)), kills: H.kills, alive: H.foes.length };
}
for (const hard of [false, true]) {
  const cs = chars(1037, hard);
  console.log(hard ? 'HARD' : 'NORMAL');
  cs.forEach((ch, zi) => { if (!ch) return; const r = [1, 2].map(sd => hunt(zi, ch, hard, 500 + sd)); console.log(`  area ${zi} lvl ${ch.level}: ` + r.map(x => `hits ${x.lost} crash ${x.crash} dmg ${x.dmg}/${x.max} kills ${x.kills} alive ${x.alive}`).join(' | ')); });
}
