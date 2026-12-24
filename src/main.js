import * as THREE from 'three';
import { terrainHeight, footprint, clampToWorld } from './world.js';
import { LEVELS, HUB, levelLabel, currentLevelId, unlockedLevel, unlockLevel, unlockAll, migrateUnlocks } from './levels/index.js';
import { ROOMS, spotAt, lockOf, arrival, through } from './hubLayout.js';
import { harder, LOVE_BUGS } from './levels/inverted.js';
import { DIFFICULTIES, difficulty, setDifficulty, withDifficulty, heartsAt, invertedAt, nameAt } from './levels/difficulty.js';
import { loadKittenModel, createSimpleKitten } from './kittenModel.js';
import { loadPigeonModel, createSimplePigeon } from './pigeonModel.js';
import { createLizard } from './lizard.js';
import { createLizardModel } from './lizardModel.js';
import { loadFalconModel, createSimpleFalcon } from './falconModel.js';
import { createTarantulas, createSimpleSpider } from './enemies.js';
import { loadSpiderModel } from './spiderModel.js';
import { loadGatorModel, createSimpleGator } from './gatorModel.js';
import { createTouchControls, isTouchDevice } from './touch.js';
import { createPad } from './gamepad.js';
import { HOME_URL } from './home.js';
import { makeSpot, validSpot, readSpot, writeSpot, clearSpot } from './spot.js';
import { Player, CLING_GAP } from './player.js';
import { createPebbles, createDust } from './pebbles.js';
import { createLoveBugs, loveSpot, loveRules, healed } from './loveBugs.js';
import { sfx as sounds, music, unlockOnInput } from './audio.js';
import { createRumble, withRumble, chosenLevel } from './rumble.js';
import { createTailDrop } from './tail.js';
import { createBoss, BOSS } from './boss.js';
import { createMamaCat } from './mamaCat.js';
import { loadMamaCatModel } from './mamaCatModel.js';
import { createFalcon } from './falcon.js';
import { createStorm, stormLevel } from './storm.js';
import { createFlip, createRedSkin } from './flip.js';
import { createPapaGator } from './papaGator.js';
import { loadPapaGatorModel, bigBaby } from './papaGatorModel.js';
import { INTRO, INTRO_LENGTH, introFor, introBlend, introLetsBossMove, introCamera } from './bossIntro.js';

// ---------- Controller rumble ----------
// A controller that can shake does so with these sounds: [heavy motor, light motor, milliseconds]
// (see ./rumble.js). Getting hurt and hitting the boss are the big ones; a pebble is a tick.
const rumble = createRumble();
rumble.setLevel(chosenLevel(location.search, localStorage, 'blueworld.rumble')); // off, or how hard: chosen in the menu's settings
const sfx = withRumble(sounds, {
  hurt: [0.9, 0.6, 220], stomp: [0.5, 0.8, 130], bite: [0.2, 0.6, 70], bossHit: [1, 0.8, 280],
  pickup: [0, 0.5, 60], love: [0, 0.4, 100], land: [0.25, 0, 50], tail: [0.3, 0.5, 110],
  stuck: [0.6, 0.4, 220], webbed: [0.5, 0.5, 260], web: [0.2, 0.3, 80],
  thunder: [0.5, 0.2, 380], bellow: [0.6, 0.2, 420], screech: [0.3, 0.5, 300], win: [0.4, 0.8, 650],
}, rumble);
const GAME_OVER_BUZZ = [1, 1, 800];


const TOTAL = 10;
const $ = (id) => document.getElementById(id);

// ---------- Renderer / scene ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// Tablets: render at a slightly lower resolution and shadow quality to keep it smooth
const LIGHT_MODE = matchMedia("(pointer: coarse)").matches;
renderer.setPixelRatio(Math.min(devicePixelRatio, LIGHT_MODE ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const flip = createFlip(renderer); // the inverted levels: every colour flipped
const redSkin = createRedSkin();   // ...where the enemies and the boss turn red and black
function setFlipped(on) {
  flip.on = on;
  tarantulas?.spiders.forEach((s) => redSkin.apply(s.v.root, on));
  if (boss) redSkin.apply(boss.rig, on);
}
// Clear midday air: pale blue haze, pushed far out (colour replaced by the painted sky's horizon)
scene.fog = new THREE.Fog(0xcfe3f2, 70, 260);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 1200);

// Blue World daytime: cool blue skylight from above, warm sand bounce from below, bright white-gold sun
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0xd9a877, 1.45);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(LIGHT_MODE ? 1024 : 2048, LIGHT_MODE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(-0.45, 0.85, -0.35).normalize(); // high midday sun

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- Input ----------
unlockOnInput(); // sound comes on at the first touch, click or key press (a level opened from the map starts without one)
const keys = {};
let jumpPressed = false;
addEventListener('keydown', (e) => {
  if (ask) { askKey(e); return; } // a question is up: the keys answer it
  if (intro) { // the boss intro is playing: Space or Enter skips it, nothing else happens
    if (e.code === 'Space') e.preventDefault();
    if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) skipIntro();
    keys[e.code] = true;
    return;
  }
  if (e.code === 'Space') { if (!keys.Space) jumpPressed = true; e.preventDefault(); }
  if (e.code === 'KeyF' && !keys.KeyF) bitePressed = true;
  if (e.code === 'KeyQ' && !keys.KeyQ) tailPressed = true;
  if (!IN_HUB && state === 'play' && !e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) { openAsk('save'); return; }
  if (IN_HUB && !e.repeat) hubKey = e.code; // the map room: Enter plays, 1 2 3 pick a difficulty
  if (IN_HUB && state === 'title' && (e.code === 'Enter' || e.code === 'NumpadEnter')) start(); // ...and the title screen: Enter is Play
  keys[e.code] = true;
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
// If the window loses focus while a key is held we never get its keyup, which left
// actions (like push-ups) stuck on. Release everything when focus goes away.
const releaseAll = () => { for (const k in keys) keys[k] = false; jumpPressed = false; bitePressed = false; tailPressed = false; touch?.releaseAll(); };
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) releaseAll(); });

let camYaw = Math.PI, camPitch = 0.22, camDist = 3.8;
let lastMouse = -10;        // time of last mouse look (auto-follow waits after this)
let moveBasisYaw = camYaw;  // camera yaw the current key combo is measured against
let lastKeyCombo = '';
const lockPointer = () => {
  if (touch.state.enabled) return; // tablets look around by dragging instead
  try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* drag-to-look fallback */ }
};
let stickBasisAng = null;

// ---------- Controller (an Xbox pad or the like) ----------
// Left stick moves (pushed nearly all the way = run), right stick looks. A jumps and is also
// the Play button on every screen, X bites, B drops the tail, Y (held) does push-ups.
// Menu (Start) asks "Do you want to save?" and then goes back to the map room; View/Back goes home
// to the menu of games.
const pad = createPad();
const PAD_RUN_AT = 0.85, PAD_TURN = 2.6, PAD_TILT = 1.8; // run threshold; look speeds in radians a second
let gp = pad.poll(), padHere = false;
const goHome = () => { location.href = HOME_URL; };
function padButtons() {
  const p = gp.pressed;
  if (p.a || p.b || p.x || p.y || p.start || p.guide || gp.lx || gp.ly) document.body.classList.add('pad-mode'); // hides the mouse hint
  if (p.back) { goHome(); return; }
  if (intro) { if (p.a || p.start) skipIntro(); return; }
  if (state === 'title') { if (p.a || p.start) start(); return; }
  if (state === 'win') { if (p.a || p.start) $('next').click(); return; }
  if (state !== 'play') return;
  if (p.start && !IN_HUB) { openAsk('pause'); return; }
  if (p.x) bitePressed = true;
  if (p.b) tailPressed = true;
  if (!p.a) return;
  // In the map room A is the button on the card the lizard is standing on; anywhere else it jumps.
  const spot = IN_HUB && !hubBusy ? spotAt(hubRoom, player.pos.x, player.pos.z) : null;
  if (spot?.kind === 'level' && !lockOf(spot, unlockedLevel())) playSpot();
  else if (spot?.kind === 'sign') {
    const ids = Object.keys(DIFFICULTIES).filter((id) => !DIFFICULTIES[id].soon);
    pickDifficulty(ids[(ids.indexOf(hubDifficulty) + 1) % ids.length]);
  } else jumpPressed = true;
}

// ---------- Touch (tablet) controls ----------
const touch = createTouchControls({
  onLook(dx, dy) {
    if (state !== 'play') return;
    camYaw -= dx * 0.007;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.005, -0.25, 1.3);
    lastMouse = t; // pause auto-follow while the player looks around
  },
});
if (isTouchDevice() && matchMedia('(pointer: coarse)').matches) touch.enable();
// a touchscreen laptop: switch to touch mode the first time a finger is used
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touch.enable(); });
const fsBtn = document.getElementById('btn-fs');
const fsTarget = document.documentElement;
if (!(fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen)) fsBtn.style.display = 'none';
fsBtn.addEventListener('click', () => {
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen).call(fsTarget)?.catch?.(() => {});
});
let dragging = false;
// a mouse click skips the boss intro (a finger uses the Skip button, so mashing the screen doesn't)
canvas.addEventListener('pointerdown', (e) => { if (intro && e.pointerType === 'mouse') skipIntro(); });
canvas.addEventListener('mousedown', () => {
  dragging = true;
  if (state === 'play' && document.pointerLockElement !== canvas) lockPointer();
});
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', (e) => {
  if (state !== 'play') return;
  if (document.pointerLockElement === canvas || dragging) {
    camYaw -= e.movementX * 0.0035;
    if (Math.abs(e.movementX) > 0) { lastMouse = t; moveBasisYaw = camYaw; }
    camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.003, -0.25, 1.3);
  }
});
canvas.addEventListener('wheel', (e) => { camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.004, 2.2, 10); }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  $('paused').classList.toggle('hidden', document.pointerLockElement === canvas || state !== 'play');
});

// ---------- Game objects ----------
let state = 'loading';
let world, player, lizard, pebbles, loveBugs, dust, tarantulas, tail;
let collected = 0;
// Boss level only: the giant tarantula, the storm it brings, and bits of web
let boss = null, storm = null, stuckTold = false, strands = null;
const splats = [];
// Health: a life bar that lasts ten hits (six on Hard). A touch costs one. It does not refill by itself:
// hitting an enemy brings a love bug out, and collecting it gives life back (./loveBugs.js).
// (Beginner is safe for longer after a hit, and its love bugs give more and stay longer; on Hard they
// are gone sooner: see ./levels/difficulty.js.)
const DIFFICULTY = difficulty(), EASE = heartsAt(DIFFICULTY);
const MAX_HEARTS = EASE.lives, INVULN_TIME = 1.6 * EASE.safe;
let hearts = MAX_HEARTS, invuln = 0;
let biteT = 0, biteCD = 0, bitePressed = false;
let tailPressed = false, scareT = 0; // scareT: how long the current push-ups have gone on
const KITTEN_HINT = "Kittens don't mind! Try push-ups or drop your tail";
const camTarget = new THREE.Vector3();
const gameCam = new THREE.Vector3(); // where the normal camera (behind the lizard) is
const camRay = new THREE.Raycaster();
const camDir = new THREE.Vector3();

migrateUnlocks(); // before anything asks which levels are open
// No level in the address: the map room, where a level is chosen (./levels/hub.js).
const QUERY = new URLSearchParams(location.search);
const IN_HUB = !QUERY.has('level');
const LEVEL_ID = IN_HUB ? 0 : currentLevelId();
const LEVEL = IN_HUB ? HUB : LEVELS[LEVEL_ID - 1];
document.body.classList.toggle('hub', IN_HUB);
// Played inverted (colour-flipped and harder)? The inverted levels are; on Hard, so is Papa Gator.
const INVERTED = invertedAt(LEVEL, DIFFICULTY), LEVEL_NAME = nameAt(LEVEL, DIFFICULTY);

// enemy kind -> [load the 3D model, make the simple stand-in]
const ENEMY_MODELS = {
  tarantula: [loadSpiderModel, createSimpleSpider],
  pigeon: [loadPigeonModel, createSimplePigeon],
  kitten: [loadKittenModel, createSimpleKitten],
  gator: [loadGatorModel, createSimpleGator], // baby alligator lizards on the blue hills
  falcon: [loadFalconModel, createSimpleFalcon], // the boss at the shops (no small ones)
};

async function init() {
  setupTitle();
  const levelModule = await LEVEL.load();
  world = await levelModule.build(scene, { inverted: INVERTED, open: unlockedLevel(), difficulty: DIFFICULTY });
  if (IN_HUB) {
    // which room, and where in it: beside the level just played (?at=), or at the way in
    const here = arrival({ room: Number(QUERY.get('room')), at: Number(QUERY.get('at')) }, unlockedLevel());
    hubRoom = here.room;
    world.hub.show(hubRoom);
    world.spawn = here;
  }
  if (INVERTED) world = harder(world); // faster, sharper enemies and a tougher boss
  world = withDifficulty(world, DIFFICULTY); // Beginner: slower, fewer enemies and a gentler boss (Normal: no change)
  if (world.horizonColor) scene.fog.color.copy(world.horizonColor);
  try {
    lizard = await createLizardModel();
  } catch (err) {
    console.warn('Realistic lizard model failed to load, using the simple one', err);
    lizard = createLizard();
  }
  scene.add(lizard.root);
  dust = createDust(scene);
  // Each level picks its enemy: tarantulas in the desert, pigeons at the shops, kittens in the yard.
  const foe = world.enemies || { kind: 'tarantula' };
  const [loadModel, simple] = ENEMY_MODELS[foe.kind] || ENEMY_MODELS.tarantula;
  let makeEnemy = simple;
  try {
    if (!IN_HUB) makeEnemy = await loadModel(); // (nothing lives in the map room)
  } catch (err) {
    console.warn(`${foe.kind} model failed to load, using the simple one`, err);
  }
  tarantulas = createTarantulas(scene, world.colliders, world.pebbleSpots, makeEnemy, foe);
  // a dropped tail lands on whatever is under the lizard (ground, or a prop top below it)
  tail = createTailDrop(scene, (x, z, y) => {
    let g = terrainHeight(x, z);
    for (const c of world.colliders) if (c.top <= y + 0.05 && c.top > g && footprint(c, x, z).dist <= 0) g = c.top;
    return g;
  });
  if (world.boss) {
    let makeBoss = () => makeEnemy(world.boss.coat), bossCfg = world.boss;
    if (world.boss.kind === 'cat') {
      try {
        makeBoss = await loadMamaCatModel();
      } catch (err) {
        // stand-in: the kitten model, orange and scaled up to her length (it is 2 units long)
        console.warn('Mama Cat model failed to load, using a big kitten', err);
        makeBoss = () => makeEnemy(0xf2a25a); bossCfg = { ...world.boss, scale: world.boss.scale / 2 };
      }
    }
    if (world.boss.kind === 'papa') {
      try {
        makeBoss = await loadPapaGatorModel();
      } catch (err) {
        console.warn('Papa Gator model failed to load, using a big baby', err);
        makeBoss = bigBaby(makeEnemy);
      }
      bossCfg = { ...world.boss, family: tarantulas }; // his babies: he calls them out and counts them home
    }
    const createFoe = { falcon: createFalcon, cat: createMamaCat, papa: createPapaGator }[world.boss.kind] ?? createBoss;
    boss = createFoe(scene, world.colliders, makeBoss, bossCfg);
    document.querySelector('#bossbar span').textContent = LEVEL_NAME === LEVEL.name ? world.boss.text.name : LEVEL_NAME;
    storm = createStorm(scene, { sky: world.sky, fog: scene.fog, hemi, sun, lightning: world.boss.lightning });
    document.body.classList.add('boss');
    // web strands shown round the lizard while it is webbed
    strands = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }));
    strands.position.y = 0.2; strands.scale.z = 1.7; strands.visible = false;
    lizard.root.add(strands);
  }
  // Love bugs: none to begin with; one comes out each time the lizard hits an enemy (loveBugOut).
  loveBugs = createLoveBugs(scene, loveRules({ inverted: INVERTED ? LOVE_BUGS : null, ease: EASE }), (o) => {
    flip.markUnflipped(scene, o); // they stay red in the flipped world, like the hearts they give
    if (world.boss?.dark) flip.markDark(scene, o); // ...and can be found when the lights are out
  });
  flip.markUnflipped(scene, lizard.root); // the lizard keeps its own colours
  tarantulas.spiders.forEach((s) => flip.markUnflipped(scene, s.v.root)); // enemies go red and black instead
  if (boss) {
    flip.markUnflipped(scene, boss.rig); // ...and so does the boss
    if (world.boss.kind === 'falcon') boss.rings?.forEach((r) => flip.markUnflipped(scene, r)); // its dive rings stay red
  }
  if (boss && world.boss.dark) setupDark();
  reset();
  state = 'title';
  renderer.setAnimationLoop(loop);
  // straight in: a level chosen in the map room (&go), or coming back to the map room from a level
  if (QUERY.has('go') || (IN_HUB && (QUERY.has('at') || QUERY.has('room')))) start();
  offerCarry = !IN_HUB && validSpot(readSpot(), spotHere());
}

function reset() {
  music.stop(); // the boss, if there is one, is waiting again
  if (pebbles) pebbles.pebbles.forEach((p) => scene.remove(p.group));
  pebbles = createPebbles(scene, world.pebbleSpots);
  player = new Player(world.colliders);
  player.yaw = Math.PI * 0.25;
  if (world.spawn) { // each level can choose where the lizard starts
    player.pos.set(world.spawn.x, terrainHeight(world.spawn.x, world.spawn.z), world.spawn.z);
    player.spawn.copy(player.pos);
    player.yaw = world.spawn.yaw ?? player.yaw;
  }
  camYaw = player.yaw + Math.PI;
  moveBasisYaw = camYaw;
  lastKeyCombo = '';
  collected = 0;
  $('count').textContent = '0';
  camTarget.copy(player.pos);
  hearts = MAX_HEARTS; invuln = 0;
  drawHearts();
  loveBugs?.clear();
  tarantulas?.reset();
  tail?.reset();
  closeIntro();
  darkWant = 0; flip.dark = 0; // the lights are on until the boss's intro is over
  boss?.reset();
  storm?.reset();
  stuckTold = false;
  setFlipped(IN_HUB ? ROOMS[hubRoom - 1].flipped : INVERTED); // the inverted levels are colour-flipped from start to finish
  drawBoss();
}

function drawBoss() {
  if (!boss) return;
  $('bossfill').style.width = `${(boss.health / boss.maxHealth) * 100}%`;
  music.hurry(boss.health / boss.maxHealth <= 0.5);
  // until the boss comes out the pebble counter shows; once it is out, its health bar
  const out = boss.state !== 'hidden';
  $('bossbar').classList.toggle('hidden', !out);
  document.querySelector('.counter').classList.toggle('hidden', out);
}

function drawHearts() {
  const left = Math.max(0, hearts);
  $('hearts').innerHTML = `<span class="heart">♥</span><div class="track"><div class="fill${left <= MAX_HEARTS * 0.3 ? ' low' : ''}" style="width:${left / MAX_HEARTS * 100}%"></div></div>`;
  $('hearts').style.setProperty('--lives', MAX_HEARTS); // the bar is as long as its lives
  $('hearts').setAttribute('aria-label', `Life: ${left} of ${MAX_HEARTS}`);
}

// The lizard hit an enemy: a love bug comes out, `out` from `from` towards (dx, dz).
// (On the inverted levels only every second hit brings one: ./levels/inverted.js.)
function loveBugOut(from, dx, dz, out) {
  const spot = loveSpot(from, dx, dz, {
    colliders: world.colliders, height: terrainHeight, out,
    inside: (x, z) => { const [cx, cz] = clampToWorld(x, z, 1); return cx === x && cz === z; },
  });
  if (loveBugs.hit(spot, player.yaw + Math.PI)) sfx.loveOut();
}
// ...a small enemy: the bug pops out just ahead of the lizard, where it can be seen
const loveBugAhead = () => loveBugOut(player.pos, Math.sin(player.yaw), Math.cos(player.yaw));

// held: the lizard is in Papa Gator's mouth, so it is not knocked away or made safe
// Out of life: "Game Over" comes up, the picture turns dim, and the level starts over from the
// beginning: pebbles back, life full and, on a boss level, the boss waiting again. With a save in
// this level it goes back to the save instead (the saved spot and pebbles, with full life).
const GAME_OVER_TIME = 2800; // how long the words stay up, in milliseconds
function gameOver() {
  if (state === 'over') return;
  state = 'over';
  music.stop();
  releaseAll();
  $('toast').classList.remove('show'); // (an "Ouch!" still up would show through the words)
  rumble.buzz(...GAME_OVER_BUZZ);
  $('over-how').textContent = hasSave() ? 'Back to your save' : '';
  $('over').classList.add('show');
  setTimeout(() => {
    reset();
    state = 'play';
    waitMusic();
    invuln = 2.5;
    if (hasSave()) carryOn({ fullLife: true, words: 'Back at your save' });
    $('over').classList.remove('show');
  }, GAME_OVER_TIME);
}

function getHurt(from, held = false) {
  if (hearts <= 0) return; // already out of life
  hearts--;
  if (!held) invuln = INVULN_TIME;
  if (!held) player.hurt(from.x, from.z);
  sfx.hurt();
  drawHearts();
  const h = $('hearts');
  h.classList.add('shake');
  setTimeout(() => h.classList.remove('shake'), 400);
  if (hearts <= 0) gameOver();
  else {
    toast(hearts <= MAX_HEARTS * 0.4 ? 'Ouch! Jump on an enemy for a love bug' : 'Ouch!');
  }
}

// The music while pebbles are being found. A level with no boss: its wandering tune (the minor one
// when the level is inverted). A boss level, until the boss comes out: the waiting tune, fuller
// the more pebbles are found.
function waitMusic() {
  if (!boss) { music.start(flip.on ? 'exploreDark' : 'explore'); return; }
  if (boss.state !== 'hidden') return;
  music.start('wait');
  music.build(collected / TOTAL);
}

function start() {
  sfx.unlock();
  $('title').classList.add('hidden');
  $('win').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('hint').style.opacity = 1;
  state = 'play';
  waitMusic();
  camYaw = player.yaw + Math.PI; // start right behind the lizard (title screen orbits)
  moveBasisYaw = camYaw;
  lockPointer();
  setTimeout(() => { $('hint').style.opacity = 0; }, 14000);
}
$('play').onclick = start;
$('again').onclick = () => { reset(); start(); };
// Continue (after a win) and Map: back to the map room, beside this level's pad.
function goToMap() { location.search = IN_HUB ? '' : new URLSearchParams({ at: String(LEVEL_ID) }).toString(); }
$('next').onclick = goToMap;
$('map').onclick = () => { if (state === 'play' && !IN_HUB && !ask) openAsk('save'); else goToMap(); };
$('to-map').onclick = goToMap;
$('home').href = HOME_URL; // back to the menu of games

// ---------- Save points ----------
// Menu on a controller (Enter on a keyboard, the Map button on a tablet) stops the game and asks
// "Do you want to save?". Yes keeps the exact spot (./spot.js); either answer then goes back to
// the map room. B, Esc or Menu again takes the question away and the game carries on.
// Coming into a level that has a save, the question is "Carry on from your save?" instead.
// On either, X on a controller asks "Delete your save?" (No is lit first). Yes throws away the
// saved spot and nothing else: the levels that are open stay open.
// Menu on a controller is "Pause": Continue (lit first), Save, Delete save, Music, Map room, or
// Back to Galaxy. Music turns the tune off or on and stays on Pause. A controller that goes away
// mid-level (switched off, out of battery) brings Pause up too. Save keeps
// the spot and the game carries on right there; Menu again, or B, carries on too. Map room leaves
// the level without saving. (Enter and the Map button still ask "Do you want to save?".)
let ask = null; // { kind: 'save' | 'carry' | 'delete' | 'pause', choice: 0 yes | 1 no (pause: 0 continue | 1 save | 2 delete | 3 music | 4 map room | 5 galaxy), from } while a question is up; the game waits
const PAUSE_IDS = ['pause-go', 'pause-save', 'pause-del', 'pause-music', 'pause-map', 'pause-home'];
let offerCarry = false; // ask "carry on?" once the first picture has been drawn
const spotHere = () => ({ level: LEVEL_ID, difficulty: DIFFICULTY, pebbles: pebbles.pebbles.length, maxHearts: MAX_HEARTS });
const showX = () => !!ask && ask.kind !== 'delete' && ask.kind !== 'pause' && gp.connected && hasSave();
function drawAsk() {
  $('ask').classList.toggle('hidden', !ask);
  if (!ask) return;
  const pause = ask.kind === 'pause';
  $('ask-q').textContent = pause ? 'Pause' : ask.kind === 'save' ? 'Do you want to save?' : ask.kind === 'delete' ? 'Delete your save?' : 'Carry on from your save?';
  $('ask-yn').classList.toggle('hidden', pause);
  $('ask-pause').classList.toggle('hidden', !pause);
  PAUSE_IDS.forEach((id, i) => $(id).classList.toggle('on', pause && ask.choice === i));
  if (pause) { $('pause-del').disabled = !hasSave(); $('pause-music').textContent = music.on ? 'Music: on' : 'Music: off'; }
  $('ask-x').classList.toggle('hidden', !showX());
  $('ask-yes').classList.toggle('on', ask.choice === 0);
  $('ask-no').classList.toggle('on', ask.choice === 1);
}
function openAsk(kind) {
  if (ask || IN_HUB || intro) return;
  if (kind !== 'carry' && (state !== 'play' || hearts <= 0)) return;
  ask = { kind, choice: 0 };
  releaseAll();
  document.exitPointerLock?.();
  drawAsk();
}
function closeAsk() {
  ask = null;
  drawAsk();
  releaseAll();
  clock.getDelta(); // the wait does not count as game time
}
function answerAsk(yes) {
  if (!ask) return;
  const { kind, from } = ask;
  if (kind === 'delete') {
    if (yes) { clearSpot(); toast('Save deleted'); }
    // back to "Do you want to save?"; with the save gone there is nothing left to carry on from
    if (from === 'pause') { ask = { kind: 'pause', choice: yes ? 0 : 2 }; drawAsk(); return; }
    if (from === 'save' || !yes) { ask = { kind: from, choice: 0 }; drawAsk(); return; }
    closeAsk();
    if (state === 'play') lockPointer();
    return;
  }
  closeAsk();
  if (kind === 'carry') {
    if (yes) carryOn();
    else if (state === 'play') lockPointer();
    return;
  }
  if (!yes) { goToMap(); return; }
  keepSpot();
  state = 'leaving'; // nothing more happens to the lizard on the way out
  setTimeout(goToMap, 900);
}
function keepSpot() {
  const saved = writeSpot(makeSpot({
    level: LEVEL_ID, difficulty: DIFFICULTY, pos: player.pos, yaw: player.yaw, hearts,
    taken: pebbles.pebbles.map((p) => p.taken),
    bossHealth: boss && boss.state !== 'hidden' ? boss.health : null,
  }));
  toast(saved ? 'Saved!' : "Couldn't save here");
}
// One of the choices on "Pause" was made.
function pausePick(i) {
  if (ask?.kind !== 'pause') return;
  if (i === 2) { if (hasSave()) { ask = { kind: 'delete', choice: 1, from: 'pause' }; drawAsk(); } return; }
  if (i === 3) { music.toggle(); ask.choice = 3; drawAsk(); return; }
  if (i === 4) { closeAsk(); goToMap(); return; }
  if (i === 5) { goHome(); return; }
  if (i === 1) keepSpot();
  cancelAsk(); // and the game carries on
}
function pauseMove(by) {
  const n = PAUSE_IDS.length;
  do ask.choice = (ask.choice + by + n) % n; while (ask.choice === 2 && !hasSave()); // without a save, Delete save can't be lit
  drawAsk();
}
function cancelAsk() {
  if (!ask) return;
  if (ask.kind === 'delete') { answerAsk(false); return; }
  const playing = state === 'play';
  closeAsk();
  if (playing) lockPointer();
}
function askKey(e) {
  if (e.repeat) return;
  if (ask.kind === 'pause') {
    if (['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(e.code)) { pauseMove(-1); e.preventDefault(); }
    else if (['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD', 'Tab'].includes(e.code)) { pauseMove(1); e.preventDefault(); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); pausePick(ask.choice); }
    else if (e.code === 'Escape') cancelAsk();
    return;
  }
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Tab'].includes(e.code)) { ask.choice = 1 - ask.choice; drawAsk(); e.preventDefault(); }
  else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); answerAsk(ask.choice === 0); }
  else if (e.code === 'KeyY') answerAsk(true);
  else if (e.code === 'KeyN') answerAsk(false);
  else if (e.code === 'Escape') cancelAsk();
}
function askPad() {
  const p = gp.pressed;
  if (p.back) { goHome(); return; }
  if (ask.kind === 'pause') {
    if (p.up || p.left) pauseMove(-1);
    else if (p.down || p.right) pauseMove(1);
    else if (p.a) pausePick(ask.choice);
    else if (p.b || p.guide || p.start) cancelAsk();
    return;
  }
  if (p.left || p.right) { ask.choice = 1 - ask.choice; drawAsk(); }
  else if (p.a) answerAsk(ask.choice === 0);
  else if (p.b || p.start) cancelAsk();
  else if (p.x && ask.kind !== 'delete' && hasSave()) { ask = { kind: 'delete', choice: 1, from: ask.kind }; drawAsk(); }
  else if (!$('ask-x').classList.contains('hidden') !== showX()) drawAsk(); // a controller just turned up
}
$('ask-yes').onclick = () => answerAsk(true);
$('ask-no').onclick = () => answerAsk(false);
PAUSE_IDS.forEach((id, i) => { $(id).onclick = () => pausePick(i); });
// Put the level back the way the save left it.
const hasSave = () => validSpot(readSpot(), spotHere());
function carryOn({ fullLife = false, words = 'Carrying on from your save' } = {}) {
  const s = readSpot();
  if (!validSpot(s, spotHere())) return;
  for (const i of s.taken) { const pb = pebbles.pebbles[i]; pb.taken = true; pb.group.visible = false; }
  collected = s.taken.length;
  $('count').textContent = collected;
  player.pos.set(s.x, s.y, s.z);
  player.yaw = s.yaw;
  camYaw = player.yaw + Math.PI; moveBasisYaw = camYaw; lastKeyCombo = '';
  camTarget.copy(player.pos);
  hearts = fullLife ? MAX_HEARTS : s.hearts; invuln = 2.5;
  drawHearts();
  if (state === 'title') start(); else { waitMusic(); lockPointer(); }
  if (boss && collected >= TOTAL) { // saved during the boss fight: the boss is out, as hurt as it was
    bringBossOut();
    if (s.bossHealth) boss.health = Math.min(boss.maxHealth, s.bossHealth);
    drawBoss();
    aimAtBoss();
    if (world.boss.dark) darkWant = 1;
  }
  toast(words);
}
// The level is finished: its save is no longer a place to carry on from.
function forgetSpot() { if (readSpot()?.level === LEVEL_ID) clearSpot(); }

// Switching level reloads the page with ?level=N (keeps memory clean); &go starts it.
function goToLevel(id, autostart) {
  const q = new URLSearchParams({ level: String(id) });
  if (autostart) q.set('go', '1');
  location.search = q.toString();
}

// Title screen: this level's name, story and picture. (Levels are chosen in the map room.)
function setupTitle() {
  document.title = LEVEL_ID <= 1 || LEVEL.name === 'Blue World' ? 'Blue World' : `Blue World · ${LEVEL_NAME}`;
  // (the map room's own title card is the title screen of the whole game: see body.hub in style.css)
  $('level-name').textContent = IN_HUB ? HUB.tagline : `${levelLabel(LEVEL)} · ${LEVEL_NAME}`;
  $('level-intro').textContent = LEVEL.intro;
  $('hint').textContent = LEVEL.hint;
  $('help').textContent = LEVEL.help;
  $('help-touch').textContent = LEVEL.helpTouch;
  document.querySelector('#title .art').style.backgroundImage = `url('${LEVEL.title}')`;
  document.querySelector('#title .art').classList.toggle('inverted', INVERTED); // the picture flips too
  document.querySelector('#title .art').classList.toggle('blue', LEVEL.titleTint === 'blue'); // ...or turns blue
}

// A way in for testing: three quick clicks (or taps) on the "B" of "Blue World" open every level.
let secretClicks = 0, secretTimer;
$('secret-b').addEventListener('click', () => {
  clearTimeout(secretTimer);
  secretTimer = setTimeout(() => { secretClicks = 0; }, 1500);
  if (++secretClicks < 3) return;
  secretClicks = 0;
  unlockAll();
  world?.hub?.refresh(unlockedLevel(), hubDifficulty);
  toast('Every level is unlocked!');
});

// ---------- The map room ----------
// Standing on a level's pad shows its card: Enter (or Play) starts it. The signpost's card
// has the difficulty buttons. An open portal takes the lizard to the room it leads to; a
// closed one says what opens it. Where everything is: ./hubLayout.js.
let hubRoom = 1, hubOn = '', hubKey = '', hubBusy = false, hubDifficulty = DIFFICULTY;
function drawSpot(spot) {
  $('spot').classList.toggle('hidden', !spot);
  if (!spot) return;
  const locked = lockOf(spot, unlockedLevel()), level = LEVELS[spot.levelId - 1];
  $('spot').classList.toggle('locked', !!locked);
  $('spot-name').textContent = level ? `${levelLabel(level)} · ${nameAt(level, hubDifficulty)}`
    : spot.kind === 'sign' ? 'Difficulty' : spot.to === 2 ? 'Inverted World' : 'Blue World';
  $('spot-text').textContent = locked ? `🔒 ${locked}` : level ? level.intro : DIFFICULTIES[hubDifficulty].note;
  $('spot-go').classList.toggle('hidden', !level || !!locked);
  $('difficulty').classList.toggle('hidden', spot.kind !== 'sign');
  if (spot.kind !== 'sign') return;
  // one button each (press 1, 2 or 3); one that is not made yet shows greyed out
  $('difficulty').innerHTML = Object.entries(DIFFICULTIES).map(([id, d], i) =>
    `<button class="diff${id === hubDifficulty ? ' here' : ''}" data-id="${id}" aria-pressed="${id === hubDifficulty}" ${d.soon ? 'disabled' : ''}>`
    + `<span class="mouse-only">${i + 1}</span> ${d.label}${d.soon ? ' <span>soon</span>' : ''}</button>`).join('');
  $('difficulty').querySelectorAll('button:not([disabled])').forEach((b) => { b.onclick = () => pickDifficulty(b.dataset.id); });
}
function pickDifficulty(id) {
  if (!id || id === hubDifficulty || !setDifficulty(id)) return;
  hubDifficulty = id; // (a level is built for its difficulty when it loads, so nothing to rebuild here)
  world.hub.refresh(unlockedLevel(), id);
  hubOn = ''; // draw the card again
  toast(DIFFICULTIES[id].label);
}
function playSpot() {
  const spot = state === 'play' && spotAt(hubRoom, player.pos.x, player.pos.z);
  if (spot?.kind === 'level' && !lockOf(spot, unlockedLevel())) goToLevel(spot.levelId, true);
}
$('spot-play').onclick = playSpot;
// Through a portal: the screen flashes, and the lizard steps out in the other room.
function goThrough(portal) {
  hubBusy = true;
  sfx.love();
  $('flash').classList.add('show');
  setTimeout(() => {
    const there = through(hubRoom, portal);
    hubRoom = there.room;
    world.hub.show(hubRoom);
    setFlipped(ROOMS[hubRoom - 1].flipped);
    player.pos.set(there.x, terrainHeight(there.x, there.z), there.z);
    player.spawn.copy(player.pos);
    player.yaw = there.yaw; player.velY = 0; player.wall = null; player.onGround = true;
    camYaw = player.yaw + Math.PI; moveBasisYaw = camYaw; lastKeyCombo = ''; stickBasisAng = null;
    camTarget.copy(player.pos);
    gameCam.copy(player.pos); // (or the camera would fly here from the other room)
    tail.reset();
    waitMusic();
    $('flash').classList.remove('show');
    hubBusy = false;
  }, 380);
}
function hubFrame(playing) {
  const key = hubKey; hubKey = '';
  const spot = playing && !hubBusy ? spotAt(hubRoom, player.pos.x, player.pos.z) : null;
  const on = spot ? `${hubRoom}:${spot.kind}:${spot.levelId ?? spot.to ?? ''}` : '';
  if (spot?.kind === 'portal' && !lockOf(spot, unlockedLevel())) { hubOn = ''; drawSpot(null); goThrough(spot); return; }
  if (on !== hubOn) { hubOn = on; drawSpot(spot); }
  if (!spot) return;
  if (key === 'Enter' || key === 'NumpadEnter') playSpot();
  if (spot.kind === 'sign' && /^(Digit|Numpad)[1-9]$/.test(key)) pickDifficulty(Object.keys(DIFFICULTIES)[Number(key.slice(-1)) - 1]);
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// ---------- Boss intro (boss level only) ----------
// The short cutscene when the tenth pebble brings the boss out: the camera leaves the
// lizard, watches the boss arrive, shows its name and glides back. While it plays the
// state is 'intro': the lizard can't be steered and nothing can hurt it. The timing, the
// words and the camera maths are in ./bossIntro.js.
let intro = null; // { t, out (the boss has started to come out), aimed, shot, anchor }
const introFocus = new THREE.Vector3(), introCam = new THREE.Vector3(), introLook = new THREE.Vector3();
$('skip').onclick = () => skipIntro();

// The boss comes out (once): its health bar and its sound.
function bringBossOut() {
  if (!boss.emerge()) return;
  drawBoss();
  music.start(world.boss.kind ?? 'tarantula');
  if (world.boss.kind === 'falcon') sfx.screech();
  else if (world.boss.kind === 'cat') sfx.meow();
  else if (world.boss.kind === 'papa') sfx.grunt();
  else { dust.puff(boss.pos, 40, 3.5); sfx.thunder(); sfx.hiss(); }
}
// Turn the normal camera so the boss is ahead of the lizard when the fight starts.
function aimAtBoss() {
  const dx = player.pos.x - boss.pos.x, dz = player.pos.z - boss.pos.z;
  if (Math.hypot(dx, dz) < 0.5) return;
  camYaw = Math.atan2(dx, dz); moveBasisYaw = camYaw; lastKeyCombo = '';
  lastMouse = t; // the camera holds there for a moment before it follows the lizard again
}
function startIntro() {
  const shot = introFor(world.boss.kind);
  intro = { t: 0, out: false, aimed: false, shot, anchor: boss.pos.clone() };
  introFocus.set(boss.pos.x, boss.pos.y + shot.lookUp, boss.pos.z);
  state = 'intro';
  touch.releaseAll(); // the touch buttons hide: let go of the stick so it isn't left held
  $('cine-name').textContent = LEVEL_NAME;
  $('cine-line').textContent = INVERTED ? shot.invertedLine : shot.line;
  $('cine').classList.toggle('inverted', INVERTED);
  $('cine').classList.remove('card');
  document.body.classList.add('cine');
}
// Put the screen back to normal (the bars slide away).
function closeIntro() {
  intro = null;
  $('cine').classList.remove('card');
  document.body.classList.remove('cine');
}
// The intro is over (it ran out, or it was skipped): the fight starts.
function endIntro() {
  if (!intro) return;
  bringBossOut();
  aimAtBoss();
  closeIntro();
  if (state !== 'intro') return;
  state = 'play';
  invuln = Math.max(invuln, INTRO.SAFE); // a moment of safety to get going
  if (world.boss.dark) { darkWant = 1; toast('Lights out!'); }
}

// ---------- Lights out (the inverted Mama Cat) ----------
// Once her intro is over the fight is in the dark: the picture goes black and only the
// lizard (and its dropped tail), Mama Cat and the ring where she will land can be seen.
// The lights come back when she falls asleep. Which boss gets this: ./levels/inverted.js.
let darkWant = 0;      // 0 = lights on, 1 = dark (flip.dark eases towards it)
function setupDark() {
  flip.markDark(scene, lizard.root);
  flip.markDark(scene, tail.piece);
  flip.markDark(scene, boss.rig);
  if (boss.ring) flip.markDark(scene, boss.ring);
  const ringMat = boss.ring?.material, ringOwn = ringMat && { color: ringMat.color.clone(), opacity: ringMat.opacity };
  flip.onDarkPass = (on) => {
    if (!ringMat) return;
    // the ring is drawn dark on the lawn; in the dark it glows instead
    if (on) { ringMat.color.set(0xffe9b8); ringMat.opacity = 0.95; }
    else { ringMat.color.copy(ringOwn.color); ringMat.opacity = ringOwn.opacity; }
  };
}
function stepDark(dt) {
  flip.dark = THREE.MathUtils.clamp(flip.dark + Math.sign(darkWant - flip.dark) * dt * 1.2, 0, 1);
}
function skipIntro() { if (intro && intro.t >= INTRO.SKIP_GUARD) endIntro(); }
function stepIntro(dt) {
  intro.t += dt;
  if (!intro.out) {
    // the sand stirs where the tarantula is about to climb out
    if (!world.boss.kind || world.boss.kind === 'tarantula') {
      dustTick += dt;
      if (dustTick > 0.1) { dustTick = 0; dust.puff(boss.pos, 5, 1.6); }
    }
    if (intro.t >= INTRO.REVEAL) { intro.out = true; bringBossOut(); }
  }
  $('cine').classList.toggle('card', intro.t >= INTRO.CARD && intro.t < INTRO.HOLD_END);
  if (!intro.aimed && intro.t >= INTRO.IN) { intro.aimed = true; aimAtBoss(); } // unseen: the view is on the boss
  if (intro.t >= INTRO_LENGTH) endIntro();
}
// The cutscene's picture: blend from the normal camera to the boss shot and back.
function introView(dt) {
  const { shot } = intro, w = introBlend(intro.t);
  // look at the boss where it is drawn (dropping over the fence, climbing out of the sand)
  const at = boss.state === 'hidden' ? boss.pos : boss.rig.position;
  introLook.set(at.x, at.y + shot.lookUp, at.z);
  introFocus.lerp(introLook, Math.min(1, dt * 5));
  if (shot.follow) intro.anchor.lerp(boss.pos, Math.min(1, dt * 4)); // keep up with a boss that flies off
  const c = introCamera(intro.anchor, player.pos, shot, intro.t);
  introCam.set(c.x, Math.max(c.y, terrainHeight(c.x, c.z) + 0.5), c.z);
  // not from behind a wall: pull in front of anything between the boss and the camera
  camDir.subVectors(introCam, introFocus);
  const far = camDir.length();
  camRay.set(introFocus, camDir.normalize());
  camRay.far = far;
  const hit = world.solids.length ? camRay.intersectObjects(world.solids, true)[0] : null;
  if (hit && hit.distance > 2.5) introCam.copy(introFocus).addScaledVector(camDir, hit.distance - 0.4);
  camera.position.lerp(introCam, w);
  camera.lookAt(introLook.lerpVectors(camTarget, introFocus, w));
  return w;
}

// ---------- Boss fight (boss level only) ----------
const splatGeo = new THREE.CircleGeometry(0.9, 9).rotateX(-Math.PI / 2);
function bossFrame(dt, playing) {
  if (state === 'title') { storm.update(dt); return; } // it waits in the middle until Play is pressed
  // during its intro the boss only arrives; it is held still rather than start anything else
  if (intro && !introLetsBossMove(boss.state)) { storm.update(dt, camYaw + Math.PI); return; }
  const ev = boss.update(dt, player, playing && invuln <= 0);
  const bounce = () => { player.velY = 9; player.onGround = false; };
  if (ev.caught) getHurt(ev.caught);
  // Papa Gator's mouth: held until the lizard bites him, a heart going every second
  if (ev.grabbed) { sfx.hurt(); toast(world.boss.text.grabbed ?? 'Bite to get free!'); }
  if (ev.chomped && hearts > 0) { getHurt(boss.pos, true); if (hearts > 0) toast(world.boss.text.grabbed ?? 'Bite to get free!'); }
  if (ev.freed) { invuln = Math.max(invuln, 1.5); player.hurt(boss.pos.x, boss.pos.z); sfx.grunt(); toast(world.boss.text.freed ?? 'Run!'); }
  if (ev.webbed) { player.webbed = boss.webTime; toast(world.boss.text.webbed ?? 'Webbed!'); sfx.webbed(); }
  if (ev.hit) {
    bounce(); sfx.bossHit(); drawBoss();
    dust.puff(boss.pos, 14, 2);
    storm.set(stormLevel(boss.health, boss.maxHealth));
    if (!ev.defeated) {
      toast('Got it!');
      // the bug comes out beside the boss, on the lizard's side of it
      loveBugOut(boss.pos, player.pos.x - boss.pos.x, player.pos.z - boss.pos.z, (boss.bodyR ?? BOSS.BODY_R) + 2);
    }
  }
  if (ev.bounced) { bounce(); sfx.jump(); toast(world.boss.text.wait); }
  if (ev.struck) { sfx.stuck(); dust.puff(ev.struck, 8, 1.5); } // the falcon hit a ring and is off to the next
  if (ev.stuckNow) {
    sfx.stuck();
    if (ev.bonked) { toast('Bonk!'); dust.puff(boss.pos, 8, 1.5); }
    else if (!stuckTold || world.boss.kind === 'papa') { stuckTold = true; toast(world.boss.text.stuck); } // Papa: every round, it is the signal
  }
  if (ev.callNow) { sfx.bellow(); toast(world.boss.text.call); }
  if (ev.windupNow === 'snap') sfx.grunt();
  if (ev.windupNow === 'sweep') { sfx.hiss(); toast(world.boss.text.sweep ?? 'Jump!'); }
  if (ev.windupNow === 'lunge') sfx.hiss();
  if (ev.windupNow && world.boss.kind === 'cat') sfx.meow(); // paw up, crouching to pounce, or reaching under the table
  if (ev.windupNow === 'dive') sfx.screech();
  if (ev.shotNow) sfx.web();
  if (ev.splat) {
    const m = new THREE.Mesh(splatGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    m.position.copy(ev.splat); m.position.y += 0.04;
    scene.add(m); splats.push({ m, life: 4 });
  }
  if (ev.defeated && state === 'play') {
    state = 'win';
    forgetSpot();
    if (LEVELS[LEVEL_ID]) unlockLevel(LEVELS[LEVEL_ID].id); // at once: leaving by the Map button before the win screen must not lose it
    music.stop();
    darkWant = 0; // the lights come back on
    if (!world.boss.sleeps) storm.set(0); // the sky clears (the cat sleeps on under its sunset)
    toast('You did it!');
    dust.puff(boss.pos, 30, 3);
    // Papa Gator: his babies all come out to do push-ups with him, between him and the lizard
    if (world.boss.party) tarantulas.party?.(boss.pos, 7, Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z));
    setTimeout(() => sfx.win(), 1500);
    setTimeout(() => {
      document.exitPointerLock?.();
      $('win-title').textContent = world.boss.text.winTitle;
      const next = LEVELS[LEVEL_ID]; // the level after the boss, if there is one
      if (next) unlockLevel(next.id);
      // the last boss of all: its win message is the ending of the whole game
      $('win-msg').textContent = next ? `${world.boss.text.winMsg} ${levelLabel(next)} · ${next.name} is unlocked!` : world.boss.party ? world.boss.text.winMsg : `${world.boss.text.winMsg} Blue World is safe again. Do a victory push-up!`;
      $('win').classList.toggle('ending', !next && !!world.boss.party);
      $('win').classList.remove('hidden');
    }, world.boss.party ? 6000 : 3000); // time to watch the push-ups
  }
  if (state === 'win' && world.boss.party) {
    // the ending: the camera swings round behind the lizard so Papa and his babies are in view
    const want = Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
    camYaw += Math.atan2(Math.sin(want - camYaw), Math.cos(want - camYaw)) * Math.min(1, dt * 3);
  }
  for (let i = splats.length - 1; i >= 0; i--) {
    const s = splats[i];
    s.life -= dt; s.m.material.opacity = Math.min(1, s.life) * 0.85;
    if (s.life <= 0) { scene.remove(s.m); s.m.material.dispose(); splats.splice(i, 1); }
  }
  strands.visible = player.webbed > 0;
  if (storm.update(dt, camYaw + Math.PI).bolt && state !== 'title') sfx.thunder();
}

// ---------- Loop ----------
const clock = new THREE.Clock();
let t = 0, pushTick = 0, dustTick = 0;

function loop() { frame(Math.min(clock.getDelta(), 1 / 30)); }

// One step of the game. Split from loop() so tests can step it by hand (__game.frame).
function frame(dt) {
  if (ask) { gp = pad.poll(); padHere = gp.connected; askPad(); flip.render(scene, camera); return; } // a question is up: the game waits
  t += dt;
  if (intro) stepIntro(dt);
  gp = pad.poll();
  if (padHere && !gp.connected && !IN_HUB) openAsk('pause'); // the controller went away: the game waits
  padHere = gp.connected;
  padButtons();
  const playing = state === 'play';
  if (playing && (gp.rx || gp.ry)) { // right stick: look around
    camYaw -= gp.rx * PAD_TURN * dt;
    if (gp.rx) moveBasisYaw = camYaw; // steer with the camera, as the mouse does
    camPitch = THREE.MathUtils.clamp(camPitch - gp.ry * PAD_TILT * dt, -0.25, 1.3);
    lastMouse = t; // pause auto-follow while the player looks around
  }

  // movement relative to camera
  let ix = 0, iz = 0;
  touch.show(playing && touch.state.enabled);
  if (playing) {
    let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    let r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    // While the same keys are held, keep heading the same way in the world even as the
    // camera swings round behind the lizard (otherwise A/D/S would run in circles).
    const combo = `${f},${r}`;
    if (combo !== lastKeyCombo) { moveBasisYaw = camYaw; lastKeyCombo = combo; }
    // Touch joystick: same idea — keep the heading while the thumb points the same way,
    // re-aim from the camera when the thumb swings to a new direction or lets go.
    // (A controller's left stick is steered the same way as the touch joystick.)
    const padStick = !!(gp.lx || gp.ly);
    const st = padStick ? { active: true, x: gp.lx, y: gp.ly } : touch.state;
    if (st.active && (st.x || st.y)) {
      const ang = Math.atan2(st.x, st.y);
      let dA = ang - stickBasisAng; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
      if (stickBasisAng === null || Math.abs(dA) > 0.6) { moveBasisYaw = camYaw; stickBasisAng = ang; }
      f = st.y; r = st.x;
    } else if (stickBasisAng !== null) { stickBasisAng = null; lastKeyCombo = ''; }
    const by = moveBasisYaw;
    const fx = -Math.sin(by), fz = -Math.cos(by);
    ix = fx * f + Math.cos(by) * r;
    iz = fz * f - Math.sin(by) * r;
    const len = Math.hypot(ix, iz);
    if (len > 0) { ix /= len; iz /= len; }
  }
  if (touch.consumeJump()) jumpPressed = true;
  if (touch.consumeBite()) bitePressed = true;
  if (touch.consumeTail()) tailPressed = true;
  const pushups = playing && (keys.KeyE || touch.state.pushups || gp.y) && player.onGround && !player.climbing && Math.hypot(ix, iz) === 0;
  const wasGround = player.onGround;
  const held = !!boss?.held; // in Papa Gator's mouth: no running or jumping, only biting
  if (held) { ix = 0; iz = 0; }
  player.update(dt, { x: ix, z: iz, sprint: keys.ShiftLeft || keys.ShiftRight || touch.state.sprint || Math.hypot(gp.lx, gp.ly) >= PAD_RUN_AT, jump: playing && jumpPressed && !held });
  if (jumpPressed && wasGround && !player.onGround) sfx.jump();
  jumpPressed = false;

  // ---- Bite (F): quick lunge; defeats a tarantula right in front of the snout
  biteCD -= dt;
  if (biteT > 0) biteT = Math.min(1, biteT + dt / 0.28);
  if (biteT >= 1) biteT = 0;
  if (playing && bitePressed && biteCD <= 0 && !player.climbing) {
    biteT = 0.001; biteCD = 0.45;
    sfx.bite();
    const bit = boss?.struggle?.() ? { defeated: 0, shrugged: 0, out: true } : tarantulas.bite(player.pos, player.yaw);
    if (bit.out) { /* bit Papa Gator's tongue: he lets go (bossFrame says so) */ }
    else if (bit.defeated > 0) { sfx.stomp(); toast('Chomp!'); loveBugAhead(); }
    else if (bit.shrugged > 0) toast(KITTEN_HINT);
    else if (boss && boss.state !== 'defeated' && Math.hypot(boss.pos.x - player.pos.x, boss.pos.z - player.pos.z) < (boss.bodyR ?? BOSS.BODY_R) + 1.5) toast(world.boss.text.wait);
  }
  bitePressed = false;

  // ---- Tail drop (Q): leave the tail behind wriggling; enemies nearby go for it
  // (it comes off where the tail was: a little behind the body)
  if (playing && tailPressed && tail.drop(player.climbing ? player.pos : player.behind(0.6), player.yaw)) {
    tarantulas.distract(tail.pos);
    boss?.baitWith(tail.pos);
    sfx.tail(); toast('Dropped your tail!');
  }
  tailPressed = false;
  tail.update(dt);
  lizard.setTail(tail.grown);
  $('tail').classList.toggle('growing', !tail.ready);
  $('tail').textContent = tail.ready ? 'Tail ready' : 'Tail growing…';

  // ---- Push-ups as a threat display: a couple of bobs scares off anything scareable nearby
  scareT = pushups ? scareT + dt : 0;
  if (scareT >= 0.7) {
    scareT = 0;
    if (tarantulas.scare(player.pos) > 0) { sfx.scare(); toast('Scared it off!'); }
  }

  // ---- Tarantulas: stomp them from above, or get hurt if they touch you
  const spiderHit = tarantulas.update(dt, player, playing && invuln <= 0 && state === 'play' && !boss?.held); // (nobody nips a lizard in Papa Gator's mouth)
  if (spiderHit.result === 'stomp') {
    player.velY = 8.5; player.onGround = false; // bounce off
    sfx.stomp(); toast('Squish!'); loveBugAhead();
  } else if (spiderHit.result === 'bounce') {
    player.velY = 8.5; player.onGround = false; // boing: the kitten is fine
    sfx.jump(); toast(KITTEN_HINT); loveBugAhead(); // it was still a hit
  } else if (spiderHit.result === 'hurt') {
    getHurt(spiderHit.from);
  }
  if (boss) bossFrame(dt, playing);
  if (IN_HUB) hubFrame(playing);
  invuln = Math.max(0, invuln - dt);
  lizard.root.visible = invuln > 0 ? Math.floor(t * 14) % 2 === 0 : true; // flash while safe

  if (player.landed) { dust.puff(player.pos, 10, 1); sfx.land(); }
  if (player.onGround && player.speed > 8) {
    dustTick += dt;
    if (dustTick > 0.12) { dustTick = 0; dust.puff(player.pos, 2, 0.4); }
  }
  if (pushups) { pushTick += dt; if (pushTick > 0.35) { pushTick = 0; sfx.pushup(); } }

  // lizard pose
  const L = lizard.root;
  L.position.copy(player.pos);
  if (player.climbing) {
    // physics keeps the body centre a little off the wall; press the belly flat against it
    L.position.x -= player.wallN.x * (CLING_GAP - 0.05);
    L.position.z -= player.wallN.y * (CLING_GAP - 0.05);
  }
  L.rotation.order = 'YXZ';
  L.rotation.y = player.yaw;
  let pitch = 0;
  if (player.climbing) pitch = -Math.PI / 2;
  else if (player.onGround) {
    const ax = Math.sin(player.yaw) * 0.4, az = Math.cos(player.yaw) * 0.4;
    const p = player.pos;
    pitch = -Math.atan2(terrainHeight(p.x + ax, p.z + az) - terrainHeight(p.x - ax, p.z - az), 0.8);
    if (Math.abs(p.y - terrainHeight(p.x, p.z)) > 0.1) pitch = 0; // standing on a prop
  }
  L.rotation.x = THREE.MathUtils.lerp(L.rotation.x, pitch, Math.min(1, dt * 12));
  lizard.update(dt, { speed: player.speed, climbing: player.climbing, pushups, airborne: !player.onGround && !player.climbing, bite: biteT });

  // world + pebbles
  world.update(dt, t);
  dust.update(dt);
  const got = pebbles.update(dt, t, new THREE.Vector3(player.pos.x, player.pos.y + 0.25, player.pos.z));
  if (got && playing) {
    collected++;
    $('count').textContent = collected;
    const c = document.querySelector('.counter');
    c.classList.add('bump');
    setTimeout(() => c.classList.remove('bump'), 150);
    sfx.pickup(collected);
    music.build(collected / TOTAL);
    toast(collected === TOTAL ? (boss ? world.boss.text.wake : 'All the pebbles!') : `+1 · ${got.hint}`);
    if (collected === TOTAL && boss) {
      // boss level: the last pebble brings the boss out, with its intro
      startIntro();
    } else if (collected === TOTAL) {
      state = 'win';
      forgetSpot();
      if (LEVEL_ID < LEVELS.length) unlockLevel(LEVEL_ID + 1); // at once (see the boss's win)
      music.stop();
      sfx.win();
      setTimeout(() => {
        document.exitPointerLock?.();
        const hasNext = LEVEL_ID < LEVELS.length;
        if (hasNext) unlockLevel(LEVEL_ID + 1);
        $('win-msg').textContent = !hasNext ? (LEVEL.outro ?? 'You finished every level. Do a victory push-up!')
          : LEVELS[LEVEL_ID].boss ? `The boss is unlocked: ${LEVELS[LEVEL_ID].name}!`
            : `${levelLabel(LEVELS[LEVEL_ID])} · ${LEVELS[LEVEL_ID].name} is unlocked!`;
        $('win').classList.remove('hidden');
      }, 1200);
    }
  }

  // ---- Love bugs: walking into one before it disappears gives life back (not when the bar is full)
  const love = loveBugs.update(dt, t, player.pos, hearts, MAX_HEARTS, playing && hearts > 0);
  if (love.got) {
    const before = hearts;
    hearts = healed(hearts, MAX_HEARTS, loveBugs.rules.life);
    drawHearts();
    const h = $('hearts');
    h.classList.add('bump');
    setTimeout(() => h.classList.remove('bump'), 200);
    sfx.love();
    toast(`Love bug! +${hearts - before} life`);
  } else if (love.full) toast('Life is full!');

  // camera
  if (state === 'title') camYaw += dt * 0.15; // slow orbit behind the title card
  // Auto-follow: ease the camera round behind the lizard while it moves, so you can
  // always see where you're going. Mouse look pauses this for a moment.
  if (playing && player.speed > 0.5 && t - lastMouse > 0.8) {
    const behind = player.yaw + Math.PI;
    let d = behind - camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const rate = 2.2 * Math.min(1, player.speed / 5.5); // radians/sec-ish
    camYaw += d * Math.min(1, rate * dt);
  }
  camTarget.lerp(new THREE.Vector3(player.pos.x, player.pos.y + 0.55, player.pos.z), Math.min(1, dt * 10));
  const cp = Math.cos(camPitch);
  const off = new THREE.Vector3(Math.sin(camYaw) * cp, Math.sin(camPitch), Math.cos(camYaw) * cp).multiplyScalar(camDist);
  const want = camTarget.clone().add(off);
  // keep the camera above the sand AND above any rock, mesa or prop top it passes over
  let floor = terrainHeight(want.x, want.z);
  for (const c of world.colliders) {
    if (c.top > floor && c.top < camTarget.y + 1.5 && footprint(c, want.x, want.z).dist < 0.3) floor = c.top;
  }
  floor += 0.35;
  if (want.y < floor) want.y = floor;
  // Don't let the camera pass through rocks, cacti, posts, the wagon or the arch:
  // look back from the lizard to the camera and pull in in front of the first thing hit.
  camRay.set(camTarget, camDir.subVectors(want, camTarget).normalize());
  camRay.far = camTarget.distanceTo(want);
  const hit = world.solids.length ? camRay.intersectObjects(world.solids, true)[0] : null;
  if (hit) {
    want.copy(camTarget).addScaledVector(camDir, Math.max(0.3, hit.distance - 0.3));
    gameCam.copy(want); // snap: easing in would slide through the rock
  } else {
    gameCam.lerp(want, Math.min(1, dt * 14));
  }
  camera.position.copy(gameCam);
  camera.lookAt(camTarget);
  const onBoss = intro ? introView(dt) > 0.5 : false; // the boss intro takes the picture over

  // shadow camera follows the lizard (or the boss, while its intro is on it)
  const lit = onBoss ? boss.pos : player.pos;
  sun.position.copy(lit).addScaledVector(SUN_DIR, 80);
  sun.target.position.copy(lit);

  if (boss && world.boss.dark) stepDark(dt);
  flip.render(scene, camera);
  if (offerCarry && t > 0.7) { offerCarry = false; openAsk('carry'); } // (once the camera has settled behind the lizard)
}

init();
// handy for debugging / testing in the console
window.__game = { get player() { return player; }, get pebbles() { return pebbles; }, get loveBugs() { return loveBugs; }, hurt() { getHurt(player.pos); }, get camYaw() { return camYaw; }, set camYaw(v) { camYaw = v; }, set camPitch(v) { camPitch = v; }, get keys() { return keys; }, get tarantulas() { return tarantulas; }, get hearts() { return hearts; }, get tail() { return tail; }, get level() { return world; }, get state() { return state; }, get difficulty() { return DIFFICULTY; }, get boss() { return boss; }, get intro() { return intro; }, skipIntro, get hub() { return world?.hub; }, get hubRoom() { return hubRoom; }, get storm() { return storm; }, get flip() { return flip; }, setFlipped, start, frame };
