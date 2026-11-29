import * as THREE from 'three';
import { buildWorld, heightAt, WATERS, ZONES, HOMES, WORLD_R, groundColorAt } from './world.js';
import { SPECIES, buildModel, animate, flash } from './models.js';
import { t, toggleLang, applyI18n, nameOf } from './i18n.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const lerpAngle = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

// ================= renderer / scene =================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
const SKY_FOG = new THREE.Color(0xc4dcec);
const WATER_FOG = new THREE.Color(0x1f5f6e);
scene.fog = new THREE.Fog(SKY_FOG, 70, 260);
scene.background = SKY_FOG.clone();

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
scene.add(new THREE.HemisphereLight(0xdcecff, 0x4f5f33, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// sky dome with a soft gradient and a glowing sun
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: new THREE.Vector3(0.5, 0.7, 0.35).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(vec3(0.77,0.86,0.93), vec3(0.30,0.55,0.86), pow(h, 0.6));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0,0.9,0.7) * (pow(s, 600.0) * 2.0 + pow(s, 8.0) * 0.18);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
);
scene.add(sky);

const world = buildWorld(scene);

// glowing marker above the current animal's home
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

// ================= save data =================
const SAVE_KEY = 'animal-survival-save-v1';
const CELL = 20, GRID = 25; // exploration grid (500 m / 20 m)
let save;
try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { save = null; }
if (!save) save = { coins: 0, explored: '0'.repeat(GRID * GRID), zones: [], animals: {} };
const animalSave = (sp) => (save.animals[sp] ||= { level: 1, xp: 0, lives: 5, homeFound: false, tutorialDone: false });
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

// ================= state =================
let mode = 'title'; // title | play | menu | dead | map
const P = {
  sp: null, s: null, m: null, x: 0, y: 0, z: 0, yaw: 0, vy: 0,
  hp: 100, maxHp: 100, hunger: 100, thirst: 100, stamina: 100,
  flying: false, dashT: 0, atkCd: 0, dive: null, eatT: 0, lungeT: 0, invuln: 0,
  scale: 0.55, alive: true, speedNow: 0, inWater: false, warnT: 0,
};
let camYaw = 0, camPitch = 0.28;
const npcs = [];
let lastTarget = null;
let time = 0;

const input = { jx: 0, jy: 0, up: false, down: false, sprint: false, keys: {} };

// ================= helpers =================
const stageOf = (lv) => (lv <= 2 ? 'baby' : lv <= 5 ? 'young' : 'adult');
const scaleOf = (lv) => (lv <= 2 ? 0.55 : lv <= 5 ? 0.78 : 1);
const xpNeed = (lv) => 40 + lv * 30;
const levelMult = () => 1 + 0.15 * (animalSave(P.sp).level - 1);

function toast(msg) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  $('toasts').appendChild(d);
  setTimeout(() => d.remove(), 3000);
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

function pushOutOfTrees(o, radius) {
  for (const tr of world.trees) {
    const dx = o.x - tr.x, dz = o.z - tr.z;
    const min = tr.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      o.x = tr.x + (dx / d) * min;
      o.z = tr.z + (dz / d) * min;
    }
  }
}

// ================= NPCs =================
function validFor(s, x, z) {
  if (Math.hypot(x, z) > WORLD_R - 8) return false;
  const h = heightAt(x, z);
  if (s.type === 'land') return h > 0.4 && h < 40;
  if (s.type === 'water') return h < -1.1;
  return h < 60;
}

function randomSpot(s, minDistFromPlayer = 40) {
  for (let i = 0; i < 80; i++) {
    let x, z;
    if (s.type === 'water') {
      const w = Math.random() < 0.7 ? WATERS[0] : WATERS[1 + Math.floor(Math.random() * 2)];
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * w.r * 0.7;
      x = w.x + Math.cos(a) * d; z = w.z + Math.sin(a) * d;
    } else if (s.zone && Math.random() < 0.7) {
      const zn = ZONES.find((q) => q.id === s.zone);
      const a = Math.random() * 6.28, d = Math.random() * zn.r;
      x = zn.x + Math.cos(a) * d; z = zn.z + Math.sin(a) * d;
    } else {
      x = rand(-190, 190); z = rand(-190, 190);
    }
    if (!validFor(s, x, z)) continue;
    if (P.sp && Math.hypot(x - P.x, z - P.z) < minDistFromPlayer) continue;
    return { x, z };
  }
  return null;
}

function spawnNpc(sp, at) {
  const s = SPECIES[sp];
  const spot = at || randomSpot(s);
  if (!spot) return null;
  const m = buildModel(sp);
  scene.add(m.root);
  const h = heightAt(spot.x, spot.z);
  const n = {
    sp, s, m, x: spot.x, z: spot.z, yaw: Math.random() * 6.28,
    y: s.type === 'water' ? clamp(h + 1.5, h + 0.4, -0.6) : s.type === 'sky' ? Math.max(h, 0) + rand(14, 24) : h,
    hp: s.hp, maxHp: s.hp, tx: spot.x, tz: spot.z, ty: 0, timer: 0, idle: false,
    atkCd: 0, provoked: 0, hitT: 0, flashT: 0, lungeT: 0, dead: false, deadT: 0, v: 0, tutorial: false,
  };
  n.ty = n.y;
  npcs.push(n);
  return n;
}

function populate() {
  for (const sp in SPECIES) {
    const s = SPECIES[sp];
    if (!s.ai) continue;
    for (let i = 0; i < s.count; i++) spawnNpc(sp);
  }
}

function playerReachableBy(s) {
  if (!P.alive || mode !== 'play') return false;
  const g = heightAt(P.x, P.z);
  const inWater = g < -0.4 && P.y < 0.3;
  const high = P.y - Math.max(g, 0) > 3;
  if (s.type === 'land') return !inWater && !high;
  if (s.type === 'water') return inWater;
  return P.s.type === 'sky' || !inWater; // hawks can swoop on anything on land
}

function updateNpc(n, dt) {
  const s = n.s, m = n.m;
  if (n.dead) {
    n.deadT += dt;
    m.root.rotation.z = Math.min(Math.PI / 2, n.deadT * 4);
    if (s.type === 'sky') n.y = Math.max(heightAt(n.x, n.z) + 0.2, n.y - 18 * dt);
    if (s.type === 'water') n.y = Math.min(-0.2, n.y + dt * 0.8);
    m.root.position.set(n.x, n.y, n.z);
    if (n.deadT > 4) {
      scene.remove(m.root);
      npcs.splice(npcs.indexOf(n), 1);
      if (!n.tutorial) setTimeout(() => spawnNpc(n.sp), 15000);
    }
    return;
  }
  n.atkCd -= dt; n.provoked -= dt; n.hitT -= dt; n.timer -= dt; n.lungeT -= dt;
  if (n.flashT > 0) { n.flashT -= dt; if (n.flashT <= 0) flash(m, false); }

  const dx = P.x - n.x, dz = P.z - n.z;
  const dist = Math.hypot(dx, dz);
  const dist3 = Math.hypot(dx, P.y - n.y, dz);
  const far = dist > 160;
  m.root.visible = !far;

  let behaviour = 'wander', spd = s.speed * 0.3;
  const playing = mode === 'play' && P.alive;
  if (s.ai === 'flee' && playing && (dist < 9 || n.provoked > 0) && dist < 35) { behaviour = 'flee'; spd = s.speed; }
  else if (s.ai === 'defend' && n.provoked > 0 && playing && playerReachableBy(s) && dist < 45) { behaviour = 'chase'; spd = s.speed * 0.95; }

  let tx, tz;
  if (behaviour === 'chase') { tx = P.x; tz = P.z; }
  else if (behaviour === 'flee') { tx = n.x - dx; tz = n.z - dz; }
  else {
    if (n.timer <= 0 || Math.hypot(n.tx - n.x, n.tz - n.z) < 1.5) {
      const r = s.type === 'sky' ? 60 : 22;
      for (let i = 0; i < 8; i++) {
        const x = n.x + rand(-r, r), z = n.z + rand(-r, r);
        if (validFor(s, x, z)) { n.tx = x; n.tz = z; break; }
      }
      n.timer = rand(4, 10);
      n.idle = s.type !== 'sky' && Math.random() < 0.4;
      n.ty = s.type === 'water' ? rand(-4, -0.8) : s.type === 'sky' ? rand(14, 26) : 0;
    }
    tx = n.tx; tz = n.tz;
    if (n.idle) spd = 0;
  }

  const reach = s.radius + (P.s ? P.s.radius * P.scale : 0.5) + 0.6;
  let moving = false;
  const ddx = tx - n.x, ddz = tz - n.z;
  if (Math.hypot(ddx, ddz) > 0.2 && spd > 0 && !(behaviour === 'chase' && dist3 < reach)) {
    n.yaw = lerpAngle(n.yaw, Math.atan2(ddx, ddz), 1 - Math.exp(-6 * dt));
    const nx = n.x + Math.sin(n.yaw) * spd * dt, nz = n.z + Math.cos(n.yaw) * spd * dt;
    if (validFor(s, nx, nz)) { n.x = nx; n.z = nz; moving = true; }
    else { n.timer = 0; n.yaw += 1.5; }
  }
  if (s.type === 'land' && !far) pushOutOfTrees(n, s.radius);
  n.v = moving ? spd : 0;

  const g = heightAt(n.x, n.z);
  if (s.type === 'land') n.y = g;
  else if (s.type === 'water') {
    const want = behaviour === 'chase' ? P.y : n.ty;
    n.y += (clamp(want, g + 0.4, -0.5) - n.y) * Math.min(1, dt * 2);
    n.y = clamp(n.y, g + 0.35, -0.4);
  } else {
    const want = behaviour === 'chase' ? P.y + 0.6 : Math.max(g, 0) + n.ty;
    n.y += (want - n.y) * Math.min(1, dt * (behaviour === 'chase' ? 3 : 0.8));
    n.y = Math.max(n.y, g + 0.5);
  }

  if (behaviour === 'chase' && dist3 < reach + 0.4 && n.atkCd <= 0) {
    n.atkCd = 1.3;
    n.lungeT = 0.3;
    damagePlayer(s.atk);
  }

  if (!far) {
    m.root.position.set(n.x, n.y, n.z);
    m.root.rotation.y = n.yaw;
    animate(m, { dt, v: n.v, flying: s.type === 'sky' && n.y - g > 1, swimming: true, eating: n.idle && s.diet === 'plant' && s.type === 'land', lunge: n.lungeT > 0 ? 1 : 0, t: time });
  }
}

function hitNpc(n, dmg) {
  dmg = Math.round(dmg);
  n.hp -= dmg;
  n.hitT = 4;
  n.provoked = 25;
  n.flashT = 0.15;
  flash(n.m, true);
  lastTarget = n;
  // small knockback
  const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz) || 1;
  const kx = n.x + (dx / d) * 0.8, kz = n.z + (dz / d) * 0.8;
  if (validFor(n.s, kx, kz)) { n.x = kx; n.z = kz; }
  floatText(`-${dmg}`, new THREE.Vector3(n.x, n.y + 1.5 * (n.s.radius + 0.5), n.z), '#ffd54f');
  if (n.hp <= 0) {
    n.dead = true;
    flash(n.m, false);
    save.coins += n.s.coins;
    floatText(`+${n.s.coins} 🪙`, new THREE.Vector3(n.x, n.y + 2.4, n.z), '#ffe082');
    addXp(n.s.xp);
    tutEvent('attack');
    persist();
  }
}

// ================= player =================
function spawnPointFor(sp) {
  const a = animalSave(sp);
  if (a.homeFound) {
    const H = HOMES[sp];
    if (sp === 'parrot') return { x: H.x, y: heightAt(H.x, H.z + 2), z: H.z + 2 };
    return { x: H.x, y: H.y, z: H.z };
  }
  if (SPECIES[sp].type === 'water') return { x: 48, y: -2, z: 26 };
  return { x: 0, y: heightAt(0, 4), z: 4 };
}

function startGame(sp) {
  if (P.m) scene.remove(P.m.root);
  P.sp = sp; P.s = SPECIES[sp];
  P.m = buildModel(sp);
  scene.add(P.m.root);
  const a = animalSave(sp);
  P.scale = scaleOf(a.level);
  const sp0 = spawnPointFor(sp);
  Object.assign(P, { x: sp0.x, y: sp0.y, z: sp0.z, vy: 0, yaw: 0, flying: false, dive: null, eatT: 0, dashT: 0, alive: true });
  P.maxHp = Math.round(P.s.hp * levelMult());
  P.hp = P.maxHp; P.hunger = 85; P.thirst = 85; P.stamina = 100;
  camYaw = P.yaw;
  // keep the start calm: move wild animals away from the spawn point
  for (const n of npcs) {
    if (!n.dead && Math.hypot(n.x - P.x, n.z - P.z) < 25) {
      const s = randomSpot(n.s);
      if (s) { n.x = s.x; n.z = s.z; n.tx = s.x; n.tz = s.z; }
    }
  }
  mode = 'play';
  showScreen(null);
  $('hud').classList.remove('hidden');
  setupButtons();
  if (!a.tutorialDone) startTutorial();
  else hideTutorial();
  updateHud(true);
}

function damagePlayer(dmg) {
  if (!P.alive || P.invuln > 0) return;
  P.hp -= dmg;
  P.invuln = 0.35;
  $('vignette').style.opacity = '1';
  setTimeout(() => ($('vignette').style.opacity = '0'), 220);
  floatText(`-${Math.round(dmg)}`, new THREE.Vector3(P.x, P.y + 1.6 * P.scale + 0.6, P.z), '#ff6b6b');
  if (navigator.vibrate) navigator.vibrate(40);
  if (P.hp <= 0) die();
}

function addXp(x) {
  const a = animalSave(P.sp);
  a.xp += x;
  while (a.xp >= xpNeed(a.level) && a.level < 30) {
    a.xp -= xpNeed(a.level);
    const before = stageOf(a.level);
    a.level++;
    const bonus = 10 * a.level;
    save.coins += bonus;
    P.maxHp = Math.round(P.s.hp * levelMult());
    P.hp = P.maxHp;
    toast(`${t('levelUp', { n: a.level })}  +${bonus} 🪙`);
    const after = stageOf(a.level);
    if (after !== before) setTimeout(() => toast(after === 'young' ? t('grewYoung') : t('grewAdult')), 900);
  }
  persist();
}

function die() {
  if (!P.alive) return;
  P.alive = false;
  P.flying = false; P.dive = null;
  const a = animalSave(P.sp);
  a.lives--;
  let over = false;
  if (a.lives <= 0) { over = true; a.level = 1; a.xp = 0; a.lives = 5; }
  persist();
  setTimeout(() => {
    $('deadTitle').textContent = over ? t('gameOver') : t('youDied');
    $('deadText').textContent = over ? t('gameOverText') : t('livesLeft', { n: a.lives });
    mode = 'dead';
    showScreen('dead');
  }, 1200);
}

function respawn() {
  const a = animalSave(P.sp);
  const sp0 = spawnPointFor(P.sp);
  Object.assign(P, { x: sp0.x, y: sp0.y, z: sp0.z, vy: 0, alive: true, flying: false, dive: null, eatT: 0, dashT: 0, invuln: 2 });
  P.scale = scaleOf(a.level);
  P.maxHp = Math.round(P.s.hp * levelMult());
  P.hp = P.maxHp; P.hunger = 75; P.thirst = 75; P.stamina = 100;
  P.m.root.rotation.z = 0;
  for (const n of npcs) n.provoked = 0;
  mode = 'play';
  showScreen(null);
  updateHud(true);
}

function canEat() {
  if (!P.alive || P.flying) return false;
  const g = heightAt(P.x, P.z);
  if (P.s.type === 'land') return g > 1.2 && g < 30;
  if (P.s.type === 'sky') return P.y - g < 1.5 && world.bushes.some((b) => Math.hypot(b.x - P.x, b.z - P.z) < 2.6);
  return P.inWater && world.plants.some((p) => Math.hypot(p.x - P.x, p.z - P.z) < 2.5);
}
function canDrink() {
  if (!P.alive || P.flying || P.s.type === 'water') return false;
  return P.y - heightAt(P.x, P.z) < 1.5 && nearWater(P.x, P.z, 2.2 + P.s.radius);
}

function doAct() {
  if (P.eatT > 0 || !P.alive) return;
  const e = canEat(), d = canDrink();
  if (!e && !d) return;
  const drink = d && (!e || P.thirst < P.hunger);
  P.eatT = 0.9;
  if (drink) { P.thirst = Math.min(100, P.thirst + 30); tutEvent('drink'); }
  else { P.hunger = Math.min(100, P.hunger + 25); tutEvent('eat'); }
}

function doSpecial() {
  if (!P.alive) return;
  const s = P.s;
  if (s.type === 'sky') {
    if (P.flying) { P.flying = false; }
    else if (P.stamina > 10) { P.flying = true; P.y += 1.5; tutEvent('special'); }
    else toast(t('tooTired'));
  } else if (s.type === 'water') {
    if (P.stamina >= 20 && P.dashT <= 0) { P.dashT = 0.7; P.stamina -= 20; tutEvent('special'); }
  }
  setupButtons();
}

function attack() {
  if (!P.alive || P.atkCd > 0 || P.eatT > 0) return;
  const s = P.s;
  P.atkCd = 0.55;
  P.lungeT = 0.3;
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
    if (d > reach || Math.abs(dy) > 2 + n.s.radius) continue;
    const facing = d < 0.8 ? 1 : (dx * fx + dz * fz) / d;
    if (facing < 0.2) continue;
    const score = d - facing;
    if (score < bs) { bs = score; best = n; }
  }
  if (best) {
    const sprinting = s.type === 'land' && input.sprint && P.speedNow > 8;
    const mult = sprinting ? 1.8 : P.dashT > 0 ? 1.6 : 1;
    hitNpc(best, atk * mult * rand(0.9, 1.1));
  }
}

function updatePlayer(dt) {
  const s = P.s, m = P.m;
  const a = animalSave(P.sp);
  const targetScale = scaleOf(a.level);
  P.scale += (targetScale - P.scale) * Math.min(1, dt * 1.5);

  if (!P.alive) {
    m.root.rotation.z = Math.min(Math.PI / 2, m.root.rotation.z + dt * 3);
    m.root.position.set(P.x, P.y, P.z);
    return;
  }

  P.atkCd -= dt; P.invuln -= dt; P.lungeT -= dt; P.warnT -= dt;
  if (P.eatT > 0) P.eatT -= dt;

  // ----- input direction relative to camera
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
  P.inWater = g0 < -0.4;
  const grow = (P.scale - 0.55) / 0.45;
  let speed = s.speed * (0.8 + 0.2 * grow);
  let usingStamina = false;

  if (s.type === 'land' && input.sprint && mag > 0.2 && P.stamina > 0 && !P.inWater) {
    speed = s.sprint * (0.8 + 0.2 * grow);
    P.stamina -= 16 * dt;
    usingStamina = true;
    if (P.speedNow > 8) tutEvent('special');
  }
  if (s.type === 'sky' && P.flying) {
    speed = s.flySpeed;
    P.stamina -= 2.2 * dt;
    usingStamina = true;
    if (P.stamina <= 0) { P.stamina = 0; P.flying = false; toast(t('tooTired')); setupButtons(); }
  }
  if (s.type === 'water') {
    if (P.dashT > 0) { speed = s.dash; P.dashT -= dt; usingStamina = true; }
    if (!P.inWater) speed *= 0.3;
  }
  if (s.type !== 'water' && P.inWater && !P.flying) speed *= 0.45; // paddling in deep water
  if (!usingStamina) P.stamina = Math.min(100, P.stamina + 14 * dt);
  P.stamina = Math.max(0, P.stamina);

  // ----- dive attack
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
    // land animals cannot walk from the shore into deep water
    if (s.type !== 'water' && !P.flying && nh < -0.7 && g0 >= -0.7) ok = false;
    // too steep to climb (unless flying)
    if (!(s.type === 'sky' && P.flying) && nh - g0 > step * 1.6 + 0.05 && nh > 1) ok = false;
    if (ok) {
      P.x = nx; P.z = nz;
      if (!(P.flying && P.y - nh > 6) && !(s.type === 'water' && P.inWater)) pushOutOfTrees(P, s.radius * P.scale);
    }
    P.yaw = lerpAngle(P.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt));
    P.speedNow = ok ? speed * mag : 0;
  } else P.speedNow = 0;

  // ----- vertical movement
  const g = heightAt(P.x, P.z);
  P.inWater = g < -0.4;
  let v = 0;
  if (input.up || k.Space) v += 1;
  if (input.down || k.ShiftLeft && s.type !== 'land') v -= 1;
  if (s.type === 'sky' && P.flying) {
    if (!P.dive) P.y += v * 9 * dt;
    const floor = Math.max(g, 0.2) + 0.4;
    if (P.y <= floor + 0.05 && v < 0) { P.flying = false; setupButtons(); }
    P.y = clamp(P.y, floor, Math.max(g, 0) + 70);
  } else if (s.type === 'water' && P.inWater) {
    P.y += v * 5 * dt;
    P.y = clamp(P.y, g + 0.3 * P.scale + 0.15, -0.35);
    P.vy = 0;
  } else {
    const floor = s.type !== 'water' && g < -0.4 ? -0.35 * P.scale : g; // float on deep water
    P.vy -= 30 * dt;
    P.y += P.vy * dt;
    if (P.y <= floor) { P.y = floor; P.vy = 0; }
  }

  // ----- survival
  P.hunger -= dt * 0.33;
  if (s.type === 'water') {
    if (P.inWater) P.thirst = Math.min(100, P.thirst + 25 * dt);
    else {
      P.thirst -= 11 * dt;
      if (P.warnT <= 0) { toast(t('outOfWater')); P.warnT = 6; }
    }
  } else P.thirst -= dt * 0.42;
  P.hunger = Math.max(0, P.hunger);
  P.thirst = Math.max(0, P.thirst);
  if (P.hunger <= 0 || P.thirst <= 0) {
    P.hp -= (s.type === 'water' && !P.inWater ? 10 : 2) * dt;
    if (P.warnT <= 0) { toast(P.hunger <= 0 ? t('hungry') : t('thirsty')); P.warnT = 8; }
    if (P.hp <= 0) die();
  } else if (P.hunger > 30 && P.thirst > 30) {
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.008 * dt);
  }
  // home: safe place, heal quickly
  const H = HOMES[P.sp];
  const homeD = Math.hypot(P.x - H.x, P.y - H.y, P.z - H.z);
  if (homeD < H.r) {
    if (!a.homeFound) {
      a.homeFound = true;
      save.coins += 50;
      toast(t('homeFound'));
      tutEvent('home');
      persist();
    }
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.08 * dt);
  }

  // ----- model
  m.root.scale.setScalar(P.scale);
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.y = P.yaw;
  m.root.rotation.z = 0;
  m.root.rotation.x = P.dive ? 0.7 : P.flying ? -v * 0.25 : 0;
  animate(m, {
    dt, v: P.speedNow, flying: P.flying || !!P.dive, diving: !!P.dive, swimming: s.type !== 'water' || P.inWater,
    eating: P.eatT > 0, lunge: P.lungeT > 0 ? 1 : 0, t: time,
  });
}

// ================= camera =================
const camTarget = new THREE.Vector3();
let titleAngle = 0;
function updateCamera(dt) {
  if (mode === 'title') {
    titleAngle += dt * 0.05;
    const cx = Math.sin(titleAngle) * 70, cz = Math.cos(titleAngle) * 70;
    camera.position.set(cx, heightAt(cx, cz) + 22, cz);
    camera.lookAt(20, 4, 10);
  } else {
    const s = P.s;
    const eye = (s.eye + 0.4) * P.scale;
    camTarget.set(P.x, P.y + eye, P.z);
    const dist = 2.8 + 4.2 * P.scale * (s.type === 'land' ? 1.3 : 0.9) + (P.flying ? 3 : 0);
    const cp = Math.cos(camPitch);
    let cx = P.x - Math.sin(camYaw) * cp * dist;
    let cz = P.z - Math.cos(camYaw) * cp * dist;
    let cy = camTarget.y + Math.sin(camPitch) * dist;
    cy = Math.max(cy, heightAt(cx, cz) + 0.5);
    _v.set(cx, cy, cz);
    camera.position.lerp(_v, 1 - Math.exp(-10 * dt));
    camera.lookAt(camTarget);
  }
  // underwater look
  const under = camera.position.y < 0.05 && heightAt(camera.position.x, camera.position.z) < 0;
  scene.fog.color.copy(under ? WATER_FOG : SKY_FOG);
  scene.background.copy(scene.fog.color);
  scene.fog.near = under ? 1 : 70;
  scene.fog.far = under ? 38 : 260;
  sky.visible = !under;

  const fx = mode === 'title' ? 20 : P.x, fz = mode === 'title' ? 10 : P.z, fy = mode === 'title' ? 4 : P.y;
  sun.position.set(fx + 50, fy + 70, fz + 35);
  sun.target.position.set(fx, fy, fz);
  sky.position.copy(camera.position);
}

// ================= exploration & minimap =================
const ZONE_COINS = 20;
let exploreT = 0;
function updateExploration(dt) {
  exploreT -= dt;
  if (exploreT > 0) return;
  exploreT = 0.4;
  const cx = Math.floor((P.x + 250) / CELL), cz = Math.floor((P.z + 250) / CELL);
  let changed = false;
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const x = cx + ox, z = cz + oz;
    if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
    const i = z * GRID + x;
    if (save.explored[i] === '0') {
      save.explored = save.explored.slice(0, i) + '1' + save.explored.slice(i + 1);
      if (ox === 0 && oz === 0) save.coins += 1;
      changed = true;
    }
  }
  for (const zn of ZONES) {
    if (!save.zones.includes(zn.id) && Math.hypot(P.x - zn.x, P.z - zn.z) < zn.r) {
      save.zones.push(zn.id);
      save.coins += ZONE_COINS;
      toast(t('newPlace', { name: nameOf(zn), c: ZONE_COINS }));
      changed = true;
    }
  }
  if (changed) persist();
}

// pre-render the world map once (1 px = 2 m)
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
  // span = metres shown across
  const k = size / span;
  const ox = cx - span / 2, oz = cz - span / 2;
  ctx.fillStyle = '#1a2a1d';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(baseMap, (ox + 250) / 2, (oz + 250) / 2, span / 2, span / 2, 0, 0, size, size);
  ctx.fillStyle = 'rgba(20,28,22,0.88)';
  for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
    if (save.explored[z * GRID + x] === '1') continue;
    const wx = x * CELL - 250, wz = z * CELL - 250;
    ctx.fillRect((wx - ox) * k - 0.5, (wz - oz) * k - 0.5, CELL * k + 1, CELL * k + 1);
  }
  const H = HOMES[P.sp];
  const a = animalSave(P.sp);
  if (a.homeFound || !a.tutorialDone) {
    ctx.font = `${Math.round(size / 11)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏠', (H.x - ox) * k, (H.z - oz) * k);
  }
  if (labels) {
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 3;
    for (const zn of ZONES) {
      if (!save.zones.includes(zn.id)) continue;
      const x = (zn.x - ox) * k, y = (zn.z - oz) * k;
      ctx.strokeText(nameOf(zn), x, y + 18);
      ctx.fillText(nameOf(zn), x, y + 18);
    }
  }
  // player arrow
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
  // nearby animals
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
  const a = animalSave(P.sp);
  $('lvText').textContent = `${P.s.emoji} ${t('lv')} ${a.level} · ${t(stageOf(a.level))}`;
  setBar('xpBar', (a.xp / xpNeed(a.level)) * 100);
  setBar('hpBar', (P.hp / P.maxHp) * 100);
  setBar('foodBar', P.hunger);
  setBar('waterBar', P.thirst);
  setBar('stamBar', P.stamina);
  $('lives').textContent = '❤️'.repeat(a.lives) + '🖤'.repeat(5 - a.lives);
  $('coinNum').textContent = save.coins;

  const act = $('btnAct');
  const e = canEat(), d = canDrink();
  act.classList.toggle('hidden', !(e || d));
  act.textContent = d && (!e || P.thirst < P.hunger) ? t('drink') : t('eat');

  const ud = (P.s.type === 'sky' && P.flying) || (P.s.type === 'water' && P.inWater);
  $('btnUp').classList.toggle('hidden', !ud);
  $('btnDown').classList.toggle('hidden', !ud);
  const atk = $('btnAttack');
  atk.textContent = P.s.type === 'sky' && P.flying ? t('dive') : P.s.type === 'land' && input.sprint ? t('charge') : P.dashT > 0 ? t('tailSlap') : t(P.s.attack);

  // home compass
  const H = HOMES[P.sp];
  const showCompass = !a.homeFound && (a.tutorialDone || tut.steps[tut.i] === 'home');
  $('compass').classList.toggle('hidden', !showCompass);
  homeBeacon.visible = showCompass;
  if (showCompass) {
    const rel = Math.atan2(H.x - P.x, H.z - P.z) - camYaw;
    $('compassArrow').style.transform = `rotate(${-rel}rad)`;
    $('compassText').textContent = `${Math.round(Math.hypot(H.x - P.x, H.z - P.z))} m`;
    homeBeacon.position.set(H.x, H.y + 20, H.z);
  }

  // target health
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
  const sp = $('btnSpecial');
  sp.textContent = s.type === 'sky' ? (P.flying ? t('landBtn') : t('fly')) : s.type === 'land' ? t('sprint') : t('dash');
  updateHud(true);
}

// ================= tutorial =================
const tut = { steps: [], i: 0, moved: 0, looked: 0, landT: 0 };
function startTutorial() {
  const type = P.s.type;
  tut.steps = ['move', 'look', 'special', type === 'water' ? 'land' : 'drink', 'eat', 'attack', 'home'];
  tut.i = 0; tut.moved = 0; tut.looked = 0; tut.landT = 0;
  $('tutorial').classList.remove('hidden');
  showTutStep();
}
function hideTutorial() {
  tut.steps = [];
  $('tutorial').classList.add('hidden');
}
function tutText(step) {
  const type = P.s.type;
  if (['special', 'eat', 'home'].includes(step)) return t(`tut_${step}_${type}`);
  return t(`tut_${step}`);
}
function showTutStep() {
  const step = tut.steps[tut.i];
  if (!step) return;
  $('tutStep').textContent = t('step', { i: tut.i + 1, n: tut.steps.length });
  $('tutText').textContent = tutText(step);
  if (step === 'attack') {
    // a harmless animal appears in front of the player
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
    const a = animalSave(P.sp);
    a.tutorialDone = true;
    save.coins += 30;
    persist();
    setTimeout(() => toast(t('tutDone')), 1200);
    hideTutorial();
  } else showTutStep();
}
function updateTutorial(dt) {
  const step = tut.steps[tut.i];
  if (!step) return;
  if (step === 'move' && tut.moved > 8) tutEvent('move');
  if (step === 'look' && tut.looked > 120) tutEvent('look');
  if (step === 'land') { tut.landT += dt; if (tut.landT > 7) tutEvent('land'); }
  // skip "home" if found earlier by accident
  if (step === 'home' && animalSave(P.sp).homeFound) tutEvent('home');
}

// ================= screens =================
function showScreen(id) {
  for (const s of ['start', 'menu', 'dead', 'bigmap']) $(s).classList.toggle('hidden', s !== id);
}

function renderCards() {
  const box = $('cards');
  box.innerHTML = '';
  for (const sp of ['parrot', 'horse', 'goldfish']) {
    const s = SPECIES[sp], a = animalSave(sp);
    const b = document.createElement('button');
    b.className = 'card';
    b.innerHTML = `<div class="emoji">${s.emoji}</div><div class="name">${nameOf(s)}</div>
      <div class="type ${s.type}">${t(s.type)}</div>
      <div class="info">${t('lv')} ${a.level} · ${t(stageOf(a.level))}<br>${'❤️'.repeat(a.lives)}</div>`;
    b.addEventListener('click', () => startGame(sp));
    box.appendChild(b);
  }
  $('startCoins').textContent = save.coins;
}

function goTitle() {
  mode = 'title';
  if (P.m) { scene.remove(P.m.root); P.m = null; }
  P.sp = null;
  hideTutorial();
  $('hud').classList.add('hidden');
  renderCards();
  showScreen('start');
}

function refreshLang() {
  applyI18n();
  renderCards();
  if (P.sp) {
    setupButtons();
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
bindHold('btnAct', doAct);
bindHold('btnSpecial', () => { if (P.s.type === 'land') input.sprint = true; else doSpecial(); }, () => { input.sprint = false; });
bindHold('btnUp', () => (input.up = true), () => (input.up = false));
bindHold('btnDown', () => (input.down = true), () => (input.down = false));

// joystick
{
  const zone = $('joyZone'), base = $('joyBase'), knob = $('joyKnob');
  let id = null, bx = 0, by = 0;
  const R = 50;
  const home = () => { base.style.left = ''; base.style.top = ''; base.style.bottom = ''; };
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
    home();
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
}

// drag anywhere else on the screen to look around
{
  const looks = new Map();
  canvas.addEventListener('pointerdown', (e) => { looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const p = looks.get(e.pointerId);
    if (!p || mode !== 'play') return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    camYaw -= dx * 0.006;
    camPitch = clamp(camPitch + dy * 0.004, -0.15, 1.2);
    tut.looked += Math.abs(dx) + Math.abs(dy);
  });
  const end = (e) => looks.delete(e.pointerId);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

// keyboard (for testing on a computer)
addEventListener('keydown', (e) => {
  input.keys[e.code] = true;
  if (mode !== 'play') return;
  if (e.code === 'KeyJ') attack();
  if (e.code === 'KeyE') doAct();
  if (e.code === 'KeyF') doSpecial();
  if (e.code === 'ShiftLeft' && P.s.type === 'land') input.sprint = true;
  if (e.code === 'KeyM') openMap();
});
addEventListener('keyup', (e) => {
  input.keys[e.code] = false;
  if (e.code === 'ShiftLeft') input.sprint = false;
});

function openMap() {
  mode = 'map';
  showScreen('bigmap');
  const c = $('bigmapCanvas');
  drawMap(c.getContext('2d'), c.width, 0, 0, 480, true);
}

$('menuBtn').addEventListener('click', () => { mode = 'menu'; showScreen('menu'); });
$('resumeBtn').addEventListener('click', () => { mode = 'play'; showScreen(null); });
$('changeBtn').addEventListener('click', goTitle);
$('respawnBtn').addEventListener('click', respawn);
$('minimap').addEventListener('click', openMap);
$('closeMap').addEventListener('click', () => { mode = 'play'; showScreen(null); });
document.querySelectorAll('.langBtn, .langBtn2').forEach((b) => b.addEventListener('click', () => { toggleLang(); refreshLang(); }));
document.addEventListener('gesturestart', (e) => e.preventDefault()); // stop iOS pinch zoom

// ================= main loop =================
populate();
applyI18n();
goTitle();

const clock = new THREE.Clock();
let lastX = 0, lastZ = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  world.update(time);
  homeBeacon.material.opacity = 0.16 + Math.sin(time * 3) * 0.06;

  if (P.sp && (mode === 'play' || mode === 'dead')) {
    lastX = P.x; lastZ = P.z;
    updatePlayer(dt);
    tut.moved += Math.hypot(P.x - lastX, P.z - lastZ);
    if (mode === 'play') {
      updateExploration(dt);
      updateMinimap(dt);
      updateTutorial(dt);
      updateHud();
    }
  }
  if (mode === 'title' || mode === 'play' || mode === 'dead') {
    for (let i = npcs.length - 1; i >= 0; i--) updateNpc(npcs[i], dt);
  }
  updateCamera(dt);
  updateFloaters(dt);
  renderer.render(scene, camera);
}
loop();

// save when the page is hidden (switching apps on a phone)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist();
    if (mode === 'play') { mode = 'menu'; showScreen('menu'); }
  }
});
