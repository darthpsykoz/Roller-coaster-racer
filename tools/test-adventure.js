#!/usr/bin/env node
// Adventure checks: every area's rides (always close tracks you can jump across, no far splits; ~90 s; never
// underground; every wall and bar row with a free track beside it; walls, blocks, bars and rockfalls in every ride),
// the dodges (walls need a jump across, blocks a jump, bars a lean away, rockfalls a brake), the
// health rules (crashes 50, Bumpers down to 30; the shield takes any damage first and holds 10, at most 25; repairs capped at 2 a second),
// augments (10 slots, levels up to the cap, Mastery to 6, no vampire), double jump, Stomp wave and Brake blast, the shop,
// the stages and the bosses ending a segment, the plan of an area (maze, glide, hunt, boss), balance (whole runs, tools/adventure-sim.js) and determinism.
// Usage: node tools/test-adventure.js
'use strict';
const S = require('./adventure-sim.js'), G = S.G;
let X3T;
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
X3T = new Function(src + 'return { advShieldMax };')();
const X = new Function(src + 'return { blastCarPos, blastCarTop, blastPt, blastLaneLat, blastN, blastLy, blastSpawn, blastHurt, blastCards, blastPick, blastStage, blastKill, blastHeight, advPrice, advUp, BLAST_UP };')();
const { BLAST } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const seg = (zi, k, opt = {}) => G.newBlast(5000 + zi * 13 + k, zi, opt.ch || G.advNewChar(), { seg: k, kind: opt.kind || G.advPlan(0, zi)[k], hard: !!opt.hard });
const quiet = b => { b.spawnAcc = -1e9; b.eliteT = 1e9; b.chargeT = 1e9; };
const step = (b, inp, secs, each) => { for (let k = 0; k < secs * 120 && !b.dead && !b.won; k++) { if (b.choice) G.blastPick(b, 0); G.blastStep(b, typeof inp === 'function' ? inp(b) : inp, STEP); if (each) each(b); } };
const none = { jump: false, hop: 0, lean: 0, brake: false };
// ---- courses ----
{
  let kinds = new Set(), minZ = 1e9, wallsOk = true, sorted = true, rides = 0, every = true, lens = [];
  for (let zi = 0; zi < 7; zi++) for (const k of [0, 1, 2, 3]) for (const hard of [false, true]) {
    const b = seg(zi, k, { hard }), T = b.tracks[0]; rides++; lens.push(T.L / (BLAST.v * 1.05 ** 1));
    T.layouts.forEach(l => kinds.add(l.kind + l.n));
    for (let s = 0; s <= T.L; s += 30) for (let j = 0; j < X.blastN(T, s); j++) minZ = Math.min(minZ, X.blastPt(T, s, X.blastLaneLat(T, s, j), 0).z);
    const rows = {};
    for (const o of T.obs) if (o.kind === 'wall' || o.kind === 'beam') (rows[o.kind + o.s] = rows[o.kind + o.s] || { s: o.s, ls: [] }).ls.push(o.lane);
    for (const { s, ls } of Object.values(rows)) { const n = X.blastN(T, s); if (!ls.every(j => [j - 1, j + 1].some(q => q >= 0 && q < n && !ls.includes(q)))) wallsOk = false; }
    for (let i = 1; i < T.obs.length; i++) if (T.obs[i].s < T.obs[i - 1].s) sorted = false;
    if (!['wall', 'block', 'beam', 'drop'].every(kd => T.obs.some(o => o.kind === kd))) every = false;
  }
  ok([...kinds].every(k => /^near[234]$/.test(k)) && !kinds.has('near1'), `${rides} rides: only close tracks you can jump across, 2-4 of them (${[...kinds].sort().join(', ')})`);
  ok(Math.min(...lens) > 80 && Math.max(...lens) < 100, `a ride lasts about 90 s (${Math.min(...lens).toFixed(0)}-${Math.max(...lens).toFixed(0)} s at its speed)`);
  ok(every, 'every ride has walls, blocks, bars and rockfalls');
  ok(minZ > 5, `tracks never underground (lowest ${minZ.toFixed(0)})`);
  ok(wallsOk, 'every wall and bar has a free track next to it');
  ok(sorted, 'obstacles in order');
  // test 17 (the user: rides were too flat): loops and spirals like Coin Run's, more with the area; no track runs into
  // another part of itself; nothing to dodge on them; lanes keep their sides upside down
  { const per = [], clean = []; let clear = true, noObs = true, sides = true;
    for (let zi = 0; zi < 7; zi++) { let n = 0;
      for (const k of [0, 1]) { const b = seg(zi, k), T = b.tracks[0]; n += T.shows.length;
        if (T.obs.some(o => T.shows.some(f => o.s > f.s0 - 50 && o.s < f.s1 + 50))) noObs = false;
        const pts = []; for (let s = 0; s < T.L; s += 20) { const nn = X.blastN(T, s); for (let j = 0; j < nn; j++) pts.push({ s, q: X.blastPt(T, s, X.blastLaneLat(T, s, j), 0) }); }
        for (let a = 0; a < pts.length; a += 3) for (let c = a + 1; c < pts.length; c++) { if (Math.abs(pts[a].s - pts[c].s) < 500) continue; const A = pts[a].q, B = pts[c].q; if (Math.hypot(A.x - B.x, A.y - B.y) < 40 && Math.abs(A.z - B.z) < 90) clear = false; }
        const lp = T.shows.find(f => f.kind === 'loop');
        if (lp) { const sm = (lp.s0 + lp.s1) / 2, top = X.blastPt(T, sm, 0, 0), l = X.blastPt(T, sm, -60, 0), r = X.blastPt(T, sm, 60, 0), l0 = X.blastPt(T, lp.s0 - 30, -60, 0), r0 = X.blastPt(T, lp.s0 - 30, 60, 0);
          const side0 = (r0.x - l0.x) * -Math.sin(0) + (r0.y - l0.y), side1 = (r.x - l.x) * (r0.x - l0.x) + (r.y - l.y) * (r0.y - l0.y);
          if (!(top.uz < -0.5 && side1 > 0)) sides = false; }
      }
      per.push(n);
    }
    ok(per[0] >= 2 && per[6] > per[0] && per.every((n, i) => i === 0 || n >= per[i - 1] - 2), `show pieces on two rides an area: ${per.join(', ')} (plains → space)`);
    ok(clear, 'no ride runs into another part of itself (loops, spirals, hills)');
    ok(noObs, 'nothing to dodge on a loop or spiral');
    ok(sides, 'upside down at a loop\'s top, the lanes keep their sides'); }
  const plan = G.advPlan(7, 2);
  ok(plan.join() === 'maze,glide,hunt,boss' && BLAST.segs === 4, `an area: ${plan.join(', ')}`);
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
  let bar = null, bz = 0; for (let zi = 0; zi < 7 && !bar; zi++) { bar = find(seg(zi, 0), 'beam', o => X.blastN(seg(zi, 0).tracks[0], o.s - 400) === X.blastN(seg(zi, 0).tracks[0], o.s)); bz = zi; }
  const lean = (l, j) => { const bb = seg(bz, 0); bb.p.s = bar.s - 400; bb.p.lane = bar.lane; bb.p.v = BLAST.v; ride(bb, bar.s + 20, b3 => ({ ...none, lean: l, jump: j && bar.s - b3.p.s < 60 })); return hits(bb, 'beam').length; };
  ok(lean(0) === 1 && lean(-bar.side) === 0 && lean(bar.side) === 1 && lean(0, true) === 1, 'a bar: a crash unless you lean away from it (leaning into it or jumping doesn\'t help)');
  // a falling thing: hits at full speed, missed by braking when it starts to fall
  let dr = null, dz = 0; for (let zi = 0; zi < 7 && !dr; zi++) { dr = find(seg(zi, 1), 'drop', o => X.blastN(seg(zi, 1).tracks[0], o.s - 700) === X.blastN(seg(zi, 1).tracks[0], o.s)); dz = zi; }
  const drop = brake => { const bb = seg(dz, 1); bb.p.s = dr.s - 700; bb.p.lane = dr.lane; bb.p.v = BLAST.v; ride(bb, dr.s + 60, b3 => ({ ...none, brake: brake && b3.drops.has(dr.id) })); return hits(bb, 'drop').length; };
  ok(drop(false) === 1 && drop(true) === 0, 'a rockfall: hits you at full speed, misses if you brake as it starts to fall');
}
// ---- health rules ----
{
  const b = seg(0, 0); quiet(b);
  X.blastHurt(b, 0, 'wall', true); const d1 = 100 - b.c.hp; b.p.inv = 0;
  b.c.aug.bumper = { lvl: 6, val: 99 }; S.G.blastPick; const b2 = seg(0, 0, { ch: b.c }); b2.c.hp = 100; X.blastHurt(b2, 0, 'wall', true);
  ok(d1 === BLAST.env && 100 - b2.c.hp === BLAST.envMin, `a crash costs ${d1}; with Bumpers maxed it costs ${100 - b2.c.hp} (never under ${BLAST.envMin})`);
  const b3 = seg(0, 0); b3.c.shield = 10; X.blastHurt(b3, 6, 'walker'); const sh1 = b3.c.shield, hp1 = b3.c.hp; b3.p.inv = 0; X.blastHurt(b3, 0, 'block', true);
  ok(sh1 < 10 && hp1 === 100 && Math.abs(b3.c.hp - (100 - BLAST.env + sh1)) < 1e-9 && b3.c.shield === 0, 'the shield takes any damage first, crashes too (test 16)');
  ok(X3T.advShieldMax({ ...G.advNewChar(), aug: { overshield: { lvl: 6, val: 99 } } }) === BLAST.shieldTop && BLAST.shieldTop === 25, 'the shield holds 25 at most, whatever the augments');
  const kill = (b, n) => { for (let i = 0; i < n; i++) { const f = X.blastSpawn(b, 'walker', { at: { x: 0, y: 0, z: 0 } }); X.blastKill(b, f); } };
  const b4 = seg(0, 0, { ch: { ...G.advNewChar(), items: { dmg: 0, hp: 0, power: 0, cap: 0, shield: 8 } } }); quiet(b4); kill(b4, 5);
  ok(b4.c.shield === BLAST.shieldMax, `kills add shield (the shop's Shield generator), up to ${BLAST.shieldMax}`);
  { const g2 = { ...G.advNewChar(), items: { dmg: 0, hp: 0, power: 0, cap: 0, shield: 2 } }, a2 = { ...g2, aug: { shieldamp: { lvl: 1, val: 0.4 } } }, b0 = seg(0, 0, {}), b5 = seg(0, 0, { ch: g2 }), b6 = seg(0, 0, { ch: a2 });
    [b0, b5, b6].forEach(quiet); kill(b0, 1); kill(b5, 1); kill(b6, 1);
    ok(b0.c.shield === 0 && b5.c.shield === 1 && Math.abs(b6.c.shield - 1.4) < 1e-9, `Shield generator: 0.5 shield a kill per purchase (2 bought: ${b5.c.shield}); Shield amplifier +40%: ${b6.c.shield.toFixed(1)}`);
    const pr = []; const g3 = G.advNewChar(); g3.coins = 1e6; for (let i = 0; i < 9; i++) pr.push(G.advBuy(g3, 'shield')); ok(pr.filter(Boolean).length === 8, 'the Shield generator can be bought 8 times'); }
  { const old = seg(0, 0, { ch: { ...G.advNewChar(), aug: { shield: { lvl: 2, val: 1.5 } } } }); ok(!old.c.aug.shield && old.c.aug.shieldamp && old.c.aug.shieldamp.lvl === 2, 'an old save\'s Soul shield becomes Shield amplifier'); }
  const b5 = seg(0, 0, { ch: { ...G.advNewChar(), hp: 10, aug: { regen: { lvl: 6, val: 9 } } } }); quiet(b5); step(b5, none, 5);
  ok(Math.abs(b5.c.hp - 10 - 5 * BLAST.regenMax) < 0.5, `Self repair mends at most ${BLAST.regenMax} a second (+${(b5.c.hp - 10).toFixed(1)} in 5 s)`);
  ok(!X.BLAST_UP.leech, 'no vampire augment');
}
// ---- augments: slots, levels, Mastery ----
{
  const b = seg(0, 0), ids = Object.keys(X.BLAST_UP);
  for (const id of ids.slice(0, 10)) b.c.aug[id] = { lvl: 1, val: X.BLAST_UP[id].vals[0] };
  let onlyHave = true; for (let i = 0; i < 40; i++) for (const c of X.blastCards(b)) if (!c.id.includes(':') && !b.c.aug[c.id]) onlyHave = false;
  ok(onlyHave, `with ${BLAST.slots} augments, the cards only offer those`);
  for (const id of ids.slice(0, 10)) b.c.aug[id].lvl = 3;
  ok(X.blastCards(b).length === 0, 'with all of them at level 3, no cards (coins instead)');
  const c = { ...G.advNewChar(), coins: 1e5 }; let buys = 0; while (G.advBuy(c, 'cap')) buys++;
  ok(buys === 3 && G.blastCap(c) === BLAST.cap.max, `Mastery: bought ${buys} times, augments up to level ${G.blastCap(c)}`);
  b.c.items.cap = 3; ok(X.blastCards(b).length > 0, 'with Mastery the cards come back (levels 4-6)');
  const pr = []; for (let i = 0; i < 3; i++) { pr.push(X.advPrice(c, 'dmg')); G.advBuy(c, 'dmg'); }
  ok(pr.join() === '100,200,300', `an item's upgrades cost ${pr.join(', ')}`);
}
// ---- augments with tags: weapon types and summons are augments too (test 12, the user's design) ----
{
  const X3 = new Function(src + 'return { blastFire, blastCardAfter, advNorm, blastSp, blastGunEvery, BLAST_TAGS, advTagCount, blastCanReroll, blastReroll, advShieldMax, advCritMul, blastKill, blastCritRoll, blastRateBonus, advPrice, advTakeMul, blastDamage, advMaxHp, advDmgMul };')();
  const arena = (ch = {}) => { const b = seg(0, 0, { ch: { ...G.advNewChar(), ...ch } }); quiet(b); b.tracks[0].obs.length = 0; b.p.s = 2000; return b; };
  const crowd = (b, n, d = 150) => { const me = X.blastPt(b.tracks[0], 2000, 0), out = []; for (let i = 0; i < n; i++) { const f = X.blastSpawn(b, 'walker', { at: { x: me.x + d + i * 25, y: me.y + (i % 2 ? 30 : -30), z: 0 } }); f.hp = f.max = 1e6; out.push(f); } return { me, out }; };
  ok(!X.BLAST_UP.multi && !X3.advNorm({ ...G.advNewChar(), aug: { multi: { lvl: 2, val: 1 } } }).aug.multi, 'no Twin guns (the Shotgun shoots more); old saves drop it');
  ok(Object.values(X.BLAST_UP).every(U => X3.BLAST_TAGS[U.tag]), 'every augment has a tag');
  ok(Math.abs(X3.blastCardAfter({ ...G.advNewChar(), aug: { rate: { lvl: 1, val: 0.14 } } }, { id: 'rate', tier: 2 }) - 0.38) < 1e-9, 'a card shows the total you\'ll have after picking it');
  // weapons (each adds its effect)
  const fire = w => { const bb = arena({ aug: w ? { [w]: { lvl: 2, val: 3 } } : {} }); G.advStats(bb); const { me, out } = crowd(bb, 6, 120); bb.shots.length = 0; X3.blastFire(bb, me, 0, 1); return { bb, out }; };
  const basic = fire(null), sg = fire('shotgun'), bz = fire('bazooka'), st = fire('staff'), fl = fire('flame');
  ok(basic.bb.shots.length === 1 && sg.bb.shots.length === 1 + X3.blastSp.pellets(3), `Shotgun: ${sg.bb.shots.length} shots a volley (the basic gun: 1)`);
  ok(bz.bb.shots[0].boom > 0 && X3.blastGunEvery(bz.bb) > X3.blastGunEvery(basic.bb), 'Bazooka: shots explode, and it fires slower');
  ok(st.bb.shots[0].chain === X3.blastSp.jumps(3), `Staff: lightning jumps on to ${st.bb.shots[0].chain} more`);
  ok(fl.bb.shots[0].burn > 0, 'Flamethrower: shots carry burning');
  { const two = arena({ aug: { staff: { lvl: 1, val: 2 }, bazooka: { lvl: 1, val: 2 } } }); G.advStats(two); const { me } = crowd(two, 3, 120); two.shots.length = 0; X3.blastFire(two, me, 0, 1);
    ok(two.shots[0].chain > 0 && two.shots[0].boom > 0, 'two weapon types stack (lightning that explodes)'); }
  { const bb = arena({ aug: { staff: { lvl: 2, val: 3 } } }); G.advStats(bb); const { me, out } = crowd(bb, 4, 120); bb.shots.length = 0; X3.blastFire(bb, me, 0, 1); for (let k = 0; k < 60; k++) { bb.p.gunT = 1e9; G.blastStep(bb, none, STEP); }
    const dmg = out.map(f => f.max - f.hp).filter(x => x > 0).sort((a, c) => c - a); ok(dmg.length >= 3 && Math.abs(dmg[1] / dmg[0] - 0.75) < 0.02 && Math.abs(dmg[2] / dmg[1] - 0.75) < 0.02, `Staff: each jump does 25% less (${dmg.map(x => x.toFixed(2)).join(', ')})`); }
  { const bb = arena({ aug: { sword: { lvl: 2, val: 3 } } }); G.advStats(bb); const { out } = crowd(bb, 4, 60); for (let k = 0; k < 120; k++) { bb.p.gunT = 1e9; G.blastStep(bb, none, STEP); }
    ok(out.filter(f => f.hp < f.max).length >= X3.blastSp.swordHits, `Sword: the dog slashes monsters close by (${out.filter(f => f.hp < f.max).length} hurt in 1 s, the gun held)`); }
  { const bb = arena({ aug: { flame: { lvl: 2, val: 3 } } }); G.advStats(bb); const { me, out } = crowd(bb, 3, 120); for (const f of out) { f.hp = f.max = 1e6; }
    out[0].burn = 5; out[0].burnT = 3; for (let k = 0; k < 120 * 1.5; k++) { bb.p.gunT = 1e9; G.blastStep(bb, none, STEP); }
    ok(out[0].hp < out[0].max - 4 && out.slice(1).some(f => f.hp < f.max), 'Flamethrower: burning hurts over time and spreads to a monster nearby'); }
  // the cards: three different tags, at most 2 of a tag, weapons and summons from levels 2 / 3
  const c2 = { ...G.advNewChar(), level: 10 }; const b2 = seg(0, 0, { ch: c2 }); b2.level = 10; let distinct = true, seen = new Set();
  for (let i = 0; i < 300; i++) { const cs = X.blastCards(b2); if (new Set(cs.map(k => X.BLAST_UP[k.id].tag)).size !== cs.length) distinct = false; cs.forEach(k => seen.add(k.id)); }
  ok(distinct, 'the 3 cards are always of 3 different tags');
  ok(seen.size === Object.keys(X.BLAST_UP).length, `every augment turns up (${seen.size})`);
  b2.c.aug = { sword: { lvl: 1, val: 1 }, flame: { lvl: 1, val: 1 }, fairy: { lvl: 1, val: 1 }, drone: { lvl: 1, val: 1 } }; let other = false;
  for (let i = 0; i < 300; i++) for (const k of X.blastCards(b2)) if (['weapon', 'summon'].includes(X.BLAST_UP[k.id].tag) && !b2.c.aug[k.id]) other = true;
  ok(!other && X3.advTagCount(b2.c, 'weapon') === 2, 'at most 2 of a tag: with two weapons and two summons no new ones are offered');
  const lo = seg(0, 0, {}); lo.level = 1; let early = false; for (let i = 0; i < 200; i++) for (const k of X.blastCards(lo)) if (X.BLAST_UP[k.id].from) early = true;
  ok(!early, 'no weapon types or summons on the first cards');
  { const l3 = seg(0, 0, {}); let s3 = true, w5 = true; for (let i = 0; i < 200; i++) { l3.level = 3; l3.cardLvl = 3; if (!X.blastCards(l3).some(k => X.BLAST_UP[k.id].tag === 'summon')) s3 = false; l3.level = 5; l3.cardLvl = 5; if (!X.blastCards(l3).some(k => X.BLAST_UP[k.id].tag === 'weapon')) w5 = false; }
    ok(s3 && w5, 'level 3 cards always offer a summon, level 5 cards a weapon (rerolls too)'); }
  // reroll: once a level up, three new cards, not when the 10 slots are full
  b2.choice = X.blastCards(b2); b2.rerolls = BLAST.rerolls; const before = JSON.stringify(b2.choice);
  ok(X3.blastReroll(b2) && b2.choice.length === 3 && !X3.blastCanReroll(b2) && JSON.stringify(b2.choice) !== before, 'a reroll deals 3 new cards, once a level up');
  const fullC = { ...G.advNewChar(), level: 20 }; fullC.aug = {}; Object.keys(X.BLAST_UP).filter(k => !X.BLAST_UP[k].from).slice(0, 10).forEach(k => fullC.aug[k] = { lvl: 1, val: X.BLAST_UP[k].vals[0] });
  const bf = seg(0, 0, { ch: fullC }); bf.choice = X.blastCards(bf); bf.rerolls = 1; ok(!X3.blastCanReroll(bf), 'no reroll once all 10 augments are fixed');
  // Frenzy, Rage, Brutal crits, Overshield
  { const bb = arena({ aug: { frenzy: { lvl: 1, val: 3 } } }); G.advStats(bb); const e0 = X3.blastGunEvery(bb); for (let i = 0; i < 3; i++) { const f = X.blastSpawn(bb, 'walker', { at: { x: 0, y: 0, z: 0 } }); X3.blastKill(bb, f); }
    const e3 = X3.blastGunEvery(bb); for (let k = 0; k < 120 * 3.5; k++) G.blastStep(bb, none, STEP);
    ok(Math.abs(e0 / e3 - 1.3) < 1e-6 && Math.abs(X3.blastGunEvery(bb) - e0) < 1e-9, `Frenzy: 3 kills = fire rate ×${(e0 / e3).toFixed(2)}, gone after 3 s`); }
  { const bb = arena({ aug: { rage: { lvl: 1, val: 1 } }, hp: 50 }); G.advStats(bb); G.blastStep(bb, none, STEP); const miss = G.advMaxHp(bb.c) - bb.c.hp;
    ok(Math.abs(bb.p.dmgNow / bb.p.dmgAll - (1 + miss / 100)) < 0.01, `Rage: ${Math.round(miss)} health missing = damage ×${(bb.p.dmgNow / bb.p.dmgAll).toFixed(2)}`); }
  ok(X3.advCritMul({ ...G.advNewChar(), aug: { brutal: { lvl: 1, val: 0.5 } } }) === 2.5 && X3.advShieldMax({ ...G.advNewChar(), aug: { overshield: { lvl: 1, val: 7 } } }) === BLAST.shieldMax + 7, 'Brutal crits ×2.5, Overshield holds 7 more');
  // test 24: damage types; every level of an augment of a type adds 10% to that type's damage; the gun takes its strongest weapon's type
  { const T4 = new Function(src + 'return { advElMul, advGunEl, BLAST_EL };')();
    const one = { ...G.advNewChar(), aug: { flame: { lvl: 3, val: 3 } } }, three = { ...G.advNewChar(), aug: { flame: { lvl: 3, val: 3 }, bazooka: { lvl: 3, val: 3 }, brakeshock: { lvl: 3, val: 5 } } };
    ok(Math.abs(T4.advElMul(one, 'fire') - 1.3) < 1e-9 && Math.abs(T4.advElMul(three, 'fire') - 1.9) < 1e-9 && T4.advElMul(three, 'lightning') === 1, 'damage types: one fire augment at level 3 = fire ×1.3, three = ×1.9; lightning untouched');
    ok(T4.advGunEl(G.advNewChar()) === 'physical' && T4.advGunEl(three) === 'fire' && T4.advGunEl({ ...G.advNewChar(), aug: { staff: { lvl: 1, val: 3 }, flame: { lvl: 1, val: 1 } } }) === 'lightning', 'the gun is physical, or its strongest weapon\'s type');
    const fireDmg = aug => { const bb = arena({ aug }); G.advStats(bb); const { me, out } = crowd(bb, 1, 120); bb.shots.length = 0; X3.blastFire(bb, me, 0, 1); return bb.shots[0].d; };
    ok(fireDmg(three.aug) / fireDmg(one.aug) > 1.4, `stacking fire augments: a gun shot does ${(fireDmg(three.aug) / fireDmg(one.aug)).toFixed(2)}× as much with three as with one`); }
  // test 25 (the user's design, after Hades): what each type does
  { const T5 = new Function(src + 'return { blastDamage, blastIgnite };')(), E = BLAST.elem;
    const two = aug => { const bb = arena({ aug }); G.advStats(bb); const { out } = crowd(bb, 2, 100); out.forEach(f => { f.hp = f.max = 1e6; }); return { bb, out }; };
    { const { bb, out } = two({}); out[0].shock = 1; out[1].shock = 1; T5.blastDamage(bb, out[0], 10, false, 'lightning');
      ok(Math.abs(out[1].max - out[1].hp - 10 * E.arc) < 1e-6 && out[0].shock === 2, `lightning: a hit on a shocked monster arcs ${Math.round(E.arc * 100)}% to another shocked one, and shocks stack`); }
    { const { bb, out } = two({}); T5.blastDamage(bb, out[0], 10, false, 'cold'); T5.blastDamage(bb, out[0], 10, false, 'cold'); const h = out[0].max - out[0].hp;
      ok(out[0].chill === 2 && Math.abs(h - (10 + 10 * (1 + E.chillDmg))) < 1e-6, `cold: each hit chills (2 chills), and a chilled monster takes ${Math.round(E.chillDmg * 100)}% more from cold`); }
    { const run = n => { const { bb, out } = two({}); const f = out[0]; ['flame', 'bazooka', 'brakeshock'].slice(0, n).forEach(sr => T5.blastIgnite(bb, f, 2, sr)); for (let k = 0; k < 120; k++) { bb.p.gunT = 1e9; G.blastStep(bb, none, STEP); } return f.max - f.hp; };
      const a1 = run(1), a3 = run(3); ok(a3 / a1 > 1 + 2 * E.burnStack - 0.1, `fire: three different burn sources burn ${(a3 / a1).toFixed(1)}× as hard as one`); }
    { const bb = arena({ aug: { storm: { lvl: 1, val: 3 } } }); G.advStats(bb); const { out } = crowd(bb, 2, 60); out.forEach(f => { f.hp = f.max = 1e6; }); out[0].shock = 3; bb.p.novaT = 0; G.blastStep(bb, none, STEP);
      const d0 = out[0].max - out[0].hp, d1 = out[1].max - out[1].hp; ok(out[0].shock <= 1 && d0 > d1 * (1 + 3 * E.detonate) * 0.8, `the Storm cloud detonates shocks (and its own hit leaves one): ${d0.toFixed(1)} on a 3-shock monster vs ${d1.toFixed(1)}`); }
    { const slow = c => { const bb = arena({}); G.advStats(bb); bb.spawnAcc = -1e9; const me = X.blastPt(bb.tracks[0], 2000, 0); const f = X.blastSpawn(bb, 'walker', { at: { x: me.x + 600, y: me.y, z: 0 } }); f.hp = f.max = 1e6; f.chill = c; f.chillT = 99; const x0 = Math.hypot(f.x - me.x, f.y - me.y); G.blastStep(bb, none, STEP); return x0 - Math.hypot(f.x - me.x, f.y - me.y); };
      ok(slow(3) < slow(0) * 0.7, 'cold: chilled monsters close in slower'); }
    { const bb = arena({ aug: { frostsprite: { lvl: 1, val: 3 } } }); G.advStats(bb); const { out } = crowd(bb, 2, 100); out.forEach(f => { f.hp = f.max = 1e6; }); bb.p.frostT = 0; G.blastStep(bb, none, STEP);
      ok(out.every(f => f.chill === 1 && f.hp < f.max), 'the Frost sprite blasts and chills the nearest monsters'); }
    ok(X.BLAST_UP.frost.tag === 'weapon' && X.BLAST_UP.frostsprite.tag === 'summon', 'cold has a weapon (Ice blaster) and a summon (Frost sprite)'); }
  // test 15: base crits, more crit / damage / defense / health / shield / rate / brake / utility augments (five or so a tag)
  { const counts = {}; for (const U of Object.values(X.BLAST_UP)) counts[U.tag] = (counts[U.tag] || 0) + 1;
    ok(Object.values(counts).every(n => n >= 5), `every tag has at least 5 augments (${Object.entries(counts).map(([k, n]) => k + ' ' + n).join(', ')})`); }
  const mk = (aug, ch = {}) => { const bb = arena({ aug, ...ch }); G.advStats(bb); return bb; };
  { const bb = mk({}); let n = 0; for (let i = 0; i < 4000; i++) if (X3.blastCritRoll(bb, null) > 1) n++;
    ok(Math.abs(n / 4000 - BLAST.crit) < 0.02 && X3.blastCritRoll(mk({ fate: { lvl: 1, val: 0 } }), null) >= 1, `base crits: ${(n / 40).toFixed(1)}% of attacks, ×${bb.p.critMul}`); }
  { const bb = mk({ fate: { lvl: 1, val: 0.6 } }); const r = []; for (let i = 0; i < 8; i++) r.push(X3.blastCritRoll(bb, null));
    ok(r[3] === bb.p.critMul + 0.6 && r[7] === bb.p.critMul + 0.6, `Fatal destiny: every 4th attack is a crit for ×${r[3]}`); }
  { const bb = mk({ fate: { lvl: 1, val: 0.4 }, critshield: { lvl: 1, val: 1 } }); bb.c.shield = 0; for (let i = 0; i < 4; i++) X3.blastCritRoll(bb, null);
    ok(bb.c.shield >= 1, 'Crit to live: a crit restores shield'); }
  { const el = { kind: 'elite' }, bb = mk({ deadeye: { lvl: 1, val: 0.4 } }); let n = 0; for (let i = 0; i < 3000; i++) if (X3.blastCritRoll(bb, el) > 1) n++;
    ok(Math.abs(n / 3000 - (BLAST.crit + 0.4)) < 0.03, `Deadeye: ${(n / 30).toFixed(0)}% crits on elites`); }
  { const c0 = G.advNewChar(), c1 = { ...G.advNewChar(), aug: { berserk: { lvl: 1, val: 0.25 } } };
    ok(X3.advMaxHp(c1) === X3.advMaxHp(c0) / 2 && Math.abs(X3.advDmgMul(c1) / X3.advDmgMul(c0) - 1.25) < 1e-9, 'Berserker: +25% damage, half the max health'); }
  { const c1 = { ...G.advNewChar(), aug: { turtle: { lvl: 1, val: 0.2 } } };
    ok(X3.advDmgMul(c1) === X3.advDmgMul(G.advNewChar()) / 2 && Math.abs(X3.advTakeMul(c1) - 0.8) < 1e-9, 'Turtle shell: deal half, take 20% less');
    const hit = aug => { const bb = mk(aug); bb.c.hp = 100; X.blastHurt(bb, 0, 'wall', true); return 100 - bb.c.hp; };
    ok(Math.abs(hit({ turtle: { lvl: 1, val: 0.2 } }) - 0.8 * hit({})) < 1e-6 && X.BLAST_UP.turtle.top === 0.66, 'Turtle shell counts against crashes too (at most 66% less)'); }
  { const bb = mk({ retal: { lvl: 1, val: 1 } }); const { out } = crowd(bb, 1, 100); bb.c.hp = 100; X.blastHurt(bb, 5, 'elite');
    ok(out[0].hp < out[0].max, 'Retaliation: what hurts you is hit back'); }
  { const bb = mk({ revive: { lvl: 1, val: 0.3 } }); bb.c.hp = 1; bb.p.inv = 0; X.blastHurt(bb, 0, 'wall', true); const up1 = !bb.dead && Math.abs(bb.c.hp - 0.3 * X3.advMaxHp(bb.c)) < 1e-6;
    bb.c.hp = 1; bb.p.inv = 0; X.blastHurt(bb, 0, 'wall', true); ok(up1 && bb.dead, 'Second wind: back up with 30% once a stage, out the second time'); }
  { const bb = mk({ dodge: { lvl: 1, val: 0.5 } }); let n = 0; for (let i = 0; i < 400; i++) { bb.p.inv = 0; bb.c.hp = 1e6; if (X.blastHurt(bb, 1, 'elite')) n++; }
    ok(n > 150 && n < 250, `Evasion 50%: ${n} of 400 monster hits landed`); }
  { const bb = mk({ execute: { lvl: 1, val: 0.5 } }); const { out } = crowd(bb, 2, 100); out[0].hp = 0.2 * out[0].max; const h0 = out[0].hp, h1 = out[1].hp; X3.blastDamage(bb, out[0], 10, false); X3.blastDamage(bb, out[1], 10, false);
    ok(Math.abs((h0 - out[0].hp) - 15) < 1e-6 && Math.abs((h1 - out[1].hp) - 10) < 1e-6, 'Executioner: +50% on monsters under 30% health'); }
  { const bb = mk({ adren: { lvl: 1, val: 0.3 }, steady: { lvl: 1, val: 0.2 } }); bb.time = 10; bb.p.hurtAt = 9; bb.c.hp = X3.advMaxHp(bb.c);
    const a = X3.blastRateBonus(bb); bb.c.hp = 1; const b2 = X3.blastRateBonus(bb); bb.p.hurtAt = 0; const c2 = X3.blastRateBonus(bb);
    ok(a === 0 && Math.abs(b2 - 0.3) < 1e-9 && Math.abs(c2 - 0.5) < 1e-9, 'Adrenaline under half health, Steady aim after 3 s unhurt'); }
  { const bb = mk({ warmup: { lvl: 1, val: 0.1 } }); const { out } = crowd(bb, 1, 120); for (let k = 0; k < 120 * 6; k++) G.blastStep(bb, none, STEP);
    ok(Math.abs(X3.blastRateBonus(bb) - 0.5) < 0.02, `Hot barrel: +${Math.round(X3.blastRateBonus(bb) * 100)}% after 5 s of shooting`); }
  { const bb = mk({ brakeheal: { lvl: 1, val: 6 }, brakerate: { lvl: 1, val: 0.5 } }); bb.c.hp = 50; G.blastStep(bb, { ...none, brake: true }, STEP);
    const r1 = X3.blastRateBonus(bb); for (let k = 0; k < 120 * 2.2; k++) G.blastStep(bb, none, STEP);
    ok(Math.abs(bb.c.hp - 56) < 0.01 && r1 === 0.5 && X3.blastRateBonus(bb) === 0, 'Brake mend and Brake trigger (2 s)'); }
  { const bb = mk({ shieldregen: { lvl: 1, val: 0.5 } }); bb.c.shield = 0; bb.p.hurtAt = bb.time - 3; for (let k = 0; k < 120 * 4; k++) G.blastStep(bb, none, STEP);
    ok(bb.c.shield > 1.5, `Recharge: shield ${bb.c.shield.toFixed(1)} after 4 s unhurt`); }
  { const bb = mk({ shieldbash: { lvl: 1, val: 6 } }); const { out } = crowd(bb, 1, 60); bb.c.shield = 1; bb.c.hp = 1e6; X.blastHurt(bb, 50, 'elite');
    ok(out[0].hp < out[0].max, 'Shield bash: the shield breaking blasts monsters near you'); }
  { const bb = mk({ shieldspike: { lvl: 1, val: 2 } }); const { out } = crowd(bb, 1, 60); out[0].latch = true; bb.c.shield = 5; bb.c.hp = 1e6; for (let k = 0; k < 60; k++) G.blastStep(bb, none, STEP);
    ok(out[0].hp < out[0].max, 'Spiked shield: monsters on you take damage while you have shield'); }
  { const c1 = { ...G.advNewChar(), aug: { ironwill: { lvl: 1, val: 0.3 } } }; const full = X3.advTakeMul(c1); c1.hp = 10;
    ok(full === 1 && Math.abs(X3.advTakeMul(c1) - 0.7) < 1e-9, 'Iron will: 30% less damage under 30% health'); }
  ok(X3.advPrice({ ...G.advNewChar(), aug: { discount: { lvl: 1, val: 0.2 } } }, 'dmg') === 80, 'Bargain: the shop is cheaper');
  { const bb = mk({ coinheal: { lvl: 1, val: 1 } }); bb.c.hp = 10; bb.tracks[0].coins.length = 0; bb.tracks[0].coins.push({ id: 9e6, s: 2010, lane: bb.p.lane }); for (let k = 0; k < 30; k++) G.blastStep(bb, none, STEP);
    ok(bb.c.hp >= 11 - 1e-6, 'Coin snack: a coin mends'); }
  // summons: the fairy mends
  const fy = arena({ aug: { fairy: { lvl: 1, val: 2 } }, hp: 50 }); G.advStats(fy); for (let k = 0; k < 120 * 10; k++) G.blastStep(fy, none, STEP);
  ok(fy.c.hp > 50 + X3.blastSp.fairyHeal(2) - 0.1, `Healing fairy: 50 → ${fy.c.hp.toFixed(0)} health in 10 s`);
  // jump augments: a jump across counts as a jump
  const hopHeal = arena({ aug: { jumpheal: { lvl: 1, val: 5 } }, hp: 50 }); hopHeal.tracks[0].layouts = [{ s0: 0, s1: 1e9, n: 3, g: BLAST.gap, kind: 'near' }]; hopHeal.tracks[0].trans = []; hopHeal.p.lane = 1;
  for (let k = 0; k < 120; k++) G.blastStep(hopHeal, { ...none, hop: k === 0 ? 1 : 0 }, STEP);
  ok(hopHeal.p.lane === 2 && Math.abs(hopHeal.c.hp - 55) < 0.01, 'Bounce back: a jump across mends you too');
  const pc = arena({ aug: { pounce: { lvl: 1, val: 1 } } }); crowd(pc, 1); pc.p.gunT = 1e9; G.blastStep(pc, { ...none, jump: true }, STEP); G.blastStep(pc, none, STEP);
  ok(pc.shots.length > 0, 'Pounce: a jump fires a free volley');
  const bg = arena({ aug: { brakeguard: { lvl: 1, val: 3 } } }); G.blastStep(bg, { ...none, brake: true }, STEP); ok(bg.c.shield === 3, 'Brake guard: braking gives shield');
  // old saves: the weapon type and summon become augments; the special power a summon; Explosive shots the Bazooka
  const o1 = X3.advNorm({ ...G.advNewChar(), special: { id: 'nova', lvl: 3, n: 2 }, aug: { splash: { lvl: 2, val: 50 } } });
  const o2 = X3.advNorm({ ...G.advNewChar(), weapon: { id: 'staff', lvl: 3, n: 2 }, summon: { id: 'drone', lvl: 2, n: 1 } });
  ok(o1.aug.storm && o1.aug.bazooka && !o1.special && !o1.aug.splash && o2.aug.staff.lvl === 2 && o2.aug.staff.val === 3 && o2.aug.drone && !o2.weapon && !o2.summon, 'old saves: weapon type, summon, special power and Explosive shots carry over as augments');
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
// ---- the bosses ----
{
  const X2 = new Function(src + 'return { blastBossOpen, blastBossStep, blastLaneNow };')();
  const boss = (zi, lvl = 12) => { const ch = G.advNewChar(); ch.level = lvl; ch.hp = G.advMaxHp(ch); const b = G.newBlast(321 + zi, zi, ch, { seg: 3, kind: 'boss' }); quiet(b); b.p.s = b.tracks[0].L - 1; G.blastStep(b, none, STEP); for (let k = 0; k < 900 && b.p.fly; k++) G.blastStep(b, none, STEP); return b; };
  let b = boss(0); const B = BLAST.boss;
  ok(b.boss && !b.boss.ranged && b.tracks[1].kind === 'boss', 'plains: the boss stands in the middle of its loop');
  b.p.lane = (b.inner + 1) % 3 === 1 ? 1 : 1; b.p.lane = 1; const open1 = X2.blastBossOpen(b); b.p.lane = b.inner; const open2 = X2.blastBossOpen(b);
  ok(!open1 && open2, 'only the dog on the innermost track can hit it');
  // a bite: on the inner track over 3 s; not if you leave in time
  const bite = leave => { const bb = boss(0); bb.boss.next = 1e9; bb.p.lane = bb.inner; bb.events.length = 0; for (let k = 0; k < 120 * 5; k++) { if (leave && Math.abs(bb.innerT - 2) < 0.01 && bb.p.jump < 0) G.blastStep(bb, { ...none, hop: 1 - bb.p.lane }, STEP); else G.blastStep(bb, none, STEP); } return bb.events.filter(e => e.type === 'hurt' && e.why === 'bite').length; };
  ok(bite(false) >= 1 && bite(true) === 0, `staying on the inner track over ${B.innerFor} s gets you bitten; moving out in time doesn't`);
  // a sweep over all three tracks: jump it
  const sweep = jump => { const bb = boss(0); bb.boss.restUntil = 0; bb.boss.mi = -1; bb.p.lane = 1; bb.events.length = 0;   // (the T-rex's first move is its sweep)
    for (let k = 0; k < 120 * (BLAST.boss.sweepT + 2); k++) { const a = bb.atk; G.blastStep(bb, { ...none, jump: jump && a && a.kind === 'sweep' && a.T - a.t < 0.2 }, STEP); } return bb.events.filter(e => e.type === 'hurt' && e.why === 'sweep').length; };
  ok(sweep(false) === 1 && sweep(true) === 0, 'a sweep over the tracks hits unless you jump as it lands');
  ok(BLAST.boss.sweepT >= 5, `the sweep is announced ${BLAST.boss.sweepT} s ahead`);
  // knocked out in a boss fight: back up in the arena, and so is the boss (Normal and Hard, test 13)
  const ko = hard => { const ch = G.advNewChar(); ch.level = 12; ch.hp = G.advMaxHp(ch); const bb = G.newBlast(321, 0, ch, { seg: 3, kind: 'boss', hard }); quiet(bb); bb.p.s = bb.tracks[0].L - 1; G.blastStep(bb, none, STEP); for (let k = 0; k < 900 && bb.p.fly; k++) G.blastStep(bb, none, STEP);
    bb.boss.hp *= 0.5; bb.c.hp = 1; bb.p.inv = 0; X.blastHurt(bb, 50, 'bite'); const back = bb.p.track === 0 && !bb.boss && bb.tracks[0].L - bb.p.s < 3000, full = bb.c.hp === G.advMaxHp(bb.c);
    for (let k = 0; k < 120 * 15 && !bb.boss; k++) G.blastStep(bb, none, STEP);
    return { dead: bb.dead, full, back, boss: bb.boss && bb.boss.hp === bb.boss.max }; };
  const kn = ko(false), kh = ko(true);
  ok(!kn.dead && kn.full && kn.back && kn.boss && !kh.dead && kh.full && kh.back && kh.boss, 'knocked out by a boss: full health, back on the ride just before the arena, glide in to a fresh boss (Normal and Hard)');
  // bolts at you on the tracks (a ranged boss's rockets, elites) miss if you jump them
  const bolt = jump => { const bb = seg(0, 0, {}); quiet(bb); bb.tracks[0].obs.length = 0; bb.p.s = 2000; const me = X.blastPt(bb.tracks[0], 2000, 0);
    bb.bolts.push({ id: 1, x: me.x + 300, y: me.y, z: 100, t: 0, T: 0.5, dmg: 20, why: 'boss', dodge: true }); const hp0 = bb.c.hp;
    for (let k = 0; k < 90; k++) G.blastStep(bb, { ...none, jump: jump && k === 30 }, STEP); return bb.c.hp < hp0; };
  ok(bolt(false) && !bolt(true), 'a bolt at you on the tracks hits unless you jump it');
  // its monsters give no experience; beating it gives 100 coins
  b = boss(0); const xp0 = b.c.xp, lv0 = b.level; b.c.hp = 1e6; for (let k = 0; k < 120 * 8; k++) { b.p.gunT = 1e9; G.blastStep(b, none, STEP); }
  const harass = b.foes.filter(f => f.noXp); for (const f of harass) X.blastKill(b, f);
  ok(harass.length > 0 && b.c.xp === xp0 && b.level === lv0, `monsters keep coming (${harass.length} in 8 s) and give no experience`);
  const c0 = b.c.coins; X.blastKill(b, b.boss); ok(b.won && b.c.coins - c0 === B.coins, `beating the boss clears the segment and gives ${B.coins} coins`);
  // a ranged boss (Sky City, space): far out; the tank fills by itself; the powered jump; only hit while gliding
  b = boss(5, 30); const T = b.tracks[1];
  ok(b.boss.ranged && Math.hypot(b.boss.x - T.cx, b.boss.y - T.cy) > T.R + 400, 'Sky City: a ranged boss far out of reach of the tracks');
  b.boss.next = 1e9; b.c.hp = 1e6; const t0 = b.time; let early = false;
  for (let k = 0; k < 120 * 40 && b.fuel < B.fuel.time; k++) { const j = k % 240 === 0 && b.time - t0 < B.fuel.time - 1; G.blastStep(b, { ...none, jump: j }, STEP); if (b.p.glide) early = true; }
  ok(!early && b.fuel === B.fuel.time && Math.abs(b.time - t0 - B.fuel.time) < 0.2, `the tank fills by itself in ${(b.time - t0).toFixed(1)} s on the tracks (no flying before)`);
  ok(!X2.blastBossOpen(b), 'on the tracks your gun can\'t reach it');
  G.blastStep(b, { ...none, jump: true }, STEP);
  ok(!!b.p.glide && b.fuel === 0 && X2.blastBossOpen(b), 'with a full tank, Jump launches a powered glide (and now it can be hit)');
  // test 20 (the user: big attacks came with no break): one attack at a time, and a quiet break after each lands
  for (const hard of [false, true]) { const bb = boss(4, 30); bb.hard = hard; bb.c.hp = 1e6; bb.botRng = G.mulberry32(3); let lastLand = -9, ok2 = true, n = 0;
    for (let k = 0; k < 120 * 60 && bb.boss; k++) { G.blastStep(bb, G.blastBot(bb, 0.8), STEP); for (const e of bb.events) if (e.type === 'bossatk' && e.kind !== 'bite' && !e.small) { if (bb.time < lastLand + (hard ? BLAST.boss.rest.hard : BLAST.boss.rest.normal) - 0.02) ok2 = false; lastLand = bb.time + e.T; n++; } bb.events.length = 0; }
    ok(ok2 && n > 3, `${hard ? 'Hard' : 'Normal'} boss: ${n} attacks, each after the last one landed plus a ${hard ? BLAST.boss.rest.hard : BLAST.boss.rest.normal} s break`); }
  // test 22 (the user's design): every boss has its own moves in order; a track strike hits the tracks in its pattern
  // (hop off), a stomp hits all three where you'll be (brake); only the big moves hit hard
  { const seqs = Object.values(BLAST.bossMoves).map(m => m.seq.map(x => x[0] + (x[2] || '')).join(','));
    ok(new Set(seqs).size === seqs.length && Object.values(BLAST.bossMoves).every(m => m.seq.length >= 3 && new Set(m.seq.map(x => x[0])).size === 3), `7 bosses, each its own 3-4 moves of all three kinds (jump, hop, brake): ${seqs.join(' | ')}`);
    const D = BLAST.boss.dmg; ok(D.lob <= 6 && D.bolt <= 3 && Math.min(D.sweep, D.lanes, D.stomp, D.bite) >= 20, 'small lobs and rockets hit lightly, the big moves hard');
    const play = (zi, idx, inp) => { const bb = boss(zi); bb.boss.restUntil = 0; bb.boss.mi = idx - 1; bb.p.lane = 1; bb.c.hp = 1e6; bb.spawnAcc = -1e9; bb.boss.harassT = 1e9; bb.events.length = 0; let hurt = 0;
      for (let k = 0; k < 120 * 6; k++) { G.blastStep(bb, inp(bb), STEP); for (const e of bb.events) if (e.type === 'hurt' && (e.why === 'lanes' || e.why === 'stomp')) hurt++; bb.events.length = 0; } return hurt; };
    const stay = () => none;
    const dodgeLanes = bb => { const nx = bb.blobs.filter(o => o.why === 'lanes').sort((a, c) => (a.T - a.t) - (c.T - c.t)); const hit = nx.length && nx.filter(o => o.step === nx[0].step).map(o => o.lane);
      if (!hit || bb.p.hop || bb.p.cool > 0) return none; const me = bb.p.lane; if (!hit.includes(me)) return none;
      const later = nx.filter(o => o.step === nx[0].step + 1).map(o => o.lane), to = [me - 1, me + 1].filter(l => l >= 0 && l < 3 && !hit.includes(l)).sort((a, c) => later.includes(a) - later.includes(c))[0];
      return to === undefined ? none : { ...none, hop: to - me }; };
    const brk = bb => ({ ...none, brake: bb.blobs.some(o => o.why === 'stomp' && o.T - o.t < 1) });
    ok(play(0, 1, stay) > 0 && play(0, 1, dodgeLanes) === 0, 'STAMPEDE (left, middle, right): staying on a struck track hurts; hopping off each in turn doesn\'t');
    ok(play(0, 2, stay) > 0 && play(0, 2, brk) === 0, 'STOMP (all three tracks): braking as it falls dodges it');
    ok(play(1, 0, stay) > 0 && play(1, 0, dodgeLanes) === 0, 'WEB DROP (outer tracks, then the middle): hop off in turn'); }
  // a boss's small monsters mend you when killed (or add shield when you're full)
  { const bb = boss(0, 10); bb.boss.next = 1e9; bb.boss.harassT = 0; G.blastStep(bb, none, STEP); const m = bb.foes.find(f => f.mend); const mx = G.advMaxHp(bb.c); bb.c.hp = mx / 2; X.blastKill(bb, m);
    const sm = bb.foes.find(f => f.mend) || (bb.boss.harassT = 0, G.blastStep(bb, none, STEP), bb.foes.find(f => f.mend)); const h1 = bb.c.hp; bb.c.hp = mx; bb.c.shield = 0; if (sm) X.blastKill(bb, sm);
    ok(m && m.max < BLAST.foes.walker.hp * 5 && h1 > mx / 2 && (!sm || bb.c.shield > 0), `a boss's small monsters mend you when killed (${Math.round(mx / 2)} → ${Math.round(h1)}), or add shield when you're full`); }
  // the test bot beats the first boss and a ranged one
  const fight = zi => { const ch = G.advNewChar(); ch.level = 10 + 5 * zi; ch.items.dmg = Math.min(8, zi + 1); ch.items.hp = Math.min(8, zi); ch.aug = { rate: { lvl: 2, val: 0.25 + 0.03 * zi }, dmg: { lvl: 2, val: 0.3 + 0.04 * zi } }; ch.aug.staff = { lvl: 2, val: 2 + zi }; ch.aug.drone = { lvl: 2, val: 2 + zi }; ch.hp = G.advMaxHp(ch);   // (built like a run's character by then)
    const bb = G.newBlast(77 + zi, zi, ch, { seg: 3, kind: 'boss' }); bb.botRng = G.mulberry32(5); bb.p.s = bb.tracks[0].L - 400;
    for (let k = 0; k < 120 * 400 && !bb.dead && !bb.won; k++) { if (bb.choice) G.blastPick(bb, 0); G.blastStep(bb, G.blastBot(bb, 1), STEP); } return bb; };
  const f0 = fight(0), f6 = fight(6);
  ok(f0.won && f6.won, `the test bot beats the T-rex (${f0.time.toFixed(0)} s) and the mothership (${f6.time.toFixed(0)} s)`);
}
// ---- the special stages: hunt, Glide'n'dive arena, maze ----
{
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
  // test 25: every augment works in the maze's swarm (statuses, fire-rate and shield augments, retaliation)
  const swarmWith = (augs, secs = 30, hpMul = 1) => { const c2 = G.advNewChar(); c2.hp = 1e6; for (const [id, l] of augs) c2.aug[id] = { lvl: l, val: X.BLAST_UP[id].vals[Math.min(2, l - 1)] };
    const s2 = G.newSwarm(7, 2, false); const ev = {}; let kills = 0, chilled = 0, shocked = 0, multi = 0;
    for (let t2 = 0; t2 < secs; t2 += STEP) { for (const f2 of s2.foes) { if (!f2.big) { f2.big = 1; f2.hp *= hpMul; f2.max *= hpMul; } }
      G.swarmStep(s2, { x: 0, y: 0, z: 30 }, c2, STEP);
      for (const f2 of s2.foes) { if (f2.chill > 0) chilled++; if (f2.shock > 0) shocked++; if (Object.values(f2.burnSrc || {}).filter(x => x > s2.t).length > 1) multi++; }
      for (const e of s2.events.splice(0)) { ev[e.type] = (ev[e.type] || 0) + 1; if (e.type === 'kill') kills++; } }
    return { c: c2, s: s2, ev, kills, chilled, shocked, multi }; };
  const none0 = swarmWith([]), frost = swarmWith([['frost', 2], ['frostsprite', 2]], 30, 4);
  ok(frost.chilled > 0 && none0.chilled === 0, 'maze: cold hits chill the swarm');
  const shk = swarmWith([['staff', 2], ['storm', 2]], 30, 4);
  ok(shk.shocked > 0 && shk.ev.nova > 0, 'maze: lightning shocks and the Storm cloud goes off');
  const fire = swarmWith([['flame', 2], ['bazooka', 2]], 30, 6);
  ok(fire.multi > 0, 'maze: two fire sources burn one monster together');
  { const c3 = G.advNewChar(); c3.hp = 1e6; c3.items.shield = 4; const s3 = G.newSwarm(7, 0, false); let got = 0; for (let t2 = 0; t2 < 30; t2 += STEP) { const sh0 = c3.shield; G.swarmStep(s3, { x: 0, y: 0, z: 30 }, c3, STEP); for (const e of s3.events.splice(0)) if (e.type === 'kill' && c3.shield > sh0) got++; }
    ok(got > 0, 'maze: the Shield generator gives shield a kill'); }
  const fr = swarmWith([['frenzy', 3]], 60), fr0 = swarmWith([], 60);
  ok(fr.kills > fr0.kills, `maze: Frenzy speeds the gun up (${fr0.kills} → ${fr.kills} kills)`);
  const rt = swarmWith([['retal', 3]], 60), rt0 = swarmWith([], 60);
  ok(rt.kills >= rt0.kills, `maze: Retaliation hits back (${rt0.kills} → ${rt.kills} kills)`);
}
// ---- coins: about 300 an area if you take them all ----
{
  let tot = 0;
  for (let k = 0; k < BLAST.segs; k++) { const b = seg(2, k); tot += b.tracks[0].coins.length; }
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
