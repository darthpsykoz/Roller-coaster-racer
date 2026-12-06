# Crazy Coasters

A roller-coaster racing maze game. The player rides a pod through a maze of one-way
looping tracks and must find a route from the start to the finish. It runs in a web
browser (three.js, WebGL) and as an Android app that wraps the same web page.

The whole game is one self-contained HTML file. The Android app is a thin WebView
wrapper that shows that file offline.

## Game rules (design decisions, keep these unless told otherwise)

- **Main menu** (`showTitle`, shown after the splash): **Adventure** on top as the main card (`mode-main`, full width),
  then 'Special modes' as cards 2 across (Maze, Coin Run, Monster Hunt, Glide'n'dive, Race; all on one row on a phone on
  its side, titles only there; add new modes as more cards), then a
  row of small links: Settings, **Guide** (`showGuide`, `GUIDE`: a tab per mode plus Controls, short
  bullet points on what to do, the buttons and the mechanics; the mode start screens keep to a line or
  two and point here) and **About** (`showAbout`: the game by Vin or Lose Games, created and designed by
  Vineeth Varma, coded by Claude, GitHub link for feedback `FEEDBACK_URL`, privacy policy). **Every menu
  must fit on a phone without scrolling** (checked in the browser on a Pixel 7 in portrait and landscape):
  compact styles for phones / short screens (`@media (max-height: 820px), (max-width: 560px)`: 820 so a 1366×768 laptop window fits too), maze
  levels 5 across as just the number and best time on touch screens; on a phone on its side
  (`orientation: landscape` and max-height 520px) a slim title bar, the ride buttons over the bottom of the
  view instead of below it, and menus that use the width (two columns of settings, choices on one row, the
  Guide in two columns); while a menu is open the ride buttons are taken out of the layout
  (`body[data-overlay]`, set by `showOverlay` and a watcher on the overlay's `hidden`).
  The modes: **Maze** (everything below unless marked otherwise), **Coin Run** (endless), Monster Hunt
  and Glide'n'dive. The menu also has **Settings** (`showSettings`, `state` 'settings'): Graphics, Sky, Sound, Camera
  (chase/seat), Steering (Buttons / Tilt phone, `rollercoasterracer.steer`: `tiltSteer` from the
  `devicemotion` gravity, the angle the screen is turned from upright in portrait or landscape, 4° dead
  zone, full at 25°; iPhone asks permission; the Lean buttons are hidden while tilting; the maze maps it
  to left/straight/right, Coin Run to holding a lean, Glide'n'dive to an analog glider turn; iPhone
  readings are flipped to match Android's; jump and brake stay on the buttons: tipping the phone
  forward/back for them was tried and testers found it worse), and **Customize** (`showGarage`, back to Settings when done): coaster size Small/Medium/Large
  (looks only; hitboxes never change so records stay fair), coaster colour, rider
  Boy/Girl and clothes colour, saved as `rollercoasterracer.profile` and used in both
  modes (`playerCarMesh`, `riderParts`; your colour is also your dot on the maps). The
  preview is a small separate WebGL renderer (`openGaragePreview`), closed on leaving.
- **Coin Run** (core: `RUN`, `genRunPiece`, `runStep`; browser: `showRunReady`,
  `buildRunPiece`, `syncRunScene`, `drawRunHud`): an endless course built in pieces
  ~`RUN.ahead` units of track ahead and dropped `RUN.behind` behind. It always moves
  forward (+x) but wanders: each piece is made in its own frame (`runLocal`: u forward,
  v right, heading function, hills) and turned/moved onto the course end (`runEdge`);
  zig-zags, banked turns, and a heading kept within `RUN.maxTurn` (~45°) of +x so the
  course never crosses itself. Pieces: plain (coins, blocks and critters to jump, beams
  to lean away from, gift boxes), split (two branches that rejoin; one always has a
  wall or monster), **close tracks** (`multi`, branch `polish`, the user's design: 2 or 3 tracks `RUN.near` 50 apart
  that spread out over 220, run side by side for ~7 s of riding and rejoin; never two in a row; rows every
  `RUN.multi.rows` 1.4-1.9 s, either a **wall row** (some tracks walled, always an open track next to each wall) or a
  **jump row** (blocks/critters on the tracks), never both; **lean + Jump hops across** to the next track
  (`RUN.hopT` 0.55 s, `hopCool` 0.2, not within 240/260 of the stretch's ends; also while flying with the fairy, which
  then hops instead of landing; event 'hop'); `runPick` picks your track: the middle of three, or your lean's side of
  two; HUD hint, red 'WALL! Lean + Jump to change track' 1.3 s before a wall), show (big vertical loops R 110-170 with coins all the way round and
  sometimes a block/critter at the top, corkscrews, big camelbacks, horizontal loops).
  Big loops are R 180-250 and lean far to one side (drift 110-180, recovering over 360)
  so the whole loop and anything on it is visible from afar; coins every 40 units round it.
  Meshes are per piece in piece-local coordinates; scenery stays off the course via the
  `runWorld.occ` grid (`runNearTrack`). **Points** (`run.score`): 10 per coin, 1 per second
  survived, 500 for a jackpot; coins are counted separately (`run.coins`, which drive the
  zones). Speed = `RUN.base` (⅓ of maze top speed) × `runMult(points)` =
  log2(2 + points / `RUN.speedPts`): smooth, x1 at 0, x2 at 1000, x3 at 3000, x4 at 7000.
  **Gifts** (`runGift`, contents fixed when the course is built so runs replay):
  puncher (smash blocks, beams and walls, not critters/monsters, `RUN.power` s), shooter
  (auto-shoots critters and monsters ahead on your route), jackpot (+`RUN.jackpot`
  points; the course after a jackpot gift is spaced for that speed via `run.bonus`),
  fairy (Jump toggles between flying at `RUN.flyH` and riding the track, so you can land
  to grab coins, until it ends; flying clears blocks, critters and beams, not
  walls/monsters; the phone button reads Fly / Land). A normal jump never clears beams.
  Controls: hold ← → (or the Lean buttons) to lean; the last lean picks the branch at
  the next split (cyan hoop/path + label); ↑/Space or the Jump button (Brake becomes
  Jump, or Fly with the fairy) jumps for `RUN.jumpT` with `RUN.jumpCool` cooldown. One
  hit ends the run; best score in `switchback.run.v1.best`.
  **Zones** by coins collected (`runZone`, every `RUN.zoneCoins`, currently 100 for testing):
  plains, cave (dark, lamps, crystals, arches; headlight on), sea (water at `RUN.waterY`,
  islands, splash dips and loops that start underwater, blue fog when the camera is under
  water), volcano (lava pools, spires, embers, orange sky), mountains (the track mostly
  alternates big climbs and dives between 60 and 1300 with humps, kept above the ground;
  each piece gets its own ridge terrain: ground just under the track sloping down to the
  valley floor ~850 out, grass/rock/snow, pines and boulders on the slopes, snowy peaks
  beyond; boulders roll in. Ground is kept 45 below any track within `TCLEAR`, sloping up
  1:1 beyond 30, also against track built later (`runWorld.trk` grid, `runClampTerrain`
  only ever lowers; trees/boulders sink with it or hide next to track), so the track is
  never underground), space (stars, moon,
  ringed planet, asteroids, no ground or pillars; the track climbs and dives anywhere
  between 220 and 1600, meteors fall), Sky City (`city`: skyscrapers with a
  window texture in world units, `MAT.tower`, `cityGeometry`, lit windows at night; plain
  pieces between 40 and 650; show pieces `tower` = straight up a skyscraper wall, over the
  roof, straight down the far side (`runTowerClimb`) and `helix` = 1-2 turns round a round
  tower, climbing or descending (`runHelix`); the towers the track uses are core data
  (`piece.towers`, `runInTower`) and no track may pass through one (tested); they are
  see-through glass (`MAT.towerSee`) so what's beyond them is never hidden; skyline
  towers are removed if later track runs into them; girders fall).
  **Track is see-through in Coin Run** (`MAT.runRail/runTie/runPillar`, opacity 0.1-0.22,
  no shadows) so it never hides coins or dangers; the maze keeps the solid track.
  **Danger warnings** (`RUN_WARN`, `RUN.warnT` = 3 s ahead on your route): each danger has
  its own sound (block knock-knock, beam ringing bar, wall alarm, falling-hazard ping,
  critter chitter, monster growl), panned to its side (beam bar side, split branch side). The course height `run.pz` carries from piece to
  piece (`runLocal` base); other zones ease it back to `RUN.z`. **Start** (Coin Run
  screen, `rollercoasterracer.runstart`): Classic = plains, cave, sea, volcano, then a
  random zone (from all seven) every `RUN.zoneCoins`; or start in a chosen zone, then
  random. Best score per start (`runBestKey`). Zones advance one step at a time and last at
  least 3 pieces, so a jackpot can't skip one. When a zone is due, track that is still
  far ahead (beyond max(900, 2.5 s)) is rebuilt from the saved generator state
  (`piece.start`) so the zone arrives within seconds instead of after the ~3600 units
  already built. The atmosphere eases between zones (`applyZoneEnv`, `ZONE_ENV`) and is reset
  by `readColors()` when leaving Coin Run. Each zone but the plains has a **falling
  hazard** (`kind: 'drop'`, style stalactite / wave / bomb) marked by a ring on the track:
  it starts to fall when you're `RUN.dropFall` s away at your current speed, so at full
  speed you arrive as it lands; **brake** (↓ / S / phone Brake button: `RUN.brakeT` at
  `RUN.brakeTo` of speed, `RUN.brakeCool` = 3 s cooldown) to arrive after. Drops are
  spaced ≥ a brake cooldown apart. The puncher smashes drops too.
  Turns usually swing to a strong diagonal (0.4–0.8 rad) and the course holds it.
  **Fairness:** obstacles are spaced along the course (`run.lastObsS`) for the speed the
  rider could reach by then (planned as `runMult(points + bonus + 1500)`) (1.6 s apart, 2.5 s between two jumps, none in the run-up to
  a split); `node tools/test-coin-run.js` must pass (a perfect bot survives 10-minute
  runs; course joins, rejoining branches, heading limit; close tracks leave an open track by every wall and a wall ends the run unless you hop across; each power; falling hazards hit
  without braking and are dodged by braking at x1/x3/x6). Seeded and
  fixed-step like the maze.

- **Monster Hunt** (third mode on the main menu, test branch `hunt`; core: `HUNT`, `HUNT_FOES`,
  `HUNT_BOSS`, `newHunt`, `huntStep`; browser: `showHuntReady`, `syncHunt`, `huntAim`, `drawHuntHud`):
  a Coin Run course (`newRun(seed, zone, { level })`, `run.hunt`) with no coins, obstacles or
  splits, at a steady `HUNT.speed` (1.5) × `RUN.base` (was 2; slowed for free look on phones), while monsters come at you **from all sides** (test 14, the user's design): walkers along the ground towards
  the track, from ahead (`walkAhead` 1100-1500 along the track: they close in at your speed plus theirs) or from behind (`HUNT.fromBehind` 0.3, `walkBehind`, faster than you; up to `walkSpread` 120 + 60 × level to
  the side), flyers from any bearing round you, a little above you (never below 40, i.e. above the ground; any height
  in space), closing in and weaving. **Free look:** the mouse (pointer lock after a click; Esc frees it; one huge
  movement on locking is ignored), dragging a finger, ← → or tilting the phone **as a joystick** (test 16; the user found a
  1:1 gyro, where the view followed the phone's angle, didn't work: the tilt angle sets how fast the view keeps turning,
  `HUNT_LOOK.tilt`: turned like a steering wheel (`tiltState.roll`, the same reading as tilt steering) = keep turning
  that way, up to `yaw` 2.4 rad/s; tipped forward/back from how you held it when the ride started (`tiltState.tip`,
  `huntLook.tip0`) = keep looking down/up, up to `pitch` 1.3 rad/s; dead zones 4° / 6°, full at 28°, ^1.5 curve; top
  tipped towards you = look up; Settings "Hunt aim": Drag + tilt phone (default) / Drag, `rollercoasterracer.gyroaim`,
  touch screens only; iPhone asks permission) turn the camera (`huntLook` yaw/pitch
  relative to the track's flat heading `huntLook.base`, which isn't updated while the track points up, down or back,
  so loops don't spin the view; `huntCamera`: behind and over your gun, pitch −0.5..0.9, ±1.3 in space). Your gun
  (`HUNT.gunH` above the track) fires on its own every `HUNT.fire` s along `input.aim`, which the browser points
  through the **fixed crosshair in the middle of the screen** (`huntAim`). **Shots fly out of the crosshair** (test 17;
  the user saw an offset): they start on the camera's ray next to the gun (`aim.from`, used if within 120 of the gun),
  carry your speed, and are fast (`bulletV` 4000, `bulletLife` 0.3); they're drawn leaving the gun and merging into the
  crosshair's line in 0.1 s (`ox/oy/oz`, visual only). **Lead:** a shot aimed within `leadCone` (0.07 rad) of a
  monster/throw/boss part aims where it will be (its velocity from last step, `H.prevPos`, `huntLeadTargets`, relative
  to yours): without it, things pacing you beside or behind were never hit. The browser aims straight at a monster/thrown thing near
  it (aim help, `huntNearCross`: 34 px mouse, 90 px touch; on touch screens the camera is also pulled gently towards
  it, `huntPull`); never at 'leave it' throws or boss armour. **Red arrows** at the screen's edge point to monsters
  you can't see (yellow for throws), bigger and pulsing as they get close. 7 levels = the zones in order
  plains, cave, sea, volcano, mountains, city, space (`HUNT.levels`). The track weaves left and right more with the
  level (mostly zig-zags; `HUNT.curve` 0.1 → 0.68, about 16° → 92° of turning per 1000 units) but stays nearly level:
  each zone has one height (`huntZoneZ`, where the level starts too), only low hills (4 + 1.2 × level), slopes under
  ~6° → 13° with the level (`huntZoneZ` climbs ≤ 0.08 × piece length; dips only above 150); show pieces again since
  free look (`HUNT.show` 0.15 → 0.35 by level): corkscrews, flat loops, one low hump (~15°), splash dips at sea, wide
  vertical loops (R 180-250) from level 3; no hazards on show pieces (moved past them). Some walkers dodge shots by jumping (`dodger`: min(0.5, 0.1 × (level − 1))).
  Later levels may need upgrades (planned) rather than be beatable with perfect aim alone.
  Monsters get tougher with the zone, health set per zone in `HUNT_FOES` (walker/flyer: plains 1/1,
  cave 3/2, sea 3/2, volcano 4/3, mountains 4/3, city 5/3, space 5/4; `hpGrow` 0, an earlier
  shrinking multiplier made Space the easiest) and a little faster with the level.
  **Balance** (all in `HUNT`, tuned with `tools/hunt-reaction.js`, a 300 ms reaction-time
  player, **tuned for phones** (test 17): 0.35 s reaction, turning its view at `TURN` 2 rad/s, touch aim help `HELP`
  0.14 rad, sticking with a target until it's down, taking off ~0.25 s before broken track; free look made spawns much
  slower: `spawnAvg` 2.6-3.5 s, `maxAlive` 2 + 0.4 × level, `pair` 0.15, `foeSpeed` 1.1, so levels last ~1.5-5.5
  minutes; it also reports hearts lost by cause): `spawnAvg` per level, `pair` (two at once), `maxAlive`, `foeSpeed`, `speedGrow`,
  `bossHpGrow`, boss `volley` (extra throws at once: the damage a faster gun can't stop, which
  is what makes Life worth taking). Targets (`node tools/hunt-reaction.js 0.35`): levels 1-2 no hearts lost, 3 0-2, 4 about half lost without
  upgrades, 6-7 need upgrades; the tool's campaigns (full health each level, up to 3 tries per level) get through all 7
  levels with any upgrade choice, now and then needing a 2nd or 3rd try (the T-rex, space). The test player jumps and brakes perfectly (300 ms late), so real
  players lose more to hazards, which is damage only Life protects against. After `HUNT.quota(level)` = 20 + 4 × level (test 20, the user's call: 24 → 48, was 20 + 10 × level)
  kills the boss comes in from far ahead and stays `HUNT.bossGap` (420) ahead, swaying well to each side
  (`HUNT.boss.sway` 120, so a camera that never turns can't beat it); the track ahead is rebuilt as the boss's own
  (`runRebuildAhead` returns where, `hunt.arenaCs`; test 18, the user's call: **boss fights twist and loop**:
  `HUNT.boss.show` 0.45 loops/twists/humps, weaving at least `HUNT.boss.curve` 0.55, hills; Normal and Hard alike). The
  boss walks straight across loops and twists (`huntBossCourse`: the chord from a show piece's start to its end), so
  it's never upside down; a purple BOSS arrow points to it when it's off screen; the phone aim help never pulls the
  camera towards boss parts and needs precise aim on them (34 px), else a still phone beat the T-rex. The boss stands low (centre r × 0.55 + 10 above the
  track) and its parts (ice ledge, crane cable, shield pods, kraken arms) sit beside and in front of
  it, so all of it stays on screen even on a portrait phone (checked in the browser). 5 hearts
  (`HUNT.hearts`); a monster or throw reaching you costs one.
  **Bosses** (`HUNT_BOSS`, `huntBoss`, `huntBossParts`, `HUNT_THROWN`): armour body (shots
  'clank'), weak point only open after the right move; throws to shoot and throws to leave
  alone (marked with a no-shoot sign; they fly past you; shooting one backfires):
  dinosaur (shoot its rock while near its head, s.t < 1.2 → eye open 3 s; made tougher in test 18 after the user found
  it too easy: sways ±200 (`sway`), 110 health, throws every 1.8 s with an extra rock (`volley` 1, a boss's own volley adds to `HUNT.volley`),
  breaks the track or drops a boulder every 3 s (`hazEvery`), and every 2nd stomp (`twist`) **twists the track** about
  5 s ahead (`HUNT.boss.twistAt`): the course there is rebuilt starting with a corkscrew, wide loop or flat loop
  (`run.forceShow`), pending hazards are moved off it (`huntHazardSpot`), event 'twist' (toast 'STOMP! The track ahead
  twists!', shake)), spider queen (3 webs
  shot → belly open; egg sacs hatch spiderlings if shot; test 19: once she arrives she **crawls all round you on her
  giant web** (`orbit`: { w 0.35 rad/s, h 45 above you }, at `HUNT.bossGap`, easing in over 1.5 s with `B.orbK`, turning
  back every 4-9 s; `huntPos` → orbit, `huntPosOn` = the course; a see-through web texture `huntWebTexture` behind her
  facing you), so not aiming is punished: a player who never turns loses to her), kraken (throws from its head or one of 4
  tentacles spread over the screen, `launchers`; shooting a blue water ball opens the arm that
  threw it for 2.5 s; shooting a black ink ball costs a heart; closed arms clank), lava dragon (mouth opens before fire breath: 6 hits stop it, else it
  burns you; lava bombs split into fireballs if shot), bigfoot (shoot the ice overhang → chest
  open; the ice hangs from a ledge beside its head; hitting Bigfoot makes it throw twice as fast), mega robot (shoot the crane cable → core
  open; hitting armour = missile barrage; flares backfire), alien mothership (3 shield pods in the
  shown order 1-2-3 → core open; wrong order = shields back + counter-attack; mines backfire).
  A hint for each boss shows when it arrives (`HUNT_HINT`). Throws are aimed at where you'll be
  on the track (`runCourseAt` ahead), so they still find you on a weaving track.
  **Jump and brake** (Space/↑ and ↓; phone Jump and Brake buttons, lean buttons hidden; the gun
  rises with your jump): track hazards by course distance (`huntHazards`, `hunt.hazards`):
  `gap` = broken track (burning: charred stubs, molten rail ends and drips, a molten pool, flames
  and rising embers; yellow ring; HUD 'JUMP'): on the track there = a heart, jump over
  it; `drop` = a falling thing in the zone's style (red ring, HUD 'BRAKE when it falls' → 'BRAKE
  NOW'): falls when you're `RUN.dropFall` s away, so at full speed it lands on you (a heart),
  brake to arrive after; `pack` = health pack above the track (green, HUD '+2 ♥'): jump through
  it for `HUNT.packHeal` hearts (just one per level, on the way to the boss). Levels add hazards every `HUNT.hazEvery[level]` s (from level 2;
  **only falling things before the boss** (test 15, the user's call: with free look you may be facing backwards and
  can't see broken track coming, while a brake needs no exact timing and the HUD warns you); broken track only in
  boss fights, where you face forward), bosses every `HUNT.bossHazEvery` s (alternating
  broken track / their `drop` style); all spaced `HUNT.hazGap`
  s of riding apart, appearing `HUNT.hazAhead` s ahead. Levels have 20 + 4 × level monsters;
  spawns are slow at first and faster near the boss (`HUNT.spawnRamp`).
  **Upgrades and campaign:** Gun lvl g fires (1 + 0.5 g)× as often (`huntFireEvery`); Life lvl l
  gives 5 + 2 l hearts (`huntMaxHearts`). The Monster Hunt screen has **Campaign** (levels 1-7 in
  order; test 20, the user's call: each cleared level unlocks the next and **every level starts with full health**
  (`resetRun` passes only the upgrades); after each cleared level pick Gun +1 or Life +1; losing keeps the level
  unlocked and you try it again (it no longer ends the campaign); saved as `huntSave.camp` = { level, gun, life },
  furthest level `campBest`) and **Practice** (any level, Gun/Life 0-6 set by hand,
  for testing; **Start at: Monsters / Boss** (`huntSave.practice.bossNow`, `up.bossNow`: the quota already met, so the
  boss comes at once; such runs don't set best times or unlock levels)). `newHunt(seed, level, { gun, life, hearts, bossNow })`. Version label `HUNT_VERSION` on
  that screen (bump it with each change so testers can tell which build they have).
  **Hard mode** (Difficulty Normal/Hard on the Monster Hunt screen, `huntSave.hard`, `up.hard`,
  `hunt.hard`, `HUNT.hard`): hazards 2.5× as often (level 1 too; 2.6 s of riding apart, two drops at least
  3.4 s apart so the brake is back), boss fights keep the weaving track (no level stretch), the gun fires 0.7× as
  often at every upgrade level (eased in test 17 from 3.5× and 0.5× for phone play). Normal and Hard keep
  separate campaigns, furthest level and best times (`huntCamp`/`huntSetCamp`, `huntBest`,
  `huntCampBest`); a HARD tag shows next to the hearts.
  `HARD=1 node tools/hunt-reaction.js 0.3`: mixed campaigns finish about 1-2 in 4. Progress/best times in `rollercoasterracer.hunt`; `HUNT_ALL_OPEN` (testing)
  opens every level. Monsters glow in the cave. `node tools/test-hunt.js` must pass (perfect
  play clears every level using each boss's mechanic, armour hits never do damage, never shooting
  loses, monsters come from all sides and flyers above the ground, no broken track before the boss, "start at the boss",
  boss fights twist and loop, the boss moves smoothly across loops, the T-rex's stomps twist the track, determinism).

- **Glide'n'dive** (fourth mode on the main menu; called Roller Madness until test 18, renamed at the user's request:
  the code keeps the `mad`/`MAD` names, the test branch `madness` and the storage key `rollercoasterracer.madness`; core: `MAD`, `madTrack`,
  `madLoop`, `newMadness`, `madStep`, `madAirMove`, `madDraft`, `madDiveTarget`, `madHome`, `madLand`, `madFoes`;
  browser: `showMadReady`, `buildMadWorld`, `syncMadScene`, `madCamera`, `drawMadHud`; version label
  `MAD_VERSION`, bump it with each change). **Two ways to play** (Glide'n'dive screen,
  `showMadReady`): **Campaign** = 7 levels, the zones in order (`MAD.zones`: plains, cave, sea, volcano,
  mountains, city, space; the zone sets the sky/fog/light through `applyZoneEnv`, trees only in plains /
  mountains / sea), each unlocked by clearing the one before (`MAD_ALL_OPEN` = all open for testing);
  a level starts with 2 small + 1 big monster cars on level 1 and one more each level (`madFoeSize`: every
  3rd is a truck), and is cleared by smashing them all (`m.won`; best time per level); **Free ride** =
  pick an area (that zone's level circuit), smashed monster cars come back after `MAD.respawn` s, every
  `freeEvery` (5) kills there's one more, every 3rd new one is a truck (best score per area). Progress in
  `rollercoasterracer.madness` (`madSave`: cleared, best, free). **Difficulty Normal / Hard** (`madSave.hard`, `m.hard`;
  Hard keeps its own progress and records in `madSave.hardRec`, read through `madRec()`; HARD tag in the HUD): in Hard
  the lock-on needs you twice as close, in place and in speed (`MAD.lock.hard` 0.5 × the reach and × `match`).
  `newMadness(seed, { mode, level, zone, hard })`.
  Each level's circuit is built once (`madTrackFor`, `MAD_TRACKS`). Points: 1 per second, 100 per small
  and 300 per big monster car smashed. **Every level has its own circuit shape** (test 19, the user's call: the grid
  circuits all looked alike; `madTrack(level)`, `MAD_SHAPES`, `MAD.levels[].len`, `MAD.grid`): a closed curve seen
  from above, twistier with the level: a kidney (plains), a figure of eight (cave), a wavy oval (sea), three lobes
  (volcano), switchbacks (mountains), a five-pointed star (city), a trefoil knot (space); scaled to the level's length
  (~7k → ~30k round with its features), starting far from any crossing. On it, in this order: **spiral climbs**
  (`helix` per level, `madHelix`: `helixTurns` 2 flat turns of radius `helixR` beside the track on the outside, where
  the circle is clear of other track, climbing `helixH` 360, then a plunge straight after), **vertical loops** (`loops`
  per level, R `loopR` 130, on straight-ish level stretches (≤ 0.45 rad of turning over ±240) away from crossings and
  other track; the loop's top is right above where it starts, then it moves 64 outwards on the way down, so a drop
  from the top lands on the track below), **cliffs** (`cliffs` per level, heights `cliffH`: a ramp (`climb` 750)
  easing into a crest, then a steep drop (`drop` 380), spread round the circuit clear of the other features and the
  start), **camelback humps** (`humps` rows of three hills `humpH` ~75 high, `hump` 300 long, to hop from) and
  **bridges** wherever the track crosses itself (the strand that isn't a spiral is raised on a hill of its own,
  ≥ `bridge` 110 apart; a spiral's own turns are already 180 apart). Earlier versions: a grid like the 2D maze (all
  levels alike), a 3500-wide ring, and a braid with strands stacked over each other.
  Frames: upright and banked into turns, exact loop-centre frames in loops (`la`, `lx`/`ly`
  carried through `resample`), no banking near loops. **Updrafts and obstacles** stand in open ground near the
  track (within 700 of it, never over it). Updrafts (`T.drafts`, radius `MAD.drafts.r`; how many per
  level, `drafts`: 5 on the plains down to 1 in space; first at the corners nearest the cliffs' feet,
  `T.crests` are the cliff tops) are see-through blue columns with rings and sparkles drifting up (blue
  circles on the map). The last three levels have obstacles instead (`obstacles`, `T.obstacles`, clear of
  all track, dark dots on the map): rock spires (mountains), skyscrapers with windows (city), floating
  spinning asteroids (space); flying into one loses (`p.dead` 'spire' / 'tower' / 'rock', a boom).
  **Physics on the rails:** gravity along the track (`MAD.g` = maze gravity), a motor up to
  `MAD.cruise` (450; `motor` 100: the user asked for 1.5× the speed and 2× the acceleration) that only
  pushes on the flat, light drag. The wheels hold you on crests and steep drops; only nearly upside down
  (uz < 0.2) does the track let go when it would have to pull (`MAD.stick`, curvature `kn`):
  too slow at a loop top and you fall off. Hold Brake: brake; once stopped the car turns round (`p.dir`
  flips, event 'turn') and the motor drives you off that way, which is now forward. Jump (`jumpV` 70,
  straight up off flat or banked track, off the rails' top elsewhere, so at a loop top it throws you
  down). **In the air a hang-glider opens** (`MAD.glide`, `madAirMove`; the user asked for gliding after
  pure ballistic flights felt bad): after the jump's rise you sink slowly (`sink` 50) at a steady flying
  speed (`speed` 280, about the monster cars' speed, so you can hang over one and line up a dive: the
  user found a faster glider overshot them); ← → turn the glider (`turn` 2.1 rad/s, the car banks; quick enough to follow the corners); hold ↑ / Space / the Jump
  button to dive (`dive` 430 down, pulled at `diveAcc` 650; let go and it pulls out slowly, `pullOut`, so
  even a short dive drops you a long way: a 0.4 s tap falls ~550 in 4 s);
  the dive only starts once Jump has been let go after take-off (`p.diveOk`); an updraft lifts you
  (`lift`, up to `ceiling`). Landing (`madLand`): onto the top of any upright rail within `landLat` 30
  of the track's middle (generous; never onto rails facing down or sideways), keeping the speed along it
  (either way); the car then faces that way (`p.dir`) and the motor drives you that way. Too hard
  (`crashImpact` 700, more than a full dive) breaks the car; from below = bounce; the ground (z < 0) = fell. **Monster cars**
  (`MAD.foes`) all drive forward round the circuit at the same speed (`MAD.foeV` 280, slower than you on
  the rails), so they never bump into each other; they start evenly spaced round the circuit ahead of
  you, and a new one (free ride) goes in the middle of the biggest gap, not near you. You catch them up: hop the small
  ones (16 tall); trucks are 44 tall and can't be hopped: glide over them and dive on them. Smashed only
  by coming down on them falling fast enough (vertical speed ≥ `stompV`: small 90, big 95, i.e. a dive),
  which counts as wide as a landing; gliding down onto a roof too slowly bounces you up (`bounce`); any
  other touch loses; after a smash you're put back on the rails
  where it was, riding on. **Kill effects** (`madKillFx`, `madFx`, visual only): a crunch-boom-chime
  (`kill` / bigger `killBig`), sparks, the monster car flying apart in parts (panels, wheels, spikes),
  a shockwave ring, a flash, a shake, and '+100' / '+300' with SMASHED! / TRUCK SMASHED! floating up;
  in the campaign a 'n to go' toast. **DIVE NOW and lock-on:** every 6 steps in the air the core looks for a monster
  car you can dive on (`madDiveTarget`, `p.diveAt`): its roof at least 15 under you, within `MAD.lock`
  reach (`base` + `k` × your height over it, up to `max`), roughly ahead (`cone`), and only while you
  fly along with it (your flying velocity within `match` of the car's: not across it or the other way,
  which the user found too easy); the HUD shows a big
  green DIVE NOW and that car's marker turns green (it stays up for seconds while you glide towards one:
  an earlier version only showed it when the dive's exact path hit the car, which flashed for ~100 ms
  and the user got no kills in 10 minutes). Diving while it shows locks on (`p.lock`, event 'lock',
  whoosh; HUD 'LOCKED ON') and the dive steers to where the car will be when you get down to it
  (`madHome`, `steer`, up to `maxSpeed` 900: a swoop that catches a car driving away; within `dock` of it, right overhead, it holds you on it:
  docked); letting go of dive drops the lock. A miss just lands you on
  the track. Each new monster car comes with an alert and a growl. Every monster car has
  a marker over it that shows through everything and keeps its size on screen (red; dark red for trucks;
  green for DIVE NOW; hidden when it's right next to you). Camera: chase view, higher and further back
  while gliding so you see the wing.
  HUD: kills, time, on rails / gliding / diving / updraft / rolling back, a map of the circuit (with the
  updrafts) with you and every monster car (trucks as squares, arrows for the way they go), a radar
  strip at the top (the track 3000 behind to 1500 ahead as a line, every monster car on it), and a bar
  for the nearest one within 1500 (how far, coming at you (brake to turn round) / ahead / behind, what to
  do). Phone: Jump (big button; reads Dive in the air, hold it to dive), hold Brake (stop and turn round),
  Lean buttons turn the glider.
  `node tools/test-madness.js` must pass (every level: its own longer circuit, closed, never running into itself or
  underground, all its loops, spiral climbs and climbs/drops, a hands-off ride gets round it; closed circuit, clearance, never underground, big hills /
  cliffs, updrafts, the loops, hands-off ride, brake → stop → turn round → drive off, too slow at a loop top falls
  off; the glider sinks slowly, dives, no dive while still holding Jump from take-off, a short dive keeps
  dropping you, the glider flies at about monster-car speed, a slow landing on a roof bounces, turns, an updraft
  lifts you, the ground ends the run, a glide from each big hill lands on track; a loop-top jump and dive
  lands backwards and the motor then drives you round that way; campaign levels grow, 2 small + 1 big
  + one per level, evenly spaced at one speed and still exactly as far apart after a minute, smashing them
  all clears the level; free ride respawns, one more every 5 kills, every 3rd new one a truck; diving from a loop top smashes small
  ones and trucks, hopping into a truck loses, catching a small one up and hopping it, DIVE NOW shows
  when gliding behind and above a moving one and the locked-on dive smashes it (≥ 90%), DIVE NOW stays up
  over a second gliding along with one, lock-on only flying along with it (not the other way or across),
  updrafts fewer each level and obstacles on the last three, flying into one loses, obstacles clear of
  the track, you're faster than them, running into one loses, all go
  determinism; Hard mode's lock-on twice as close (still smashing one from close behind); its test `pilot` turns to
  fly along the track below it).

- **Race** (fifth mode, test branch `race`; core: `RACE`, `raceTrack`, `newRace`, `raceStep`, `raceAI`, `raceOrder`;
  browser: `showRaceReady`, `buildRaceWorld`, `syncRaceScene`, `raceCamera`, `drawRaceHud`, `showRaceWin`; version label
  `RACE_VERSION`, bump it with each change). The user's design: you and 3 computer coasters (`RACE.rivals`, each with
  a `skill`: how often it gets each move right), each starting on its own track side by side (`lanes` 4, `gap` 55; you
  in lane `you` 1), a **fixed distance** (`len` 9k → 15k by map), first past the finish wins (places, `raceOrder`).
  **7 fixed maps**, one per zone (`maps`; `raceTrack(map)` is seeded by the map, so a map is always the same course): a
  centre line wandering left and right (twistier on later maps, never tighter than radius ~500 so the outer lane never
  folds, and never more than ~65° off course) over hills (bigger on later maps), straight and flat at the start and the
  end; the lanes beside it share the centre line's distance (`raceAt`: every lane's edge uses the centre's `cum`), so
  everyone's progress and every item are on one ruler; sideways positions are `raceLaneLat(lane)` (+ = right).
  Distance along the course is measured along the ground (`cum` = 3 per point), so gaps, items and the finish agree.
  **On the tracks:** coins make you faster (`raceMult` = log2(2 + points / `speedPts`), like Coin Run) and come back
  `coinBack` 1 s after being taken (`raceGone`; otherwise whoever leads on a track starves everyone behind; side and air
  coins never come back); many coins, some in arcs over blocks (`h`: jump to grab them; a coin right at an obstacle
  floats up); blocks to jump and bars across one side to lean away from (`beam`, Coin Run's rule: hit unless
  `tilt × leanLat × side ≤ −3.5`; a jump doesn't clear it), about `obsEvery` apart (never under `obsMin`): test 3, the
  user's call: **quick, Mario-like jumps** (`jumpT` 0.7, `jumpCool` 0.08: timing, not waiting); a hit slows you to
  `bump.to` for `bump.t` s and spills `bump.lose` of your coins. **Lean** (hold ← → / Lean buttons / tilt steering;
  `c.tilt` follows at `leanRate`). **Shared side coins:** rows only in the gaps between tracks 1-2 and 3-4 (`T.gaps`,
  the same rows in both, only where there are four tracks); lean into the gap to take them (`raceGapOf`); two alongside
  (`side.alongside`) both leaning in: the first one in holds the spot for `side.hold` 1 s, then the other shoves it out
  (event 'shove') and so on. **Glide gaps** (test 3, the user's design, replacing test 2's hilltop glide zones;
  `RACE.glide`, `T.gapList`, `raceSect`): a climb (`climb`, `height` 230) to a cliff where all four tracks end, then
  empty air (`len` 1400-2200, the last one `long` 3000 on maps 4+; `gaps` per map 1 → 3; no hills around a gap, so the
  far side is always `height` lower). Off the edge everyone glides (`c.air` { z, vz, lat, h }) at least at `glide.v`:
  you sink (`sink`), updrafts lift you (`drafts` per gap, `lift`, see-through blue columns), hold Jump to dive (`dive`;
  input `dive` is held, the phone button reads Dive; test 5, after the user kept plunging into gaps: no diving over a gap,
  and a dive only starts once Jump has been let go since take-off, `air.diveOk`, like Glide'n'dive); lean steers across (`steer`, within ±`wide`); coins in the air
  (`g.air`, over the updrafts and a high line). Gliding with no updraft falls short: drop below the far side (−20) and
  you fall (event 'fall'), lose `fallLose` half your coins (test 4, the user's call), are carried across after `fallT` s
  and set off at `fallV` × base speed ('back'). After a gap
  two tracks continue (`pair`, lanes 0-1 share the left one and 2-3 the right one: `racePairLat`, `racePhys`), then fork
  back into four (`fork`; your lean picks the branch, otherwise back to your own side). You land on the nearest track
  when you come down to it; **diving** (faster than `stompV`) onto a coaster below (within `stompR`) smashes it: slowed
  right down, and you take `steal` 30% of its coins (event 'stomp'). Test 4 (the user could never dive to catch up):
  a dive swoops you forward (`diveBoost` 1.3×), touching down costs speed (`landSlow` 0.6, so coasters that just landed
  are catchable), and **diving over the track locks on** to the nearest coaster below (from `lockBack` behind to
  `lockReach` + 2 × your height ahead; event 'lock', 'LOCKED ON' pop): the dive steers to its track and times your
  forward speed (up to `lockMax`) to arrive right on it. Rivals land as soon as they can (the user: so a
  player up above can dive on them). **Same track:** you can't drive through the coaster ahead (stuck `follow` behind it).
  Test 6 (the user: stuck behind a coaster you could never pass): **jump over it** when right behind it (`vault.reach`) and
  faster (`raceWant`: your speed from coins/turbo/its bump beats its speed; carried over to land `follow` in front, event
  'vault'; slower = you land behind it again, 'noVault', HUD says to switch track), or **jump sideways**: Jump while
  leaning (`hop.lean` 0.5) hops you onto the next track (`raceHopTarget`: four-track stretches, or the other of the two
  tracks after a gap; not where the section changes; you're on the new track halfway through, `c.hop`; clears a bar).
  **Power boxes** (test 6, the user's Mario Kart idea; `RACE.power`): a gift on every track every `every` 2300 (back after
  a second like coins); hold one at a time, ↓ / S / the Use button (the run-brake button, showing the power) fires it;
  odds by place (`odds`, `racePowerRoll`: leaders mostly crates, the back rockets and turbo). 🚀 Rocket
  (`r.rockets`) homes on the nearest coaster ahead and hits unless it's jumping (`lose` 20% coins, slowed; HUD 'ROCKET!
  JUMP NOW'); 📦 Crate (`r.crates`) lands on the track just ahead of the nearest coaster in front (`ahead` s of its
  riding) or behind you if you lead; whoever hits it is bumped (jump it); ⚡ Turbo ×`mult` speed for `t` s. Rivals pick
  up and use powers (sooner by skill), jump crates, sometimes dodge rockets, and jump over or across when stuck. **Rivals** (`raceAI(r, c, skill)`, also the tests' perfect player at skill 1):
  jump blocks, lean away from bars, lean in for side coins, hop over a coaster they're stuck behind, ride the updrafts
  (by skill), come down after a gap (now and then diving onto a coaster below) and take their own branch at a fork.
  **Fair lanes:** every lane gets the same coins, blocks and bars in the four-track stretches (each a little shifted),
  the two tracks after a gap get the same; nothing in a gap, its climb or near a fork. HUD: your place, coins and speed
  multiplier, a start → finish bar with every coaster's dot, pops (BUMP!, SMASHED…, DIVED ON YOU, TOO LOW, SHOVE…), one
  hint at a time at the bottom (JUMP / LEAN away from the bar / CLIFF AHEAD / which way the next updraft is / hold to dive /
  fork / side coins); start, finish (chequered) and GLIDE arches at each cliff edge; no track drawn across a gap or for
  the second track of a pair; gliders show a wing; a faller drops out of sight. Best place and time per map in
  `rollercoasterracer.race` (`raceSave`). Balance (`tools/test-race.js`, 42 races): perfect play averages ~1.8th and
  wins about half; the rivals 2.3-3.1. **Planned next** (the user's design): giant obstacles that force a switch,
  more Mario Kart-style powers.
  `node tools/test-race.js` must pass (every map: lanes never touch, the same coins/blocks/bars on every lane, nothing
  in a gap, glide gaps with updrafts and air coins and the far side lower, side coins only between tracks 1-2 and 3-4;
  away from the updrafts you fall and are carried across, riding them you land; the fork follows your lean; a dive
  onto a coaster smashes it and takes 30%; a bar hits unless you lean away; coins over a block need a jump; the
  side-coin shove; stuck behind a coaster; jumping over a slower one (not a faster one) and sideways onto the next track; a rocket hits unless jumped, a crate bumps unless jumped, turbo; rivals use powers and overtake in a whole race; over 42 races perfect play places best and wins most, doing nothing comes
  last; a block spills coins; determinism).

- **Adventure** (the MAIN mode, branch `adventure`, the user's design; it grew out of Blast Ride (the sixth mode, now
  gone), so the code keeps the `blast`/`BLAST` names and `mode === 'blast'`; core: `BLAST`, `BLAST_UP` (augments),
  `BLAST_SPECIAL`, `blastRun`, `blastArena`, `blastCourse`, `newBlast(seed, zi, ch, { seg, kind, hard })`, `blastStep`,
  `blastCards`, `blastPick`, `blastHurt`, `blastBot`, the character `advNewChar` / `advChar` / `advUp` / `advMaxHp`, the shop
  `advPrice` / `advCanBuy` / `advBuy`, `advPlan`, `advSegSeed`; browser: `showBlastReady` (the Adventure screen),
  `resetBlast`/`startBlast` (a segment), `buildBlastWorld`, `dogMesh`, `syncBlastScene`, `drawBlastHud`, `showBlastCards`,
  `showBlastOver`, `showAdvShop`; version label `BLAST_VERSION` ('Adventure test n'), bump it with each change).
  **One run goes plains → space with one character** (`adv` = { seed, zi, seg, ch, hard }). **A dog with a gun rides on
  the back of the coaster** (`dogMesh`, turns to what it shoots) and **shoots the nearest monsters by itself** (`gun`:
  every 0.5 s, range 430, homing; an elite in range first, a boss every other volley); you keep the coaster alive.
  **An area = 4 segments** (`BLAST.segs`; test 5, the user's call: the run was too long and the elite arena did
  nothing, so it's gone): each a ride of about 90 s (`runT`) and then, always in this order (`advPlan`), a **maze**, a
  **Glide'n'dive**, a **hunt** and the **boss** (`BLAST.specials` + 'boss'). Each segment is its own
  course (`blastCourse(zi, seg, kind, seed, hard)`: the ride, then the stage's loop), seeded by `advSegSeed`, so a retry
  rides the same course. Saves from the 6-segment version are moved on to the area's boss when loaded.
  **Transitions** (test 4, the user's call): you glide in only to the boss and the Glide'n'dive stage
  (a climb to a cliff at the end of the ride); a ride into a maze or a hunt stays level and goes straight in
  (`blastRun(.., cliff = false)`); **a cleared stage goes straight to the shop** (no updraft to ride into).
  **hunt** (`kind 'hunt'`, the user's design: the dog is knocked off and you aim yourself; survive `hunt.time` 60 s);
  **Glide'n'dive stage** (`kind 'glide'`, the user: like the mode, no dog / gun / experience from kills, health carries
  over; failed dives and collisions cost 50 instead of ending it; a few coins a car; a fixed experience (`maze.xp`) for
  smashing them all).
  **The user: the hunt and the Glide'n'dive stage are played in their own modes, not on a loop** (test 3): with
  `opt.handoff` (the game sets it) the ride ends like the maze's (`b.mazeDue`, event 'handover') and the browser hands
  over: **`startAdvHunt`** = Monster Hunt's course for the area (`newHunt(.., level = area + 1, { gun from your build:
  Gun items + Rapid fire + Heavy rounds })`, `quota` 1e9 so no boss, free look / crosshair / aim help as in Monster
  Hunt); `advHuntStep` (after each `runStep`) turns hearts into your health (a monster or throw reaching you = 10 ×
  `zoneDmg` monster damage through shield and plating; broken track / a falling thing ('fellin' / 'crushed') = a crash,
  50), keeps the hearts full, gives experience and shield per kill, ends after 60 s (`advHuntEnd`); test 9 (the user: all
  monsters died in one hit and did nothing): **the hunt gets the Adventure's numbers** (`advHuntTune` → `run.hunt.adv`, read
  by `huntSpawn` / the spawn pace / shot hits only when set, so the Monster Hunt mode is unchanged): monsters `hunt.hp` ×
  `zoneHp`^`hpPow` (÷ the area's base walker), your build's damage a shot (`advDmgMul` × `advWpMul` × average crits), spawns ×`spawn` ×
  `spawnArea` (space a little slower), `more` alive at once, and a monster reaching you costs `hit` × your max health
  (7% Normal, 8.8% Hard; Hard's extra comes in over the areas, 30% → 100%), less plating and shield.
  Hard's hunt stage eased in test 28 (`hard.huntHp` 1.6, was 1.9; `hit` [0.07, 0.078]). `node tools/adventure-hunt.js 0.35` (Monster Hunt's human-like player with a simulated run's characters): Normal costs
  about 15-75% of your health, Hard 30-215% (test 12; from the sea on often fatal); **`startAdvGlide`**
  = Glide'n'dive's circuit for the area (`newMadness(.., { mode: 'camp', level: area + 1 })`, its monster cars);
  `advGlideStep` (after each `madStep`): a crash costs 50 once; **running into a monster car wrecks it** (the user's
  call: it counts as smashed, and you ride on from there); any other crash (a fall, flying into something) puts you
  back on the rails 120 before where you left them, with 2 s in which another crash costs nothing (`advGlide.inv`;
  before this fix the same car hit you every step: 100 → 0 at once); `mad.won` = cleared + the fixed experience
  (`advGlideEnd`). Both draw a health panel
  (`drawAdvStageHud`), hide the run's world while they play (`advHideRun`) and come back with `advBackToRun`. The core
  still has loop versions of both stages (`blastArena(.., 'hunt' / 'glide')`, aimed shots `input.aim` / `straight`,
  monster cars `BLAST.cars` / `b.cars` / `blastSmashCar` with a dive lock-on): **only the simulator and tests use them**
  (no `handoff`), as stand-ins for the modes.
  **maze** (`kind 'maze'`, the user: no traffic, monsters attack all the time and give no experience, hitting harder and
  coming faster with time; a fixed experience for getting out; ~8 loops in the plains → ~20 in space): the ride ends with
  `b.mazeDue` (event 'maze') and the browser hands over to the maze mode (`startAdvMaze`: `mazeLoops` =
  `maze.loops(zi)` = 8 + 2 × area (overrides `LOOPS_PER_LEVEL × level`; the fixed levels are untouched); **flat (2D) until
  the mountains, 2 floors from there** (the user's call); **hold ← → (or tap ◀ ▶) to pick that side** at the switches,
  kept until you pick the other (`readInput` / the lean buttons; the same in the special Maze mode); a crash says so ('back to the start of the maze'); a maze that fails to build tries another seed; T / the back gesture go to the main menu, never the maze levels (`showMenu` refuses while `advMaze` is set: that left a half-ended maze), and reaching the finish always ends it (a safety net in `simStep`); no
  traffic, the run's world hidden, not disposed); the swarm (`newSwarm` / `swarmStep`, core: flyers from all round homing
  on you, `every0` → `everyMin` s apart, damage × (1 + t × `ramp`), the dog shoots them) runs in the maze's step
  (`advMazeStep`); a crash costs 50 and the maze starts again; the finish: `advMazeEnd(true)` = `advGainXp(maze.xp)`
  and the segment is cleared; knocked out (health 0): back to the checkpoint. Cards still due carry into the next
  segment (`adv.pending`).
  **Boss moves** (test 22, the user's design: every boss used the same sweep, and lots of small attacks did big damage):
  **each boss has its own 3-4 big moves used one after another** (`BLAST.bossMoves[zone].seq`: [kind, name, pattern]),
  one at a time, with a break of `rest` 4 s on Normal, 2 s on Hard (a quarter shorter under 40% health) after each
  lands; kinds: **sweep** (jump as it lands), **lanes** (the tracks struck one after another in a pattern,
  `BLAST.bossLanes`: lr / rl / outin / inout; each strike is a long red strip down the track shown in its last 2 s,
  `stripeM`; hop off the next one; a jump doesn't help; it covers ±0.9 s of riding so braking doesn't dodge the whole
  pattern) and **stomp** (lands across all three tracks where you'll be: brake). T-rex: TAIL SWEEP, STAMPEDE (L→R),
  STOMP; spider queen: WEB DROP (outer, then middle), LEG SWEEP, CAVE-IN, WEB DROP (R→L); kraken: TENTACLE SLAM
  (middle, then outer), TIDAL WAVE, TENTACLE SLAM (L→R), WHIRLPOOL; dragon: FIRE BREATH (L→R), METEOR, TAIL LASH, FIRE
  BREATH (R→L); Bigfoot: GROUND SLAM, ICE PILLARS (outer → middle), AVALANCHE, ICE PILLARS (middle → outer); mech: LASER
  SWEEP, MISSILE RUN (L→R), BOMB DROP, MISSILE RUN (outer → middle); mothership: PLASMA LANES (R→L), BEAM SWEEP, METEOR
  SHOWER, PLASMA LANES (middle → outer). Damage: big `dmg` sweep 30, lanes 24, stomp 30, bite 36; **small**: one lob
  (5) or a rocket volley (2 each, ranged bosses) in a long enough break. Strikes and stomps are aimed where you'll be
  at full speed (speeding up included). HUD: the move's name and how to dodge it as it starts, then which track(s) in
  how long (HOP OFF! if yours) / BRAKE NOW. The bot dodges them (`blastBot`: hops off struck tracks, brakes for stomps).
  **Bosses** (test 5, the user's design; `BLAST.boss`, `BLAST.bossMoves` (each area's names for its attacks),
  `blastBossStep`, `blastBossOpen`): the zone's Monster Hunt boss model on a loop of 3 tracks (`blastArena`, R 380),
  health `hp` 170 × `zoneHp` (test 8, the user: less health, but its telegraphed attacks hit hard: `dmg` sweep 30, bite 36, volley 15, rain 22), **monsters keep coming** (`harass`, flagged `noXp`: no experience,
  no coins; test 13, the user: **small** (`harass.hp` 0.5 × health) and **each kill mends `harass.heal` 3% of your max
  health, or adds `harass.shield` 2 shield when you're full**, `f.mend`, event 'mend'), beating it gives `coins` 100. **Plains to mountains** (`zi < rangedFrom` 5): it stands in the middle;
  **only the dog on the innermost track can hit it** (`b.inner`; the dog shoots an open boss first); every `every`
  2.5-3.3 s (30% sooner under 40% health) a telegraphed attack (test 20, the user: it chained big attacks with no
  time to do damage: **one attack at a time, and after it lands a quiet break of `rest` 3 s on Normal, 2 s on Hard**
  before the next can start (`bs.restUntil`); no quick follow-ups, nothing else during a sweep's wind-up, Hard too) (`b.atk`, a
  toast with its name, the HUD counts down): **sweep** over all three tracks (`sweepT` 5 s: test 10, the user: announced
  at least 5 s ahead, the tail rears up, swings in over the last 1.9 s; on Normal the boss does nothing else meanwhile, on
  Hard it keeps attacking; a red band on the loop (test 21, the user: the whole screen was red all the time: only in the
  last 2 s before the hit, brightening, plus a flash as it lands) and
  a **giant tail** (`W.tail`; a red laser beam for the ranged bosses) swinging round from ahead of you, lifted, then
  down onto the rails where you'll be; test 9, the user couldn't dodge it: it now arrives over the tracks ahead of you
  0.45 s before the hit and slams down in the last 0.2 s, so you jump as you reach it; Jump as it lands; a jump across counts), **volley** at two of the three tracks (jump or go across), **rain** from
  above on your track and sometimes the next (`high` blobs: a jump doesn't help: go across or brake); and the **bite**:
  stay on the inner track over `innerFor` 3 s and it bites (`biteT` 0.8 s warning, the inner track's cyan glow turns
  red) unless you've moved out: the trade-off between hitting it and staying safe. **Knocked out in a boss fight on Normal**
  (test 10, the user: the bosses were too hard; `blastBossRespawn`): back up in the arena with full health, and the boss
  too (the user: else it's too easy), `respawnInv` 3 s unhurtable; test 14 (the user: so players see what's going on):
  you're put back on the ride ~2.5 s before the arena (like the Test screen's "the stage") and glide in again to a fresh
  boss (`b.boss` cleared, `blastStage` makes a new one); **Hard the same** since test 13 (the user's call; was back to
  the checkpoint). Hard bosses attack `hardEvery` 0.75× as far apart (but never inside the break) (test 18, the user: on Hard you died to "random stuff" even dodging every big attack; a perfect bot took ~400 a
  Bigfoot fight from attacks landing together) attacks no longer overlap (test 20: one at a time); `hardHp` 1 (was 1.4: with Hard's monster health it
  made Hard bosses ~2.9× Normal's and fights ~2 minutes). Perfect bot vs Hard Bigfoot: ~140 damage, ~80 s (test 20: ~10 damage, ~25 s; an 85% player ~40, ~25 s). **Sounds** (test 11, the
  user couldn't tell if a hit landed): a big attack sounds when it starts (`windup` roar with alarm beeps for the sweep,
  `snarl` for the bite, a whistle for rain, a growl for volleys), a `whoosh` as the tail swings in, and then either
  `smashed` (the coaster being smashed: every big hit, crashes included) or a miss: `thud` + DODGED! (the sweep, a
  boss volley or rain landing beside you) / `snap` + MISSED YOU! (the bite, event 'bitemiss'). The camera turns over half way
  towards it (`blastW.bossCam`) so you see its attacks coming. **Sky City and space**: ranged bosses circling far out
  (`far` 1050, never near the tracks), attacking with the same moves plus a volley of 3 homing rockets (`dmg.bolt` 2,
  was 3.5; test 13: **dodged by a jump or a jump across** as they arrive, HUD 'ROCKETS! JUMP'; only shots at you while
  you glide always hit); **the fuel tank fills by itself** over `fuel.time` 20 s on the tracks (test 13, the user's
  call; it was fuel cans to pick up; `b.fuel` = seconds, shown on the stage line) and charges a **powered jump**: Jump launches a
  glide aimed at the boss (`fuel.launch`); only then can it be hit (× `glideMul` 4), it shoots bolts at you, and you
  glide back down onto the tracks (missing them is a crash; the HUD shows air left / TURN BACK NOW). Health ×
  `rangedHp` 0.6 (test 12, doubled: the user killed the space boss in seconds). The test bot (`blastBot`) beats them: it jumps sweeps (or hops out if it's been on the
  inner track a while), leaves the inner track a second before the bite, hops back in, jumps rockets, flies once the tank is full.
  **Rides** (`blastRun`; test 5, the user: the far split with a blocked branch was hard to spot and its warning too long,
  so it's gone). **Show pieces** (test 17, the user: rides were too flat; like Coin Run's): **vertical loops** (R
  `show.loopR(m)`, drifting sideways by the tracks' width + 200 so they come out beside the way in; all lanes go round
  side by side, upside down at the top) and **spirals** (`helix`: a flat turn of radius `helixR(m)` climbing `climb`
  200, banked, then level past the spiral and a plunge back down); per ride `show.loops(zi)` 1 → 3 and `helix(zi)` 1
  from the cave (about 5% of a plains ride, 31% of a space one); `blastShowPts` makes them in their own frame and
  `blastRun` splices them into the wandering line (what follows moves with their end; each starts on the 3-unit grid;
  `p.lu` up hints → `blastUps`), in a stretch made long enough for them, never in the run-out to the stage; `T.shows`;
  no obstacles on them or 1.5 s after, 8 coins round each (`show.coins`); hills flatten near their starts (a spiral
  passes back over the way in); no pillars through them; sideways in `blastPt` = up × forward (lanes keep their sides
  upside down); the camera keeps its heading while the track points up, down or back. Hills: three waves up to (12 + 14
  × area) high, each under ~9° of slope; turns `0.5 + 0.12 × area` rad. **Always 2-4 close tracks** (`gap` 60 apart that split and merge, corkscrew twists; jump across with
  ← → / ◀ ▶ taps). Obstacle rows dealt from a bag (`obs.bag`, so every ride has each): striped **walls** (jump across;
  every wall has a free line beside it), **blocks** (Jump), **bars** on some lines (`beam`, hold ← or → to lean away:
  hit unless `tilt × side < −0.5`; a jump doesn't help; a free line beside), a **rockfall** over the lines, sometimes
  sparing one (`drop`: starts falling when you're `drop.fall` 1.8 s away at your speed, so at full speed it lands on
  you; brake to arrive after; ≥ 1.2 brake cooldowns apart). Rows every `obs.gap` 1.3-2.1 s × `obs.area` (plains 1.8 →
  space 0.74; busier than test 4, the user wanted more going on). **Coins** (the user: about 200-300 an area, at most ~300 if you take them all): rows of 5
  after a share of the obstacle rows (`coin.rows` × `obs.area`, so the same coins an area however sparse; `taken`), one
  row on the open branch of a far split, and a few from elites, brutes and the boss (`coin.kill`).
  Monsters as in Blast Ride (walkers, flyers, chargers down a line, spitters (a red ring: jump, switch or brake), brutes,
  winged elites whose bolts home in on you: dodged by a jump or a jump across as they arrive (test 13; they always hit
  before), HUD 'BOLT! JUMP'), **gunners** (test 28, the user: jumps could shake off any monster, so weak builds still got through; `BLAST.foes.gunner`, `BLAST.gunners`): from the sea on a ranged monster hovers 260-400 away and shoots shots that always hit (no dodge, no invulnerability: `blastBite`) every 2.2 s until it's shot down, tough enough that a weak build lets them pile up; one every `every` s by area (28 sea → 12 space; Hard × `hardEvery` 1.25 further apart since they're tougher there), health and damage × `k` (0.4 sea → 0.65 city → 1 space); a big version of the area's flyer, 'GUNNER!' pop the first time; models from `AREAS` (`blastLook`). **Monsters chase and cling** (test 3, the
  user: they shouldn't just ride past): walkers and flyers chase at `chase` × your speed; once they reach you they hang
  on (`f.latch`, circling you) and bite `dps` a second (walker 6, flyer 5 since test 27, the user: if you don't kill them fast enough they overrun you; were 3 / 2.5) (`blastBite`: monster damage through shield and plating, no
  invulnerability) until they're shot, so they pile up if the gun can't keep up; a jump or a jump across shakes them all
  off for `shook` 0.7 s (event 'shake'), at most every `shakeCd` 3 s (test 27); walkers can't reach you high up; brutes (big, slow) still just hit and get knocked
  back. Spawns `spawn.rate` 1.05 → 1.65 a second (by segment), × `spawn.area` (0.5 in the plains, 0.75 in the
  cave, the user's call: a new character's gun can't keep up with more); test 27: 1.15 / 1.25 / 1.3 from the sea on, with less experience a kill (`spawn.xp`) so an area gives the same. **Targeting** (`blastFire`): elites first, then whatever is on you or
  within 220 with the least health, then the nearest.
  **Controls:** ← → tap = jump across to the next close track, hold = lean (bars, far splits); ↑ / Space / Jump = jump
  (`jumpCool` 0.35 s); ↓ / Brake = a hard brake for `brakeT` 1 s at 35% speed, then `brakeCool` 3 s.
  **Health** (on the character `ch.hp`, carried between segments): 100 (`BLAST.hp`) + shop Armour + Tough frame.
  **Everything that isn't a monster costs `env` 50** (walls, gates, blocks, bars, falling rocks, missing the tracks),
  Bumpers bring it down to `envMin` 30 at best, and it goes past shield and plating. Monster damage × `zoneDmg` (0.75 in
  the plains → 2.6 in space) × Monster plating; **shield** (`ch.shield`, from kills with the shop's Shield generator, Brake guard, crits etc., max `shieldMax`
  10, **at most `shieldTop` 25 with Overshield**) **takes any damage first, crashes and boss attacks too** (test 16, the
  user: so a tanky build is a choice worth several slots; was monster damage only), in the stages too. **No vampire augment**; Self repair mends up to `regenMax` 1.1 a second. **Healing augments at ~55%** (test 23, the user: they made runs too easy): Self repair 0.08/0.14/0.22 a second, Healing fairy 3.3 + 1.65 × strength, Bounce back 0.55/0.9/1.4, Coin snack 0.28/0.44/0.66, Brake mend 2.2/3.3/5.5.
  A retry or Continue from a checkpoint starts with full health (else a checkpoint saved with low health could never be
  passed). **A cleared segment ends with full health** (`advChar`). Monster damage × `zoneDmg` (0.9 → 2.6), health ×
  `zoneHp` (1 → 11, test 7: it follows a decent build's damage, which grows ~10× from the plains to space, so a careless
  or bad build falls behind) × (1 + `segHp` × segment).
  **Levelling:** kills give experience (`xpNeed(l)` = 10 + 10 l: about level 40 by the end of a run; cap `lvl.cap` 50).
  **Every level up: +1 max health, mends 10 and +5% speed** (`BLAST.lvl`, `advSpeed(level)` = 1 + 0.05 (level − 1):
  ≈ 3× base speed at level 40, 3.45× at 50; the user's design, to make the mechanics harder as you go). **Each ride is
  laid out for the speed you start it at** (`blastRun(..., m)`, m = `advSpeed(level + 1)`): its length, stretches,
  splits and obstacle spacing scale with m, so a ride still lasts about a minute and obstacles come the same seconds
  apart; what you can see ahead shrinks. A level up also pauses for **3 cards** (tier silver 64% / gold 28% / diamond 8% sets the value); each card shows
  what you'll have **after** picking it (`blastCardAfter`, the total with your Power; augments add "(now: …)").
  **Augments with tags** (test 12, the user's design after Hades / League Arena; `BLAST_UP`, every entry has a `tag`,
  `BLAST_TAGS`): **at most `perTag` 2 of each tag** (`advTagCount`) and **`slots` 10 in all**; **the 3 cards are always
  of 3 different tags** (test 25, the user, for build planning: **level 3's cards always offer a summon and level 5's a weapon**, rerolls too, `BLAST.mustTag`, `b.cardLvl`) (`blastCards` picks 3 tags, then an augment of each); **Reroll**: once a level up
  (`BLAST.rerolls`, `b.rerolls`), all 3 cards are dealt again (`blastReroll`, button on the card screen, key R), only
  while slots are free (`blastCanReroll`). Each pick again = one more level, up to the cap (`blastCap`: `cap.base` 3,
  +1 per Mastery, up to 6); `top` caps some totals (regen 2, plating 60%, Bumpers 20). Tags and augments:
  **weapon** (from level 2; value = strength, silver +1, gold +2, diamond +3; two can stack, e.g. lightning that
  explodes; each multiplies the dog's gun by `advWpMul` = 1 + `wpDmg` 0.08 × strength): Shotgun (`pellets` extra 45%
  pellets a volley), Bazooka (shots explode, `boomR` / `boomDmg`, 30% slower), Sword (the dog also slashes `slashes` a
  second at up to 2 monsters within `swordR` 190, `p.swordT`), Staff (chain lightning: `zap` × damage to the first,
  `jumps` more at −25% each), **Flamethrower** (`flame`, the user's idea: shots burn `burn(l)` of their damage a second
  for `burnT` 3 s, ticking 4 times a second, and the burning spreads once a second to a monster within `burnSpread` 90
  that isn't burning); **damage**: Heavy rounds, **Rage** (`rage`: +x% damage per point of health missing, `p.dmgNow`),
  Sky shooter (`airdmg`), **Berserker** (`berserk`, the user's: +20/25/30% damage, max health halved, `advMaxHp`),
  Executioner (`execute`: +x% on monsters under 30% health, in `blastDamage`); **crit** (test 15: **every attack has a
  base `BLAST.crit` 10% chance of a ×2 crit**, `blastCritRoll` / `advCritChance`): Sharpshooter (chance), **Brutal
  crits** (`brutal`: crits ×(2 + x), `advCritMul`), **Fatal destiny** (`fate`, the user's: every 4th attack is a crit
  with +x crit damage, `p.fateN`), **Crit to live** (`critshield`, the user's: a crit restores x shield), Deadeye
  (`deadeye`: + crit chance on elites and bosses); **attack rate**: Rapid fire, **Frenzy** (`frenzy`: every kill +10%
  fire rate for x s, up to 8 stacks, `p.frenzy`), Hot barrel (`warmup`: +x% per second of non-stop shooting, up to 5 s,
  `p.heat`), Adrenaline (`adren`: under half health), Steady aim (`steady`: 3 s unhurt, on the track) (all in
  `blastRateBonus`); **health**: Tough frame, Self repair, **Second wind** (`revive`, the user's: knocked out → back up
  with x% health (top 50%), once a stage: `advRevive(c, o)` with the ride's `b`, the maze's swarm, the hunt's /
  Glide'n'dive's stage object; before a boss respawn), Coin snack (`coinheal`: a coin mends x), Iron will (`ironwill`:
  under 30% health take x% less); **shield**: **Shield amplifier** (`shieldamp`, test 19, the user: replaced Soul shield, whose shield per kill is now the
  shop's Shield generator: +25/40/60% shield from every source, `advShieldMul`, `blastShieldAdd`; old saves' Soul shield
  becomes it at the same level), **Overshield** (more max shield,
  `advShieldMax`), Recharge (`shieldregen`: x a second after 3 s unhurt, `p.hurtAt`), Shield bash (`shieldbash`: the
  shield breaking blasts monsters within 150, `blastShieldBreak`), Spiked shield (`shieldspike`: monsters clinging to
  you take x a second while you have shield); **defense**: Monster plating, Bumpers, **Turtle shell** (`turtle`, the
  user's: deal 50% less (`advDmgMul`) and take x% less from everything, crashes too, top 66%, `advTakeMul`),
  **Retaliation** (`retal`, the user's: what hurts you is hit back at x × a shot's damage (10/20/30%, test 16: it was 50-120%), the monster on you or the
  nearest, at most every 0.3 s, `blastRetaliate`), Evasion (`dodge`: x chance a monster's hit misses, top 50%; bites ×
  (1 − x)); **summon** (from level 3, strength like weapons): Chakrams
  (`orbit`), Attack drone, Healing fairy, Guardian bubble, War banner (+damage to everything), Storm cloud; **jump**
  (a jump across triggers them too, the user's call): Spring wheels, Double jump (`dbljump`), Quick springs, Stomp wave
  (`jumpshock`), Bounce back (`jumpheal`), Pounce; **brake**: Quick brakes, Brake blast, Brake guard, Brake mend
  (`brakeheal`), Brake trigger (`brakerate`: +x% fire rate for 2 s, `p.brakeRateT`); **utility**: Long barrel (range),
  Fast learner, Lucky dog, Coin magnet, Bargain (`discount`: shop prices −x%, `advPrice`). **Damage types** (test 24-25,
  the user's design, after Hades: builds should matter): every hit is ⚔️ physical, 🔥 fire, ⚡ lightning or ❄️ cold
  (`BLAST_EL`: physical = the gun, Shotgun, Sword, Chakrams, Stomp wave, Spiked shield, Retaliation; fire =
  Flamethrower, Bazooka, Brake blast; lightning = Staff, Storm cloud, Attack drone, Shield bash; cold = **Ice blaster**
  (`frost`, a weapon: its shots shatter, `shards` more monsters within 140 take 50%, cold) and **Frost sprite** (`frostsprite`, a summon: every `frostCd` s a cold blast at the 3 nearest);
  the dog's gun takes its strongest weapon's type, `advGunEl`; Shotgun pellets stay physical); **each level of an
  augment of a type adds `elem.per` 10% to all your damage of that type** (`advElMul`, `p.elMul`; three fire augments
  at level 3 ×1.9 vs one ×1.3). What each type does (`BLAST.elem`, in `blastDamage(b, f, d, crit, el, src)`): physical
  just the bonus; **fire**: Flamethrower shots, Bazooka blasts and Brake blast set monsters burning (`blastIgnite`,
  `f.burnSrc`), and each extra different source burning a monster makes its burn `burnStack` 60% stronger; **lightning**:
  hits shock (up to 3, 4 s); a lightning hit on a shocked monster arcs 50% to another shocked one; the Storm cloud
  detonates shocks (+150% of its damage a shock) and clears them; **cold**: hits chill (up to 3, 2.5 s), each slowing the
  monster 15% and making cold hits on it +10%. **Every augment works in the maze's swarm** (test 25, the user's call; `swarmStep`): the same burn / shock / chill, arcs, the Storm cloud's detonation, ice shards, crits with Fatal destiny and Crit to live, Executioner, Rage, Frenzy / Hot barrel / Adrenaline / Steady aim, the Shield generator and Shield amplifier, Recharge, Shield bash, Spiked shield (a jab as a monster reaches you), Retaliation, Evasion; jump and brake augments have nothing to do there. Guide › Augments › Types explains them; cards show an augment's type.
  **Monster health and damage** were raised in the later areas for it (test 24, the user: random builds should do much
  worse): `zoneHp` [1, 1.8, 3.4, 5.6, 8.7, 14.2, 21.5] (test 25 raised the sea on: random picks should finish less), `zoneDmg` up to 3.1 in space. **About five a tag** (the
  user, test 15; weapon 5, summon 6, jump 6, the rest 5). Test 16 (the user found some numbers far too high) lowered
  Executioner 15/25/40%, Fatal destiny +20/35/50%, Deadeye 6/10/15%, Hot barrel 2/3/5% a second, Adrenaline 10/15/25%,
  Steady aim 8/12/20%, Iron will (top 50%), Evasion (top 40%), Brake trigger, Shield bash and Spiked shield. The hunt, maze and Glide'n'dive stages apply Turtle shell,
  Iron will, Evasion (as a share) and Second wind too, and count base crits. (Twin guns is gone since test 9; `blastFire` still takes a
  fractional extra-target count Y, 0 now.) **Damage multiplies up** (test 7, the user's design): `advDmgMul` = shop
  Gun × (1 + damage augments) × War banner, for the gun, the drone, chakrams, the storm and the shocks alike
  (`p.dmgAll`, × Rage = `p.dmgNow`); crits work for summons too; **Power** (shop) boosts every augment (`advUp` = value
  × Power). The maze's swarm fight uses the same weapons and summons (`swarmStep`). Old saves: `advNorm` turns the
  test 6-11 `c.weapon` / `c.summon` (and the older special power, Explosive shots) into augments. Nothing left to
  grow: +25 coins instead of cards.
  **See your build** (test 12, the user): **My build** (`showAdvBuild(c, back)`: every augment with its tag, level and
  what it does now, the shop items and totals: damage ×, max health, shield, crits, plating, crash cost) from the level-up
  cards, the shop and the Adventure screen (a saved run), and **Pause** (test 14, the user: `#pause-btn` top right
  during a ride or boss fight, P / Esc, or the Android back gesture, which no longer drops the ride: `pauseBlast` /
  `resumeBlast`, state 'build'; the same view titled Paused with Resume / Main menu). The **Guide** has an **Augments** tab (`GUIDE.aug`, built
  from `BLAST_UP`): a row of tags, and that tag's augments at a silver card's level-1 value.
  **Shop** (`BLAST.shop`, after every cleared segment; your augments are behind its My build button, `showAdvShop`; the user: an item's first upgrade costs 100, the
  second 200 and so on, `advPrice`): Gun (+25% base damage, max 8), Armour (+25 max health, max 8), Power (+15% to every
  augment, max 5), Mastery (augment level cap +1, max 3), **Shield generator** (test 19, the user: the balance assumes
  imperfect players' shield refills in long fights; +0.5 shield a kill per purchase, max 8, `advShieldKill`). No repairs (every segment ends with full health).
  **Saves and checkpoints** (`rollercoasterracer.adventure`, `advSave`: one run per difficulty `runs.normal/hard` =
  { seed, zi, seg, ch, cp }, wins, furthest; `advStore(checkpoint)`): **saved after every segment** (and after each
  buy), so Continue resumes there; `cp` = the checkpoint: before an area's boss segment and after its boss (= the next area's start). **Knocked out: back to the checkpoint** (that becomes the resume point too), **except in a stage** (test 26, the user: dying in a maze / hunt / dive meant replaying from the checkpoint): **reaching a stage (maze, Glide'n'dive, hunt or the boss's loop) is saved** (`advReachStage`, `adv.stage` / the save's `stage` = { zi, seg, kind, ch, pending }: the character you reached it with), and a knockout there, or Continue, starts that stage again (`advStageGo`: the ride's last ~2.5 s, like the boss respawn) with that character at full health, so dying and restarting can't redeal cards; cleared segments drop it. The sim (`tools/adventure-sim.js`) retries the stage too. Sims after test 27: Normal sensible 8 of 10, Normal random/perfect 9 of 24, Hard sensible 5 of 10. **Test 28 (the user: test builds, not how far a run gets or the stages):** `tools/adventure-space-builds.js [builds] [skill]` (`PICK`, `HARD`, `LEVEL` 50 by default, the user's call; tuned at `LEVEL=40`, where a real run reaches space) levels 30 characters with the real card rules and a fixed item set (Gun 2, Armour 2, Shield generator 2, Mastery 2, Power 1) and plays space's rides and boss (stages count as done, `STAGES=skip` in the sim). The user's targets: random builds beat space about 1 in 4 on Normal, almost never on Hard even with perfect play; sensible builds 80-100% on Normal at 85%; Hard sensible a bit better than a third. Level 40: Normal random 6/30 (85%) and 5/30 (perfect), Normal sensible 29-30/30, Hard random/perfect 0-1/30, Hard sensible 10/30 before Hard's gunners were spaced out. The sim now plays the **real hunt stage** (`tools/adv-hunt-player.js`: Monster Hunt with the Adventure's numbers, the human-like player, the game's health rules; its stand-in loop hid how hard Hard's hunt was) and its sensible picker **rerolls a hand of three weak new augments** (a real player would). Full runs, Normal sensible at 85%: 18 of 20.
  The Adventure screen: Continue / New run (erases the saved run, asks first), Difficulty Normal/Hard.
  **Test screen** (test builds only, `TEST_BUILD`; the user: testing bosses meant playing all the way there): Adventure >
  Test… (`showAdvTest`, `advTestGo`): pick an area, a stage (maze, Glide'n'dive, hunt, boss), start at the ride or a
  couple of seconds before the stage, Normal/Hard; you play it with the character a bot had at that point
  (`ADV_TEST_CHARS`, written into index.html between its markers by `node tools/adventure-snapshots.js`: rerun it after
  changes that change characters). `adv.test`: never saved (`advStore` returns), knocked out = the same test again;
  the picks are remembered in `advSave.test`.
  **Normal**: monsters' and bosses' health × `normalHp` 1 (0.9 until test 25, raised so random picks finish less; test 16, the user: Normal more forgiving, about 1 in 4 with
  random picks is fine; Hard as it was).
  **Hard** (`BLAST.hard`): monsters' health ×2.1 (test 12, from 1.9 after two weapons could stack; the hunt stage keeps
  1.9, `huntHp`), damage ×1.45, numbers ×1.3 and obstacles 0.85× as far apart, each
  ramped in over the areas (`blastHardK`: 15% of the extra in the plains, all of it in space; obstacles 30% → 100%),
  experience and coins ×0.85.
  HUD: health (shield over it), level, coins, kills, augments n/10, brake cooldown; the area's 4 segments; seconds to
  the stage; one hint (falling rock: BRAKE NOW / bar side / wall / spit / charger / block / split or merge / glide; in a
  boss fight: the bite, the sweep's countdown, a volley or rain on your track, the inner track's seconds left, fuel). Top bar: Area (area·segment), speed, Coins.
  **Balance** (`node tools/adventure-sim.js [runs] [skill] [maxTries]`, `HARD=1`, `LOG=1`: whole runs by a bot that reacts
  in time with probability `skill`, picks cards sensibly, shops (mends to 85%, then gun/armour, Mastery when augments are
  at the cap) and retries from checkpoints with fresh luck; it doesn't feel the shorter view at speed, so real players
  find the late areas harder than it does; `PICK=random` = a careless player picking any card, `PICK=bad` = the least
  useful card; LOG=1 shows each area's build and its damage a second against a crowd of dummies, `dps`): runs end around
  level 42; Normal at skill 0.85 with sensible picks finishes almost every run with a few tries; random picks finish
  about 1 in 6 (test 15: more situational augments), bad picks get stuck in the cave, the sea or the mountains; Hard (test 7, the user: only very good and a bit lucky
  builds) at 0.92 with sensible picks finishes about half (test 16: 5 of 9), stuck in rides and stages, not bosses;
  **Hard with random picks and perfect play (skill 1) finishes under 1 in 10** (the user's target; test 16: 1 of 10).
  Normal (test 16): sensible picks 8 of 8, random about 1 in 3 (4 of 12), bad 0 of 4. **Test 25 targets (the user):
  Normal random cards with perfect play about 1 in 4 to 1 in 12, Hard under 1 in 10**: Normal sensible 17 of 20, Normal
  random/perfect 4 of 12, Hard sensible 6 of 10, Hard random/perfect 0 of 12 (the sim's sensible picker favours
  augments of a type it already holds). Test 25 (every augment in the maze, a summon at level 3 and a weapon at level 5, the later areas tougher, Normal at full health): Normal sensible 10 of 10, Normal random/perfect 8 of 24 (random runs either clear with no retries or get stuck: more health barely moves it), Hard sensible 7 of 10, Hard random/perfect 1 of 12. Test 17 (with show pieces): Hard
  random/perfect 0 of 10, Hard sensible 3 of 9 (test 18: 5 of 9; test 19 with the Shield generator: Hard sensible 5 of 9,
  Hard random/perfect 1 of 10, Normal sensible 8 of 8, Normal random 2 of 12; the sim buys gun, armour and shield
  generator by turns), Normal sensible 7 of 8, Normal random 8 of 24 (`SEED=n` shifts the
  sim's seeds for bigger samples). The maze is simulated
  roughly (the swarm for ~5 s a loop, a crash now and then).
  `node tools/test-adventure.js` must pass (every ride only close tracks (2-4), ~90 s, walls/blocks/bars/rockfalls in
  each, never underground, walls and bars with a free track beside; an area = maze, glide, hunt, boss; the dodges:
  wall/jump across, block/jump, bar/lean away (not into it, not a jump), rockfall/brake; the bosses: in the middle, hit
  only from the inner track, the bite after 3 s (not if you move out), the sweep unless jumped, monsters with no
  experience, 100 coins, a ranged boss far out, the tank filling in 20 s, the powered glide, bolts dodged by a jump, the small monsters mending you, knocked out = full health, back just before the arena, glide in to a fresh boss (Normal and Hard), the bot beats the T-rex and the
  mothership; one boss attack at a time with a 4 s (Hard 2 s) break after each lands; each boss its own 3-4 moves of all three kinds; staying on a struck track hurts, hopping off in turn doesn't; braking dodges a stomp; small attacks light; crash 50 → 30 with Bumpers; shield only vs monsters,
  the shield takes crashes too and holds 25 at most; regen ≤ 1.1/s; no vampire; 5+ augments a tag, base crits 10%, each of test 15's augments; damage types (×1.3 for one fire augment at level 3, ×1.9 for three; the gun's type), fire burns stacking by source, lightning arcs and the Storm cloud's detonation, chills slowing and boosting cold, the Frost sprite; 10 slots, level cap 3, Mastery to 6; every augment tagged, 3 cards of 3 tags, at most 2 a tag, weapons/summons not on the first cards, the reroll (once, not with 10 fixed); each weapon type, two stacking, the Flamethrower's burn spreading, the Sword's slashes; Frenzy, Rage, Brutal crits, Overshield; the fairy mends; jump augments on a jump across; Pounce; Brake guard; old saves converted; upgrades cost 100, 200, 300; 200-330 coins on
  an area's rides; full health after a segment; double jump, Stomp wave, Brake
  blast; rides: loops and spirals (more with the area), no ride running into itself, nothing to dodge on them, lanes
  keeping their sides at a loop's top; hunt: aim-only gun, survive 60 s; Glide'n'dive arena: no gun, a car on the rails 50, a fast dive smashes, a slow one 50, all smashed = experience, the bot clears one; maze: the hand-over, 8 → 20 loops, its monsters give no experience and get worse; Normal finishes runs; doing nothing loses; determinism).

- **A level is a maze of loops.** Each loop is a one-way closed circuit inside one
  grid cell: a flat grid (2D) or stacked floors (3D).
- **Neighbouring loops can be joined:** east/west and north/south by lane-change
  crossovers (neighbours turn in opposite directions, checkerboard, so facing sides
  run the same way); up/down by ramps that run along the inside of a loop.
- **The maze graph must be strongly connected** (every loop can reach every other
  loop, no absorbing loops). Built as a random spanning tree with two-way corridors,
  plus one-way shortcuts, then some corridors made one-way only if still strongly
  connected.
- **Node rules:** start = 0 in / 1 out, split = 1 in / 2 out, merge = 2 in / 1 out,
  finish = in only. Never more than 3 tracks at a node.
- **Difficulty:** level N has 6 × N loops (`LOOPS_PER_LEVEL`). Levels 1–15 are all
  fixed mazes (fixed seeds, `fixedSeed`). Separately, the menu offers a **random maze**
  at a chosen difficulty 1–15 (same size as that level, a new maze each time). Player
  chooses 2D/3D (default 3D) and traffic on/off (default off). 3D uses 2 floors up to
  20 loops, 3 up to 60, then 4.
- **Forced descents (fixed 3D levels only):** the fewest down ramps on any route to
  the finish (`forcedDescents`) must equal `FIXED_DESCENTS[level - 1]`: 0 for levels
  1–4 (just climb), then 1 for 5–7, 2 for 8–10, 3 for 11–13, 4 for 14–15. The 3D seeds
  in `FIXED_SEEDS_3D` were picked by `tools/pick-fixed-seeds.js`. **Any change to the
  maze generator changes the mazes, so rerun that script and paste in the new seeds.**
  Random mazes and 2D levels have no such rule; random ones get hard from size alone.
- **AI traffic is coaster trains:** 5–9 cars (`TRAIN_CARS`) spaced `CAR_GAP` apart, so
  a train is 5–10× the player's pod length. Car count is chosen per loop (seeded). A
  train's `edge`/`s` is its front car; `carAt(p, i)` places the others behind it round
  the loop. Trains never leave their own loop and always run at the player's top
  speed, evenly spaced with at least `TRAIN_GAP` of free track between them, so they
  never bunch up. The player's start loop never has traffic. Trains give way to the
  player at merges (front car only; the driver model subtracts the leader's whole
  length); collisions are only ever the player's fault, e.g. merging into a passing
  train's side. A train only interacts with trains on its own loop and the player
  (`loop.trains`); keep it that way, the all-pairs version was too slow on phones.
- **Cosmetic track shapes** (vertical loops, horizontal loops, corkscrews, camelbacks,
  inward weaves) sit on loop straights, at least 115 units from any switch, and only
  bend inward or upward so every loop stays inside its own cell box. They change edge
  lengths but never the maze. Each one is checked for 3D clearance and dropped if it
  doesn't fit.
- **Ramps** are planned flat (`mazePath` uses z = 0) and get their heights after, so a
  ramp has the same shape on every floor. (Planning in 3D made upper-floor ramps
  overshoot and fail clearance, which broke every 4-floor maze.)
- **Graphics are visual only.** Scenery, cars and supports never affect the simulation
  or the maze, and use their own seeded RNG (`mulberry32(seed * 977 + 13)`), so the
  same maze always gets the same landscape. Steel coaster track: two tube rails and a
  spine (`addTube`), cross-ties, yellow pillars (straight down if clear, otherwise just
  outside the loop with an arm, checked against all track with `trackIndex().blocked`).
  Land (`makeLand`) is flat under the maze, hills beyond, beach and sea on the +y side.
  Sky shader with sun and clouds and a mountain ring follow the camera. Trees and
  houses are instanced in tiles so off-screen or fogged tiles are skipped. Colours come
  from `PALETTE.light` / `PALETTE.dark` (day / night) plus the CSS `--pod` / `--ai`.
- **Rendering:** colour-managed (sRGB output, ACES filmic tone mapping); palette values
  are sRGB and go through `lin()` before use (materials, vertex colours, sky uniforms).
  Shiny things (rails, ties, pillars, cars, sea) are `MeshStandardMaterial` lit by a
  PMREM map of the sky (`buildEnvironment`, rebuilt only when day/night changes);
  terrain, trees and houses stay Lambert (cheap). Track tubes, ties and pillars are
  split into map tiles (`tileKey`, `tiledMatrices`) so the renderer and the shadow pass
  can skip off-screen tiles; keep big new geometry tiled too.
- **Graphics setting** (Settings screen, stored as `rollercoasterracer.scenery`): **High** = sun
  shadows (1024 map, box that follows the player, blob shadows off), **Medium** = same
  without shadows, **Low** = fewer trees, shorter fog, lower resolution, no shadows.
  **Dynamic resolution** (`adaptResolution`) lowers the 3D view's pixel ratio during
  a ride when frames take over 24 ms (down to 0.75 px per CSS px) and raises it again
  under 13 ms; the HUD canvas always stays sharp.
- **Sky: Day / Night / Auto** (Settings screen, stored as `rollercoasterracer.sky`, default Day):
  sets `data-theme` on the page (`applySky`), which picks the light/dark CSS and
  `PALETTE.light` / `PALETTE.dark`; Auto follows the device's light/dark setting.
- **Studio logo (Vin or Lose Games):** embedded once as a WebP data URI in the
  `#splash` element (start-up splash: painted first, level 1 is built behind it, shown
  at least 1.6 s, tap/key skips) and reused via `LOGO_SRC` at the foot of the level
  menu ("A Vin or Lose Games game"). Keep start-up work inside the splash's deferred
  block so the logo appears immediately.
- **Sound** (`SFX`): every sound is synthesised with Web Audio (oscillators, filtered
  noise, distortion), no audio files, so the game stays one offline file. The audio
  context starts on the first tap/key (browser rule). Sound On/Off on the Settings screen,
  stored as `rollercoasterracer.sound`. Coin Run: coin tink-tink, gift ding (jackpot
  coin cascade, fairy shimmer), jump, brake screech, critter chitter / monster growl
  ~1.5 s before you reach them (warning), falling whistle / rising wave, landing boom /
  crack / wave crash, splash, smash, shot, speed-up jingle, zone chime, crash. Both
  modes: countdown ticks and Go; maze crash and finish fanfare.
- **Music** (`MUSIC`, branch `polish`; the user asked for background music matching the area, free of copyright: it's
  **generated as it plays** with Web Audio, no files): a theme per area (plains, cave, sea, volcano, mountains, city,
  space) plus `menu` and `maze` (`MUSIC.THEMES`: tempo, key, scale, a 4-chord loop, lead / bass / pad waves, how many
  drums, echo); `compose(name)` makes the piece from a seed of the theme's name (a 2-bar tune whose second half
  echoes the first, bass and chords), so an area always plays the same piece; a look-ahead scheduler (`setInterval` 60 ms,
  0.25 s ahead) plays 16th-note steps: lead, bass, pad chords, kick / snare / hats (noise), an echo (feedback delay)
  for the cave and space. `musicTheme()` picks it every frame: menus → `menu`, the maze → `maze`, every other mode its
  area; intensity 1 (more drums) in Adventure arenas and Monster Hunt, 2 (most drums, a touch faster) in boss fights;
  themes cross-fade. **Music On/Off** in Settings (`rollercoasterracer.music`), separate from Sound (Sound off no
  longer suspends the shared audio context while music plays, `SFX.audio()`); everything goes quiet while the page
  or app is in the background (`visibilitychange`).
- **Monsters** (`MON`, `MON_BY_ZONE`, branch `polish`; the user: themed by area, the old ones looked ugly): built from
  smooth shapes, jointed limbs (`limb` between two points), wing / fin membranes (`sheet`) and eyes with a shine, each
  facing +z, about 20 across, built when first needed (getters on `huntGeometries()`); variants are recoloured. Per
  area: plains = dinosaurs (raptor, pterodactyl; Adventure's spitter a frilled dilophosaurus, brute a triceratops,
  elite a big purple pterodactyl), cave = spiders and bats (widow, rock golem, big bat), sea = crab, flying fish,
  pufferfish, turtle, manta, volcano = imp, firebird, salamander, magma golem, phoenix, mountains = trolls (troll with a
  club, eagle, troll shaman, big troll, condor), city = robots and drones (turret, big robot, gunship), space = aliens
  (alien, UFO, spitting alien, big alien, mothercraft). Monster Hunt's `HUNT_FOES` names and Adventure's `blastLook`
  use them. The bosses are `MON` models too (`dinoBoss`, `queenBoss`, `krakenBoss`, `dragonBoss`, `bigfootBoss`,
  `mechBoss`, `shipBoss`, keeping the old part layout). Coin Run's critter is the area's walker (0.65×) and its monster
  the area's brute (1.7×), `runMonGeo(zone, kind)`.
  **Monsters stand out from every area** (the user: in the cave and elsewhere they blended into the background):
  monsters, bosses and throws in Monster Hunt, Adventure and Coin Run use `MAT.mon` (`monDetail`): a rim of light
  round the outline in a colour per area that contrasts with its sky, ground and fog (`MON_LOOK`: plains magenta, cave
  amber, sea yellow, volcano cyan, mountains orange, city green, space mint), self-light in dark areas (`lift`, more
  at night), and only 60% of the fog; eased between areas by `monLook` from `applyZoneEnv`. Colours that matched their
  area were changed: raptor rust orange (was green on the grass), cave spider brown with an amber mark, widow dark red,
  bat brown (were near-black/purple on the purple cave), flying fish orange and manta pink (were blue on the sea),
  troll purple (was green), robot yellow and turret orange (were grey in the city). Adventure's elites still glow (`MAT.crystal`).
- **`AREAS`** (core, before `HUNT_FOES`; the user: keep every area's theme in one place so all modes follow it): per
  area its name, walker, flyer, spitter, brute, elite, boss and music. `AREA_ORDER` = its keys; `HUNT_FOES`,
  `HUNT_BOSS`, `MAD.zones`, `RACE.maps`, `BLAST.zones`, `RACE_NAME`, `blastLook` (`MON_BY_ZONE = AREAS`), Coin Run's
  monsters and `musicTheme()` all read it. Change a monster or a theme there and every mode follows.
- **Cheap graphics detail** (branch `polish`): the ground and terrain (`groundDetail`, `MAT.terrain` and the run
  ground) get soft patches and a fine grass speckle in the shader from the world position (nothing swims; the fine
  speckle fades with distance so it doesn't shimmer); every instanced tree gets its own brightness and hue from where
  it stands, a little darker near the ground (`treeDetail`, `MAT.tree`); the mountains round the horizon are three
  ridges of rolling, rounded hills (6 rows a column, smoother noise) fading into the haze, snow caps only on the
  tallest. Water (`waterDetail`, `MAT.water` and Coin Run's sea, `WATER_TIME`): moving ripples, sparkle and foam in the
  shader. Colour grading: saturation ×1.12 and a slight warm tint added to three's tone-mapping chunk; a soft vignette
  drawn on the HUD canvas behind the HUD (`drawVignette`). Cars (`carGeometry`): chrome hubs and bumper, side stripes,
  headlights, a rear fin. No textures or extra draws.
- **Camera views:** chase (default) or seat view from the front row (V key or the
  on-screen button), remembered in localStorage.
- **Maps** (minimap and full map) always show the plain rectangular schematic, not
  the cosmetic shapes. 3D mazes show one panel per floor.
- **Controls:** throttle is always on; the player only brakes (↓ / Brake button). Without traffic, still
  holding Brake once stopped is a reverse gear (`PLAYER.reverse`, `reverseMax`; testers found a missed
  turn annoying): you drive slowly backwards the way you came (`p.hist`, the edges you came along,
  `advanceBack`; at the start of your trail you just stop), the camera keeps facing forward, the speed
  reads 'R …'; let go and you stop going backwards; with traffic Brake only stops you.
  Lean (← → / ◀ ▶ buttons): **hold (or tap) a side to pick it** (the user's call, after holding → once took a left:
  the old stepping lean went left → straight → right one press at a time); the choice is used at every switch until
  you pick the other side (no reset after a switch); ↑ or tapping the lean label (`leanBadgeRect`) goes straight. No jump (removed on purpose). While a lean is set,
  the car visibly leans that way (`placePod`, pivot at the seats; seat view tilts a
  little) and a cyan label ("Left/Right at each switch", `drawLeanBadge`) stays on
  screen. The next switch's hoop and chosen path are cyan
  (`PATH_COL`, not tone-mapped) so they never blend into the yellow track.
- **Physics:** gravity acts on the player only (AI is motorised). Too slow upside
  down = fall off; stalling on a steep climb = crash.
- **Determinism:** fixed simulation step (1/120 s), seeded randomness only, identical
  traffic at every ride start. Same inputs must give identical results, so records
  are comparable. Do not use Math.random in simulation code (visual effects are fine).

- **Test builds vs main (the user's rule):** side branches are test versions with every testing option; `main` is a
  beta release with most options but not the free testing ones. One switch, `const TEST_BUILD = true;` in index.html
  (keep that exact line): the workflows set it to false for main (`build-apk.yml` step "Release settings on main",
  `pages.yml` on the published main page; previews keep true). With it off: Monster Hunt Practice has no Gun/Life
  pickers and no "Start at: Boss"; picking a level gives the upgrades a campaign player would have by then
  (`huntLevelUps`: Gun ⌈(L−1)/2⌉, Life ⌊(L−1)/2⌋). Levels stay pickable for testing. Put any new testing-only option
  behind `TEST_BUILD`.
- **Build label** (the user's rule, every build from now on): the foot of the main menu, beside the privacy link (`studio()`, `.legal-line`, `.build-label`)
  shows `buildLabel()`: on side branches `BUILD_TEST` = 'internal-test-<branch>v_<n>' (e.g. 'internal-test-adventurev_4'),
  **bump n with every push** (set the branch name when working on another branch); on main (TEST_BUILD off)
  `BUILD_BETA` = 'Beta version x.y' (raise it with each release to main).

## Repository layout

- `app/src/main/assets/index.html`: the game (single file, three.js r128 inlined).
- `app/src/main/java/com/rollercoasterracer/game/MainActivity.kt`: Android WebView
  wrapper (full screen, offline, back gesture calls `window.racerBack()`).
- `.github/workflows/build-apk.yml`: builds a debug APK on every push; download it
  from the run's Artifacts.
- `.github/workflows/pages.yml`: publishes `index.html` to GitHub Pages
  (https://darthpsykoz.github.io/Roller-coaster-racer/) from main, plus a preview of every
  other branch at `/preview/<branch>/`; reruns after every APK build.
- `app/debug.keystore`: a fixed debug signing key (committed on purpose, password `android`), so every test APK
  installs over the last one and keeps its saves (GitHub used to make a new key per build, which forced an uninstall
  that wiped all progress). Never replace it; the Google Play upload key stays in the repository secrets.
- `README.md`: build and install instructions.
- **Fast test link** (the user: the APK is slow to install and GitHub Pages often serves an old build): after each push
  give `https://raw.githack.com/darthpsykoz/Roller-coaster-racer/<full commit SHA>/app/src/main/assets/index.html`: it's
  that exact commit, never stale, ready at once (the repo is public). Its saves are its own (another address).
- `tools/pick-fixed-seeds.js`: Node script that checks/picks the fixed 3D level seeds.
- `tools/hunt-reaction.js [seconds]`: Monster Hunt balance report with a human-like player (decisions
  reach its aim 0.3 s late, then it turns its view at `TURN` rad/s): each level without upgrades, and whole campaigns.
  `HARD=1` for Hard mode, `BOSS=1` for just the boss fights, `TRIES=n`, `TUNE='{...}'` to try `HUNT` values without
  editing the game.
- `tools/test-hunt.js`: Monster Hunt checks (perfect aim clears every level, no aim loses, determinism).
- `tools/test-adventure.js`: Adventure checks (rides, dodges, health rules, augments and the shop, stages, balance, determinism).
- `tools/adventure-hunt.js [reaction]`: the Adventure's hunt stage, 60 s by Monster Hunt's human-like player with a simulated run's characters (health lost per area, Normal and Hard).
- `tools/adventure-snapshots.js`: writes `ADV_TEST_CHARS` (a bot's character at every area and stage, Normal and Hard) into index.html for the Test screen.
- `tools/adventure-sim.js [runs] [skill] [maxTries]`: Adventure balance: whole runs plains → space with retries from checkpoints (`HARD=1`, `LOG=1`).
- `tools/test-race.js`: Race checks (lanes, fairness, overtaking, powers, a perfect rider wins, determinism).
- `tools/test-madness.js`: Glide'n'dive checks (circuit, physics, jumps and landings, monster cars, determinism).
- `tools/test-coin-run.js`: Coin Run checks (fairness bot, determinism, speed rule, no
  track through towers). The bot never presses Jump while flying (that lands you).

## Code map (inside index.html)

The script has two halves, split at the comment `DOM, RENDERING, GAME`:

1. **Core (no DOM):** random number generators and `hash01`; vector helpers `V`;
   `resample` and `computeFrames` (rotation-minimising frames, roll, banking, upright
   at both ends); `MAZE` constants and the maze generator (`mazeDims`, `makeCell`,
   `mazeLinks`, `generateMazeDef`); cosmetic features (`FEAT`, `planFeatures`,
   `loopEdgePts`, `spliceVLoop`, `spliceHLoop`); geometry (`sampleEdge`, `pointAt`);
   track model (`buildTrack`, `validateTrack`, `clearanceProblems`, `generateTrack`);
   simulation (`PLAYER`, `AI`, `GRAVITY`, trains `CAR_GAP`/`carAt`, `planAhead`,
   `aiAccel`, `stepWorld`, `updatePlayer`, `findCollision`, `initTraffic`).
2. **Browser side:** input, three.js scene (`PALETTE`, sky shader and `buildMountains`,
   `buildWorld3` calling `makeLand`/`buildTerrain`, `buildSupports`, `buildForest`,
   `buildVillages`; `carGeometry`, `treeGeometry`, `houseGeometry`; `syncScene`, train
   cars as instanced meshes in `syncTrains`; camera `updateCamera` with chase view that
   tucks in through loops, and seat view), 2D minimap and full map
   (`buildMinimap`, `drawMap`, using each edge's `map` schematic), overlays and level
   menu (`renderMenu` with the random-maze row, `openLevel(level, seed, random)`,
   `loadTrack`, `startRide`), and the fixed-step
   game loop.

Coordinates: map x/y with z = height; three.js uses (x, z, y). Track points carry a
full frame (`ux, uy, uz` = up vector) so loops can go upside down.

Best times are stored in localStorage under keys starting `switchback.maze.v1`
(the game's old name). Keep that prefix so players don't lose their records. The key
also holds the loop count (`L3n18`) and `trains`/`empty`, so times from different
level sizes or traffic types never mix.

## Testing

The core half runs in Node without a browser: extract the script, cut it at
`DOM, RENDERING, GAME`, and eval it. Useful checks after changes:

- generate levels 1–15 in 2D and 3D: no rule violations (`problems`), no clearance
  problems, every loop reachable from the start and able to reach the finish, and in
  3D `forcedDescents` equal to `FIXED_DESCENTS` (`node tools/pick-fixed-seeds.js`
  checks this and prints `ok` for each level that already matches);
- simulate traffic: zero AI-to-AI contacts (check every car, not just front cars),
  AI never leaves its loop, trains keep top speed unless yielding to the player;
- run the same scripted ride twice: identical end state (determinism);
- scripted rides with traffic: AI must never run into the player from behind;
- Coin Run: `node tools/test-coin-run.js` (bot survives, runs replay identically).

## Building the app

Push to GitHub; the workflow builds `app-debug.apk`. Locally: `./gradlew assembleDebug`
(JDK 17+, Android SDK). The app targets API 36 (required by Google Play for new apps)
and runs on Android 8.0+.
