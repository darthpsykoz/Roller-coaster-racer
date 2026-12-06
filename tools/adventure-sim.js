#!/usr/bin/env node
// Adventure balance: whole runs from the plains to space with one character. A bot (skill = how often it reacts in
// time: 1 perfect, 0.9 about an average player) picks cards sensibly and shops; knocked out, it tries again from the
// last checkpoint (with fresh luck). Reports how far each run gets and how many tries each area took.
// Usage: node tools/adventure-sim.js [runs] [skill] [maxTries]      HARD=1 for Hard mode
'use strict';
const playAdvHunt = require('./adv-hunt-player.js');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html'), 'utf8');
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
const G = new Function(src + 'return { advStats, newBlast, blastStep, blastBot, blastPick, blastCards, newSwarm, swarmStep, advGainXp, advUp, advNewChar, advChar, advPlan, advSegSeed, advBuy, advCanBuy, advMaxHp, blastCap, blastSpawn, blastPt, mulberry32, blastReroll, blastCanReroll, advSpeed, newHunt, runStep, huntGun, huntPos, advHuntTune, advTakeMul, advShieldMax, advShieldMul, advShieldKill, advRevive, BLAST };')();
const { BLAST } = G, STEP = 1 / 120;
// a sensible card picker: the gun first, then a weapon type and a summon, then staying alive
const RANK = ['dmg', 'rate', 'staff', 'shotgun', 'flame', 'bazooka', 'frost', 'sword', 'banner', 'orbit', 'drone', 'frostsprite', 'frenzy', 'crit', 'brutal', 'fate', 'execute', 'warmup', 'storm', 'fairy', 'guardian', 'rage', 'shieldamp', 'overshield', 'shieldregen', 'revive', 'regen', 'bumper', 'maxhp', 'armor', 'dodge', 'ironwill', 'steady', 'adren', 'deadeye', 'critshield', 'retal', 'shieldspike', 'shieldbash', 'range', 'pounce', 'airdmg', 'jumpshock', 'jumpheal', 'brakeshock', 'brakeguard', 'brakeheal', 'brakerate', 'coinheal', 'dbljump', 'xp', 'greed', 'discount', 'jump', 'jumpcd', 'brakecd', 'magnet', 'berserk', 'turtle'];
// PICK=random: a careless player (any card); PICK=bad: the least useful card each time
const SKIP = process.env.STAGES === 'skip', PICK = process.env.PICK || 'smart', pickRng = G.mulberry32(99);
const pick = b => PICK === 'random' ? Math.floor(pickRng() * b.choice.length) : PICK === 'bad' ? worst(b) : smartReroll(b);
// a sensible player rerolls a hand of three new augments that are all weak (they'd fill slots for good)
const smartReroll = b => { const weak = c => !b.c.aug[c.id] && RANK.indexOf(c.id) > RANK.indexOf('shieldamp') || RANK.indexOf(c.id) < 0;
  if (b.choice.every(weak) && G.blastCanReroll(b)) G.blastReroll(b); return smart(b); };
const worst = b => { let best = 0, bs = 1e9; b.choice.forEach((c, i) => { const r = RANK.indexOf(c.id); const sc = (r < 0 ? -40 : 30 - r) + c.tier * 6; if (sc < bs) { bs = sc; best = i; } }); return best; };
// a build's damage: 10 s against a crowd of dummies (gun, weapon type, summon, everything) → damage a second
function dps(ch) {
  const c = JSON.parse(JSON.stringify(ch)); c.hp = 1e9;
  const b = G.newBlast(4321, 0, c, { seg: 0, kind: 'maze' }); b.spawnAcc = -1e9; b.eliteT = 1e9; b.chargeT = 1e9; b.tracks[0].obs.length = 0; b.p.s = 2000; b.c.hp = 1e9;
  const fs = []; for (let i = 0; i < 8; i++) { const q = G.blastPt(b.tracks[0], 2150 + 40 * i, (i % 3 - 1) * 70, 0); const f = G.blastSpawn(b, i % 2 ? 'flyer' : 'walker', { at: { x: q.x, y: q.y, z: q.z + (i % 2 ? 30 : 0) } }); f.hp = f.max = 1e9; fs.push(f); }
  for (let k = 0; k < 1200; k++) { b.p.s = 2000; b.p.v = 0; G.blastStep(b, { jump: false, hop: 0, lean: 0, brake: false }, STEP); b.events.length = 0; b.c.hp = 1e9; }   // (held still: at speed it would ride past them)
  return fs.reduce((a, f) => a + f.max - f.hp, 0) / 10;
}
const EL = new Function(src + 'return BLAST_EL;')();
// (a sensible player builds round a damage type: an augment of a type it already holds counts for more)
const smart = b => { let best = 0, bs = -1e9; b.choice.forEach((c, i) => { const r = RANK.indexOf(c.id); const el = EL[c.id], same = el ? Object.keys(b.c.aug).filter(k => EL[k] === el && k !== c.id).length : 0;
  const sc = (r < 0 ? -40 : 30 - r) + c.tier * 6 + 14 * same; if (sc > bs) { bs = sc; best = i; } }); return best; };
// shopping: Mastery once augments reach the cap, else gun and armour by turns, then power
function shop(c) {
  for (let guard = 0; guard < 40; guard++) {
    const full = Object.values(c.aug).some(a => a.lvl >= G.blastCap(c));
    const want = full && G.advCanBuy(c, 'cap') ? 'cap' : ['dmg', 'hp', 'shield'].reduce((a, k) => (c.items[k] || 0) < (c.items[a] || 0) ? k : a);   // (gun, armour, shield generator by turns)
    if (!G.advBuy(c, want) && !G.advBuy(c, want === 'dmg' ? 'hp' : 'dmg') && !G.advBuy(c, 'power')) break;
  }
}
// one segment, played by the bot; returns the finished blast
function playSeg(seed, zi, seg, ch, hard, skill, luck, atStage) {
  const kind = G.advPlan(seed, zi)[seg], b = G.newBlast(G.advSegSeed(seed, zi, seg), zi, ch, { seg, kind, hard, handoff: kind === 'hunt' || (SKIP && kind === 'glide') });   // (the hunt: the real stage, below)
  b.botRng = G.mulberry32(luck);
  if (atStage) { const R = b.tracks[0]; b.p.s = Math.max(b.p.s, R.L - BLAST.v * G.advSpeed(b.level) * 2.5); }   // (a retry of the stage: the ride's last seconds)
  for (let k = 0; k < 420 * 120 && !b.dead && !b.won && !b.mazeDue; k++) {
    if (b.choice) G.blastPick(b, pick(b)); G.blastStep(b, G.blastBot(b, skill), STEP); b.events.length = 0;
    if (!b.reached && b.stage > 0) b.reached = JSON.parse(JSON.stringify(b.c));   // (reaching the stage is saved, test 26)
  }
  if (b.mazeDue && !b.reached) b.reached = JSON.parse(JSON.stringify(b.c));
  if (b.mazeDue && SKIP) {                                 // STAGES=skip: the maze, hunt and Glide'n'dive count as done (testing builds, not stages)
    b.mazeDue = false; const ups = G.advGainXp(b.c, BLAST.maze.xp(zi)); b.level = b.c.level;
    for (let i = 0; i < ups; i++) { b.pending = 1; b.cardLvl = b.c.level - ups + 1 + i; const cards = G.blastCards(b); if (cards.length) { b.choice = cards; b.rerolls = BLAST.rerolls; G.blastPick(b, pick(b)); } b.pending = 0; }
    b.won = true; return b;
  }
  if (b.mazeDue && kind === 'hunt') {                      // the hunt: the real stage (Monster Hunt with the Adventure's numbers), test 28
    b.mazeDue = false;
    const r = playAdvHunt(G, b, skill >= 1 ? 0.25 : 0.35);
    if (!r.won) { b.dead = true; b.huntOut = true; }
    else { b.level = b.c.level; for (let i = 0; i < r.ups; i++) { b.pending = 1; b.cardLvl = b.c.level - r.ups + 1 + i; const cards = G.blastCards(b); if (cards.length) { b.choice = cards; b.rerolls = BLAST.rerolls; G.blastPick(b, pick(b)); } b.pending = 0; } b.won = true; }
    return b;
  }
  if (b.mazeDue) {                                         // the maze (played in the maze mode): ~5 s a loop under the swarm, now and then a crash
    const loops = BLAST.maze.loops(zi), sw = G.newSwarm(b.seed, zi, hard), rng = G.mulberry32(luck * 31 + 1), T = 5 * loops / (0.5 + 0.5 * skill);
    for (let t = 0; t < T && !sw.dead; t += STEP) G.swarmStep(sw, { x: 0, y: 0, z: 30 }, b.c, STEP);
    for (let i = 0; i < loops && !sw.dead; i++) if (rng() < (1 - skill) * 0.3) { b.c.hp -= Math.max(BLAST.envMin, BLAST.env - G.advUp(b.c, 'bumper')); if (b.c.hp <= 0) sw.dead = true; }
    b.mazeDue = false;
    if (sw.dead) { b.dead = true; b.mazeOut = true; } else { const ups = G.advGainXp(b.c, BLAST.maze.xp(zi)); b.level = b.c.level; for (let i = 0; i < ups; i++) { b.pending = 1; b.cardLvl = b.c.level - ups + 1 + i; const cards = G.blastCards(b); if (cards.length) { b.choice = cards; b.rerolls = BLAST.rerolls; G.blastPick(b, pick(b)); } b.pending = 0; } b.won = true; }
  }
  return b;
}
// a whole run: returns how far it got, tries per area and the character at the end
function campaign(seed, { hard = false, skill = 0.9, maxTries = 12, log = false } = {}) {
  let cp = { zi: 0, seg: 0, ch: G.advNewChar() }, cur = JSON.parse(JSON.stringify(cp)), tries = 0, luck = seed * 7;
  const triesBy = Array(BLAST.zones.length).fill(0), deaths = {};
  while (cur.zi < BLAST.zones.length) {
    const b = playSeg(seed, cur.zi, cur.seg, cur.ch, hard, skill, ++luck, cur.atStage);
    if (!b.won) {
      triesBy[cur.zi]++; tries++;
      { const key = b.zone + ':' + (b.mazeOut ? 'maze' : b.huntOut ? 'hunt' : b.plan[b.stage]); deaths[key] = (deaths[key] || 0) + 1; }
      if (log) console.log(`   out: ${b.zone} seg ${cur.seg + 1} (${b.plan[b.stage]}), level ${b.level}, t ${b.time.toFixed(0)}`);
      if (tries >= maxTries) return { reached: cur.zi * BLAST.segs + cur.seg, done: false, triesBy, deaths, ch: cur.ch };
      if (b.reached) { cur = { zi: cur.zi, seg: cur.seg, ch: b.reached, atStage: true }; cur.ch.hp = G.advMaxHp(cur.ch); continue; }   // (out at a stage: that stage again)
      cur = JSON.parse(JSON.stringify(cp)); cur.ch.hp = G.advMaxHp(cur.ch); continue;   // (a retry from a checkpoint: full health)
    }
    cur.ch = G.advChar(b); cur.atStage = false; shop(cur.ch);
    cur.seg++; if (cur.seg >= BLAST.segs) { cur.zi++; cur.seg = 0; }
    if (cur.seg === 0 || cur.seg === BLAST.segs - 1) { cp = JSON.parse(JSON.stringify(cur)); tries = 0; }
    if (log && cur.seg === 0) console.log(`   ${BLAST.zones[cur.zi - 1]} cleared: level ${cur.ch.level}, hp ${Math.round(cur.ch.hp)}/${Math.round(G.advMaxHp(cur.ch))}, items ${JSON.stringify(cur.ch.items)}, coins ${Math.round(cur.ch.coins)}, dps ${dps(cur.ch).toFixed(1)}, augs ${Object.entries(cur.ch.aug).map(([k, a]) => k + a.lvl).join(' ')}`);
  }
  return { reached: BLAST.zones.length * BLAST.segs, done: true, triesBy, deaths, ch: cur.ch };
}
module.exports = { G, campaign, playSeg, smart, pick, shop, dps };
if (require.main === module) {
  const runs = +(process.argv[2] || 3), skill = +(process.argv[3] || 0.9), maxTries = +(process.argv[4] || 12), hard = !!process.env.HARD;
  console.log(`${hard ? 'Hard' : 'Normal'}: ${runs} runs, skill ${skill}, up to ${maxTries} tries per checkpoint`);
  for (let r = 0; r < runs; r++) {
    const t0 = Date.now(), res = campaign(1000 + r * 37 + (+process.env.SEED || 0), { hard, skill, maxTries, log: !!process.env.LOG });
    const at = res.done ? 'FINISHED' : `stuck in ${BLAST.zones[Math.floor(res.reached / BLAST.segs)]} (${res.reached % BLAST.segs ? 'before the boss' : 'its first stages'})`;
    console.log(`run ${r + 1}: ${at}; tries by area ${res.triesBy.join(' ')}; level ${res.ch.level}; out in ${JSON.stringify(res.deaths)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
}
