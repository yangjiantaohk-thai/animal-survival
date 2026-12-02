import * as THREE from 'three';
import { buildWorld, heightAt, HOMES, SPAWN, WORLD_R, groundColorAt, setBiome, B, ZONES } from './world.js';
import { BIOMES, BIOME_ORDER } from './biomes.js';
import { SPECIES, SHOP_ORDER, buildModel, animate, flash } from './models.js';
import { t, toggleLang, applyI18n, nameOf } from './i18n.js';
import { setupFeedback, renderFeedback } from './feedback.js';
import { net, joinRoom, leaveRoom, setRoom, sendState, sendEvent, sendNpc, makeRoomCode, cleanCode, isRoomCode, cleanNickname } from './net.js';
import { voice, onVoiceEvent, startVoice, stopVoice, setTalking, connectedCount } from './voice.js';
import { createAmbient } from './ambient.js';
import { createUnderwaterLight } from './underwater-light.js';
import { createGrass } from './grass.js';
import { COLORS, ACCESSORIES, ACC_ICON, applyCustom, updateCustom } from './custom.js';
import { fillQuestBoard, prepareQuestBoard, questMatches, questText, recommendedQuest, createTreasures } from './quests.js';
import { createFarmRide, FARM_CHECKPOINTS, FARM_GATE_RADIUS, FARM_STAR } from './farm-ride.js';
import { createCoursePennants } from './farm-art.js';
import { FARM_FLAGS, FARM_FLAG_REWARD, isFarmFlagPlayer, startFarmFlagHunt, readFarmFlagHunt, findFarmFlags } from './farm-flag-hunt.js';
import { createFarmFlagMarkers } from './farm-flag-art.js';
import { createStorybookSky } from './storybook-sky.js';
import { createFlightCourse, FLIGHT_RINGS, SKY_CHALLENGE_ROUTE } from './flight-course.js';
import { createFlightScenery } from './flight-art.js';
import { createTreasureSwim, DEPTH_TOLERANCE, LAKE_PEARLS } from './fish-treasure.js';
import { createTreasureScenery } from './treasure-art.js';
import { createSnakeSearch, SNAKE_HIDEOUTS, SNAKE_SEARCH_RADIUS, SNAKE_REVEAL_RADIUS } from './snake-search.js';
import { createSnakeSearchScenery } from './snake-search-art.js';
import { createDewTrail, DEW_DROPS } from './snail-trail.js';
import { createDewScenery } from './snail-trail-art.js';
import { MAX_LIVES, applyDeathPenalty, hungerAndThirstRate, isRelaxedExploration } from './survival-rules.js';
import { loadModels } from './gltfModels.js';
import { loadHuman, hasHuman, buildHuman, seatOn, updateHuman, createFarmPeople, play as playHuman } from './people.js';
import { initAudio, sfx, call, updateAmbience, toggleMute, isMuted } from './sound.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const lerpAngle = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

// ================= save data =================
const SAVE_KEY = 'animal-survival-save-v1';
const CELL = 20, GRID = 25; // exploration grid (500 m / 20 m)
const STARTERS = ['parrot', 'horse', 'goldfish'];
let save;
try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { save = null; }
if (!save) save = { v: 2, coins: 0, owned: [...STARTERS], tutorialDone: false, explored: {}, zones: [], animals: {} };
if (!save.v) {
  // upgrade a Version 1 save
  const old = save;
  save = { v: 2, coins: old.coins || 0, owned: [...STARTERS], tutorialDone: false, explored: { grassland: old.explored }, zones: (old.zones || []).map((z) => `grassland:${z}`), animals: {} };
  for (const sp in old.animals || {}) {
    const a = old.animals[sp];
    save.animals[sp] = { level: a.level, xp: a.xp, lives: a.lives, homes: a.homeFound ? { grassland: true } : {}, worlds: ['grassland'] };
    if (a.tutorialDone) save.tutorialDone = true;
  }
}
if (save.owned && !save.owned.includes('human')) save.owned.unshift('human');
const animalSave = (sp) => {
  const a = (save.animals[sp] ||= { level: 1, xp: 0, lives: MAX_LIVES, homes: {}, worlds: ['grassland'] });
  // saves from before 10 lives get the 5 extra lives once
  if (!a.lives10) { a.lives = Math.min(MAX_LIVES, a.lives + 5); a.lives10 = true; }
  a.homes ||= {}; a.worlds ||= ['grassland'];
  return a;
};
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
const relaxedExploration = () => isRelaxedExploration(save.playMode, !!room);
// a new day: every animal gets all 10 lives back
const today = new Date().toLocaleDateString('en-CA');
let newDayLives = false;
if (save.lastDay !== today) {
  if (save.lastDay) for (const sp in save.animals) if (save.animals[sp].lives < 10) { save.animals[sp].lives = 10; newDayLives = true; }
  save.lastDay = today;
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}
const exploredStr = () => (save.explored[B.id] ||= '0'.repeat(GRID * GRID));

// which world to build: a pending trip (after reload) or the last one played
let pending = null;
try { pending = JSON.parse(sessionStorage.getItem('as_go')); } catch { pending = null; }
sessionStorage.removeItem('as_go');
setBiome(pending?.biome || save.lastBiome || 'grassland');
save.lastBiome = B.id;

// ================= renderer / scene =================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const smallScreen = Math.min(innerWidth, innerHeight) < 500;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setPixelRatio(Math.min(devicePixelRatio, smallScreen ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = B.sky.exposure;

const scene = new THREE.Scene();
const SKY_FOG = new THREE.Color(B.sky.fog);
const WATER_FOG = new THREE.Color(B.id === 'grassland' ? 0x329fb6 : 0x1f5f6e);
const DEEP_LAKE_FOG = new THREE.Color(0x156383);
scene.fog = new THREE.Fog(SKY_FOG.clone(), B.sky.fogNear, B.sky.fogFar);
scene.background = SKY_FOG.clone();

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
scene.add(new THREE.HemisphereLight(B.sky.hemiSky, B.sky.hemiGround, B.sky.hemiI));
const sunDir = new THREE.Vector3(...B.sky.sunDir).normalize();
const sun = new THREE.DirectionalLight(B.sky.sun, B.sky.sunI);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(smallScreen ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 320 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const storybookSky = B.id === 'grassland';
const sky = storybookSky ? createStorybookSky(sunDir) : new THREE.Mesh(
  new THREE.SphereGeometry(1000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir }, top: { value: new THREE.Vector3(...B.sky.top) }, horizon: { value: new THREE.Vector3(...B.sky.horizon) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir; uniform vec3 top; uniform vec3 horizon;
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(horizon, top, pow(h, 0.6));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0,0.9,0.7) * (pow(s, 600.0) * 2.0 + pow(s, 40.0) * 0.2);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
);
scene.add(sky);

const world = buildWorld(scene, { smallScreen });
const underwaterLight = storybookSky ? createUnderwaterLight(heightAt, sunDir, smallScreen) : null;
if (underwaterLight) scene.add(underwaterLight.root);
const ambient = createAmbient(scene, heightAt, B.id);
const grass = createGrass(scene, heightAt, groundColorAt, { ...B, pen: world.farm?.pen });
save.treasures ||= {};
const treasures = createTreasures(scene, B, heightAt, WORLD_R, save.treasures[B.id] || []);

const homeBeacon = new THREE.Mesh(
  new THREE.CylinderGeometry(1.2, 1.2, 40, 16, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false })
);
homeBeacon.visible = false;
scene.add(homeBeacon);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 75 : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ================= state =================
let mode = 'title'; // title | play | menu | dead | map | shop | worlds
const P = {
  sp: null, s: null, m: null, x: 0, y: 0, z: 0, yaw: 0, vy: 0,
  hp: 100, maxHp: 100, hunger: 100, thirst: 100, stamina: 100,
  flying: false, dashT: 0, atkCd: 0, dive: null, eatT: 0, lungeT: 0, invuln: 0,
  scale: 0.55, alive: true, speedNow: 0, inWater: false, warnT: 0, stepD: 0, flapT: 0,
};
let camYaw = 0, camPitch = 0.28, camZoom = 1; // camZoom: 0.45 (close) .. 2.4 (far)
const npcs = [];
let lastTarget = null;
let time = 0;
const input = { jx: 0, jy: 0, up: false, down: false, sprint: false, keys: {} };

const stageOf = (lv) => (lv <= 2 ? 'baby' : lv <= 5 ? 'young' : 'adult');
const scaleOf = (lv) => (lv <= 2 ? 0.55 : lv <= 5 ? 0.78 : 1);
const xpNeed = (lv) => 60 + lv * 45;
// babies are weaker; strength grows with level and stage
const levelMult = () => { const lv = animalSave(P.sp).level; return (1 + 0.12 * (lv - 1)) * (lv <= 2 ? 0.7 : lv <= 5 ? 0.85 : 1); };
const homeOf = () => HOMES[P.s.type];

const CALLS = {
  wolf: 'howl', fox: 'squeak', arcticFox: 'squeak', jaguar: 'roar', snowLeopard: 'roar', tiger: 'roar', lion: 'roar', bear: 'roar', polarBear: 'roar',
  hawk: 'screech', eagle: 'screech', owl: 'screech', parrotNpc: 'chirp', toucan: 'chirp', elephant: 'trumpet', rhino: 'grunt', bison: 'grunt', tapir: 'grunt',
  dolphin: 'click', orca: 'click', rabbit: 'squeak', arcticHare: 'squeak', marmot: 'squeak',
};

// ================= small UI helpers =================
function toast(msg, sound) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  $('toasts').appendChild(d);
  setTimeout(() => d.remove(), 3000);
  if (sound) sfx(sound);
}

const floaters = [];
function floatText(text, pos, color = '#fff') {
  const d = document.createElement('div');
  d.className = 'floater';
  d.textContent = text;
  d.style.color = color;
  $('floaters').appendChild(d);
  floaters.push({ d, p: pos.clone(), t: 0 });
}
const _v = new THREE.Vector3();
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.t += dt;
    f.p.y += dt * 1.5;
    _v.copy(f.p).project(camera);
    f.d.style.left = `${(_v.x * 0.5 + 0.5) * innerWidth}px`;
    f.d.style.top = `${(-_v.y * 0.5 + 0.5) * innerHeight}px`;
    f.d.style.opacity = String(1 - f.t);
    f.d.style.display = _v.z < 1 ? 'block' : 'none';
    if (f.t > 1) { f.d.remove(); floaters.splice(i, 1); }
  }
}

function nearWater(x, z, r = 2.5) {
  if (heightAt(x, z) < 0) return true;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) < -0.05) return true;
  }
  return false;
}

// colliders (trees, rocks, walls, fences) sorted into a grid so checks stay fast
const CG = 8;
let colGrid = null;
function buildColGrid() {
  colGrid = new Map();
  for (const c of world.trees) {
    const r = c.r + 2;
    for (let gx = Math.floor((c.x - r) / CG); gx <= Math.floor((c.x + r) / CG); gx++) {
      for (let gz = Math.floor((c.z - r) / CG); gz <= Math.floor((c.z + r) / CG); gz++) {
        const k = gx * 100000 + gz;
        if (!colGrid.has(k)) colGrid.set(k, []);
        colGrid.get(k).push(c);
      }
    }
  }
}
function pushOutOfTrees(o, radius) {
  if (!colGrid) buildColGrid();
  const list = colGrid.get(Math.floor(o.x / CG) * 100000 + Math.floor(o.z / CG));
  if (!list) return false;
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    for (const tr of list) {
      const dx = o.x - tr.x, dz = o.z - tr.z;
      const min = tr.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        o.x = tr.x + (dx / d) * min;
        o.z = tr.z + (dz / d) * min;
        hit = true;
      }
    }
  }
  return hit;
}

// the player can't walk through living animals (or friends' animals)
function pushOutOfAnimals(o, radius) {
  for (const n of npcs) {
    if (n.dead || n.s.type !== 'land' && n.s.type !== P.s?.type) continue;
    if (Math.abs(n.y - o.y) > 1.5 + n.s.radius) continue;
    const dx = o.x - n.x, dz = o.z - n.z;
    const min = n.s.radius * 0.8 + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      o.x = n.x + (dx / d) * min;
      o.z = n.z + (dz / d) * min;
    }
  }
}

// ================= NPCs =================
function validFor(s, x, z) {
  if (Math.hypot(x, z) > WORLD_R - 8) return false;
  const h = heightAt(x, z);
  if (s.type === 'land') return h > 0.4 && h < 45;
  if (s.type === 'water') return h < -1.1;
  return h < 70;
}

function randomSpot(s, minDistFromPlayer = 40, sp) {
  const pref = sp && B.zonePref?.[sp] && ZONES.find((q) => q.id === B.zonePref[sp]);
  for (let i = 0; i < 300; i++) {
    let x, z;
    if (pref && Math.random() < 0.7) {
      const a = Math.random() * 6.28, d = Math.random() * pref.r;
      x = pref.x + Math.cos(a) * d; z = pref.z + Math.sin(a) * d;
    } else { x = rand(-200, 200); z = rand(-200, 200); }
    if (!validFor(s, x, z)) continue;
    if (P.sp && Math.hypot(x - P.x, z - P.z) < minDistFromPlayer) continue;
    return { x, z };
  }
  return null;
}

let npcSeq = 0;
// phones draw fewer far-away animals so the game stays smooth
const VIEW_DIST = Math.min(innerWidth, innerHeight) < 500 ? 110 : 160;
function spawnNpc(sp, at, nid) {
  const s = SPECIES[sp];
  if (!s) return null;
  if (!at && s.farm && world.farm) { const pen = world.farm.pen; at = { x: pen.x + rand(-pen.w / 2 + 2, pen.w / 2 - 2), z: pen.z + rand(-pen.d / 2 + 2, pen.d / 2 - 2) }; }
  const spot = at || randomSpot(s, 40, sp);
  if (!spot) return null;
  const m = buildModel(sp);
  scene.add(m.root);
  const h = heightAt(spot.x, spot.z);
  const n = {
    sp, s, m, x: spot.x, z: spot.z, yaw: Math.random() * 6.28,
    y: s.type === 'water' ? clamp(h + 1.5, h + 0.4, -0.6) : s.type === 'sky' ? Math.max(h, 0) + rand(14, 24) : h,
    hp: s.hp, maxHp: s.hp, tx: spot.x, tz: spot.z, ty: 0, timer: 0, idle: false,
    atkCd: 0, provoked: 0, hitT: 0, flashT: 0, lungeT: 0, dead: false, deadT: 0, meat: 0, v: 0, tutorial: false,
    nid: nid || `${net.id}.${npcSeq++}`, targetId: null,
  };
  if (s.farm && world.farm) n.pen = world.farm.pen;
  n.ty = n.y;
  n.netX = n.x; n.netY = n.y; n.netZ = n.z; n.netYaw = n.yaw;
  npcs.push(n);
  return n;
}

// More animals, and plant eaters / small fish live together in herds and schools.
const POP_MULT = 1.6;
function populate() {
  for (const sp in B.npcs) {
    const s = SPECIES[sp];
    let left = Math.round(B.npcs[sp] * POP_MULT);
    const group = s.ai === 'flee' ? (s.type === 'water' ? 6 : s.type === 'land' ? (s.radius > 1 ? 4 : 3) : 1) : (sp === 'wolf' ? 3 : 1);
    while (left > 0) {
      const lead = spawnNpc(sp);
      if (!lead) break;
      left--;
      for (let k = 1; k < group && left > 0; k++) {
        for (let tries = 0; tries < 10; tries++) {
          const x = lead.x + rand(-8, 8), z = lead.z + rand(-8, 8);
          if (!validFor(s, x, z)) continue;
          const n = spawnNpc(sp, { x, z });
          if (n) { n.herd = lead; left--; }
          break;
        }
      }
    }
  }
  // farm animals in the paddock
  if (world.farm) {
    const pen = world.farm.pen;
    for (const [sp, k] of [['cow', 4], ['donkey', 2], ['alpaca', 3], ['whiteHorse', 2]]) {
      for (let i = 0; i < k; i++) spawnNpc(sp, { x: pen.x + rand(-pen.w / 2 + 2, pen.w / 2 - 2), z: pen.z + rand(-pen.d / 2 + 2, pen.d / 2 - 2) });
    }
  }
}
const inPen = (pen, x, z, m = 1) => Math.abs(x - pen.x) < pen.w / 2 - m && Math.abs(z - pen.z) < pen.d / 2 - m;

// ---------- who runs the wild animals
// When friends are in the same world, the player with the smallest id runs (simulates) all
// wild animals and sends their positions to everyone else, so everybody sees the same animals.
function isNpcOwner() {
  if (!room || net.status !== 'on') return true;
  for (const p of peers.values()) if (!p.away && p.m && p.id < net.id) return false;
  return true;
}
let npcOwner = true;

// everyone in this world who animals can react to
function worldPlayers() {
  const list = [];
  if (P.sp && P.alive && mode !== 'title') list.push({ id: net.id, me: true, x: P.x, y: P.y, z: P.z, s: P.s, scale: P.scale });
  for (const p of peers.values()) {
    if (p.away || !p.m || !p.a || !SPECIES[p.sp]) continue;
    list.push({ id: p.id, x: p.x, y: p.y, z: p.z, s: SPECIES[p.sp], scale: p.s || 1 });
  }
  return list;
}

function reachable(s, pl) {
  const g = heightAt(pl.x, pl.z);
  const inWater = g < -0.4 && pl.y < 0.3;
  const high = pl.y - Math.max(g, 0) > 3;
  if (s.type === 'land') return !inWater && !high;
  if (s.type === 'water') return inWater;
  return true;
}

function removeNpc(n) {
  scene.remove(n.m.root);
  const i = npcs.indexOf(n);
  if (i >= 0) npcs.splice(i, 1);
  if (lastTarget === n) lastTarget = null;
}

function updateNpc(n, dt, pls) {
  const s = n.s, m = n.m;
  const camFar = Math.hypot(n.x - camera.position.x, n.z - camera.position.z) > VIEW_DIST;
  m.root.visible = !camFar;
  if (n.flashT > 0) { n.flashT -= dt; if (n.flashT <= 0) flash(m, false); }
  if (n.dead) {
    n.deadT += dt;
    if (m.kind === 'gltf') animate(m, { dt, dead: true, t: time });
    else m.root.rotation.z = Math.min(Math.PI / 2, n.deadT * 4);
    if (s.type === 'sky') n.y = Math.max(heightAt(n.x, n.z) + 0.2, n.y - 18 * dt);
    if (s.type === 'water') n.y = Math.max(heightAt(n.x, n.z) + 0.3, n.y - dt * 0.8);
    m.root.position.set(n.x, n.y, n.z);
    if (n.deadT > 45 || n.meat <= 0) {
      removeNpc(n);
      if (!n.tutorial) setTimeout(() => { if (npcOwner) spawnNpc(n.sp); }, 15000);
    }
    return;
  }
  n.atkCd -= dt; n.provoked -= dt; n.hitT -= dt; n.timer -= dt; n.lungeT -= dt;

  // the nearest player (me or a friend)
  let near = null, nd = 1e9;
  for (const pl of pls) {
    const d = Math.hypot(pl.x - n.x, pl.z - n.z);
    if (d < nd) { nd = d; near = pl; }
  }
  const target = n.targetId ? pls.find((pl) => pl.id === n.targetId) : null;

  let behaviour = 'wander', spd = s.speed * 0.3;
  // plant eaters run away when someone comes close (or always, if they were hurt)
  const scary = near && (near.s.diet === 'meat' || near.s.radius * near.scale > s.radius * 1.5);
  if (n.scared > 0 && near) { behaviour = 'flee'; spd = (s.sprint || s.flySpeed || s.dash || s.speed * 1.6) * 0.95; }
  // horses, donkeys and farm animals are used to people and stay calm around them
  else if (s.ai === 'flee' && near && nd < 35 && !(near.s.human && (s.farm || MOUNTS.includes(n.sp)) && n.provoked <= 0) && (n.provoked > 0 || nd < (scary ? 20 : 13))) { behaviour = 'flee'; spd = (s.sprint || s.flySpeed || s.dash || s.speed * 1.6) * 0.95; }
  // meat eaters only chase whoever attacked them
  else if (s.ai === 'defend' && n.provoked > 0 && target && reachable(s, target) && Math.hypot(target.x - n.x, target.z - n.z) < 60) { behaviour = 'chase'; spd = (s.sprint || s.flySpeed || s.dash || s.speed * 1.5) * 0.85; }

  let tx, tz;
  if (behaviour === 'chase') { tx = target.x; tz = target.z; }
  else if (behaviour === 'flee') { tx = n.x - (near.x - n.x); tz = n.z - (near.z - n.z); }
  else {
    if (n.timer <= 0 || Math.hypot(n.tx - n.x, n.tz - n.z) < 1.5) {
      const r = s.type === 'sky' ? 60 : n.herd && !n.herd.dead ? 9 : 22;
      const cx = n.herd && !n.herd.dead ? n.herd.x : n.x, cz = n.herd && !n.herd.dead ? n.herd.z : n.z;
      for (let i = 0; i < 8; i++) {
        const x = cx + rand(-r, r), z = cz + rand(-r, r);
        if (n.pen && !inPen(n.pen, x, z, 2)) continue;
        if (validFor(s, x, z)) { n.tx = x; n.tz = z; break; }
      }
      n.timer = rand(4, 10);
      n.idle = s.type !== 'sky' && Math.random() < 0.4;
      n.ty = s.type === 'water' ? rand(-4, -0.8) : s.type === 'sky' ? rand(14, 26) : 0;
    }
    tx = n.tx; tz = n.tz;
    if (n.idle) spd = 0;
  }

  const reach = s.radius + (target ? target.s.radius * target.scale : 0.5) + 0.6;
  const dist3 = target ? Math.hypot(target.x - n.x, target.y - n.y, target.z - n.z) : 999;
  let moving = false;
  const ddx = tx - n.x, ddz = tz - n.z;
  if (Math.hypot(ddx, ddz) > 0.2 && spd > 0 && !(behaviour === 'chase' && dist3 < reach)) {
    n.yaw = lerpAngle(n.yaw, Math.atan2(ddx, ddz), 1 - Math.exp(-6 * dt));
    const nx = n.x + Math.sin(n.yaw) * spd * dt, nz = n.z + Math.cos(n.yaw) * spd * dt;
    if (validFor(s, nx, nz) && (!n.pen || inPen(n.pen, nx, nz))) { n.x = nx; n.z = nz; moving = true; }
    else { n.timer = 0; n.yaw += 1.5; }
  }
  if (s.type === 'land' && pushOutOfTrees(n, s.radius * 0.8) && behaviour === 'wander') { n.timer = Math.min(n.timer, 0.5); }
  n.v = moving ? spd : 0;

  const g = heightAt(n.x, n.z);
  if (s.type === 'land') n.y = g;
  else if (s.type === 'water') {
    const want = behaviour === 'chase' ? target.y : n.ty;
    n.y += (clamp(want, g + 0.4, -0.5) - n.y) * Math.min(1, dt * 2);
    n.y = clamp(n.y, g + 0.35, -0.4);
  } else {
    const want = behaviour === 'chase' ? target.y + 0.6 : Math.max(g, 0) + n.ty;
    n.y += (want - n.y) * Math.min(1, dt * (behaviour === 'chase' ? 3 : 0.8));
    n.y = Math.max(n.y, g + 0.5);
  }

  if (behaviour === 'chase' && dist3 < reach + 0.4 && n.atkCd <= 0) {
    n.atkCd = 1.3;
    n.lungeT = 0.3;
    const dmg = Math.round(s.atk * 1.25);
    if (target.me) damagePlayer(dmg);
    else sendEvent({ t: 'npcBite', to: target.id, dmg });
  }

  if (!camFar) {
    m.root.position.set(n.x, n.y, n.z);
    m.root.rotation.y = n.yaw;
    animate(m, { dt, v: n.v, flying: s.type === 'sky' && n.y - g > 1, swimming: true, eating: n.idle && s.diet === 'plant' && s.type === 'land', lunge: n.lungeT > 0 ? 1 : 0, t: time });
  }
}

// a friend runs this animal: just follow the positions they send
function mirrorNpc(n, dt) {
  const m = n.m;
  const k = 1 - Math.exp(-8 * dt);
  n.x += (n.netX - n.x) * k; n.y += (n.netY - n.y) * k; n.z += (n.netZ - n.z) * k;
  n.yaw = lerpAngle(n.yaw, n.netYaw, k);
  n.hitT -= dt; n.lungeT -= dt;
  if (n.flashT > 0) { n.flashT -= dt; if (n.flashT <= 0) flash(m, false); }
  const camFar = Math.hypot(n.x - camera.position.x, n.z - camera.position.z) > VIEW_DIST;
  m.root.visible = !camFar;
  if (camFar) return;
  m.root.position.set(n.x, n.y, n.z);
  m.root.rotation.y = n.yaw;
  if (n.dead) { n.deadT += dt; if (m.kind === 'gltf') animate(m, { dt, dead: true, t: time }); else m.root.rotation.z = Math.min(Math.PI / 2, n.deadT * 4); return; }
  const g = heightAt(n.x, n.z);
  animate(m, { dt, v: n.v, flying: n.s.type === 'sky' && n.y - g > 1, swimming: true, eating: n.idle && n.s.diet === 'plant' && n.s.type === 'land', lunge: n.lungeT > 0 ? 1 : 0, t: time });
}

// ---------- snapshots
const SP_LIST = Object.keys(SPECIES);
const r1 = (v) => Math.round(v * 10) / 10;
let npcSendT = 0;
function npcNetTick(dt) {
  if (!room || net.status !== 'on' || !npcOwner || !P.sp) return;
  if (![...peers.values()].some((p) => !p.away && p.m)) return; // nobody to share with
  npcSendT -= dt;
  if (npcSendT > 0) return;
  npcSendT = 0.25;
  sendNpc({
    w: B.id,
    n: npcs.filter((n) => !n.tutorial).map((n) => [n.nid, SP_LIST.indexOf(n.sp), r1(n.x), r1(n.y), r1(n.z), Math.round(n.yaw * 100) / 100, r1(n.v),
      (n.dead ? 1 : 0) | (n.idle ? 2 : 0) | (n.lungeT > 0 ? 4 : 0), Math.round(n.hp), Math.round(n.meat)]),
  });
}
function onNpcSnap(m) {
  if (m.w !== B.id || npcOwner) return;
  const seen = new Set();
  for (const a of m.n || []) {
    const [nid, si, x, y, z, yaw, v, f, hp, meat] = a;
    seen.add(nid);
    let n = npcs.find((q) => q.nid === nid);
    if (!n) {
      n = spawnNpc(SP_LIST[si], { x, z }, nid);
      if (!n) continue;
      n.y = y; n.yaw = yaw;
    }
    n.netX = x; n.netY = y; n.netZ = z; n.netYaw = yaw;
    n.tx = x; n.tz = z; n.timer = 0;
    n.v = v; n.idle = !!(f & 2);
    if (f & 4) n.lungeT = 0.3;
    if ((f & 1) && !n.dead) { n.dead = true; n.deadT = 0; }
    n.hp = hp; n.meat = meat;
  }
  for (const n of [...npcs]) if (!n.tutorial && !seen.has(n.nid)) removeNpc(n);
}

let callT = 8;
function ambientCalls(dt) {
  callT -= dt;
  if (callT > 0 || !P.sp) return;
  callT = rand(8, 18);
  const near = npcs.filter((n) => !n.dead && CALLS[n.sp] && Math.hypot(n.x - P.x, n.z - P.z) < 70);
  if (!near.length) return;
  const n = near[Math.floor(Math.random() * near.length)];
  call(CALLS[n.sp], 1 - Math.hypot(n.x - P.x, n.z - P.z) / 70);
}

// I attack an animal
function hitNpc(n, dmg) {
  dmg = Math.round(dmg);
  if (n.dead) return;
  n.hitT = 4;
  n.flashT = 0.15;
  flash(n.m, true);
  lastTarget = n;
  sfx('hit');
  floatText(`-${dmg}`, new THREE.Vector3(n.x, n.y + 1.5 * (n.s.radius + 0.5), n.z), '#ffd54f');
  if (npcOwner || n.tutorial) applyNpcHit(n, dmg, net.id);
  else sendEvent({ t: 'npcHit', nid: n.nid, dmg });
}

// the player who runs the animals applies every hit (theirs or a friend's)
function applyNpcHit(n, dmg, by) {
  if (n.dead) return;
  if (n.provoked <= 0 && CALLS[n.sp]) call(CALLS[n.sp], 0.8);
  n.hp -= dmg;
  n.hitT = 4;
  n.provoked = 25;
  n.targetId = by;
  if (n.s.ai === 'flee') {
    const lead = n.herd || n;
    for (const q of npcs) if (!q.dead && (q === lead || q.herd === lead)) { q.provoked = Math.max(q.provoked, 12); }
  }
  const who = by === net.id ? P : peers.get(by);
  if (who) {
    const dx = n.x - who.x, dz = n.z - who.z, d = Math.hypot(dx, dz) || 1;
    const kx = n.x + (dx / d) * 0.8, kz = n.z + (dz / d) * 0.8;
    if (validFor(n.s, kx, kz) && (!n.pen || inPen(n.pen, kx, kz))) { n.x = kx; n.z = kz; }
  }
  if (by !== net.id) { n.flashT = 0.15; flash(n.m, true); }
  if (n.hp <= 0) {
    n.dead = true;
    n.deadT = 0;
    n.meat = 100;
    flash(n.m, false);
    if (by === net.id) rewardKill(n.sp, n);
    else sendEvent({ t: 'npcKill', to: by, sp: n.sp });
  }
}

function rewardKill(sp, at) {
  const s = SPECIES[sp];
  if (!s) return;
  save.coins += s.coins || 0;
  const pos = at ? new THREE.Vector3(at.x, at.y + 2.4, at.z) : new THREE.Vector3(P.x, P.y + 2.4, P.z);
  floatText(`+${s.coins} 🪙`, pos, '#ffe082');
  sfx('coin');
  addXp(s.xp || 0);
  tutEvent('attack');
  questEvent('hunt', 1, sp);
  questEvent('huntAny', 1, sp);
  persist();
}

// ================= player =================
function spawnPointFor(sp) {
  const s = SPECIES[sp], a = animalSave(sp);
  const H = HOMES[s.type];
  if (a.homes[B.id]) {
    if (s.type === 'sky') return { x: H.ground.x, y: heightAt(H.ground.x, H.ground.z), z: H.ground.z };
    return { x: H.x, y: H.y, z: H.z };
  }
  if (s.type === 'water') return { ...SPAWN.water };
  return { x: SPAWN.land.x, y: heightAt(SPAWN.land.x, SPAWN.land.z), z: SPAWN.land.z };
}

const RIDEABLE = ['horse', 'whiteHorse', 'donkey', 'zebra'];
function setRider(on) {
  if (P.rider) { P.rider.root.parent?.remove(P.rider.root); P.rider = null; }
  if (on && P.m?.kind === 'gltf' && hasHuman()) { P.rider = buildHuman(5); seatOn(P.rider, P.m); }
  (save.riders ||= {})[P.sp] = !!on;
  persist();
  $('btnRider').classList.toggle('pressed', !!P.rider);
}
function startGame(sp, journalRoute = null) {
  if (P.m) scene.remove(P.m.root);
  P.rider = null;
  P.sp = sp; P.s = SPECIES[sp];
  const cu = (save.custom ||= {})[sp];
  P.m = buildModel(sp, { shirt: cu?.color });
  P.rideSp = null; P.person = null;
  if (sp !== 'human') applyCustom(P.m, cu, accSize(SPECIES[sp]));
  else applyCustom(P.m, { acc: cu?.acc }, accSize(SPECIES[sp]));
  scene.add(P.m.root);
  const a = animalSave(sp);
  unlockWorlds(a, false);
  P.scale = scaleOf(a.level);
  adventure = world.farm ? adventures[sp] ?? null : null;
  const selected = !room && world.farm && typeof journalRoute === 'string' && Object.hasOwn(adventures, journalRoute)
    ? adventures[journalRoute] : null;
  const entry = selected?.species === sp && (!selected.requires || selected.requires.complete) ? selected.entry : null;
  if (entry) adventure = selected;
  adventure?.course.reset();
  activeFlightScenery()?.clearCrossing();
  adventurePaused = false;
  if (entry && adventure.progress.complete) adventure.course.replay();
  const p0 = entry ? { ...entry, y: entry.y ?? heightAt(entry.x, entry.z) } : spawnPointFor(sp);
  Object.assign(P, { x: p0.x, y: p0.y, z: p0.z, vy: 0, yaw: 0, flying: false, dive: null, eatT: 0, dashT: 0, alive: true });
  if (room && P.s.type !== 'water') { P.x += rand(-5, 5); P.z += rand(-3, 3); P.y = heightAt(P.x, P.z); } // friends don't spawn inside each other
  P.maxHp = Math.round(P.s.hp * levelMult());
  P.hp = P.maxHp; P.hunger = 85; P.thirst = 85; P.stamina = 100;
  const firstTarget = adventureActive() ? adventure.course.target : null;
  if (firstTarget) P.yaw = Math.atan2(firstTarget.x - P.x, firstTarget.z - P.z);
  if (firstTarget && adventure.swim) camPitch = 0.10;
  camYaw = P.yaw;
  for (const n of npcs) {
    if (!n.dead && Math.hypot(n.x - P.x, n.z - P.z) < 25) {
      const s = randomSpot(n.s, 40, n.sp);
      if (s) { n.x = s.x; n.z = s.z; n.tx = s.x; n.tz = s.z; }
    }
  }
  save.lastBiome = B.id;
  save.lastAnimal = sp;
  activeQuests = prepareQuestBoard(save, B.id, questCtx());
  if (room?.host && net.status === 'on') publishFarmRoom(B.id);
  persist();
  mode = 'play';
  showScreen(null);
  $('hud').classList.remove('hidden');
  $('worldLabel').textContent = `${B.emoji} ${nameOf(B)}`;
  setupButtons();
  $('btnRider').classList.toggle('hidden', !(sp !== 'human' && RIDEABLE.includes(sp) && P.m.kind === 'gltf' && hasHuman()));
  $('btnRider').textContent = '🧑';
  if (save.riders?.[sp]) setRider(true);
  if (newDayLives) { newDayLives = false; setTimeout(() => toast(t('newDay'), 'level'), 800); }
  hideTutorial();
  syncAdventureTutorial();
  renderAdventure();
  renderFarmFlagHunt();
  renderPowers();
  renderQuests();
  updateHud(true);
}

function damagePlayer(dmg) {
  if (!P.alive || P.invuln > 0) return;
  P.hp -= dmg;
  P.invuln = 0.35;
  sfx('hurt');
  $('vignette').style.opacity = '1';
  setTimeout(() => ($('vignette').style.opacity = '0'), 220);
  floatText(`-${Math.round(dmg)}`, new THREE.Vector3(P.x, P.y + 1.6 * P.scale + 0.6, P.z), '#ff6b6b');
  if (navigator.vibrate) navigator.vibrate(40);
  if (P.hp <= 0) die();
}

function unlockWorlds(a, announce) {
  for (const id of BIOME_ORDER) {
    if (a.level >= BIOMES[id].unlock && !a.worlds.includes(id)) {
      a.worlds.push(id);
      if (announce) setTimeout(() => toast(t('newWorld', { name: `${BIOMES[id].emoji} ${nameOf(BIOMES[id])}` }), 'discover'), 1800);
    }
  }
}

function addXp(x) {
  const species = P.sp;
  const a = animalSave(species);
  a.xp += x;
  while (a.xp >= xpNeed(a.level) && a.level < 30) {
    a.xp -= xpNeed(a.level);
    const before = stageOf(a.level);
    a.level++;
    const bonus = 10 * a.level;
    save.coins += bonus;
    P.maxHp = Math.round(P.s.hp * levelMult());
    P.hp = P.maxHp;
    toast(`${t('levelUp', { n: a.level })}  +${bonus} 🪙`, 'level');
    setTimeout(() => {
      if (P.sp !== species) return;
      questEvent('level');
      renderPowers();
    }, 0);
    const after = stageOf(a.level);
    if (after !== before) setTimeout(() => toast(after === 'young' ? t('grewYoung') : t('grewAdult')), 900);
    unlockWorlds(a, true);
  }
  persist();
}

function die() {
  if (!P.alive) return;
  const species = P.sp;
  const relaxed = relaxedExploration();
  const a = animalSave(species);
  const hasHome = !!a.homes[B.id];
  P.alive = false;
  adventure?.course.reset();
  renderAdventure();
  P.flying = false; P.dive = null;
  if (P.rideSp) dismount();
  sfx('die');
  if (P.lastHitBy && time - P.lastHitAt < 3) sendEvent({ t: 'ko', to: P.lastHitBy });
  const over = applyDeathPenalty(a, relaxed);
  persist();
  setTimeout(() => {
    if (P.sp !== species || P.alive) return;
    $('deadTitle').textContent = t(relaxed ? 'relaxedDown' : over ? 'gameOver' : 'youDied');
    if (relaxed) $('deadText').textContent = t(hasHome ? 'relaxedHome' : 'relaxedSpawn');
    else $('deadText').textContent = over ? t('gameOverText') : t('livesLeft', { n: a.lives });
    mode = 'dead';
    showScreen('dead');
  }, 1200);
}

function respawn() {
  const a = animalSave(P.sp);
  const p0 = spawnPointFor(P.sp);
  Object.assign(P, { x: p0.x, y: p0.y, z: p0.z, vy: 0, alive: true, flying: false, dive: null, eatT: 0, dashT: 0, invuln: 2 });
  P.scale = scaleOf(a.level);
  P.maxHp = Math.round(P.s.hp * levelMult());
  P.hp = P.maxHp; P.hunger = 75; P.thirst = 75; P.stamina = 100;
  P.m.root.rotation.z = 0;
  for (const n of npcs) n.provoked = 0;
  mode = 'play';
  showScreen(null);
  renderAdventure();
  updateHud(true);
}

function nearCarcass() {
  let best = null, bd = 1e9;
  for (const n of npcs) {
    if (!n.dead || n.meat <= 0) continue;
    const d = Math.hypot(n.x - P.x, n.z - P.z);
    if (d < 2 + n.s.radius + P.s.radius * P.scale && Math.abs(n.y - P.y) < 2.5 && d < bd) { bd = d; best = n; }
  }
  return best;
}
function canEat() {
  if (!P.alive || P.flying) return false;
  if (P.s.diet === 'meat') return !!nearCarcass();
  const g = heightAt(P.x, P.z);
  if (P.s.type === 'land') return g > 1.2 && g < 40;
  if (P.s.type === 'sky' || P.sp === 'human') return P.y - g < 1.5 && world.bushes.some((b) => Math.hypot(b.x - P.x, b.z - P.z) < 2.6);
  return P.inWater && world.plants.some((p) => Math.hypot(p.x - P.x, p.z - P.z) < 2.5);
}
function canDrink() {
  if (!P.alive || P.flying || P.s.type === 'water') return false;
  return P.y - heightAt(P.x, P.z) < 1.5 && nearWater(P.x, P.z, 2.2 + P.s.radius * P.scale);
}

function doAct() {
  if (P.eatT > 0 || !P.alive) return;
  const e = canEat(), d = canDrink();
  if (!e && !d) return;
  const drink = d && (!e || P.thirst < P.hunger);
  P.eatT = 1.4;
  if (drink) { P.thirst = Math.min(100, P.thirst + 22); sfx('drink'); tutEvent('drink'); questEvent('drink'); }
  else {
    if (P.s.diet === 'meat') { const c = nearCarcass(); if (c) { c.meat -= 34; if (!npcOwner) sendEvent({ t: 'npcEat', nid: c.nid, amt: 34 }); } }
    P.hunger = Math.min(100, P.hunger + (P.s.diet === 'meat' ? 30 : 18));
    sfx('eat');
    tutEvent('eat');
    questEvent('eat');
  }
}

function doSpecial() {
  if (!P.alive) return;
  const s = P.s;
  if (s.type === 'sky') {
    if (P.flying) { P.flying = false; }
    else if (P.stamina > 10) { P.flying = true; P.y += 1.5; sfx('flap'); tutEvent('special'); }
    else toast(t('tooTired'));
  } else if (s.type === 'water') {
    if (P.stamina >= 20 && P.dashT <= 0) { P.dashT = 0.7; P.stamina -= 20; sfx('dash'); tutEvent('special'); }
  }
  setupButtons();
}

function attack() {
  if (!P.alive || P.atkCd > 0 || P.eatT > 0) return;
  const s = P.s;
  P.atkCd = 0.55;
  P.lungeT = 0.3;
  sfx('swing');
  const atk = s.atk * levelMult();
  if (s.type === 'sky' && P.flying) {
    let best = null, bd = 1e9;
    for (const n of npcs) {
      if (n.dead) continue;
      const hd = Math.hypot(n.x - P.x, n.z - P.z);
      if (hd < 30 && n.y < P.y + 2 && hd < bd) { bd = hd; best = n; }
    }
    if (best) { P.dive = { n: best, t: 0, dmg: atk * 2.5 }; P.atkCd = 1.2; return; }
  }
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  let best = null, bs = 1e9;
  for (const n of npcs) {
    if (n.dead) continue;
    const dx = n.x - P.x, dz = n.z - P.z, dy = n.y - P.y;
    const d = Math.hypot(dx, dz);
    const reach = 1.3 + s.radius * P.scale + n.s.radius;
    if (d > reach || Math.abs(dy) > 2 + n.s.radius + s.eye * P.scale) continue;
    const facing = d < 0.8 ? 1 : (dx * fx + dz * fz) / d;
    if (facing < 0.2) continue;
    const score = d - facing;
    if (score < bs) { bs = score; best = n; }
  }
  const sprinting = s.type === 'land' && input.sprint && P.speedNow > s.speed * 1.2;
  const mult = (sprinting ? 1.8 : P.dashT > 0 ? 1.6 : 1) * rand(0.9, 1.1);
  const pt = peerTarget(1.3 + s.radius * P.scale);
  if (pt && (!best || pt.score < bs)) { hitPeer(pt.p, atk * mult); return; }
  if (best) hitNpc(best, atk * mult);
}

function updatePlayer(dt) {
  const s = P.s, m = P.m;
  const previousYaw = P.yaw;
  const a = animalSave(P.sp);
  P.sprinting = false;
  P.scale += (scaleOf(a.level) - P.scale) * Math.min(1, dt * 1.5);

  if (!P.alive) {
    if (m.kind === 'gltf') animate(m, { dt, dead: true, t: time });
    else m.root.rotation.z = Math.min(Math.PI / 2, m.root.rotation.z + dt * 3);
    m.root.position.set(P.x, P.y, P.z);
    return;
  }

  P.atkCd -= dt; P.invuln -= dt; P.lungeT -= dt; P.warnT -= dt;
  if (P.eatT > 0) P.eatT -= dt;

  let ix = input.jx, iy = input.jy;
  const k = input.keys;
  if (k.KeyW || k.ArrowUp) iy -= 1;
  if (k.KeyS || k.ArrowDown) iy += 1;
  if (k.KeyA || k.ArrowLeft) ix -= 1;
  if (k.KeyD || k.ArrowRight) ix += 1;
  let mag = Math.min(1, Math.hypot(ix, iy));
  if (P.eatT > 0) mag = 0;
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  let dx = fx * -iy - fz * ix, dz = fz * -iy + fx * ix;
  const dl = Math.hypot(dx, dz);
  if (dl > 0) { dx /= dl; dz /= dl; }

  const g0 = heightAt(P.x, P.z);
  const wasInWater = P.inWater;
  P.inWater = g0 < -0.4;
  const grow = (P.scale - 0.55) / 0.45;
  let speed = s.speed * (0.8 + 0.2 * grow);
  let usingStamina = false;

  if (s.type === 'land' && input.sprint && mag > 0.2 && P.stamina > 0 && !P.inWater) {
    P.sprinting = true;
    speed = s.sprint * (0.8 + 0.2 * grow);
    P.stamina -= 22 * dt;
    usingStamina = true;
    tutEvent('special');
  }
  if (s.type === 'sky' && P.flying) {
    speed = s.flySpeed;
    P.stamina -= (guidedFirstAdventure() ? 1.2 : 3.2) * dt;
    usingStamina = true;
    if (P.stamina <= 0) { P.stamina = 0; P.flying = false; toast(t('tooTired')); setupButtons(); }
  }
  if (s.type === 'water') {
    if (P.dashT > 0) { speed = s.dash; P.dashT -= dt; usingStamina = true; }
    if (!P.inWater) speed *= s.landTime > 30 ? 0.7 : 0.3;
  }
  if (s.type !== 'water' && P.inWater && !P.flying) speed *= 0.45;
  if (!usingStamina) P.stamina = Math.min(100, P.stamina + 10 * dt);
  P.stamina = Math.max(0, P.stamina);

  if (P.dive) {
    const n = P.dive.n;
    P.dive.t += dt;
    const tx = n.x - P.x, ty = n.y + 0.3 - P.y, tz = n.z - P.z;
    const d = Math.hypot(tx, ty, tz);
    if (n.dead || P.dive.t > 2.5) P.dive = null;
    else if (d < 1.4 + n.s.radius) {
      hitNpc(n, P.dive.dmg);
      P.dive = null;
      P.y += 3;
    } else {
      const v = 28 * dt / d;
      P.x += tx * v; P.y += ty * v; P.z += tz * v;
      P.yaw = Math.atan2(tx, tz);
    }
    P.speedNow = 28;
  } else if (mag > 0.05) {
    const step = speed * mag * dt;
    const nx = P.x + dx * step, nz = P.z + dz * step;
    const nh = heightAt(nx, nz);
    let ok = Math.hypot(nx, nz) < WORLD_R;
    if (s.type !== 'water' && !P.flying && nh < -0.7 && g0 >= -0.7) ok = false;
    if (!(s.type === 'sky' && P.flying) && !s.climber && nh - g0 > step * 1.6 + 0.05 && nh > 1) ok = false;
    if (ok) {
      P.x = nx; P.z = nz;
      if (!(P.flying && P.y - nh > 6) && !(s.type === 'water' && P.inWater)) pushOutOfTrees(P, s.radius * P.scale);
      if (!P.flying) pushOutOfAnimals(P, s.radius * P.scale * 0.8);
    }
    P.yaw = lerpAngle(P.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt));
    P.speedNow = ok ? speed * mag : 0;
  } else P.speedNow = 0;

  // vertical
  const g = heightAt(P.x, P.z);
  P.inWater = g < -0.4;
  let v = 0;
  if (input.up || k.Space) v += 1;
  if (input.down || (k.ShiftLeft && s.type !== 'land')) v -= 1;
  if (s.type === 'sky' && P.flying) {
    if (!P.dive) P.y += v * 9 * dt;
    const floor = Math.max(g, 0.2) + 0.4;
    if (P.y <= floor + 0.05 && v < 0) { P.flying = false; setupButtons(); }
    P.y = clamp(P.y, floor, Math.max(g, 0) + 80);
    P.flapT -= dt;
    if (P.flapT <= 0) { sfx('flap', 0.5); P.flapT = v > 0 ? 0.3 : 0.7; }
  } else if (s.type === 'water' && P.inWater) {
    P.y += v * 5 * dt;
    P.y = clamp(P.y, g + 0.3 * P.scale + 0.15, -0.35);
    P.vy = 0;
  } else {
    const floor = s.type !== 'water' && g < -0.4 ? -0.35 * P.scale : g;
    P.vy -= 30 * dt;
    P.y += P.vy * dt;
    if (P.y <= floor) {
      // falling from high up hurts (not into water)
      if (P.vy < -15 && g > -0.4) damagePlayer((-P.vy - 15) * 3);
      P.y = floor; P.vy = 0;
    }
    // land animals get tired swimming in deep water, then start drowning
    if (s.type !== 'water' && g < -0.7) {
      P.stamina = Math.max(0, P.stamina - 19 * dt); // cancels the normal recovery
      usingStamina = true;
      if (P.stamina <= 0) {
        P.hp -= P.maxHp * 0.06 * dt;
        if (P.warnT <= 0) { toast(t('drowning')); P.warnT = 4; }
        if (P.hp <= 0) die();
      }
    }
    // footsteps
    P.stepD += P.speedNow * dt;
    if (P.stepD > 0.9 + P.scale * s.radius) { P.stepD = 0; if (!P.inWater && m.kind !== 'snake') sfx('step', Math.min(1, 0.4 + s.radius)); }
  }
  if (P.inWater !== wasInWater && s.type !== 'water') sfx('splash', 0.6);

  // survival
  const relaxed = relaxedExploration();
  const survivalDt = dt * hungerAndThirstRate(relaxed, guidedFirstAdventure());
  P.hunger -= survivalDt * 0.5;
  if (s.type === 'water') {
    if (P.inWater) P.thirst = Math.min(100, P.thirst + 25 * dt);
    else {
      P.thirst -= (100 / (s.landTime || 9)) * dt * (relaxed ? 0.5 : 1);
      if (P.warnT <= 0 && P.thirst < 60) { toast(t('outOfWater')); P.warnT = 6; }
    }
  } else P.thirst -= survivalDt * 0.6;
  P.hunger = Math.max(0, P.hunger);
  P.thirst = Math.max(0, P.thirst);
  if (P.hunger <= 0 || P.thirst <= 0) {
    P.hp -= (s.type === 'water' && !P.inWater ? 10 : 2) * dt;
    if (P.warnT <= 0) { toast(P.hunger <= 0 ? t('hungry') : t('thirsty')); P.warnT = 8; }
    if (P.hp <= 0) die();
  } else if (P.hunger > 50 && P.thirst > 50) {
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.004 * dt);
  }
  const H = homeOf();
  if (Math.hypot(P.x - H.x, P.y - H.y, P.z - H.z) < H.r) {
    if (!a.homes[B.id]) {
      a.homes[B.id] = true;
      save.coins += 50;
      toast(t('homeFound'), 'home');
      tutEvent('home');
      questEvent('home');
      persist();
    }
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.08 * dt);
  }

  m.root.scale.setScalar(P.scale);
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.y = P.yaw;
  if (P.sp === 'parrot' && P.flying && !P.dive && !reducedMotion.matches) {
    const change = P.yaw - previousYaw;
    const turn = Math.atan2(Math.sin(change), Math.cos(change)) / Math.max(dt, 0.001);
    const bank = clamp(-turn * 0.085, -0.52, 0.52);
    m.root.rotation.z += (bank - m.root.rotation.z) * (1 - Math.exp(-8 * dt));
  } else m.root.rotation.z = 0;
  m.root.rotation.x = P.dive ? 0.7 : P.flying ? -v * 0.25 : 0;
  animate(m, {
    dt, v: P.speedNow, flying: P.flying || !!P.dive, diving: !!P.dive, swimming: s.type !== 'water' || P.inWater,
    eating: P.eatT > 0, lunge: P.lungeT > 0 ? 1 : 0, t: time,
  });
  updateCustom(P.rideSp ? P.person : m);
}

// ================= camera =================
const camTarget = new THREE.Vector3();
let titleAngle = 0;
function updateCamera(dt) {
  if (!P.sp) {
    titleAngle += dt * 0.05;
    const cx = Math.sin(titleAngle) * 70, cz = Math.cos(titleAngle) * 70;
    camera.position.set(cx, Math.max(heightAt(cx, cz), 0) + 22, cz);
    camera.lookAt(0, 4, 0);
  } else {
    const s = P.s;
    camTarget.set(P.x, P.y + (s.eye + 0.4) * P.scale, P.z);
    const framing = B.id !== 'grassland' ? 1 : P.sp === 'goldfish' ? 0.75 : P.sp === 'parrot' ? 0.82 : 1;
    const dist = (2.8 + (2.6 + s.radius * 3.5) * P.scale + (P.flying ? 3 : 0)) * camZoom * framing;
    const cp = Math.cos(camPitch);
    const cx = P.x - Math.sin(camYaw) * cp * dist;
    const cz = P.z - Math.cos(camYaw) * cp * dist;
    let cy = camTarget.y + Math.sin(camPitch) * dist;
    const cameraGround = heightAt(cx, cz);
    if (P.sp === 'goldfish' && framing < 1 && P.y < -1 && cameraGround < -1) cy = Math.min(cy, -0.18);
    cy = Math.max(cy, cameraGround + 0.5);
    _v.set(cx, cy, cz);
    camera.position.lerp(_v, 1 - Math.exp(-10 * dt));
    if (shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
    camera.lookAt(camTarget);
  }
  const under = camera.position.y < 0.05 && heightAt(camera.position.x, camera.position.z) < 0;
  scene.fog.color.copy(under ? WATER_FOG : SKY_FOG);
  const lakeDepth = under && underwaterLight ? THREE.MathUtils.smoothstep(-camera.position.y, 0.35, 6.5) : 0;
  if (under && underwaterLight) scene.fog.color.lerp(DEEP_LAKE_FOG, lakeDepth);
  scene.background.copy(scene.fog.color);
  scene.fog.near = under ? 1 - lakeDepth * 0.38 : B.sky.fogNear;
  scene.fog.far = under ? 38 - lakeDepth * 11 : B.sky.fogFar;
  underwaterLight?.update(under, time);
  sky.visible = !under;
  if (storybookSky) sky.material.uniforms.wind.value = (time * 0.00032) % 1;

  const f = P.sp ? P : { x: 0, y: 4, z: 0 };
  sun.position.set(f.x + sunDir.x * 100, f.y + sunDir.y * 100, f.z + sunDir.z * 100);
  sun.target.position.set(f.x, f.y, f.z);
  sky.position.copy(camera.position);
  updateAmbience({ biome: B.id, underwater: under, height: P.sp ? P.y - Math.max(0, heightAt(P.x, P.z)) : 10, dt, flying: P.flying });
}

// ================= exploration & minimap =================
const ZONE_COINS = 20;
let exploreT = 0;
function updateExploration(dt) {
  exploreT -= dt;
  if (exploreT > 0) return;
  exploreT = 0.4;
  let ex = exploredStr();
  const cx = Math.floor((P.x + 250) / CELL), cz = Math.floor((P.z + 250) / CELL);
  let changed = false;
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const x = cx + ox, z = cz + oz;
    if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
    const i = z * GRID + x;
    if (ex[i] === '0') {
      ex = ex.slice(0, i) + '1' + ex.slice(i + 1);
      if (ox === 0 && oz === 0) save.coins += 1;
      changed = true;
    }
  }
  save.explored[B.id] = ex;
  for (const zn of ZONES) {
    const key = `${B.id}:${zn.id}`;
    if (!save.zones.includes(key) && Math.hypot(P.x - zn.x, P.z - zn.z) < zn.r) {
      save.zones.push(key);
      save.coins += ZONE_COINS;
      toast(t('newPlace', { name: nameOf(zn), c: ZONE_COINS }), 'discover');
      questEvent('discover');
      changed = true;
    }
  }
  if (changed) persist();
}

const baseMap = document.createElement('canvas');
baseMap.width = baseMap.height = 250;
{
  const ctx = baseMap.getContext('2d');
  const img = ctx.createImageData(250, 250);
  const c = new THREE.Color();
  for (let y = 0; y < 250; y++) for (let x = 0; x < 250; x++) {
    const wx = x * 2 - 250, wz = y * 2 - 250;
    const h = heightAt(wx, wz);
    if (h < 0) c.setRGB(0.2, 0.5, 0.65);
    else groundColorAt(wx, wz, c);
    const shade = 0.85 + clamp((heightAt(wx - 2, wz - 2) - h) * 0.15, -0.2, 0.2);
    const i = (y * 250 + x) * 4;
    img.data[i] = clamp(c.r * shade * 255, 0, 255);
    img.data[i + 1] = clamp(c.g * shade * 255, 0, 255);
    img.data[i + 2] = clamp(c.b * shade * 255, 0, 255);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function drawMap(ctx, size, cx, cz, span, labels) {
  const k = size / span;
  const ox = cx - span / 2, oz = cz - span / 2;
  ctx.fillStyle = '#1a2a1d';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(baseMap, (ox + 250) / 2, (oz + 250) / 2, span / 2, span / 2, 0, 0, size, size);
  const ex = exploredStr();
  ctx.fillStyle = 'rgba(20,28,22,0.88)';
  for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
    if (ex[z * GRID + x] === '1') continue;
    ctx.fillRect((x * CELL - 250 - ox) * k - 0.5, (z * CELL - 250 - oz) * k - 0.5, CELL * k + 1, CELL * k + 1);
  }
  const H = homeOf();
  const a = animalSave(P.sp);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (a.homes[B.id] || !save.tutorialDone || true) {
    ctx.font = `${Math.round(size / 11)}px sans-serif`;
    ctx.fillText('🏠', (H.x - ox) * k, (H.z - oz) * k);
  }
  if (labels) {
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 3;
    for (const zn of ZONES) {
      if (!save.zones.includes(`${B.id}:${zn.id}`)) continue;
      const x = (zn.x - ox) * k, y = (zn.z - oz) * k;
      ctx.strokeText(nameOf(zn), x, y + 18);
      ctx.fillText(nameOf(zn), x, y + 18);
    }
  }
  ctx.font = `${Math.round(size / 13)}px sans-serif`;
  for (const it of treasures.items) if (!it.got && (eyeT > 0 || Math.hypot(it.x - P.x, it.z - P.z) < 45)) ctx.fillText('✨', clamp((it.x - ox) * k, 8, size - 8), clamp((it.z - oz) * k, 8, size - 8));
  for (const f of waterSpot ? [...foodSpots, waterSpot] : foodSpots) {
    const fx2 = (f.x - ox) * k, fz2 = (f.z - oz) * k;
    if (fx2 > 0 && fz2 > 0 && fx2 < size && fz2 < size) ctx.fillText(FOOD_ICON[f.kind][0], fx2, fz2);
  }
  if (adventureActive() && !searchingGrass()) {
    const { course, flight, swim, search, dew } = adventure;
    const target = course.target;
    ctx.fillStyle = '#ffe082';
    const icon = dew ? '💧' : search ? '🌿' : swim ? '🦪' : flight ? '⭕' : course.stage === 'star' ? '⭐' : '🏁';
    ctx.fillText(icon, clamp((target.x - ox) * k, 10, size - 10), clamp((target.z - oz) * k, 10, size - 10));
  }
  if (farmFlagActive()) {
    FARM_FLAGS.forEach(({ x, z, color }, index) => {
      if (farmFlagState().finders[index]) return;
      const px = clamp((x - ox) * k, 9, size - 9);
      const pz = clamp((z - oz) * k, 9, size - 9);
      ctx.fillStyle = `#${color.toString(16)}`;
      ctx.strokeStyle = '#fff7dd';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px - 2, pz + 5); ctx.lineTo(px - 2, pz - 5);
      ctx.lineTo(px + 6, pz - 2); ctx.lineTo(px - 2, pz + 1);
      ctx.fill(); ctx.stroke();
    });
  }
  for (const p of peers.values()) {
    if (p.away || !p.m) continue;
    const px = (p.x - ox) * k, pz = (p.z - oz) * k;
    if (px < 0 || pz < 0 || px > size || pz > size) continue;
    ctx.fillStyle = '#3d8bff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, pz, size / 34, 0, 7); ctx.fill(); ctx.stroke();
    if (labels) { ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.fillText(p.name, px, pz - 16); }
  }
  ctx.save();
  ctx.translate((P.x - ox) * k, (P.z - oz) * k);
  ctx.rotate(Math.PI - P.yaw);
  ctx.fillStyle = '#ffeb3b';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  const r = size / 28;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.4); ctx.lineTo(r, r); ctx.lineTo(0, r * 0.4); ctx.lineTo(-r, r); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

let mapT = 0;
function updateMinimap(dt) {
  mapT -= dt;
  if (mapT > 0) return;
  mapT = 0.15;
  const c = $('minimap'), ctx = c.getContext('2d');
  drawMap(ctx, c.width, P.x, P.z, 160, false);
  const k = c.width / 160;
  for (const n of npcs) {
    if (n.dead) continue;
    const x = (n.x - P.x + 80) * k, y = (n.z - P.z + 80) * k;
    if (x < 0 || y < 0 || x > c.width || y > c.width) continue;
    ctx.fillStyle = n.s.diet === 'meat' ? (n.provoked > 0 ? '#ff3b30' : '#ff9f43') : '#f5f5f5';
    ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
  }
}

// ================= HUD =================
let hudT = 0;
function setBar(id, v) {
  const el = $(id);
  el.style.width = `${clamp(v, 0, 100)}%`;
  el.parentElement.classList.toggle('low', v < 25);
}
function updateHud(force) {
  hudT -= 1 / 60;
  if (hudT > 0 && !force) return;
  hudT = 0.1;
  if (!adventureActive() && recommendedQuest(activeQuests, questHints()) !== lastRecommendedQuest) renderQuests();
  const a = animalSave(P.sp);
  $('lvText').textContent = `${P.s.emoji} ${t('lv')} ${a.level} · ${t(stageOf(a.level))}`;
  setBar('xpBar', (a.xp / xpNeed(a.level)) * 100);
  setBar('hpBar', (P.hp / P.maxHp) * 100);
  setBar('foodBar', P.hunger);
  setBar('waterBar', P.thirst);
  setBar('stamBar', P.stamina);
  const lives = $('lives');
  const relaxed = relaxedExploration();
  lives.classList.toggle('relaxed', relaxed);
  lives.textContent = relaxed ? t('relaxedHud') : '❤️'.repeat(a.lives) + '🖤'.repeat(Math.max(0, MAX_LIVES - a.lives));
  $('coinNum').textContent = save.coins;
  if (P.sp === 'human') {
    const can = !!P.rideSp || !!nearMount();
    $('btnRider').classList.toggle('hidden', !can);
    $('btnRider').textContent = P.rideSp ? '⬇️' : '🐎';
  }
  updateNetBadge();

  const act = $('btnAct');
  const e = canEat(), d = canDrink();
  act.classList.toggle('hidden', !(e || d));
  act.textContent = d && (!e || P.thirst < P.hunger) ? t('drink') : t('eat');

  const ud = (P.s.type === 'sky' && P.flying) || (P.s.type === 'water' && P.inWater);
  $('btnUp').classList.toggle('hidden', !ud);
  $('btnDown').classList.toggle('hidden', !ud);
  $('btnAttack').textContent = P.s.type === 'sky' && P.flying ? t('dive') : P.s.type === 'land' && input.sprint ? t('charge') : P.dashT > 0 ? t('tailSlap') : t(P.s.attack);

  const H = homeOf();
  const showCompass = !adventureActive() && !a.homes[B.id] && (save.tutorialDone || tut.steps[tut.i] === 'home');
  $('compass').classList.toggle('hidden', !showCompass);
  homeBeacon.visible = showCompass;
  if (showCompass) {
    const rel = Math.atan2(H.x - P.x, H.z - P.z) - camYaw;
    $('compassArrow').style.transform = `rotate(${-rel}rad)`;
    $('compassText').textContent = `${Math.round(Math.hypot(H.x - P.x, H.z - P.z))} m`;
    homeBeacon.position.set(H.x, H.y + 20, H.z);
  }

  const tg = lastTarget;
  const showT = tg && !tg.dead && tg.hitT > 0;
  $('target').classList.toggle('hidden', !showT);
  if (showT) {
    $('targetName').textContent = nameOf(tg.s);
    setBar('targetBar', (tg.hp / tg.maxHp) * 100);
  }
}

function setupButtons() {
  const s = P.s;
  $('btnSpecial').textContent = s.type === 'sky' ? (P.flying ? t('landBtn') : t('fly')) : s.type === 'land' ? t('sprint') : t('dash');
  updateHud(true);
}


// ================= online play with friends =================
let room = null; // { code, host, pvp }
try { room = JSON.parse(sessionStorage.getItem('as_room')); } catch { room = null; }
function saveRoom() {
  if (room) sessionStorage.setItem('as_room', JSON.stringify(room));
  else sessionStorage.removeItem('as_room');
  if (adventure?.solo || adventure === adventures.parrot) {
    if (adventure.solo) syncAdventureTutorial();
    renderAdventure();
  }
  renderFarmFlagHunt();
}
const peers = net.peers;
const EMOTES = ['e0', 'e1', 'e2', 'e3', 'e4', 'e5'];
// Public relays cannot provide child-safe moderation. Keep communication to the
// six preset quick-chat phrases until a private, authenticated service exists.
const SAFE_MULTIPLAYER = true;
const MAX_ROOM_PLAYERS = 8;

function textSprite(text, bg = 'rgba(15,25,18,.6)', color = '#fff', w = 2.4) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.font = 'bold 56px -apple-system, "PingFang SC", sans-serif';
  const tw = Math.min(500, x.measureText(text).width + 50);
  x.fillStyle = bg;
  x.beginPath(); x.roundRect((512 - tw) / 2, 14, tw, 100, 40); x.fill();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, transparent: true }));
  sp.scale.set(w, w / 4, 1);
  sp.renderOrder = 5;
  return sp;
}

function peerHeight(p) {
  const s = SPECIES[p.sp];
  return ((s?.eye ?? 1) + 0.9) * (p.s || 1);
}

function removePeer(p, announce) {
  if (p.m) scene.remove(p.m.root);
  if (p.tag) scene.remove(p.tag);
  if (p.bubble) scene.remove(p.bubble);
  peers.delete(p.id);
  if (announce) toast(t('left', { name: p.name }));
}

function onPeerState(m) {
  if (!m || typeof m.id !== 'string' || typeof m.sp !== 'string' || typeof m.w !== 'string') return;
  if (m.id.length > 32 || !SPECIES[m.sp] || !BIOMES[m.w]) return;
  if (!peers.has(m.id) && peers.size >= MAX_ROOM_PLAYERS - 1) return;
  m.n = cleanNickname(m.n) || t('friend');
  for (const k of ['x', 'y', 'z', 'r']) {
    m[k] = Number(m[k]);
    if (!Number.isFinite(m[k]) || Math.abs(m[k]) > 5000) return;
  }
  if (m.w !== B.id) { // friend is in another world
    const old = peers.get(m.id);
    if (old?.m) { scene.remove(old.m.root); scene.remove(old.tag); old.m = null; }
    peers.set(m.id, { ...(old || { id: m.id }), name: m.n, sp: m.sp, w: m.w, last: time, away: true });
    if (!old) toast(t('joinedOther', { name: m.n, world: nameOf(BIOMES[m.w] || B) }));
    return;
  }
  let p = peers.get(m.id);
  const look = `${m.sp}|${m.rd || ''}|${JSON.stringify(m.cu || {})}`;
  if (!p || p.away || p.sp !== m.sp || !p.m || p.look !== look) {
    const announce = !p;
    if (p) removePeer(p, false);
    p = { id: m.id, sp: m.sp, x: m.x, y: m.y, z: m.z, yaw: m.r, look };
    if (m.rd && SPECIES[m.rd]) {
      // a friend riding a horse: the horse with the person on its back
      p.m = buildModel(m.rd);
      p.person = buildModel('human', { shirt: m.cu?.color });
      applyCustom(p.person, { acc: m.cu?.acc }, 0.3);
      seatOn(p.person, p.m);
      scene.add(p.m.root);
    } else if (SPECIES[m.sp]) {
      p.m = buildModel(m.sp, { shirt: m.cu?.color });
      applyCustom(p.m, m.sp === 'human' ? { acc: m.cu?.acc } : m.cu, accSize(SPECIES[m.sp]));
      scene.add(p.m.root);
    }
    p.tag = textSprite(m.n, 'rgba(30,90,200,.75)');
    scene.add(p.tag);
    peers.set(m.id, p);
    if (announce) toast(t('joined', { name: m.n }), 'discover');
  }
  Object.assign(p, {
    name: m.n, w: m.w, tx: m.x, ty: m.y, tz: m.z, tyaw: m.r, v: m.v, f: m.f, d: m.d, e: m.e, l: m.l,
    s: m.s, hp: m.hp, mx: m.mx, a: m.a, sw: m.sw, last: time, away: false,
    flagId: isFarmFlagPlayer(m.flagId) && m.flagReady === true ? m.flagId : null,
    flagSeen: performance.now(),
  });
}

function showBubble(holder, key, raw) {
  if (holder.bubble) scene.remove(holder.bubble);
  const txt = raw ?? t(key);
  holder.bubble = textSprite(txt.length > 22 ? `${txt.slice(0, 21)}…` : txt, 'rgba(255,255,255,.92)', '#222', 2.8);
  holder.bubbleT = 4;
  scene.add(holder.bubble);
}

function onPeerEvent(m) {
  const p = peers.get(m.id);
  const name = p?.name || '?';
  if (m.t === 'leave') { if (p) removePeer(p, true); onVoiceEvent({ t: 'voice', on: false, id: m.id }); return; }
  if (!SAFE_MULTIPLAYER && (m.t === 'voice' || m.t === 'rtc')) { onVoiceEvent(m); return; }
  if (!SAFE_MULTIPLAYER && m.t === 'chat' && typeof m.text === 'string') {
    const text = cleanChat(m.text);
    if (!text) return;
    addChatLine(name, text, false);
    if (p && !p.away) { showBubble(p, null, text); p.bubbleT = 5; }
    sfx('click');
    return;
  }
  if (m.t === 'emote' && p && EMOTES.includes(m.k)) { showBubble(p, m.k); sfx('click'); return; }
  if (m.t === 'hit' && m.to === net.id && net.room?.pvp && P.alive && mode === 'play') {
    P.lastHitBy = m.id; P.lastHitAt = time;
    damagePlayer(Math.min(60, Number(m.dmg) || 0));
    if ((P.hitMsgT || 0) < time) { toast(t('hitBy', { name })); P.hitMsgT = time + 4; }
    return;
  }
  if (m.t === 'npcHit' && npcOwner) {
    const n = npcs.find((q) => q.nid === m.nid);
    if (n) applyNpcHit(n, Math.min(200, Number(m.dmg) || 0), m.id);
    return;
  }
  if (m.t === 'npcBite' && m.to === net.id && P.alive && P.sp) { damagePlayer(Math.min(80, Number(m.dmg) || 0)); return; }
  if (m.t === 'npcKill' && m.to === net.id && P.sp) { rewardKill(m.sp); return; }
  if (m.t === 'npcTake' && npcOwner) { const n = npcs.find((q) => q.nid === m.nid); if (n) removeNpc(n); return; }
  if (m.t === 'npcEat' && npcOwner) { const n = npcs.find((q) => q.nid === m.nid); if (n) n.meat -= Number(m.amt) || 0; return; }
  if (m.t === 'ko' && m.to === net.id) {
    save.coins += 15;
    toast(t('youWon', { name }), 'coin');
    persist();
  }
}

function onRoom(r) {
  renderFriends();
  renderFarmFlagHunt();
  if (P.sp && r.world && r.world !== B.id && !room?.host) toast(t('roomMoved', { world: nameOf(BIOMES[r.world] || B) }));
}

net.handlers.state = onPeerState;
net.handlers.event = onPeerEvent;
net.handlers.room = onRoom;
net.handlers.npc = (m) => onNpcSnap(m);
net.handlers.status = (status) => {
  if (status === 'on' && room?.host && P.sp) publishFarmRoom(B.id);
  renderFriends(); updateNetBadge(); renderFarmFlagHunt();
};

let sendT = 0;
function netTick(dt) {
  if (!room || net.status !== 'on') return;
  sendT -= dt;
  if (sendT > 0) return;
  const playing = P.sp && (mode === 'play' || mode === 'dead');
  sendT = playing ? 0.1 : 1;
  if (!P.sp) return;
  tickFarmFlagHunt();
  sendState({
    n: save.nick || 'Player', sp: P.sp, w: B.id, rd: P.rideSp || undefined, cu: save.custom?.[P.sp],
    x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), r: +P.yaw.toFixed(2),
    v: +P.speedNow.toFixed(1), f: P.flying ? 1 : 0, d: P.dive ? 1 : 0, e: P.eatT > 0 ? 1 : 0, l: P.lungeT > 0 ? 1 : 0,
    s: +P.scale.toFixed(2), hp: Math.round(P.hp), mx: P.maxHp, a: P.alive ? 1 : 0, sw: P.s.type !== 'water' || P.inWater ? 1 : 0,
    ...(isFlagPlayerReady() ? { flagId: flagPlayerId(), flagReady: true } : {}),
  });
}

function updatePeers(dt) {
  for (const p of [...peers.values()]) {
    if (time - p.last > 8) { removePeer(p, true); continue; }
    if (p.away || !p.m) continue;
    const k = 1 - Math.exp(-10 * dt);
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k;
    p.yaw = lerpAngle(p.yaw, p.tyaw, k);
    const r = p.m.root;
    r.position.set(p.x, p.y, p.z);
    r.rotation.y = p.yaw;
    r.scale.setScalar(p.s || 1);
    r.rotation.z = p.a || p.m.kind === 'gltf' ? 0 : Math.PI / 2;
    r.rotation.x = p.d ? 0.7 : 0;
    if (p.person) updateHuman(p.person, dt);
    updateCustom(p.person || p.m);
    animate(p.m, { dt, dead: !p.a, v: p.v || 0, flying: !!(p.f || p.d), diving: !!p.d, swimming: !!p.sw, eating: !!p.e, lunge: p.l ? 1 : 0, t: time });
    const h = peerHeight(p);
    p.tag.position.set(p.x, p.y + h + 0.35, p.z);
    if (p.bubble) {
      p.bubble.position.set(p.x, p.y + h + 1.1, p.z);
      p.bubbleT -= dt;
      if (p.bubbleT <= 0) { scene.remove(p.bubble); p.bubble = null; }
    }
    if (p.flashT > 0) { p.flashT -= dt; if (p.flashT <= 0) flash(p.m, false); }
  }
  if (P.bubble) {
    P.bubble.position.set(P.x, P.y + ((P.s?.eye ?? 1) + 0.9) * P.scale + 1.1, P.z);
    P.bubbleT -= dt;
    if (P.bubbleT <= 0) { scene.remove(P.bubble); P.bubble = null; }
  }
}

// pvp: find a friend in front of us to attack
function peerTarget(reachBase) {
  if (!net.room?.pvp) return null;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  let best = null, bs = 1e9;
  for (const p of peers.values()) {
    if (p.away || !p.m || !p.a) continue;
    const dx = p.x - P.x, dz = p.z - P.z, d = Math.hypot(dx, dz);
    const r = SPECIES[p.sp]?.radius ?? 0.5;
    if (d > reachBase + r * (p.s || 1) || Math.abs(p.y - P.y) > 2.5) continue;
    const facing = d < 0.8 ? 1 : (dx * fx + dz * fz) / d;
    if (facing < 0.2) continue;
    const score = d - facing;
    if (score < bs) { bs = score; best = p; }
  }
  return best ? { p: best, score: bs } : null;
}
function hitPeer(p, dmg) {
  dmg = Math.round(dmg);
  sendEvent({ t: 'hit', to: p.id, dmg });
  sfx('hit');
  flash(p.m, true);
  p.flashT = 0.15;
  floatText(`-${dmg}`, new THREE.Vector3(p.x, p.y + peerHeight(p), p.z), '#7fd3ff');
}

// ---------- friends screen
function inviteLink() {
  return `${location.origin}${location.pathname}?room=${encodeURIComponent(room.code)}`;
}
function renderFriends() {
  if (!$('friends')) return;
  $('nickInput').value = save.nick || '';
  const inRoom = !!room;
  $('roomNone').classList.toggle('hidden', inRoom);
  $('roomIn').classList.toggle('hidden', !inRoom);
  const st = net.status;
  $('netStatus').textContent = !inRoom ? '' : st === 'on' ? t('netOn') : st === 'failed' ? t('netFailed') : t('netConnecting');
  if (!inRoom) return;
  $('roomCodeBig').textContent = room.code;
  $('pvpToggle').checked = !!net.room?.pvp;
  $('pvpToggle').disabled = !room.host;
  $('pvpNote').textContent = room.host ? '' : t('pvpHostOnly');
  const w = net.room?.world ? BIOMES[net.room.world] : null;
  $('roomWorld').textContent = w ? `${t('roomWorld')}: ${w.emoji} ${nameOf(w)}` : t('roomNoWorld');
  const list = [`⭐ ${save.nick || 'Player'} (${t('you')})`];
  for (const p of peers.values()) list.push(`${p.away ? '🗺️' : '🐾'} ${p.name}${SPECIES[p.sp] ? ` · ${SPECIES[p.sp].emoji}` : ''}${p.away && BIOMES[p.w] ? ` · ${nameOf(BIOMES[p.w])}` : ''}`);
  $('roomPlayers').innerHTML = list.map((s) => `<div>${s.replace(/</g, '&lt;')}</div>`).join('');
  $('roomPlayBtn').textContent = P.sp ? (room.host || !net.room?.world || net.room.world === B.id ? t('backToGame') : t('follow')) : t('chooseAnimalGo');
}
function openFriends() {
  mode = 'friends';
  showScreen('friends');
  renderFriends();
}
function needNick() {
  const n = cleanNickname($('nickInput').value);
  if (!n) { toast(t('needNick')); $('nickInput').focus(); return null; }
  save.nick = n;
  persist();
  return n;
}
function createRoom() {
  if (!needNick()) return;
  room = { code: makeRoomCode(), host: true, pvp: false };
  saveRoom();
  joinRoom(room.code, (ok) => { if (ok && !P.sp) publishFarmRoom(null); renderFriends(); });
  renderFriends();
}
function joinByCode() {
  if (!needNick()) return;
  const code = cleanCode($('codeInput').value);
  if (!isRoomCode(code)) { toast(t('codeBad')); return; }
  room = { code, host: false };
  saveRoom();
  joinRoom(code, () => renderFriends());
  renderFriends();
}
function leaveFriends() {
  stopVoice();
  for (const p of [...peers.values()]) removePeer(p, false);
  room = null;
  leaveRoom();
  saveRoom();
  renderFriends();
  updateNetBadge();
}
async function invite() {
  const text = `${t('inviteText', { code: room.code })}\n${inviteLink()}`;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { prompt('', text); }
}
function roomPlay() {
  if (P.sp) {
    const w = net.room?.world;
    if (!room.host && w && w !== B.id) { travel(P.sp, w); return; }
    mode = 'play'; showScreen(null); return;
  }
  goTitle(); // pick an animal; joiners then go straight to the room's world
}
function updateNetBadge() {
  const b = $('netBadge');
  if (!b) return;
  b.classList.toggle('hidden', !room);
  $('emoteBtn').classList.toggle('hidden', !room);
  $('chatBtn').classList.toggle('hidden', !room || SAFE_MULTIPLAYER);
  updateVoiceUi();
  if (!room) return;
  const here = [...peers.values()].filter((p) => !p.away).length;
  b.textContent = `${net.status === 'on' ? '🟢' : net.status === 'failed' ? '🔴' : '🟡'} ${room.code} · 👫 ${here + 1}`;
}

function publishFarmRoom(worldId) {
  setRoom({ world: worldId, pvp: !!room.pvp, flags: readFarmFlagHunt(room.flags) });
}

function farmFlagState() {
  return room ? readFarmFlagHunt(room.host ? room.flags : net.room?.flags) : null;
}

function farmFlagActive() {
  return !!(world.farm && P.alive && P.sp && P.s.type !== 'water' && farmFlagState()?.finders.includes(null));
}

function flagPlayerId() {
  if (!isFarmFlagPlayer(room.flagId)) {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    room.flagId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('as_room', JSON.stringify(room));
  }
  return room.flagId;
}

function isFlagPlayerReady() {
  return !!(room && world.farm && P.alive && P.sp && P.s.type !== 'water' && mode === 'play');
}

function readyFlagFriends() {
  const now = performance.now();
  return [...peers.values()].filter((p) => p.flagId && p.flagId !== room.flagId
    && !p.away && p.a === 1 && SPECIES[p.sp]?.type !== 'water' && now - p.flagSeen < 2500);
}

function renderFarmFlagHunt(friends = room ? readyFlagFriends() : []) {
  const state = farmFlagState();
  const done = state && !state.finders.includes(null);
  if (done && net.status === 'on' && !save.farmFlagsReward && state.finders.includes(room.flagId)) {
    save.farmFlagsReward = true;
    save.coins += FARM_FLAG_REWARD;
    persist();
    toast(t('flagReward', { n: FARM_FLAG_REWARD }), 'level');
  }

  const present = !!(room && world.farm && P.sp && P.alive);
  const active = present && farmFlagActive();
  $('coopPanel').classList.toggle('hidden', !present);
  const quests = $('quests');
  const wasActive = quests.classList.contains('coop-active');
  quests.classList.toggle('coop-active', active);
  if (wasActive !== active) {
    renderAdventure();
    syncAdventureTutorial();
  }
  if (!present) return;
  const found = state?.finders.filter(Boolean) ?? [];
  const count = state ? t('flagCount', { i: found.length, n: FARM_FLAGS.length }) : '';
  const start = $('coopStart');
  const canStart = isFlagPlayerReady() && friends.length > 0 && net.status === 'on';
  start.classList.toggle('hidden', !room.host || !!state || P.s.type === 'water');
  start.disabled = !canStart;
  let label = 'flagGather';
  if (P.s.type === 'water') label = 'flagLandAnimal';
  else if (done) label = found.includes(room.flagId) ? 'flagFinished' : 'flagTeamFinished';
  else if (net.status !== 'on') label = 'flagConnecting';
  else if (active && !room.host && !friends.some((p) => p.id === net.room?.host)) label = 'flagWaitingHost';
  else if (active && found.length === FARM_FLAGS.length - 1 && found.every((id) => id === room.flagId)) label = 'flagSaveLast';
  else if (active) label = 'flagFind';
  else if (!room.host) label = 'flagWaitingHost';
  else if (canStart) label = 'flagReady';
  const step = t(label);
  if ($('coopStep').textContent !== step) $('coopStep').textContent = step;
  if ($('coopCount').textContent !== count) $('coopCount').textContent = count;
}

function tickFarmFlagHunt() {
  const friends = readyFlagFriends();
  const state = farmFlagState();
  if (room.host && isFlagPlayerReady() && state?.finders.includes(null)) {
    const players = [{ id: flagPlayerId(), x: P.x, y: P.y, z: P.z },
      ...friends.map((p) => ({ id: p.flagId, x: p.tx, y: p.ty, z: p.tz }))];
    const next = findFarmFlags(state, players, heightAt);
    if (next.finders !== state.finders) {
      room.flags = next;
      sessionStorage.setItem('as_room', JSON.stringify(room));
      publishFarmRoom(B.id);
      sfx('discover');
    }
  }
  renderFarmFlagHunt(friends);
}

$('coopStart').addEventListener('click', () => {
  if (!room?.host || net.status !== 'on' || !isFlagPlayerReady() || farmFlagState() || !readyFlagFriends().length) return;
  room.flags = startFarmFlagHunt();
  saveRoom();
  publishFarmRoom(B.id);
  sfx('click');
});

function sendEmote(k) {
  showBubble(P, k);
  P.bubbleT = 4;
  sendEvent({ t: 'emote', k });
  $('emotes').classList.add('hidden');
}


// ================= food & water markers =================
// Glowing icons float over the nearest food this animal can eat (berries, water weeds,
// meat) and over the nearest drinking spot. When hungry or thirsty an arrow points the way.
const iconTex = {};
function iconTexture(emoji, glow) {
  if (iconTex[emoji]) return iconTex[emoji];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, glow); g.addColorStop(0.55, glow.replace(/[\d.]+\)$/, '0.35)')); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.font = '64px "Apple Color Emoji","Segoe UI Emoji",sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(emoji, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (iconTex[emoji] = t);
}
const FOOD_ICON = { berry: ['🍓', 'rgba(255,120,140,.9)'], weed: ['🌿', 'rgba(120,255,140,.9)'], meat: ['🍖', 'rgba(255,170,90,.9)'], water: ['💧', 'rgba(110,190,255,.9)'] };
const markers = [];
for (let i = 0; i < 9; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true }));
  sp.renderOrder = 4;
  sp.visible = false;
  scene.add(sp);
  markers.push(sp);
}
let foodSpots = [];   // [{x,y,z,kind,d}]
let waterSpot = null;
let foodT = 0, waterT = 0;

function findShore() {
  // nearest point where the ground meets the water
  for (let r = 3; r <= 90; r += 3) {
    const n = Math.max(12, Math.round(r * 1.2));
    let best = null, bd = 1e9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
      if (heightAt(x, z) < -0.3) {
        // walk back toward the player until we reach dry land
        let sx = x, sz = z;
        for (let k = 0; k < 12 && heightAt(sx, sz) < 0.05; k++) { sx -= Math.cos(a) * 0.5; sz -= Math.sin(a) * 0.5; }
        const d = Math.hypot(sx - P.x, sz - P.z);
        if (d < bd) { bd = d; best = { x: sx, z: sz, y: Math.max(0, heightAt(sx, sz)), kind: 'water', d }; }
      }
    }
    if (best) return best;
  }
  return null;
}

function updateFood(dt) {
  if (!P.sp || !P.alive) { markers.forEach((m) => (m.visible = false)); $('foodHint').classList.add('hidden'); return; }
  foodT -= dt; waterT -= dt;
  if (foodT <= 0) {
    foodT = 0.35;
    const s = P.s, list = [];
    const near = (arr, kind, maxD, yOf) => {
      for (const f of arr) {
        const d = Math.hypot(f.x - P.x, f.z - P.z);
        if (d < maxD) list.push({ x: f.x, z: f.z, y: yOf(f), kind, d });
      }
    };
    if (s.diet === 'meat') {
      near(npcs.filter((n) => n.dead && n.meat > 0), 'meat', 80, (n) => n.y + 0.3);
    } else if (s.type === 'sky') {
      near(world.bushes, 'berry', 70, (b) => heightAt(b.x, b.z) + 0.9);
    } else if (s.type === 'water') {
      near(world.plants, 'weed', 45, (p) => p.y + 1.2);
    }
    list.sort((a, b) => a.d - b.d);
    // keep spots apart so the icons don't pile up
    foodSpots = [];
    for (const f of list) {
      if (foodSpots.length >= 6) break;
      if (foodSpots.every((g) => Math.hypot(g.x - f.x, g.z - f.z) > 4)) foodSpots.push(f);
    }
  }
  if (waterT <= 0) {
    waterT = 1.2;
    waterSpot = P.s.type === 'water' ? null : findShore();
  }
  const all = waterSpot ? [...foodSpots, waterSpot] : foodSpots;
  markers.forEach((m, i) => {
    const f = all[i];
    m.visible = !!f && (mode === 'play' || mode === 'menu');
    if (!f) return;
    const [emoji, glow] = FOOD_ICON[f.kind];
    if (m.material.map !== iconTexture(emoji, glow)) { m.material.map = iconTexture(emoji, glow); m.material.needsUpdate = true; }
    const dist = Math.hypot(f.x - P.x, f.z - P.z);
    const size = clamp(1.4 + dist * 0.05, 1.4, 4); // stays readable far away
    const pulse = 1 + Math.sin(time * 4 + i) * 0.08;
    m.scale.set(size * pulse, size * pulse, 1);
    m.position.set(f.x, f.y + 0.6 + Math.sin(time * 2 + i) * 0.15 + size * 0.3, f.z);
    m.material.opacity = dist < 2.5 ? 0.45 : 1;
  });

  // Also point out nearby supplies when they match the recommended task.
  const grazer = P.s.type === 'land' && P.s.diet === 'plant';
  const questGuide = !adventureActive() && !tut.steps.length ? lastRecommendedQuest?.k : null;
  const hungry = (P.hunger < 45 || questGuide === 'eat') && (foodSpots.length > 0 || grazer);
  const thirsty = (P.thirst < 45 || questGuide === 'drink') && !!waterSpot;
  const target = thirsty && (!hungry || P.thirst < P.hunger) ? waterSpot : hungry ? (foodSpots[0] || 'grass') : null;
  const hint = $('foodHint');
  hint.classList.toggle('hidden', !target || mode !== 'play' || (target !== 'grass' && target.d < 3));
  if (target === 'grass') {
    $('foodArrow').style.display = 'none';
    $('foodIcon').textContent = '🌿';
    $('foodDist').textContent = t('eatGrassHere');
  } else if (target) {
    $('foodArrow').style.display = '';
    const rel = Math.atan2(target.x - P.x, target.z - P.z) - camYaw;
    $('foodArrow').style.transform = `rotate(${-rel}rad)`;
    $('foodIcon').textContent = FOOD_ICON[target.kind][0];
    $('foodDist').textContent = `${Math.round(Math.hypot(target.x - P.x, target.z - P.z))} m`;
  }
}

// ---------- text chat
// Short messages only, a simple word filter, and no links or numbers that look like phone numbers.
const BAD = ['fuck', 'shit', 'bitch', 'damn', 'dick', 'sex', 'kill yourself', 'stupid', 'idiot', '傻', '笨蛋', '滚', '去死', '他妈', '操', '贱'];
function cleanChat(raw) {
  let s = String(raw).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
  s = s.replace(/https?:\/\/\S+|www\.\S+/gi, '***');
  s = s.replace(/\d[\d\s-]{6,}\d/g, '***'); // phone numbers
  for (const w of BAD) s = s.split(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')).join('***');
  return s;
}
const chatLines = [];
function addChatLine(name, text, mine) {
  chatLines.push({ name, text, mine, at: time });
  if (chatLines.length > 6) chatLines.shift();
  renderChat();
}
function renderChat() {
  const box = $('chatLog');
  box.innerHTML = '';
  for (const l of chatLines) {
    const d = document.createElement('div');
    d.className = l.mine ? 'mine' : '';
    const b = document.createElement('b');
    b.textContent = `${l.name}: `;
    d.append(b, document.createTextNode(l.text));
    box.appendChild(d);
  }
  box.classList.toggle('hidden', !chatLines.length || !room);
  box.classList.remove('faded');
  clearTimeout(renderChat.t);
  renderChat.t = setTimeout(() => box.classList.add('faded'), 12000);
}
let lastChat = 0;
function sendChat() {
  const inp = $('chatInput');
  const text = cleanChat(inp.value);
  if (!text) return;
  if (performance.now() - lastChat < 1500) return;
  lastChat = performance.now();
  sendEvent({ t: 'chat', text });
  addChatLine(save.nick || 'Me', text, true);
  showBubble(P, null, text);
  P.bubbleT = 5;
  inp.value = '';
  inp.blur();
  $('chatBar').classList.add('hidden');
}

// ---------- voice chat
function updateVoiceUi() {
  if (SAFE_MULTIPLAYER && voice.on) stopVoice();
  $('voiceBtn').classList.toggle('hidden', !room || SAFE_MULTIPLAYER);
  $('talkBtn').classList.toggle('hidden', !room || !voice.on || SAFE_MULTIPLAYER);
  $('voiceBtn').textContent = voice.on ? `🔊 ${connectedCount()}` : '🎙️';
  $('voiceBtn').classList.toggle('on', voice.on);
  $('talkBtn').classList.toggle('pressed', voice.talking);
  $('talkBtn').textContent = voice.talking ? t('talking') : t('holdToTalk');
}
voice.onChange = updateVoiceUi;


// ================= powers =================
// Two special powers per kind of animal. The first unlocks at Lv 2, the second at Lv 4.
const POWERS = {
  sky: [{ id: 'gust', lv: 2, cd: 8, icon: '🌪️' }, { id: 'eye', lv: 4, cd: 30, icon: '👁️' }],
  land: [{ id: 'roar', lv: 2, cd: 12, icon: '📢' }, { id: 'stomp', lv: 4, cd: 10, icon: '💥' }],
  water: [{ id: 'shield', lv: 2, cd: 15, icon: '🫧' }, { id: 'whirl', lv: 4, cd: 14, icon: '🌀' }],
  human: [{ id: 'roar', lv: 2, cd: 12, icon: '📢' }, { id: 'eye', lv: 4, cd: 30, icon: '👁️' }],
};
const powerCd = {};
let eyeT = 0, shieldT = 0, whirlT = 0;
let shieldMesh = null;
const powerSet = () => POWERS[P.sp === 'human' ? 'human' : P.s.type];

function npcsNear(r) {
  return npcs.filter((n) => !n.dead && Math.hypot(n.x - P.x, n.z - P.z) < r + n.s.radius && Math.abs(n.y - P.y) < r);
}
function usePower(i) {
  if (!P.alive || mode !== 'play') return;
  const pw = powerSet()[i];
  const a = animalSave(P.sp);
  if (a.level < pw.lv) { toast(t('powerLocked', { n: pw.lv })); return; }
  if ((powerCd[pw.id] || 0) > 0) return;
  powerCd[pw.id] = pw.cd;
  const atk = P.s.atk * levelMult();
  toast(`${pw.icon} ${t('pw_' + pw.id)}`);
  if (pw.id === 'gust') {
    // a blast of wind in front: pushes animals away and hurts them a little
    sfx('dash');
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    for (const n of npcsNear(12)) {
      const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * fx + dz * fz) / d < 0.3) continue;
      hitNpc(n, atk * 0.6);
      if (npcOwner) { const kx = n.x + (dx / d) * 5, kz = n.z + (dz / d) * 5; if (validFor(n.s, kx, kz) && (!n.pen || inPen(n.pen, kx, kz))) { n.x = kx; n.z = kz; } }
    }
  } else if (pw.id === 'eye') {
    // eagle eye: for 20 s the minimap shows every golden star and food far away
    eyeT = 20;
    sfx('discover');
  } else if (pw.id === 'roar') {
    // everything nearby runs away; meat eaters stop chasing
    call('roar', 1);
    for (const n of npcsNear(20)) { n.scared = 7; if (npcOwner) n.provoked = 0; }
  } else if (pw.id === 'stomp') {
    sfx('hit');
    shake = 0.5;
    for (const n of npcsNear(7)) hitNpc(n, atk * 1.5);
  } else if (pw.id === 'shield') {
    shieldT = 5;
    sfx('splash');
  } else if (pw.id === 'whirl') {
    whirlT = 3;
    sfx('dash');
  }
  renderPowers();
}
let shake = 0;
function updatePowers(dt) {
  for (const k in powerCd) powerCd[k] = Math.max(0, powerCd[k] - dt);
  eyeT = Math.max(0, eyeT - dt);
  shieldT = Math.max(0, shieldT - dt);
  if (shieldT > 0) P.invuln = Math.max(P.invuln, 0.1);
  if (!shieldMesh) {
    shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false }));
    scene.add(shieldMesh);
  }
  shieldMesh.visible = shieldT > 0 && !!P.sp;
  if (shieldMesh.visible) { const r = 0.9 + P.s.radius * P.scale * 1.6; shieldMesh.scale.setScalar(r * (1 + Math.sin(time * 6) * 0.03)); shieldMesh.position.set(P.x, P.y + r * 0.5, P.z); }
  if (whirlT > 0) {
    whirlT -= dt;
    for (const n of npcsNear(12)) {
      if (npcOwner) { const dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz) || 1; const nx = n.x + (dx / d) * 4 * dt, nz = n.z + (dz / d) * 4 * dt; if (validFor(n.s, nx, nz)) { n.x = nx; n.z = nz; } }
      n.whirlHit = (n.whirlHit || 0) - dt;
      if (n.whirlHit <= 0) { n.whirlHit = 0.8; hitNpc(n, P.s.atk * levelMult() * 0.5); }
    }
  }
  for (const n of npcs) if (n.scared > 0) n.scared -= dt;
  shake = Math.max(0, shake - dt);
  if (P.sp && mode === 'play') renderPowersCd();
}
function renderPowers() {
  if (!P.sp) return;
  const a = animalSave(P.sp);
  powerSet().forEach((pw, i) => {
    const b = $(`btnPower${i}`);
    b.classList.remove('hidden');
    b.classList.toggle('locked', a.level < pw.lv);
    b.querySelector('.ic').textContent = a.level < pw.lv ? '🔒' : pw.icon;
    b.title = t('pw_' + pw.id);
  });
}
function renderPowersCd() {
  powerSet().forEach((pw, i) => {
    const cd = powerCd[pw.id] || 0;
    const el = $(`btnPower${i}`).querySelector('.cd');
    el.style.height = `${(cd / pw.cd) * 100}%`;
    el.textContent = cd > 0 ? Math.ceil(cd) : '';
  });
}

// ================= riding (playing as a person) =================
const MOUNTS = ['horse', 'whiteHorse', 'donkey', 'zebra'];
const accSize = (s) => (s.human ? 0.3 : Math.max(0.28, s.radius * 0.55 + 0.12));
function nearMount() {
  let best = null, bd = 1e9;
  for (const n of npcs) {
    if (n.dead || !MOUNTS.includes(n.sp)) continue;
    const d = Math.hypot(n.x - P.x, n.z - P.z);
    if (d < 3.4 + n.s.radius && d < bd) { bd = d; best = n; }
  }
  return best;
}
function mountUp(n) {
  const sp = n.sp;
  removeNpc(n);
  if (!npcOwner) sendEvent({ t: 'npcTake', nid: n.nid }); // ask the animal-runner to remove it
  const horse = buildModel(sp);
  scene.add(horse.root);
  P.person = P.m;
  P.person.root.parent?.remove(P.person.root);
  seatOn(P.person, horse);
  P.m = horse; P.rider = P.person; P.rideSp = sp; P.s = SPECIES[sp];
  P.x = n.x; P.z = n.z; P.yaw = n.yaw;
  sfx('flap');
  toast(t('mounted', { name: nameOf(SPECIES[sp]) }));
  setupButtons();
}
function dismount() {
  const sp = P.rideSp;
  if (!sp) return;
  scene.remove(P.m.root);
  const h = P.person;
  h.root.parent?.remove(h.root);
  h.seated = false;
  h.root.position.set(0, 0, 0);
  scene.add(h.root);
  P.m = h; P.rider = null; P.person = null; P.rideSp = null; P.s = SPECIES.human;
  // the horse stays where you got off
  const x = P.x + Math.cos(P.yaw) * 1.8, z = P.z - Math.sin(P.yaw) * 1.8;
  if (npcOwner) { const n = spawnNpc(sp, { x: P.x, z: P.z }); if (n) n.yaw = P.yaw; }
  if (validFor(SPECIES.human, x, z)) { P.x = x; P.z = z; P.y = heightAt(x, z); }
  setupButtons();
}

// ================= customise =================
let cuSp = null;
function openCustomize() {
  cuSp = P.sp;
  mode = 'custom';
  showScreen('customize');
  renderCustomize();
}
function renderCustomize() {
  const cu = ((save.custom ||= {})[cuSp] ||= { color: null, acc: 'none' });
  $('cuTitle').textContent = `${SPECIES[cuSp].emoji} ${nameOf(SPECIES[cuSp])}`;
  $('cuColorLabel').textContent = cuSp === 'human' ? t('cuShirt') : t('cuColor');
  const cb = $('cuColors');
  cb.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.className = `sw ${cu.color === c ? 'on' : ''}`;
    if (c == null) { b.textContent = '↺'; b.title = t('cuOriginal'); } else b.style.background = `#${c.toString(16).padStart(6, '0')}`;
    b.addEventListener('click', () => { cu.color = c; applyCustomNow(); });
    cb.appendChild(b);
  }
  const ab = $('cuAcc');
  ab.innerHTML = '';
  for (const a of ACCESSORIES) {
    const unlock = Object.values(adventures).find((entry) => entry.reward === a);
    if (unlock && (unlock.species !== cuSp || !unlock.progress.complete)) continue;
    const b = document.createElement('button');
    b.className = `acc ${cu.acc === a ? 'on' : ''}`;
    b.textContent = ACC_ICON[a];
    if (unlock) {
      b.dataset.accessory = a;
      b.setAttribute('aria-label', t(unlock.rewardLabel));
    }
    b.addEventListener('click', () => { cu.acc = a; applyCustomNow(); });
    ab.appendChild(b);
  }
}
function applyCustomNow() {
  persist();
  sfx('click');
  const cu = save.custom[cuSp];
  if (cuSp === 'human' && !P.rideSp) {
    // the shirt colour is painted into the person model: rebuild it
    const old = P.m;
    scene.remove(old.root);
    P.m = buildModel('human', { shirt: cu.color });
    scene.add(P.m.root);
    applyCustom(P.m, { acc: cu.acc }, accSize(SPECIES.human));
  } else if (cuSp === 'human' && P.person) applyCustom(P.person, { acc: cu.acc }, accSize(SPECIES.human));
  else applyCustom(P.m, cu, accSize(P.s));
  renderCustomize();
}

// ================= quests =================
let activeQuests = [];
let lastRecommendedQuest;

function questHints() {
  const home = homeOf();
  return {
    type: P.s.type, thirst: P.thirst, hunger: P.hunger,
    homeDistance: Math.hypot(P.x - home.x, P.z - home.z),
  };
}

function questCtx() {
  const a = animalSave(P.sp);
  return {
    ...questHints(), SPECIES, worldNpcs: Object.keys(B.npcs), level: a.level,
    zonesLeft: ZONES.filter((z) => !save.zones.includes(`${B.id}:${z.id}`)).length,
    homeFound: !!a.homes[B.id], treasuresLeft: treasures.left(),
  };
}
function renderQuests() {
  if (!P.sp) return;
  const box = $('questList');
  box.replaceChildren();
  const recommended = recommendedQuest(activeQuests, questHints());
  lastRecommendedQuest = recommended;
  const ordered = [recommended, ...activeQuests.filter((q) => q !== recommended)];
  for (const [i, q] of ordered.entries()) {
    if (i < 2) {
      const label = document.createElement('small');
      label.textContent = t(i === 0 ? 'questRecommended' : 'questOptional');
      box.appendChild(label);
    }
    const d = document.createElement('div');
    d.classList.toggle('recommended', i === 0);
    const pct = Math.min(100, (q.p / q.n) * 100);
    d.innerHTML = `<span class="qt"></span><span class="qp">${Math.floor(Math.min(q.p, q.n))}/${q.n}</span><i style="width:${pct}%"></i>`;
    d.querySelector('.qt').textContent = questText(q, t, nameOf, SPECIES, P.s.type);
    box.appendChild(d);
  }
  $('questStars').textContent = `✨ ${8 - treasures.left()}/8`;
}
let questRenderT = 0;
function questEvent(k, amount = 1, extra) {
  if (!P.sp || mode === 'title') return;
  const i = activeQuests.findIndex((q) => questMatches(q, k, extra, P.s.type, SPECIES));
  if (i < 0) return;
  const q = activeQuests[i];
  q.p += amount;
  if (q.p >= q.n) {
    activeQuests.splice(i, 1);
    save.coins += q.coins;
    toast(t('questDone', { c: q.coins }), 'level');
    addXp(q.xp);
    fillQuestBoard(activeQuests, questCtx(), k);
    renderQuests();
  } else if (time - questRenderT > 0.3 || !['move', 'swim', 'sprint', 'fly'].includes(k)) {
    questRenderT = time;
    renderQuests();
  }
  persist();
}

// ================= tutorial =================
const tut = { steps: [], i: 0, moved: 0, looked: 0, landT: 0 };
function startTutorial() {
  const type = P.s.type;
  const food = P.s.diet === 'meat' ? ['attack', 'eat'] : ['eat', 'attack'];
  tut.steps = ['move', 'look', 'special', type === 'water' ? 'land' : 'drink', ...food, 'home'];
  tut.i = 0; tut.moved = 0; tut.looked = 0; tut.landT = 0;
  $('tutorial').classList.remove('hidden');
  showTutStep();
}
function hideTutorial() {
  tut.steps = [];
  $('tutorial').classList.add('hidden');
}
function tutText(step) {
  if (step === 'eat' && P.s.diet === 'meat') return t('tut_eat_meat');
  if (['special', 'eat', 'home'].includes(step)) return t(`tut_${step}_${P.s.type}`);
  return t(`tut_${step}`);
}
function showTutStep() {
  const step = tut.steps[tut.i];
  if (!step) return;
  $('tutStep').textContent = t('step', { i: tut.i + 1, n: tut.steps.length });
  $('tutText').textContent = tutText(step);
  if (step === 'attack') {
    const sp = P.s.type === 'water' ? 'minnow' : 'rabbit';
    const s = SPECIES[sp];
    for (let i = 0; i < 20; i++) {
      const a = P.yaw + rand(-0.6, 0.6), d = rand(5, 8);
      const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      if (validFor(s, x, z)) {
        const n = spawnNpc(sp, { x, z });
        if (n) { n.tutorial = true; n.hp = n.maxHp = 10; }
        break;
      }
    }
  }
}
function tutEvent(name) {
  if (!tut.steps.length || tut.steps[tut.i] !== name) return;
  tut.i++;
  if (tut.i >= tut.steps.length) {
    save.tutorialDone = true;
    save.coins += 30;
    persist();
    setTimeout(() => toast(t('tutDone'), 'level'), 1200);
    hideTutorial();
  } else showTutStep();
}
function updateTutorial(dt) {
  const step = tut.steps[tut.i];
  if (!step) return;
  if (step === 'move' && tut.moved > 8) tutEvent('move');
  if (step === 'look' && tut.looked > 120) tutEvent('look');
  if (step === 'land') { tut.landT += dt; if (tut.landT > 7) tutEvent('land'); }
  if (step === 'home' && animalSave(P.sp).homes[B.id]) tutEvent('home');
}

// ================= starter adventures =================
const farmRideProgress = (save.farmRide ||= {});
const flightProgress = (save.parrotFlight ||= {});
const treasureProgress = (save.goldfishTreasure ||= {});
const adventures = {
  horse: {
    species: 'horse', copy: 'farmRide', progress: farmRideProgress, course: createFarmRide(farmRideProgress),
    gates: FARM_CHECKPOINTS.length, reward: 'farmCap', rewardLabel: 'farmRideCap', entry: { x: 17, z: -8 },
  },
  parrot: {
    species: 'parrot', copy: 'flight', progress: flightProgress, course: createFlightCourse(flightProgress),
    gates: FLIGHT_RINGS.length, reward: 'flightGoggles', rewardLabel: 'flightGoggles', entry: { x: 0, z: 4 }, flight: true,
  },
  skyChallenge: {
    species: 'parrot', copy: 'skyChallenge', progress: (save.skyChallenge ||= {}),
    course: createFlightCourse(save.skyChallenge, SKY_CHALLENGE_ROUTE),
    gates: SKY_CHALLENGE_ROUTE.rings.length, rewardIcon: '🏅', rewardLabel: 'skyChallengeBadge',
    entry: { x: 0, z: 4 }, flight: true, advanced: true, solo: true, requires: flightProgress,
  },
  goldfish: {
    species: 'goldfish', copy: 'swim', progress: treasureProgress, course: createTreasureSwim(treasureProgress),
    gates: LAKE_PEARLS.length, reward: 'pearlCrown', rewardLabel: 'swimCrown', entry: { x: 35, y: -1.6, z: 24 }, swim: true,
  },
  snail: {
    species: 'snail', copy: 'dewTrail', progress: (save.dewTrail ||= {}), course: createDewTrail(save.dewTrail),
    gates: DEW_DROPS.length, reward: 'leafCap', rewardLabel: 'dewTrailCap', entry: { x: 17, z: 8 }, dew: true, solo: true,
  },
  snake: {
    species: 'snake', copy: 'snakeSearch', progress: (save.snakeSearch ||= {}), course: createSnakeSearch(save.snakeSearch),
    gates: SNAKE_HIDEOUTS.length, reward: 'fernCrown', rewardLabel: 'snakeSearchCrown', entry: { x: 7, z: 3 }, search: true, solo: true,
  },
};
let adventure = null;
let adventurePaused = false;
const farmRideMarker = new THREE.Group();
const farmRideRing = new THREE.Mesh(
  new THREE.TorusGeometry(FARM_GATE_RADIUS, 0.12, 8, 40),
  new THREE.MeshBasicMaterial({ color: 0xffd34d, depthWrite: false }),
);
farmRideRing.rotation.x = -Math.PI / 2;
farmRideMarker.add(farmRideRing);
const farmRideStar = textSprite('⭐', '#84531e', '#fff', 4);
const farmRideFlag = textSprite('🏁', '#32674a', '#fff', 4);
const farmPennants = createCoursePennants();
farmRideMarker.add(farmRideStar, farmRideFlag, farmPennants.root);
farmRideMarker.visible = false;
const flightScenery = world.farm ? createFlightScenery(reducedMotion) : null;
const skyScenery = world.farm ? createFlightScenery(reducedMotion, SKY_CHALLENGE_ROUTE, true) : null;
const swimScenery = world.farm ? createTreasureScenery(heightAt) : null;
const snakeScenery = world.farm ? createSnakeSearchScenery(heightAt, reducedMotion,
  textSprite('🌿', '#35552a', '#fff', 2.6), textSprite('🐞', '#923e29', '#fff', 1.6)) : null;
const dewScenery = world.farm ? createDewScenery(heightAt, reducedMotion, textSprite('🍃', '#35552a', '#fff', 2.6)) : null;
const farmFlagMarkers = world.farm ? createFarmFlagMarkers(heightAt,
  (color) => textSprite('⚑', '#284c34', `#${color.toString(16)}`, 2.8), reducedMotion) : null;
if (world.farm) scene.add(farmRideMarker, flightScenery.root, flightScenery.feedback, skyScenery.root, skyScenery.feedback,
  swimScenery.root, snakeScenery.root, dewScenery.root, farmFlagMarkers.root);

function activeFlightScenery() {
  return adventure?.advanced ? skyScenery : flightScenery;
}

function adventureAvailable() {
  return !!adventure && P.alive && !(adventure.solo && room) && !farmFlagActive();
}

function adventureActive() {
  return adventureAvailable() && !!adventure.course.target && !adventurePaused;
}

function searchingGrass() {
  return adventure.search && adventure.course.stage === 'course';
}

function guidedFirstAdventure() {
  return adventureActive() && !adventure.progress.complete && !room;
}

function syncAdventureTutorial() {
  const tutorial = $('tutorial');
  const guideActive = adventureActive() || farmFlagActive();
  if (!guideActive && !save.tutorialDone && !tut.steps.length) startTutorial();
  tutorial.classList.toggle('hidden', guideActive || save.tutorialDone);
}

function renderAdventure() {
  const available = adventureAvailable();
  const active = adventureActive();
  const completed = available && !adventurePaused && adventure.course.stage === 'done';
  $('farmRide').classList.toggle('hidden', !available);
  const quests = $('quests');
  quests.classList.toggle('farm-active', active);
  quests.classList.toggle('farm-complete', completed);
  if (available) quests.dataset.adventure = adventure.species;
  else delete quests.dataset.adventure;
  farmRideMarker.visible = active && adventure.species === 'horse';
  if (flightScenery) flightScenery.root.visible = active && adventure.flight === true && !adventure.advanced;
  if (skyScenery) skyScenery.root.visible = active && adventure.advanced === true;
  if (swimScenery) swimScenery.root.visible = active && adventure.swim === true;
  if (snakeScenery) snakeScenery.root.visible = active && adventure.search === true;
  if (dewScenery) dewScenery.root.visible = active && adventure.dew === true;
  if (!available) return;
  const { course, copy, gates, progress } = adventure;
  const result = completed ? course.result : null;
  const stage = course.stage;
  const label = adventurePaused ? 'Paused' : {
    star: 'Star', course: 'Gate', ready: 'Ready', done: 'Done',
  }[stage];
  $('adventureTitle').textContent = t(`${copy}Title`);
  $('farmRideStep').textContent = result
    ? t(result.newBest ? 'adventureNewBest' : 'adventureTimedDone')
    : t(`${copy}${label}`, { i: course.gate, n: gates });
  $('farmRideAction').textContent = t(active ? 'farmRideFree' : `${copy}${stage === 'done' ? 'Replay' : 'Resume'}`);
  $('farmRideArrow').classList.toggle('hidden', !active);
  $('farmRideResult').classList.toggle('hidden', !result);
  $('farmRideResult').textContent = result ? t('adventureRunTime', { s: (result.ms / 1000).toFixed(1) }) : '';
  $('farmRideInfo').classList.toggle('hidden', !active && !progress.bestMs);
  $('farmRideReward').classList.toggle('hidden', !completed || !adventure.reward);
  $('flightNext').classList.toggle('hidden', !completed || adventure !== adventures.parrot || !!room);
  $('farmRideDetails').textContent = !active && progress.bestMs
    ? t('farmRideBest', { s: (progress.bestMs / 1000).toFixed(1) }) : '';
}

function updateAdventure(dt, previous) {
  if (!adventureActive()) return;
  const { course, copy, flight, swim, search, dew, reward, progress } = adventure;
  const crossedRing = flight && course.stage === 'course' ? course.target : null;
  const event = course.update(P, dt, previous);
  if (event && crossedRing) activeFlightScenery().markCrossing(crossedRing, time);
  if (event === 'star') {
    save.coins += 10;
    persist();
    toast(t(`${copy}StarFound`), 'discover');
  } else if (event === 'reward') {
    if (reward) {
      const custom = (save.custom[P.sp] ||= { color: null, acc: 'none' });
      if (!custom.acc || custom.acc === 'none') {
        custom.acc = reward;
        applyCustom(P.m, custom, accSize(P.s));
      }
    }
    persist();
    toast(t(`${copy}Reward`), 'level');
    syncAdventureTutorial();
  } else if (event === 'record' || event === 'finish') {
    if (event === 'record') persist();
    toast(t(event === 'record' ? 'farmRideRecord' : 'farmRideFinish', { s: course.elapsed.toFixed(1) }), 'discover');
    syncAdventureTutorial();
  } else if ((search || dew) && event === 'gate') {
    if (!progress.complete) persist();
    toast(t(`${copy}Found`, { i: course.gate }), 'discover');
  } else if (event === 'complete') {
    toast(t(`${copy}AllFound`), 'discover');
    syncAdventureTutorial();
  } else if (event) sfx((swim || flight) && event === 'gate' ? 'discover' : 'click');
  if (event) renderAdventure();

  const target = course.target;
  if (!target) return;
  const { x, z } = target;
  const rel = Math.atan2(x - P.x, z - P.z) - camYaw;
  $('farmRideArrow').style.transform = `rotate(${-rel}rad)`;
  const distance = Math.hypot(x - P.x, z - P.z);
  const searchNearby = searchingGrass() && distance <= SNAKE_SEARCH_RADIUS;
  $('farmRideArrow').classList.toggle('hidden', searchNearby);
  const parts = [searchNearby ? t(distance <= SNAKE_REVEAL_RADIUS ? 'snakeSearchClose' : 'snakeSearchNearby') : `${Math.round(distance)} m`];
  if (flight) {
    const dy = target.y - P.y;
    if (!P.flying) parts.push(t('flightTakeoff'));
    else if (Math.abs(dy) > 1.5) parts.push(t(dy > 0 ? 'flightClimb' : 'flightDescend', { m: Math.round(Math.abs(dy)) }));
    else parts.push(t('flightLevel'));
  }
  if (swim) {
    const dy = target.y - P.y;
    if (!P.inWater) parts.push(t('swimReturn'));
    else if (Math.abs(dy) > DEPTH_TOLERANCE) parts.push(t(dy > 0 ? 'swimRise' : 'swimDive', { m: Math.abs(dy).toFixed(1) }));
    else parts.push(t('swimLevel'));
  }
  if (course.timed && course.stage === 'course') parts.push(t('adventureClock', { s: course.elapsed.toFixed(1) }));
  const details = parts.join(' · ');
  const detailsEl = $('farmRideDetails');
  if (detailsEl.textContent !== details) detailsEl.textContent = details;
  if (search) {
    snakeScenery.update(target, searchingGrass(), P, distance, time);
  } else if (dew) {
    dewScenery.update(target, course.stage === 'course', time);
  } else if (swim) {
    swimScenery.update(target, P, time);
  } else if (flight) {
    activeFlightScenery().update(target, time);
  } else {
    farmRideMarker.position.set(x, heightAt(x, z) + 0.22, z);
    farmRideStar.visible = course.stage === 'star';
    farmRideFlag.visible = !farmRideStar.visible && (course.stage === 'ready' || distance > 24);
    farmPennants.root.visible = course.stage === 'course';
    if (farmPennants.root.visible) {
      const previousGate = FARM_CHECKPOINTS[course.gate - 1] ?? FARM_STAR;
      farmRideMarker.rotation.y = Math.atan2(x - previousGate.x, z - previousGate.z);
      farmPennants.update(time, course.gate, heightAt);
    }
    farmRideStar.position.y = farmRideFlag.position.y = 5 + Math.sin(time * 3) * 0.3;
  }
}

$('farmRideAction').addEventListener('click', () => {
  if (mode !== 'play' || !adventureAvailable()) return;
  if (adventureActive()) {
    adventure.course.reset();
    activeFlightScenery()?.clearCrossing();
    adventurePaused = true;
  } else {
    adventurePaused = false;
    if (adventure.course.stage === 'done') adventure.course.replay();
  }
  syncAdventureTutorial();
  renderAdventure();
});

$('farmRideReward').addEventListener('click', () => {
  if (mode !== 'play' || !adventureAvailable() || !adventure.progress.complete || !adventure.reward) return;
  sfx('click');
  openCustomize();
  const reward = $('cuAcc').querySelector(`[data-accessory="${adventure.reward}"]`);
  if (reward) {
    reward.classList.add('reward-highlight');
    reward.focus();
  }
});

$('flightNext').addEventListener('click', () => {
  if (mode === 'play' && P.alive && !room && adventure === adventures.parrot && flightProgress.complete) {
    sfx('click');
    travel('parrot', 'grassland', 'skyChallenge');
  }
});

// ================= screens: start, shop, worlds =================
const SCREENS = ['start', 'journal', 'menu', 'dead', 'bigmap', 'shop', 'worlds', 'feedbackScreen', 'friends', 'switcher', 'customize'];
function showScreen(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  $('soundBtn2').textContent = `${isMuted() ? '🔇' : '🔊'} ${t('sound')}`;
}

function animalCard(sp, extra) {
  const s = SPECIES[sp], a = animalSave(sp);
  const b = document.createElement('button');
  b.className = 'card';
  b.innerHTML = `<div class="emoji">${s.emoji}</div><div class="name">${nameOf(s)}</div>
    <div class="type ${s.type}">${t(s.type)}</div> <span class="diet">${s.diet === 'meat' ? '🍖' : '🌿'}</span>
    <div class="info">${extra ?? `${t('lv')} ${a.level} · ${t(stageOf(a.level))}<br>❤️ ${a.lives}/${MAX_LIVES}`}</div>`;
  return b;
}

const starterActions = { horse: 'starterHorse', parrot: 'starterParrot', goldfish: 'starterGoldfish' };

function starterPicture(sp) {
  return `<img class="adventure-card-picture" width="680" height="500" alt="" src="${import.meta.env.BASE_URL}adventures/${sp}.webp">`;
}

function adventurePicture(sp) {
  if (starterActions[sp]) return starterPicture(sp);
  return `<span class="meadow-adventure-picture" aria-hidden="true">${SPECIES[sp].emoji} <span>${sp === 'snail' ? '💧' : '🐞'}</span></span>`;
}

function starterCard(sp) {
  const animal = animalSave(sp);
  const button = document.createElement('button');
  button.className = 'card adventure-card';
  button.dataset.species = sp;
  button.innerHTML = `
    ${starterPicture(sp)}
    <span class="adventure-card-copy">
      <span class="name">${nameOf(SPECIES[sp])}</span>
      <span class="adventure-card-action">${t(starterActions[sp])}</span>
      <span class="adventure-card-status">${t('lv')} ${animal.level} · ${t(stageOf(animal.level))} <span>❤️ ${animal.lives}/${MAX_LIVES}</span></span>
    </span>`;
  return button;
}

function renderStart() {
  const relaxed = save.playMode === 'relaxed';
  for (const option of $('playMode').querySelectorAll('input')) {
    option.checked = (option.value === 'relaxed') === relaxed;
  }
  $('playModeDetail').textContent = t(relaxed ? 'playModeRelaxedDetail' : 'playModeSurvivalDetail');
  $('journalBtn').classList.toggle('hidden', !!room);
  const box = $('cards');
  box.innerHTML = '';
  const featured = Object.keys(starterActions);
  const ordered = [...featured, ...SHOP_ORDER.filter((sp) => !featured.includes(sp))];
  for (const sp of ordered.filter((k) => save.owned.includes(k))) {
    const b = starterActions[sp] ? starterCard(sp) : animalCard(sp);
    b.addEventListener('click', () => {
      sfx('click');
      if (room && !room.host && net.room?.world) { travel(sp, net.room.world); return; }
      openWorlds(sp);
    });
    box.appendChild(b);
  }
  $('startCoins').textContent = save.coins;
  $('soundBtn').textContent = isMuted() ? '🔇' : '🔊';
}

function openJournal(focusSpecies) {
  if (room) return;
  mode = 'journal';
  showScreen('journal');
  renderJournal();
  if (focusSpecies) $('journalCards').querySelector(`[data-species="${focusSpecies}"]`)?.focus();
}

function renderJournal() {
  const cards = $('journalCards');
  $('journalCoopBadge').classList.toggle('hidden', !save.farmFlagsReward);
  cards.replaceChildren();
  for (const [key, { species, copy, progress, reward, rewardIcon, rewardLabel, gates, requires }] of Object.entries(adventures)) {
    const owned = save.owned.includes(species);
    const animal = SPECIES[species];
    const title = t(`${copy}Title`);
    let status = t('journalUnstarted');
    if (progress.complete) status = t('journalFinished');
    else if (Number.isInteger(progress.gates)) status = t('journalProgress', { i: clamp(progress.gates, 0, gates), n: gates });
    else if (progress.star) status = t('journalOngoing');
    const locked = requires && !requires.complete;
    const action = locked ? t('skyChallengeUnlock') : !owned ? t('journalUnlock', { n: animal.price })
      : t(progress.complete ? 'journalReplay' : progress.star ? 'journalContinue' : 'journalStart');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'journal-card';
    button.dataset.species = species;
    button.dataset.route = key;
    button.innerHTML = `${adventurePicture(species)}
      <span class="journal-copy">
        <span class="journal-name">${title}</span>
        <span>${t(`${copy}Summary`)}</span>
        <span class="journal-reward">${rewardIcon ?? ACC_ICON[reward]} ${t(rewardLabel)} · ${status}</span>
        <span class="journal-action">${action}</span>
      </span>`;
    button.addEventListener('click', () => {
      sfx('click');
      if (locked) cards.querySelector('[data-route="parrot"]')?.focus();
      else if (owned) travel(species, 'grassland', key);
      else openShop(species);
    });
    cards.append(button);
  }
}

let shopFilter = 'all';
let journalShopSpecies = null;
function openShop(journalSpecies = null) {
  journalShopSpecies = journalSpecies;
  if (journalSpecies) shopFilter = SPECIES[journalSpecies].type;
  mode = 'shop';
  showScreen('shop');
  renderShop();
  if (journalSpecies) $('shopCards').querySelector(`[data-species="${journalSpecies}"]`)?.focus();
}
function renderShop() {
  $('shopCoins').textContent = save.coins;
  document.querySelectorAll('#shopTabs button').forEach((b) => b.classList.toggle('on', b.dataset.f === shopFilter));
  const box = $('shopCards');
  box.innerHTML = '';
  for (const sp of SHOP_ORDER) {
    const s = SPECIES[sp];
    if (shopFilter !== 'all' && s.type !== shopFilter) continue;
    const owned = save.owned.includes(sp);
    const stats = `❤️ ${s.hp} · ⚔️ ${s.atk}`;
    const b = animalCard(sp, `${stats}<br><b class="${owned ? 'own' : save.coins >= s.price ? 'can' : 'cant'}">${owned ? t('owned') : `🪙 ${s.price}`}</b>`);
    b.dataset.species = sp;
    b.addEventListener('click', () => {
      if (owned) { sfx('click'); openWorlds(sp); return; }
      if (save.coins < s.price) { toast(t('notEnough', { n: s.price - save.coins })); return; }
      save.coins -= s.price;
      save.owned.push(sp);
      persist();
      toast(t('bought', { name: nameOf(s) }), 'buy');
      if (sp === journalShopSpecies) openJournal(sp);
      else renderShop();
    });
    box.appendChild(b);
  }
}

let worldsFor = null;
function openWorlds(sp) {
  worldsFor = sp;
  const a = animalSave(sp);
  unlockWorlds(a, false);
  mode = 'worlds';
  showScreen('worlds');
  $('worldsTitle').textContent = `${SPECIES[sp].emoji} ${nameOf(SPECIES[sp])} · ${t('lv')} ${a.level}`;
  const box = $('worldCards');
  box.innerHTML = '';
  const featured = !room && a.worlds.includes('grassland') ? adventures[sp] : null;
  box.classList.toggle('has-adventure', !!featured);
  for (const id of BIOME_ORDER) {
    const w = BIOMES[id];
    const open = a.worlds.includes(id);
    const b = document.createElement('button');
    b.className = `card world ${open ? '' : 'locked'}`;
    if (featured && id === 'grassland') {
      const { progress, copy } = featured;
      const action = progress.complete ? 'starterReturn' : progress.star ? 'starterContinue' : 'starterEnter';
      b.classList.add('world-adventure');
      b.dataset.species = sp;
      b.innerHTML = `${adventurePicture(sp)}
        <span class="world-adventure-copy">
          <span class="world-adventure-name">${nameOf(w)}${a.homes[id] ? ' · 🏠 ✓' : ''}</span>
          <span class="name">${t(`${copy}Title`)}</span>
          <span class="world-adventure-action">${t(action)} <span aria-hidden="true">→</span></span>
        </span>`;
    } else {
      b.innerHTML = `<div class="emoji">${open ? w.emoji : '🔒'}</div><div class="name">${nameOf(w)}</div>
        <div class="info">${open ? (a.homes[id] ? '🏠 ✓' : '') : t('reachLv', { n: w.unlock })}</div>`;
    }
    b.addEventListener('click', () => {
      if (!open) { toast(t('reachLv', { n: w.unlock })); return; }
      sfx('click');
      travel(sp, id);
    });
    box.appendChild(b);
    if (featured && id === 'grassland') {
      const heading = document.createElement('h2');
      heading.className = 'worlds-more';
      heading.textContent = t('otherWorlds');
      box.appendChild(heading);
    }
  }
}

function travel(sp, biome, journalRoute = null) {
  if (biome === B.id) { startGame(sp, journalRoute); return; }
  persist();
  sessionStorage.setItem('as_go', JSON.stringify({ sp, biome, journalRoute }));
  $('loading').classList.remove('hidden');
  setTimeout(() => location.reload(), 50);
}

function goTitle() {
  mode = 'title';
  if (P.m) { scene.remove(P.m.root); P.m = null; }
  P.sp = null; P.s = null;
  adventure = null;
  renderAdventure();
  renderFarmFlagHunt();
  hideTutorial();
  $('hud').classList.add('hidden');
  renderStart();
  showScreen('start');
}

function refreshLang() {
  applyI18n();
  renderQuests();
  renderAdventure();
  renderFarmFlagHunt();
  renderFriends();
  renderStart();
  if (mode === 'journal') renderJournal();
  if (mode === 'shop') renderShop();
  if (mode === 'worlds') openWorlds(worldsFor);
  if (P.sp) {
    setupButtons();
    $('worldLabel').textContent = `${B.emoji} ${nameOf(B)}`;
    if (tut.steps.length) showTutStep();
  }
}

// ================= input =================
function bindHold(id, on, off) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('pressed'); on(); });
  const up = () => { el.classList.remove('pressed'); off && off(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}
bindHold('btnAttack', attack);
bindHold('btnPower0', () => usePower(0));
bindHold('btnPower1', () => usePower(1));
$('btnRider').addEventListener('click', () => {
  if (P.sp === 'human') { if (P.rideSp) dismount(); else { const n = nearMount(); if (n) mountUp(n); } return; }
  setRider(!P.rider); toast(P.rider ? t('riderOn') : t('riderOff'));
});
bindHold('btnAct', doAct);
bindHold('btnSpecial', () => { if (P.s.type === 'land') { input.sprint = true; sfx('dash'); } else doSpecial(); }, () => { input.sprint = false; });
bindHold('btnUp', () => (input.up = true), () => (input.up = false));
bindHold('btnDown', () => (input.down = true), () => (input.down = false));

{
  const zone = $('joyZone'), base = $('joyBase'), knob = $('joyKnob');
  let id = null, bx = 0, by = 0;
  const R = 50;
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId;
    zone.setPointerCapture(id);
    bx = e.clientX; by = e.clientY;
    base.style.left = `${bx - 65}px`; base.style.top = `${by - 65}px`; base.style.bottom = 'auto';
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - bx, dy = e.clientY - by;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.jx = dx / R; input.jy = dy / R;
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; input.jx = 0; input.jy = 0;
    knob.style.transform = '';
    base.style.left = ''; base.style.top = ''; base.style.bottom = '';
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
}

{
  const looks = new Map();
  canvas.addEventListener('pointerdown', (e) => { looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
  let pinch = 0;
  const pinchDist = () => { const [a, b] = [...looks.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointermove', (e) => {
    const p = looks.get(e.pointerId);
    if (!p || mode !== 'play') return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    // two fingers on the game view: pinch to zoom the camera
    if (looks.size >= 2) {
      const d = pinchDist();
      if (pinch) camZoom = clamp(camZoom * (pinch / d), 0.45, 2.4);
      pinch = d;
      return;
    }
    pinch = 0;
    camYaw -= dx * 0.006;
    camPitch = clamp(camPitch + dy * 0.004, -0.15, 1.2);
    tut.looked += Math.abs(dx) + Math.abs(dy);
  });
  const end = (e) => { looks.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('wheel', (e) => { if (mode === 'play') camZoom = clamp(camZoom * (1 + Math.sign(e.deltaY) * 0.1), 0.45, 2.4); }, { passive: true });
  canvas.addEventListener('pointercancel', end);
}

addEventListener('keydown', (e) => {
  input.keys[e.code] = true;
  if (mode !== 'play') return;
  if (e.code === 'KeyJ') attack();
  if (e.code === 'KeyE') doAct();
  if (e.code === 'KeyF') doSpecial();
  if (e.code === 'ShiftLeft' && P.s.type === 'land') input.sprint = true;
  if (e.code === 'KeyM') openMap();
  if (e.code === 'Digit1') usePower(0);
  if (e.code === 'Digit2') usePower(1);
});
addEventListener('keyup', (e) => {
  input.keys[e.code] = false;
  if (e.code === 'ShiftLeft') input.sprint = false;
});
// sound can only start after the first touch or click
addEventListener('pointerdown', initAudio, { capture: true });
addEventListener('keydown', initAudio, { capture: true });

function openMap() {
  mode = 'map';
  showScreen('bigmap');
  const c = $('bigmapCanvas');
  drawMap(c.getContext('2d'), c.width, 0, 0, 480, true);
}

const toggleSound = () => {
  const m = toggleMute();
  $('soundBtn').textContent = m ? '🔇' : '🔊';
  $('soundBtn2').textContent = `${m ? '🔇' : '🔊'} ${t('sound')}`;
};

$('menuBtn').addEventListener('click', () => { mode = 'menu'; showScreen('menu'); $('soundBtn2').textContent = `${isMuted() ? '🔇' : '🔊'} ${t('sound')}`; });
$('playMode').addEventListener('change', (event) => {
  save.playMode = event.target.value;
  persist();
  $('playModeDetail').textContent = t(save.playMode === 'relaxed' ? 'playModeRelaxedDetail' : 'playModeSurvivalDetail');
});
$('resumeBtn').addEventListener('click', () => { mode = 'play'; showScreen(null); });
$('travelBtn').addEventListener('click', () => openWorlds(P.sp));
$('changeBtn').addEventListener('click', goTitle);
$('respawnBtn').addEventListener('click', respawn);
$('minimap').addEventListener('click', openMap);
$('closeMap').addEventListener('click', () => { mode = 'play'; showScreen(null); });
$('friendsBtn').addEventListener('click', () => { sfx('click'); openFriends(); });
$('friendsBtn2').addEventListener('click', openFriends);
$('friendsBack').addEventListener('click', () => { if (P.sp) { mode = 'menu'; showScreen('menu'); } else goTitle(); });
$('createRoomBtn').addEventListener('click', createRoom);
$('joinRoomBtn').addEventListener('click', joinByCode);
$('leaveRoomBtn').addEventListener('click', leaveFriends);
$('inviteBtn').addEventListener('click', invite);
$('roomPlayBtn').addEventListener('click', roomPlay);
$('pvpToggle').addEventListener('change', (e) => { if (room?.host) { room.pvp = e.target.checked; saveRoom(); publishFarmRoom(net.room?.world ?? (P.sp ? B.id : null)); } });
$('netBadge').addEventListener('click', openFriends);
$('emoteBtn').addEventListener('click', () => $('emotes').classList.toggle('hidden'));
$('chatBtn').addEventListener('click', () => { $('chatBar').classList.toggle('hidden'); if (!$('chatBar').classList.contains('hidden')) $('chatInput').focus(); });
$('chatSend').addEventListener('click', sendChat);
$('chatInput').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') sendChat(); });
$('chatInput').addEventListener('keyup', (e) => e.stopPropagation());
$('voiceBtn').addEventListener('click', async () => {
  if (voice.on) { stopVoice(); return; }
  const ok = await startVoice();
  toast(ok ? t('voiceOn') : t('voiceNoMic'));
});
bindHold('talkBtn', () => setTalking(true), () => setTalking(false));
document.querySelectorAll('#emotes button').forEach((b) => b.addEventListener('click', () => sendEmote(b.dataset.k)));
$('shopBtn').addEventListener('click', () => { sfx('click'); openShop(); });
$('shopBack').addEventListener('click', () => { if (journalShopSpecies) openJournal(journalShopSpecies); else goTitle(); });
$('journalBtn').addEventListener('click', () => { sfx('click'); openJournal(); });
$('journalBack').addEventListener('click', goTitle);
$('worldsBack').addEventListener('click', () => { if (P.sp) { mode = 'menu'; showScreen('menu'); } else goTitle(); });
$('soundBtn').addEventListener('click', toggleSound);
let fbFrom = 'start';
const openFeedback = (from) => { fbFrom = from; mode = 'feedback'; showScreen('feedbackScreen'); renderFeedback(); };
$('fbBtn').addEventListener('click', () => openFeedback('start'));
$('fbBtn2').addEventListener('click', () => openFeedback('menu'));
setupFeedback(() => ({
  animal: P.s ? P.s.en : (save.lastAnimal || ''), level: P.sp ? animalSave(P.sp).level : undefined,
  world: B.en, coins: save.coins, owned: save.owned.length,
  device: `${/iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer'} ${innerWidth}x${innerHeight}`,
}), () => { if (fbFrom === 'menu') { mode = 'menu'; showScreen('menu'); } else goTitle(); });
$('soundBtn2').addEventListener('click', toggleSound);
document.querySelectorAll('#shopTabs button').forEach((b) => b.addEventListener('click', () => { shopFilter = b.dataset.f; renderShop(); }));
document.querySelectorAll('.langBtn, .langBtn2').forEach((b) => b.addEventListener('click', () => { toggleLang(); refreshLang(); }));
// stop the phone browser from zooming the whole page (iPhone ignores user-scalable=no)
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
{
  let lastTouch = 0; // double-tap zoom
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch < 320 && !e.target.closest('input, textarea')) e.preventDefault();
    lastTouch = now;
  }, { passive: false });
}
// reset view: camera back to normal and undo any page zoom
function resetView() {
  camZoom = 1; camPitch = 0.28;
  if (P.sp) camYaw = P.yaw;
  const vp = document.querySelector('meta[name=viewport]');
  const c = vp.content;
  vp.content = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  setTimeout(() => { vp.content = c; }, 300);
  window.scrollTo(0, 0);
}
$('viewBtn').addEventListener('click', resetView);

// quick switch: pick another animal and/or world without going back to the title screen
let swPick = null;
function openSwitcher() {
  swPick = swPick && save.owned.includes(swPick) ? swPick : P.sp;
  mode = 'switch';
  showScreen('switcher');
  renderSwitcher();
}
function renderSwitcher() {
  const ab = $('swAnimals');
  ab.innerHTML = '';
  for (const sp of SHOP_ORDER.filter((k) => save.owned.includes(k))) {
    const s = SPECIES[sp], a = animalSave(sp);
    const b = document.createElement('button');
    b.className = sp === swPick ? 'sel' : '';
    b.innerHTML = `<span class="e">${s.emoji}</span><span class="n">${nameOf(s)}</span><br><small>${t('lv')} ${a.level}</small>`;
    b.addEventListener('click', () => { swPick = sp; sfx('click'); renderSwitcher(); });
    ab.appendChild(b);
  }
  const wb = $('swWorlds');
  wb.innerHTML = '';
  const a = animalSave(swPick);
  unlockWorlds(a, false);
  const forced = room && !room.host && net.room?.world; // in a friend's room you stay in their world
  for (const id of BIOME_ORDER) {
    const w = BIOMES[id];
    const open = forced ? id === net.room.world : a.worlds.includes(id);
    const b = document.createElement('button');
    b.className = `${open ? '' : 'locked'} ${id === B.id ? 'here' : ''}`;
    b.innerHTML = `<span class="e">${open ? w.emoji : '🔒'}</span><span class="n">${nameOf(w)}</span><br><small>${id === B.id ? t('here') : open ? '' : t('reachLv', { n: w.unlock })}</small>`;
    b.addEventListener('click', () => {
      if (!open) { toast(forced ? t('roomMoved', { world: nameOf(BIOMES[net.room.world]) }) : t('reachLv', { n: w.unlock })); return; }
      sfx('click');
      travel(swPick, id);
    });
    wb.appendChild(b);
  }
}
$('switchBtn').addEventListener('click', openSwitcher);
$('customBtn').addEventListener('click', openCustomize);
$('cuDone').addEventListener('click', () => { mode = 'play'; showScreen(null); });
$('questHead').addEventListener('click', (event) => {
  const closed = $('quests').classList.toggle('closed');
  event.currentTarget.setAttribute('aria-expanded', String(!closed));
});
$('switchBack').addEventListener('click', () => { mode = 'play'; showScreen(null); });

// ================= main loop =================
await Promise.all([loadModels(), loadHuman()]);
const farmPeople = createFarmPeople(scene, world.farm, heightAt, (sp) => buildModel(sp), animate);
populate();
applyI18n();
if (room?.code) joinRoom(room.code);
{
  const inv = new URLSearchParams(location.search).get('room');
  if (inv) {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => { if (!room) { openFriends(); $('codeInput').value = cleanCode(inv); } }, 0);
  }
}
updateNetBadge();
if (pending?.sp && save.owned.includes(pending.sp)) startGame(pending.sp, pending.journalRoute ?? (pending.fromJournal ? pending.sp : null));
else goTitle();
$('loading').classList.add('hidden');

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const frameTime = clock.getDelta();
  const dt = Math.min(frameTime, 0.05);
  time += dt;
  world.update(time, dt, camera.position);
  grass.update(time, P.sp ? P.x : camera.position.x, P.sp ? P.z : camera.position.z);
  farmPeople.update(time, dt, camera.position);
  if (P.rider) updateHuman(P.rider, dt);
  ambient.update(time, dt, P.sp ? P.x : camera.position.x, P.sp ? P.z : camera.position.z);
  homeBeacon.material.opacity = 0.16 + Math.sin(time * 3) * 0.06;

  if (P.sp && mode === 'play') updatePowers(dt);
  if (P.sp && (mode === 'play' || mode === 'dead')) {
    const lx = P.x, lz = P.z;
    const previous = adventure?.flight && adventureActive() ? { x: P.x, y: P.y, z: P.z } : null;
    updatePlayer(dt);
    const moved = Math.hypot(P.x - lx, P.z - lz);
    tut.moved += moved;
    if (mode === 'play' && moved > 0 && moved < 5) {
      questEvent('move', moved);
      if (P.sprinting) questEvent('sprint', moved);
      if (P.s.type === 'water' && P.inWater) questEvent('swim', moved);
    }
    if (mode === 'play' && P.flying) questEvent('fly', dt);
    const star = mode === 'play' && P.alive ? treasures.update(time, P.x, P.y, P.z) : treasures.update(time, 1e9, 0, 1e9);
    if (star) {
      (save.treasures[B.id] ||= []).push(star.id);
      const got = 8 - treasures.left();
      save.coins += 25;
      addXp(20);
      toast(t('starFound', { a: got, b: 8 }), 'discover');
      if (got === 8) { save.coins += 300; setTimeout(() => toast(t('allStars'), 'level'), 1500); }
      persist();
      questEvent('treasure');
      renderQuests();
    }
    if (mode === 'play') {
      updateAdventure(frameTime, previous);
      updateExploration(dt);
      updateMinimap(dt);
      if (!adventureActive() && !farmFlagActive()) updateTutorial(dt);
      updateHud();
      ambientCalls(dt);
    }
  }
  npcOwner = isNpcOwner();
  if (room || (mode !== 'menu' && mode !== 'map' && mode !== 'feedback')) {
    const pls = worldPlayers();
    for (let i = npcs.length - 1; i >= 0; i--) {
      const n = npcs[i];
      if (npcOwner || n.tutorial) updateNpc(n, dt, pls); else mirrorNpc(n, dt);
    }
  }
  updatePeers(dt);
  updateFood(dt);
  updateCamera(dt);
  const showFlightFeedback = adventureAvailable() && !adventurePaused && mode === 'play' && adventure.flight;
  flightScenery?.updateCrossing(time, showFlightFeedback && !adventure.advanced);
  skyScenery?.updateCrossing(time, showFlightFeedback && adventure.advanced);
  farmFlagMarkers?.update(farmFlagActive() ? farmFlagState() : null, time);
  updateFloaters(dt);
  renderer.render(scene, camera);
}
loop();
// network messages go out on a timer so they keep flowing even if drawing slows down
setInterval(() => { netTick(0.1); npcNetTick(0.1); }, 100);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist();
    if (mode === 'play') { mode = 'menu'; showScreen('menu'); }
  }
});

// debugging hook, only when running on this computer
if (location.hostname === 'localhost') window.__dbg = { npcs, net, P, hit: (n, d) => hitNpc(n, d), save: () => save, setCam: (y) => { camYaw = y; }, treasures: () => treasures, eat: () => doAct(), get owner() { return npcOwner; } };
