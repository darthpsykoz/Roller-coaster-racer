#!/usr/bin/env node
// Picks the seeds of the fixed 3D levels so each level's route to the finish needs
// exactly FIXED_DESCENTS[level - 1] trips back down a floor (see index.html).
//
//   node tools/pick-fixed-seeds.js            check every level, search where needed
//   node tools/pick-fixed-seeds.js 11 12 13   only these levels
//
// A level keeps its current seed when that still gives the right count. Otherwise
// seeds level*100000 + 1, + 2, … are tried in order, so results are repeatable.
// Rerun after any change to the maze generator, then paste the printed
// FIXED_SEEDS_3D line into app/src/main/assets/index.html.
'use strict';
const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const HTML = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'index.html');

function loadCore() {
  const html = fs.readFileSync(HTML, 'utf8');
  let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
  src = src.slice(src.indexOf("'use strict';") + 13, src.indexOf('/* ======================= DOM, RENDERING, GAME'));
  return new Function(src + `
    return { MAX_LEVEL, FIXED_DESCENTS, FIXED_SEEDS_3D, forcedDescents,
      gen: (level, seed) => { mazeLevel = level; maze3D = true; return generateTrack(seed); } };`)();
}

if (!isMainThread) {
  // Worker: try every `step`-th candidate seed of one level until one matches
  const G = loadCore(), { level, offset, step } = workerData;
  const want = G.FIXED_DESCENTS[level - 1];
  for (let i = offset; ; i += step) {
    const seed = level * 100000 + i;
    let got;
    try { got = G.forcedDescents(G.gen(level, seed)); } catch (_) { continue; }
    parentPort.postMessage({ i, seed, got });
    if (got === want) return;
  }
}

// Worker k tries indices k+1, k+1+threads, … in order. The lowest matching index wins,
// so the answer doesn't depend on thread timing: stop once every worker has moved
// past it (or has itself found a match, which is when it stops).
async function search(G, level, threads) {
  const want = G.FIXED_DESCENTS[level - 1];
  return new Promise(resolve => {
    const st = Array.from({ length: threads }, () => ({ lastI: 0, matched: false }));
    const workers = [];
    let best = null, tried = 0, finished = false;
    const check = () => {
      if (finished || !best) return;
      if (!st.every(s => s.matched || s.lastI + threads > best.i)) return;
      finished = true;
      workers.forEach(w => w.terminate());
      resolve({ seed: best.seed, tried });
    };
    for (let k = 0; k < threads; k++) {
      const w = new Worker(__filename, { workerData: { level, offset: k + 1, step: threads } });
      w.on('message', m => {
        tried++;
        st[k].lastI = m.i;
        if (m.got === want) { st[k].matched = true; if (!best || m.i < best.i) best = m; }
        check();
      });
      workers.push(w);
    }
  });
}

(async () => {
  const G = loadCore();
  const levels = process.argv.slice(2).map(Number);
  const todo = levels.length ? levels : Array.from({ length: G.MAX_LEVEL }, (_, i) => i + 1);
  const seeds = [...G.FIXED_SEEDS_3D];
  const threads = Math.max(1, Math.min(8, require('os').cpus().length));
  for (const level of todo) {
    const want = G.FIXED_DESCENTS[level - 1], cur = seeds[level - 1];
    const got = G.forcedDescents(G.gen(level, cur));
    if (got === want) { console.log(`level ${level}: seed ${cur} ok (${got} descents)`); continue; }
    const t0 = Date.now();
    const r = await search(G, level, threads);
    seeds[level - 1] = r.seed;
    console.log(`level ${level}: seed ${cur} had ${got} descents, want ${want} -> seed ${r.seed} (${r.tried} tried, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  console.log(`\nconst FIXED_SEEDS_3D = [${seeds.join(', ')}];`);
})();
