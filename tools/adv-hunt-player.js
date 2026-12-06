// The Adventure's real hunt stage (Monster Hunt's course with the Adventure's numbers, advHuntTune) played for
// `hunt.time` s by Monster Hunt's human-like player (decisions `react` s late, turning its view at TURN rad/s, the
// touch aim help), with the same health rules as the game's advHuntStep: a monster or throw reaching you = hit × max
// health (plating, Turtle shell / Iron will, Evasion, shield first), broken track / a falling thing = a crash, kills
// give experience and shield, Self repair, Second wind. Used by tools/adventure-sim.js (test 28, the user: the sim's
// stand-in hunt on a loop didn't match the real stage).
'use strict';
const STEP = 1 / 120, TURN = 2, HELP = 0.14, VIEW = { h: 0.27, v: 0.54 };
module.exports = function playAdvHunt(G, b, react = 0.35) {
  const c = b.c, DELAY = Math.round(react / STEP), up = id => G.advUp(c, id);
  const gun = Math.max(0, Math.min(6, Math.round(c.items.dmg + up('rate') * 5 + up('dmg') * 3)));
  const run = G.newHunt(G.advSegSeed(b.seed, b.zi, 70 + b.seg), b.zi + 1, { gun, life: 0, hearts: 5, hard: b.hard }), H = run.hunt;
  H.quota = 1e9; H.adv = G.advHuntTune(b);
  const A = { t: 0, ups: 0 }, queue = [], mq = [];
  let cam = null, last = null;
  const dist = (g, q) => Math.hypot(q.x - g.x, q.y - g.y, q.z - g.z);
  const alive = t => t && (H.foes.includes(t.ref) || H.shots.includes(t.ref));
  const choose = cur => {
    const g = G.huntGun(run);
    const th = [...H.shots.filter(s => !s.bad).map(s => ({ ref: s, pos: () => s })), ...H.foes.map(m => ({ ref: m, pos: () => G.huntPos(run, m) }))]
      .filter(t => dist(g, t.pos()) < 900).sort((x, y) => dist(g, x.pos()) - dist(g, y.pos()));
    if (cur && alive(cur)) { const d = dist(g, cur.pos()); if (d < 900 && !(th.length && th[0].ref !== cur.ref && dist(g, th[0].pos()) < 0.5 * d)) return cur; }
    return th[0] || null;
  };
  const moves = () => {
    const p = run.p, v = Math.max(p.v, 1); let jump = false, brake = false;
    for (const hz of H.hazards) { if (hz.done) continue; const d = hz.cs - p.cs;
      if ((hz.kind === 'gap' || hz.kind === 'pack') && d > 0 && d <= v * (react + 0.25) && p.jump < 0 && p.cool <= 0) jump = true;
      if (hz.kind === 'drop' && hz.t0 >= 0 && !hz.landed && p.brakeCool <= 0 && p.brakeT <= 0) brake = true; }
    return { jump, brake };
  };
  for (let k = 0; k < BLASTT(G) * 120; k++) {
    queue.push(last = choose(last)); mq.push(moves());
    const t = queue.length > DELAY ? queue.shift() : null, mv = mq.length > DELAY ? mq.shift() : { jump: false, brake: false };
    const g = G.huntGun(run); if (!cam) cam = { x: g.tx, y: g.ty, z: 0 };
    if (alive(t)) { const q = t.pos(), n = dist(g, q) || 1, w = { x: (q.x - g.x) / n, y: (q.y - g.y) / n, z: (q.z - g.z) / n };
      const ang = Math.acos(Math.max(-1, Math.min(1, cam.x * w.x + cam.y * w.y + cam.z * w.z))), kk = ang < 1e-6 ? 1 : Math.min(1, TURN * STEP / ang);
      cam = { x: cam.x + (w.x - cam.x) * kk, y: cam.y + (w.y - cam.y) * kk, z: cam.z + (w.z - cam.z) * kk }; const m = Math.hypot(cam.x, cam.y, cam.z) || 1; cam.x /= m; cam.y /= m; cam.z /= m; }
    let aim = { dx: cam.x, dy: cam.y, dz: cam.z }, bestA = HELP;
    for (const q of [...H.shots.filter(s => !s.bad), ...H.foes.map(m => G.huntPos(run, m))]) { const n = dist(g, q) || 1, a = Math.acos(Math.max(-1, Math.min(1, ((q.x - g.x) * cam.x + (q.y - g.y) * cam.y + (q.z - g.z) * cam.z) / n))); if (a < bestA) { bestA = a; aim = { dx: q.x - g.x, dy: q.y - g.y, dz: q.z - g.z }; } }
    G.runStep(run, { lean: 0, jump: mv.jump, brake: mv.brake, aim, view: VIEW }, STEP);
    // the game's advHuntStep
    let crash = false;
    for (const ev of H.events) {
      if (ev.type === 'fellin' || ev.type === 'crushed') crash = true;
      else if (ev.type === 'hurt') {
        let d;
        if (crash) { d = Math.max(G.BLAST.envMin, G.BLAST.env - up('bumper')) * G.advTakeMul(c); crash = false; }
        else d = H.adv.hit * G.advMaxHp(c) * (1 - up('armor')) * G.advTakeMul(c) * (1 - up('dodge'));
        const sh = Math.min(c.shield, d); c.shield -= sh; c.hp -= d - sh;
      } else if (ev.type === 'kill') {
        A.ups += G.advGainXp(c, G.BLAST.foes.walker.xp * (1 + up('xp')) * (b.hard ? G.BLAST.hard.xp : 1));
        c.shield = Math.min(G.advShieldMax(c), c.shield + G.advShieldKill(c) * G.advShieldMul(c));
      }
    }
    H.hearts = H.maxHearts; if (run.p.dead === 'hunt') run.p.dead = null;
    if (up('regen') > 0) c.hp = Math.min(G.advMaxHp(c), c.hp + Math.min(G.BLAST.regenMax, up('regen')) * STEP);
    run.added.length = 0; run.removed.length = 0; run.events.length = 0; H.events.length = 0;
    if (c.hp <= 0) { c.hp = 0; if (!G.advRevive(c, A)) return { won: false, ups: A.ups }; }
    if (run.p.dead) return { won: false, ups: A.ups };
  }
  return { won: true, ups: A.ups };
};
const BLASTT = G => G.BLAST.hunt.time;
