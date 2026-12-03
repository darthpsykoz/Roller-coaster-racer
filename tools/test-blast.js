#!/usr/bin/env node
// Blast Ride checks: every area's course (three runs and three arenas that never run into each other, tracks that
// split and merge into 2-4 lines, twists, never underground, every wall with a free track next to it), dodging
// (walls need a jump across, blocks a jump; chargers and spit), splits and merges, winged elites (their bolts hit
// unless they're shot down first, and the gun goes for them), the arenas (you glide in, kill them all, get health
// back, and the updraft takes you on), the boss (far out of reach from its loop, swoops in, a pad jump glides you out
// to it, missing the tracks on the way back costs health, killing it clears the area), levelling up and each special
// power, balance (a dodging bot clears the plains, doing nothing loses in the first run) and determinism.
// Usage: node tools/test-blast.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { newBlast, blastStep, blastBot, blastPick, blastCourseFor, blastPt, blastLaneLat, blastN, blastLatN, blastLat, blastPos, blastSpawn, blastDamage, blastKill, blastStage, blastFlyTo, blastCards, blastAbilities, blastMaxHp, BLAST, BLAST_UP };')();
const { BLAST } = G, STEP = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) { fails++; process.exitCode = 1; } };
// a sensible card picker (the player's luck is in what's offered): the gun first, then a special power, then the rest
const RANK = ['rate', 'dmg', 'multi', 'sp:nova', 'sp:chain', 'sp:orbit', 'sp:drone', 'sp:shield', 'splash', 'maxhp', 'armor', 'crit', 'range', 'leech', 'xp', 'jump'];
const smart = b => { let best = 0, bs = -1e9; b.choice.forEach((c, i) => { const r = RANK.indexOf(c.id.startsWith('sp:') && b.p.special ? 'sp:' + b.p.special.id : c.id); const sc = (r < 0 ? 0 : 20 - r) + c.tier * 6; if (sc > bs) { bs = sc; best = i; } }); return best; };
const ORDER = ['dmg', 'picks', 'slots', 'dmg', 'life', 'dmg', 'picks', 'slots', 'life', 'dmg', 'life'];
const metaFor = pts => { const m = { dmg: 0, life: 0, slots: 0, picks: 0 }; for (let i = 0; i < pts; i++) m[ORDER[i]]++; return m; };   // one point per area cleared before
const run = (b, inp, secs, each) => { for (let k = 0; k < secs * 120 && !b.dead && !b.won; k++) { if (b.choice) G.blastPick(b, smart(b)); G.blastStep(b, typeof inp === 'function' ? inp(k) : inp, STEP); if (each) each(b); } };
const quiet = b => { b.spawnAcc = -1e9; b.eliteT = 1e9; b.chargeT = 1e9; b.tracks.forEach((T, i) => T.obs.forEach(o => b.broken.add(i + ':' + o.id))); };   // no monsters come, no walls or blocks
const charger = (b, s, lane) => { const f = { id: b.nid++, kind: 'charger', track: b.p.track, s, lane, hp: 1e9, max: 1e9, r: BLAST.foes.charger.r, t: 0 }; b.foes.push(f); return f; };
const tough = b => { b.p.hp = 1e6; b.p.up.maxhp = 1e6; };
// courses
for (let zi = 0; zi < BLAST.zones.length; zi++) {
  const C = G.blastCourseFor(zi), runs = C.tracks.filter(t => !t.closed), arenas = C.tracks.filter(t => t.closed);
  const ns = new Set(runs.flatMap(r => r.layouts.map(l => l.n))), twists = runs.reduce((a, r) => a + r.twists.length, 0);
  let minZ = 1e9, minArena = 1e9, wallsOk = true, minLane = 1e9;
  for (const r of runs) {
    for (let s = 0; s <= r.L; s += 30) {
      const n = G.blastN(r, s);
      for (let j = 0; j < n; j++) minZ = Math.min(minZ, G.blastPt(r, s, G.blastLaneLat(r, s, j), 0).z);
      if (!r.trans.some(t => s > t.s0 - 1 && s < t.s1 + 1)) for (let j = 1; j < n; j++) minLane = Math.min(minLane, G.blastLaneLat(r, s, j) - G.blastLaneLat(r, s, j - 1));
      const q = G.blastPt(r, s, 0);
      for (const a of arenas) minArena = Math.min(minArena, Math.hypot(q.x - a.cx, q.y - a.cy) - BLAST.arena.R);
    }
    const rows = new Map(); for (const o of r.obs) { if (!rows.has(o.s)) rows.set(o.s, []); rows.get(o.s).push(o); }
    for (const [s, row] of rows) { const n = G.blastN(r, s), walls = row.filter(o => o.kind === 'wall').map(o => o.lane); if (walls.length >= n || walls.some(j => ![j - 1, j + 1].some(q => q >= 0 && q < n && !walls.includes(q)))) wallsOk = false; }
  }
  ok(runs.length === 3 && arenas.length === 3 && arenas[2].kind === 'boss' && ns.has(2) && ns.has(3) && ns.has(4) && minZ > 5 && minArena > 150 && wallsOk && minLane > BLAST.gap * 0.95,
     `${C.zone}: 3 runs (${runs.map(r => r.layouts.map(l => l.n).join('')).join(' / ')} lines, ${twists} twists, ${runs.reduce((a, r) => a + r.obs.filter(o => o.kind === 'wall').length, 0)} walls, each beside a free track) and 3 arenas, never underground (lowest ${minZ.toFixed(0)}), runs ≥ ${minArena.toFixed(0)} clear of the arenas`);
}
// walls need a jump across; a jump straight up doesn't clear them; blocks are jumped
{ const at = (kind, how) => {
    const b = G.newBlast(3, 0), p = b.p, T = b.tracks[0]; quiet(b); b.broken.clear();
    const o = T.obs.find(o => o.kind === kind && T.obs.filter(q => q.s === o.s).length === 1 && G.blastN(T, o.s) >= 2);
    p.s = o.s - 400; p.lane = o.lane; p.v = BLAST.v; p.tFrom = undefined;
    const side = o.lane > 0 ? -1 : 1; let done = false;
    run(b, () => { const t = (o.s - p.s) / p.v; const go = !done && t < 0.5; if (go) done = true; return { jump: go && how === 'jump', hop: go && how === 'hop' ? side : 0 }; }, 3);
    return b.p.hp; };
  ok(at('wall', 'none') < 100 && at('wall', 'jump') < 100 && at('wall', 'hop') === 100, `a wall hits you (health ${at('wall', 'none')}), even jumping; jumping across dodges it`);
  ok(at('block', 'none') < 100 && at('block', 'jump') === 100, 'a block hits you unless you jump it'); }
// splits and merges: riding through every one, you stay on a real line and never jump sideways
{ let worst = 0, okLane = true;
  for (let k = 0; k < 3; k++) {
    const b = G.newBlast(4, 1), p = b.p, T = b.tracks[k * 2]; quiet(b); tough(b); b.stage = k * 2; p.track = k * 2;
    for (const tr of T.trans) {
      p.s = tr.s0 - 200; p.lane = Math.min(2, tr.from - 1); p.tFrom = undefined; p.hop = null; p.jump = -1; p.v = BLAST.v;
      let last = G.blastLat(b);
      for (let i = 0; i < 120 * 3; i++) { G.blastStep(b, {}, STEP); const l = G.blastLat(b); worst = Math.max(worst, Math.abs(l - last)); last = l; if (p.lane >= G.blastN(T, p.s)) okLane = false; }
    }
  }
  ok(worst < 3 && okLane, `through every split and merge you stay on a line, moving at most ${worst.toFixed(2)} sideways a step`); }
// chargers and spit: jumped or jumped across
{ const charge = how => {
    const b = G.newBlast(3, 0), p = b.p; quiet(b); p.track = 0; p.s = 300; p.lane = 1; p.v = BLAST.v;
    const f = charger(b, p.s + 400, 1);
    let done = false;
    run(b, () => { const t = (f.s - p.s) / (p.v + BLAST.foes.charger.v); const go = !done && t < 0.3; if (go) done = true; return { jump: go && how === 'jump', hop: go && how === 'hop' ? 1 : 0 }; }, 2.5);
    return b.p.hp; };
  const spit = how => {
    const b = G.newBlast(4, 0), p = b.p; quiet(b); p.s = 300; p.lane = 1; p.v = BLAST.v;
    const fl = BLAST.foes.spitter.flight;
    b.blobs.push({ track: 0, s: p.s + p.v * fl, lat: G.blastLat(b), from: { x: 0, y: 0, z: 0 }, t: 0, T: fl, dmg: 8 });
    run(b, k => ({ jump: how === 'jump' && k === Math.round((fl - 0.3) * 120), hop: how === 'hop' && k === Math.round((fl - 0.3) * 120) ? -1 : 0, brake: how === 'brake' }), fl + 0.5);
    return b.p.hp; };
  ok(charge('none') < 100 && charge('jump') === 100 && charge('hop') === 100, `a charger hits you (health ${charge('none')}); a jump or a jump across dodges it`);
  ok(spit('none') < 100 && spit('jump') === 100 && spit('hop') === 100 && spit('brake') === 100, `spit lands where you'd be (health ${spit('none')}); a jump, a jump across or braking dodges it`); }
// winged elites: bolts that always hit, unless it's shot down first; the gun goes for it before nearer monsters
{ const elite = gun => {
    const b = G.newBlast(5, 0), p = b.p; quiet(b); p.s = 1300; if (!gun) p.gunT = 1e9;
    const e = G.blastSpawn(b, 'elite'); for (let i = 0; i < 6; i++) { const w = G.blastSpawn(b, 'walker'); if (w) { const q = G.blastPos(b); w.x = q.x + 60 + i * 10; w.y = q.y + 60; w.z = 0; w.hp = 1e9; } }
    let firstShot = null;
    run(b, () => ({}), 12, b => { if (firstShot === null && b.shots.length) firstShot = b.shots[0].to === e.id; if (!gun) p.gunT = 1e9; });
    return { hp: b.p.hp, alive: b.foes.includes(e), firstShot }; };
  const no = elite(false), yes = elite(true);
  ok(no.hp < 100 && no.alive, `an elite's bolts always hit (health ${no.hp.toFixed(0)} after 12 s, nothing dodged)`);
  ok(!yes.alive && yes.hp > no.hp, `with the gun on it's shot down first (${yes.firstShot ? 'the first shot goes for it' : 'later'}), and hurts less (health ${yes.hp.toFixed(0)})`); }
// arenas: the run ends in a glide into a loop full of monsters; kill them all: health back, the updraft opens and takes you on
{ const b = G.newBlast(6, 0), p = b.p; tough(b); p.hp = 50; p.up.maxhp = 0; quiet(b);
  p.s = b.tracks[0].L - 50; const ev = [];
  run(b, () => ({}), 4, b => { for (const e of b.events) ev.push(e.type); b.events.length = 0; });
  const n = b.foes.filter(f => f.arena).length, onLoop = p.track === 1 && !p.fly;
  for (const f of b.foes.slice()) if (f.arena) G.blastKill(b, f);
  let heal = 0;
  run(b, () => ({}), 30, b => { for (const e of b.events) { ev.push(e.type); if (e.type === 'clear') heal = e.heal; } b.events.length = 0; b.chargeT = 1e9; b.spawnAcc = -1e9; });
  ok(onLoop && n >= 15 && heal >= 30 && b.stage === 2 && ev.includes('updraft'), `glide into the arena (${n} monsters waiting), clear it: +${heal.toFixed(0)} health, and the updraft takes you on to run 2 (${ev.filter(e => ['glide', 'arena', 'land', 'clear', 'updraft', 'run'].includes(e)).join(' → ')})`); }
// the boss: far out of reach from its loop; swoops in now and then; a jump on a pad glides you out to it; killing it clears the area
{ const b = G.newBlast(7, 0), p = b.p; tough(b); quiet(b); Object.assign(p.up, { rate: 1, dmg: 1.5, multi: 1 });   // a player at about the level you'd be by then
  G.blastStage(b, 5); p.track = 5; p.s = 10; p.lane = 1; b.foes = b.foes.filter(f => f.kind === 'boss');
  const T = b.tracks[5], B = b.boss, range = BLAST.gun.range;
  let farMin = 1e9, swoop = false, launched = false, landed = false, hitFar = 0, hp0 = B.hp;
  run(b, () => G.blastBot(b, 1), 120, b => { b.foes = b.foes.filter(f => f.kind === 'boss'); B.foesT = B.eliteT = 1e9;
    if (B.phase === 'far' && Math.hypot(B.x - T.cx, B.y - T.cy) > BLAST.boss.far - 5 && !p.glide && !p.fly) farMin = Math.min(farMin, Math.hypot(B.x - G.blastPos(b).x, B.y - G.blastPos(b).y));
    for (const e of b.events) { if (e.type === 'swoop') swoop = true; if (e.type === 'launch') launched = true; if (e.type === 'land' && launched) landed = true; if (e.type === 'hit' && e.id === B.id && B.phase === 'far') hitFar++; }
    b.events.length = 0; });
  ok(farMin > range + B.r, `the boss hovers out of reach from its loop (never nearer than ${farMin.toFixed(0)}, your gun reaches ${range})`);
  ok(swoop && launched && landed && hitFar > 0, `it swoops in now and then; a jump on a pad glides you out to it (${hitFar} hits while it's far out) and back down onto the tracks`);
  ok(b.won, `killing it clears the area (boss health ${hp0.toFixed(0)}, down after ${b.time.toFixed(0)} s)`); }
// missing the tracks on the way back from a glide costs health and puts you back on the loop
{ const b = G.newBlast(8, 0), p = b.p; quiet(b);
  G.blastStage(b, 5); p.track = 5; b.foes = []; b.boss = null;
  const T = b.tracks[5]; p.glide = { x: T.cx, y: T.cy, z: T.z + 50, h: 0, vz: -30, diveOk: true };
  const ev = []; run(b, { dive: true }, 3, b => { for (const e of b.events) ev.push(e.type); b.events.length = 0; });
  ok(ev.includes("fall") && ev.includes("back") && p.hp === 75 && !p.glide, `coming down off the tracks costs a quarter of your health (100 → ${p.hp}), and puts you back on the loop`); }
// levelling up: three different cards, the game waits, and a pick applies
{ const b = G.newBlast(7, 0), p = b.p; quiet(b);
  for (let i = 0; i < 8; i++) { const f = G.blastSpawn(b, 'walker'); G.blastDamage(b, f, 1e9); }
  G.blastStep(b, {}, STEP);
  const c = b.choice, t0 = b.time; G.blastStep(b, {}, STEP);
  ok(c && c.length === 3 && new Set(c.map(x => x.id)).size === 3 && b.time === t0, `kills level you up to ${b.level}; the game waits for a pick of 3 different cards (${c && c.map(x => x.id + ':' + ['silver', 'gold', 'diamond'][x.tier]).join(', ')})`);
  b.choice = [{ id: 'rate', tier: 2 }, { id: 'dmg', tier: 0 }, { id: 'maxhp', tier: 1 }]; G.blastPick(b, 0);
  ok(p.up.rate === G.BLAST_UP.rate.vals[2] && !b.choice, `a diamond Rapid fire: fire rate +${p.up.rate * 100}%`); }
// special powers
{ const sp = (id, lvl, secs, setup) => { const b = G.newBlast(8, 0), p = b.p; quiet(b); p.s = 300; p.special = { id, lvl }; if (setup) setup(b); const ev = []; run(b, {}, secs, b => { for (const e of b.events) ev.push(e.type); b.events.length = 0; }); return { b, ev }; };
  const near = (b, n, hp = 1e9) => { for (let i = 0; i < n; i++) { const f = G.blastSpawn(b, 'walker'); const q = G.blastPos(b); f.x = q.x + 30 + 15 * i; f.y = q.y + 30; f.z = 0; f.hp = f.max = hp; } };
  const sh = sp('shield', 1, 0.3, b => charger(b, b.p.s + 12, b.p.lane));
  ok(sh.ev.includes('shield') && sh.b.p.hp === 100, 'bubble shield: a charger hits you and the bubble takes it');
  const nv = sp('nova', 2, 0.3, b => near(b, 4, 2));
  ok(nv.ev.includes('nova') && nv.b.kills >= 3, `shock nova hits everything near you (${nv.b.kills} kills)`);
  const ob = sp('orbit', 3, 4, b => { b.p.gunT = 1e9; near(b, 3, 3); });
  ok(ob.b.kills >= 1, `spinning blades cut monsters next to you (${ob.b.kills} kills)`);
  const dr = sp('drone', 2, 1.5, b => { b.p.gunT = 1e9; near(b, 2, 0.7); });
  ok(dr.b.kills >= 1, `the attack drone shoots too (${dr.b.kills} kills with your gun off)`);
  const ch = sp('chain', 3, 0.6, b => near(b, 4, 0.6));
  ok(ch.ev.includes('zap') && ch.b.kills >= 3, `chain lightning jumps on to other monsters (${ch.b.kills} kills)`); }
// upgrades between runs: gun damage, life, ability slots, upgrade choices
{ const a = G.newBlast(9, 0), b = G.newBlast(9, 0, { dmg: 4, life: 3, slots: 2, picks: 2 });
  ok(b.p.gunMul === 2 && G.blastMaxHp(b.p) === 190 && b.p.hp === 190 && b.p.slots === 6 && b.p.picks === 5 && a.p.slots === 4 && a.p.picks === 3,
     'upgrades: gun damage +100%, life +90, 6 ability slots and 5 cards a level up (from 4 and 3)');
  const c = G.newBlast(9, 0, { dmg: 9, slots: 9 }); ok(c.p.gunMul === 2 && c.p.slots === 6, 'and never beyond their limits');
  // ability slots: with 4 different abilities, the cards only offer those
  b.p.slots = 4; Object.assign(b.p.up, { rate: 0.1, dmg: 0.1, splash: 20 }); b.p.special = { id: 'nova', lvl: 1 }; b.level = 5;
  let only = true, n = 0; for (let i = 0; i < 40; i++) { const cards = G.blastCards(b); n = Math.max(n, cards.length); if (cards.some(x => x.id.startsWith('sp:') ? x.id !== 'sp:nova' : !b.p.up[x.id])) only = false; }
  ok(G.blastAbilities(b.p) === 4 && only, `4 abilities in 4 slots: the cards only offer those (up to ${n} cards)`);
  const d = G.newBlast(9, 0, { picks: 2 }); d.level = 3; ok(G.blastCards(d).length === 5, 'with 2 extra choices a level up offers 5 cards'); }
// balance: a bot that dodges perfectly and picks sensibly clears the plains most times; space, even with 6 upgrade
// points, only now and then (it needs luck with the cards too); doing nothing loses in the first run
{ const res = [];
  for (let seed = 1; seed <= 4; seed++) { const b = G.newBlast(seed, 0); run(b, () => G.blastBot(b, 1), 900); res.push(b); }
  const space = []; for (let seed = 1; seed <= 6; seed++) { const b = G.newBlast(seed, 6, metaFor(6)); run(b, () => G.blastBot(b, 1), 900); space.push(b); }
  const idle = [1, 2].map(seed => { const b = G.newBlast(seed, 0); run(b, {}, 300); return b; });
  ok(res.filter(b => b.won).length >= 3, `a dodging bot clears the plains ${res.filter(b => b.won).length} of 4 times (in ${res.map(b => Math.round(b.time) + ' s').join(', ')}; levels ${res.map(b => b.level).join(', ')})`);
  const sw = space.filter(b => b.won).length;
  ok(sw >= 1 && sw <= 3, `space, with 6 upgrade points: cleared ${sw} of 6 (stages reached ${space.map(b => b.won ? 'won' : b.stage).join(', ')})`);
  ok(idle.every(b => b.dead && b.stage === 0), `doing nothing: knocked out in the first run (${idle.map(b => Math.round(b.time) + ' s').join(', ')})`); }
// determinism
{ const go = () => { const b = G.newBlast(11, 3); run(b, () => G.blastBot(b, 0.9), 200); return JSON.stringify([b.time, b.p.hp, b.kills, b.level, b.p.s, b.stage, b.foes.length]); };
  ok(go() === go(), 'determinism: same seed and inputs, same ride'); }
console.log(fails ? `${fails} FAILED` : 'all Blast Ride checks passed');
