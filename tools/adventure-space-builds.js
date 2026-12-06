#!/usr/bin/env node
// Builds against space (test 28, the user: test builds, not stages or how far a run gets): each character is levelled
// to LEVEL (50) with the real card rules (3 cards of 3 tags, 10 slots, the summon / weapon guarantees), picking with PICK
// (smart / random / bad), with a fixed set of shop items (about what a run's coins buy), then plays space's segments:
// the rides and the boss (the maze, hunt and Glide'n'dive count as done), up to TRIES tries from its checkpoints.
//   node tools/adventure-space-builds.js [builds 30] [skill 1]      PICK=random HARD=1 TRIES=30
'use strict';
process.env.STAGES = 'skip';
const S = require('./adventure-sim.js'), G = S.G, BLAST = G.BLAST;
const N = +(process.argv[2] || 30), skill = +(process.argv[3] || 1), hard = !!process.env.HARD, TRIES = +(process.env.TRIES || 30);
const LEVEL = +(process.env.LEVEL || 50), ITEMS = { dmg: 2, hp: 2, shield: 2, cap: 2, power: 1 };   // (the user: level 50, fewer items than a whole run buys)
function build(seed) {
  const c0 = G.advNewChar(); Object.assign(c0.items, ITEMS);
  const b = G.newBlast(seed * 97 + 5, 0, c0, { seg: 0, kind: 'maze' }), c = b.c; b.rng = G.mulberry32(seed * 31 + 7);
  for (let L = 2; L <= LEVEL; L++) { b.level = L; c.level = L; b.cardLvl = L; b.pending = 1; const cards = G.blastCards(b); if (cards.length) { b.choice = cards; b.rerolls = BLAST.rerolls; G.blastPick(b, S.pick(b)); } b.choice = null; }
  c.level = LEVEL; c.xp = 0; c.coins = 0; c.shield = 0; c.hp = G.advMaxHp(c);
  return JSON.parse(JSON.stringify(c));
}
let won = 0, first = 0; const at = {};
for (let i = 0; i < N; i++) {
  const ch = build(1000 + i), seed = 3000 + 37 * i;
  let cp = { seg: 0, ch }, cur = JSON.parse(JSON.stringify(cp)), tries = 0, luck = seed * 7, ok = false;
  while (tries < TRIES) {
    const b = S.playSeg(seed, 6, cur.seg, cur.ch, hard, skill, ++luck);
    if (!b.won) { tries++; at[cur.seg] = (at[cur.seg] || 0) + 1; cur = JSON.parse(JSON.stringify(cp)); cur.ch.hp = G.advMaxHp(cur.ch); continue; }
    cur.ch = G.advChar(b); cur.seg++;
    if (cur.seg >= BLAST.segs) { ok = true; break; }
    if (cur.seg === BLAST.segs - 1) cp = JSON.parse(JSON.stringify(cur));
  }
  if (ok) { won++; if (!tries) first++; }
  console.log(`build ${i + 1}: ${ok ? 'BEAT SPACE' : 'stuck'} after ${tries} knockouts; dps ${S.dps(ch).toFixed(0)}; ${Object.entries(ch.aug).map(([k, a]) => k + a.lvl).join(' ')}`);
}
console.log(`${hard ? 'Hard' : 'Normal'}, ${process.env.PICK || 'smart'} picks, skill ${skill}: ${won} of ${N} beat space (${first} with no knockout); knockouts by segment ${JSON.stringify(at)}`);
