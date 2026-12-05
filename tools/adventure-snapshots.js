#!/usr/bin/env node
// Test builds' "Test" screen (Adventure): the characters a bot has at the start of every area and stage, so a tester can
// jump straight to, say, the volcano boss without playing there. A bot with sensible card picks plays whole runs
// (Normal and Hard); if it gets stuck it carries on with the character it has (so every stage gets one). Writes them
// into index.html between the ADV_TEST_CHARS markers.
//   node tools/adventure-snapshots.js            (rerun after balance changes that change characters)
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./adventure-sim.js'), G = S.G, { BLAST } = G;
const FILE = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html');
function snapshots(seed, hard) {
  const out = BLAST.zones.map(() => []);
  let cur = { zi: 0, seg: 0, ch: G.advNewChar() }, cp = JSON.parse(JSON.stringify(cur)), luck = seed * 7, tries = 0;
  while (cur.zi < BLAST.zones.length) {
    if (!out[cur.zi][cur.seg]) { const c = JSON.parse(JSON.stringify(cur.ch)); c.hp = G.advMaxHp(c); c.xp = Math.round(c.xp); c.coins = Math.round(c.coins); c.shield = 0; out[cur.zi][cur.seg] = c; }
    const b = S.playSeg(seed, cur.zi, cur.seg, cur.ch, hard, 0.92, ++luck);
    if (!b.won && ++tries < 12) { cur = JSON.parse(JSON.stringify(cp)); cur.ch.hp = G.advMaxHp(cur.ch); continue; }
    tries = 0;
    cur.ch = G.advChar(b); S.shop(cur.ch);
    cur.seg++; if (cur.seg >= BLAST.segs) { cur.zi++; cur.seg = 0; }
    if (cur.seg === 0 || cur.seg === BLAST.segs - 1) cp = JSON.parse(JSON.stringify(cur));
  }
  return out;
}
const data = { normal: snapshots(1148, false), hard: snapshots(1148, true) };
const json = JSON.stringify(data, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v);
let html = fs.readFileSync(FILE, 'utf8');
const re = /\/\*ADV_TEST_CHARS\*\/[\s\S]*?\/\*\/ADV_TEST_CHARS\*\//;
if (!re.test(html)) throw new Error('markers not found in index.html');
html = html.replace(re, `/*ADV_TEST_CHARS*/${json}/*/ADV_TEST_CHARS*/`);
fs.writeFileSync(FILE, html);
for (const d of ['normal', 'hard']) console.log(d + ': ' + data[d].map((a, zi) => `${BLAST.zones[zi]} ${a.map(c => 'L' + c.level).join(',')}`).join('  '));
console.log(`wrote ${json.length} characters of snapshots`);
