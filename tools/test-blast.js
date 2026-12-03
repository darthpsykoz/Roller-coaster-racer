#!/usr/bin/env node
// Blast Ride checks: every area's circuit (closed, three tracks that never touch, never underground, glide gaps with
// the far side lower), dodging (a jump or a jump across clears a charger and spit, braking dodges spit, standing
// still gets hit), the glide (updrafts get you over, otherwise you fall, get hurt and are carried across), levelling
// up (three different cards, the game waits, a pick applies), each special power, the bosses (one track always
// clear), balance (a dodging bot clears the plains, doing nothing loses) and determinism.
// Usage: node tools/test-blast.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newBlast, blastStep, blastBot, blastPick, blastTrackFor, blastLaneLat, blastU, blastGapAt, blastHeight, blastSpawn, blastDamage, BLAST, BLAST_UP, pointAt };')();
const { BLAST } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
const calm = b => { b.time = -1e6; BLAST.spawnRate.off = true; };   // (no monsters come: see spawn below)
const run = (b, inp, secs, each) => { for (let k = 0; k < secs * 120 && !b.dead && !b.won; k++) { if (b.choice) G.blastPick(b, 0); G.blastStep(b, typeof inp === 'function' ? inp(k) : inp, STEP); if (each) each(b); } };
const quiet = b => { b.spawnAcc = -1e9; };                            // no monsters come
// circuits
for (let zi = 0; zi < BLAST.zones.length; zi++) {
  const T = G.blastTrackFor(zi), [A, B, C] = T.lanes.map(l => l.pts);
  let minGap = 1e9, minZ = 1e9;
  for (let i = 0; i < A.length; i += 7) {
    minZ = Math.min(minZ, A[i].z);
    for (const [P, Q] of [[A, B], [B, C]]) for (let j = Math.max(0, i - 40); j < Math.min(Q.length, i + 40); j += 2) minGap = Math.min(minGap, Math.hypot(P[i].x - Q[j].x, P[i].y - Q[j].y));
  }
  const closed = Math.hypot(A[0].x - A[A.length - 1].x, A[0].y - A[A.length - 1].y) < 0.01;
  const drop = T.gapList.map(g => T.zAt(g.s0) - T.zAt(g.s1 + 4));
  ok(closed && minGap > BLAST.gap * 0.85 && minZ > 5 && T.gapList.length === BLAST.glide.gaps && drop.every(d => d > 150) && T.gapList.every(g => g.drafts.length >= 2),
     `${T.zone}: a closed circuit ${T.L} round, tracks ≥ ${minGap.toFixed(0)} apart, lowest ${minZ.toFixed(0)} up, ${T.gapList.length} glide gaps (far side ${drop.map(d => d.toFixed(0)).join('/')} lower)`);
}
// a charger coming down your track: hits you unless you jump it or jump across
{ const charge = how => {
    const b = G.newBlast(3, 0), p = b.p; quiet(b); p.s = 600; p.v = BLAST.v;
    b.foes.push({ id: 999, kind: 'charger', s: p.s + 400, lane: 1, hp: 1e9, max: 1e9, r: 13, t: 0 });
    let jumped = false;
    run(b, () => { const f = b.foes.find(o => o.id === 999), t = f ? (f.s - p.s) / (p.v + BLAST.foes.charger.v) : 9; const go = t < 0.3 && !jumped; if (go) jumped = true;
      return { jump: go && how === 'jump', hop: go && how === 'hop' ? 1 : 0 }; }, 3);
    return b.p.hp; };
  ok(charge('none') < 100 && charge('jump') === 100 && charge('hop') === 100, `a charger on your track hits you (health ${charge('none')}); jumping it or jumping across dodges it`); }
// spit: lands where you're going to be; jumping, jumping across or braking dodges it
{ const spit = how => {
    const b = G.newBlast(4, 0), p = b.p; quiet(b); p.s = 600; p.v = BLAST.v;
    const fl = BLAST.foes.spitter.flight;
    b.blobs.push({ s: p.s + p.v * fl, lat: 0, from: { x: 0, y: 0, z: 0 }, t: 0, T: fl, dmg: 12 });
    run(b, k => ({ jump: how === 'jump' && k === Math.round((fl - 0.3) * 120), hop: how === 'hop' && k === Math.round((fl - 0.3) * 120) ? -1 : 0, brake: how === 'brake' }), fl + 0.5);
    return b.p.hp; };
  ok(spit('none') < 100 && spit('jump') === 100 && spit('hop') === 100 && spit('brake') === 100, `spit lands where you'd be (health ${spit('none')}); a jump, a jump across or braking dodges it`); }
// no jumping across off the edge
{ const b = G.newBlast(5, 0), p = b.p; quiet(b); p.s = 600; p.lane = 0;
  run(b, k => ({ hop: k === 2 ? -1 : 0 }), 1);
  const lane0 = p.lane; run(b, k => ({ hop: k === 2 ? 1 : 0 }), 1);
  ok(lane0 === 0 && p.lane === 1, `jumping across: never off the edge (stays on ${lane0 + 1}), and over to the next track (${p.lane + 1})`); }
// glide gaps: riding the updrafts gets you over; away from them you fall, get hurt and are carried across
{ const glide = drafts => {
    const b = G.newBlast(6, 2), p = b.p, g = b.T.gapList[0]; quiet(b); p.s = g.s0 - 300; p.v = BLAST.v;
    const ev = [], W = BLAST.glide.wide, away = [-W, W].sort((x, y) => Math.min(...g.drafts.map(d => Math.abs(d.lat - y))) - Math.min(...g.drafts.map(d => Math.abs(d.lat - x))))[0];   // the side furthest from the updrafts
    run(b, () => { let steer = 0; if (p.air) { const u = G.blastU(b.T, p.s), d = g.drafts.find(d => d.s1 > u + 30), want = drafts ? (d ? d.lat : 0) : away; steer = Math.abs(want - p.air.lat) > 4 ? Math.sign(want - p.air.lat) : 0; } return { steer }; }, 12,
      b => { for (const e of b.events) ev.push(e.type); b.events.length = 0; });
    return { ev, hp: p.hp, past: G.blastU(b.T, p.s) > g.s1 }; };
  const on = glide(true), off = glide(false);
  ok(on.ev.includes('land') && !on.ev.includes('fall') && on.hp === 100, `riding the updrafts you glide across and land (${on.ev.filter(e => e !== 'hit').join(' → ')})`);
  ok(off.ev.includes("fall") && off.ev.includes("back") && off.hp < 100 && off.past, `away from them you fall, are hurt (health ${off.hp}) and carried across (${off.ev.join(" → ")})`); }
// levelling up: kills give experience; a level up waits for a pick of three different cards, and the pick applies
{ const b = G.newBlast(7, 0), p = b.p; quiet(b);
  for (let i = 0; i < 8; i++) { G.blastSpawn(b, 'walker'); const f = b.foes[b.foes.length - 1]; G.blastDamage(b, f, 1e9); }
  G.blastStep(b, {}, STEP);
  const c = b.choice, t0 = b.time; G.blastStep(b, {}, STEP);
  ok(c && c.length === 3 && new Set(c.map(x => x.id)).size === 3 && b.time === t0, `8 kills: level up to ${b.level}, the game waits for a pick of 3 different cards (${c && c.map(x => x.id + ':' + ['silver', 'gold', 'diamond'][x.tier]).join(', ')})`);
  b.choice = [{ id: 'rate', tier: 2 }, { id: 'dmg', tier: 0 }, { id: 'maxhp', tier: 1 }]; G.blastPick(b, 0);
  ok(p.up.rate === G.BLAST_UP.rate.vals[2] && !b.choice, `picking a diamond Rapid fire: fire rate +${p.up.rate * 100}%`); }
// special powers
{ const sp = (id, lvl, secs, setup) => { const b = G.newBlast(8, 0), p = b.p; quiet(b); p.s = 600; p.special = { id, lvl }; if (setup) setup(b); const ev = []; run(b, {}, secs, b => { for (const e of b.events) ev.push(e.type); b.events.length = 0; }); return { b, ev }; };
  const near = (b, n, hp = 1e9) => { for (let i = 0; i < n; i++) { G.blastSpawn(b, 'walker'); const f = b.foes[b.foes.length - 1]; const q = G.pointAt(b.T.centre, b.p.s + 20 * i); f.x = q.x + 30; f.y = q.y + 30; f.z = 0; f.hp = f.max = hp; } };
  const sh = sp('shield', 1, 0.2, b => b.foes.push({ id: 900, kind: 'charger', s: b.p.s + 12, lane: 1, hp: 1e9, max: 1e9, r: 13, t: 0 }));
  ok(sh.ev.includes('shield') && sh.b.p.hp === 100, 'bubble shield: a charger hits you and the bubble takes it');
  const nv = sp('nova', 2, 0.3, b => near(b, 4, 2));
  ok(nv.ev.includes('nova') && nv.b.kills >= 3, `shock nova: hits everything near you (${nv.b.kills} kills)`);
  const ob = sp('orbit', 3, 2, b => near(b, 3, 3));
  ok(ob.b.kills >= 1, `spinning blades cut monsters next to you (${ob.b.kills} kills)`);
  const dr = sp('drone', 2, 1.5, b => { b.p.gunT = 1e9; near(b, 2, 0.7); });
  ok(dr.b.kills >= 1, `attack drone shoots too (${dr.b.kills} kills with your gun off)`);
  const ch = sp('chain', 3, 0.6, b => near(b, 4, 0.6));
  ok(ch.ev.includes('zap') && ch.b.kills >= 3, `chain lightning jumps on to other monsters (${ch.b.kills} kills from fewer shots)`); }
// a boss after 3 minutes: it spits at two of the three tracks, one always clear
{ const b = G.newBlast(9, 0), p = b.p; let volleys = 0, clear = true;
  b.time = BLAST.boss.at[0] - 0.5; p.hp = 1e9; p.up.maxhp = 1e9;
  run(b, {}, 12, b => { const v = b.blobs.filter(o => o.boss && o.t === STEP); if (v.length) { volleys++; if (new Set(v.map(o => o.lat)).size > 2) clear = false; } b.events.length = 0; });
  ok(b.bossNo === 1 && volleys >= 3 && clear, `a boss comes at ${BLAST.boss.at[0]} s and spits volleys at two tracks, leaving one clear (${volleys} volleys)`); }
// balance: a bot that dodges (perfectly) clears the plains; doing nothing is knocked out within ~4 minutes
{ const res = [];
  for (let seed = 1; seed <= 4; seed++) { const b = G.newBlast(seed, 0); run(b, () => G.blastBot(b, 1), 700); res.push(b); }
  const idle = [1, 2].map(seed => { const b = G.newBlast(seed, 0); run(b, {}, 700); return b; });
  ok(res.filter(b => b.won).length >= 3, `a dodging bot clears the plains ${res.filter(b => b.won).length} of 4 times (levels ${res.map(b => b.level).join(', ')}, kills ${res.map(b => b.kills).join(', ')})`);
  ok(idle.every(b => b.dead && b.time < 260), `doing nothing: knocked out at ${idle.map(b => Math.round(b.time) + ' s').join(', ')}`); }
// determinism
{ const go = () => { const b = G.newBlast(11, 3); run(b, () => G.blastBot(b, 0.9), 200); return JSON.stringify([b.time, b.p.hp, b.kills, b.level, b.p.s, b.foes.length]); };
  ok(go() === go(), 'determinism: same seed and inputs, same ride'); }
console.log(fails ? `${fails} FAILED` : 'all Blast Ride checks passed');
