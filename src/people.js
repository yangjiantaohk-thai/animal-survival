// People: farmers who walk and work around Sunny Farm, riders on horseback, and an
// optional rider on the player's own horse. Uses the CC0 "Animated Human" by Quaternius.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

let src = null;
export async function loadHuman() {
  try {
    const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL || './'}models/human.glb`);
    src = { scene: g.scene, clips: g.animations };
  } catch (e) {
    console.warn('human model failed to load', e);
  }
}
export const hasHuman = () => !!src;

// [shirt, trousers, hair, skin]
const OUTFITS = [
  [0x3d6fb6, 0x3a3a48, 0x3a2a1a, 0xe8c4a0], [0xb6463d, 0x4a5a7a, 0x1a1410, 0xc99a72], [0x4c8a3d, 0x6a5040, 0x8a5a2a, 0xf0d0b0],
  [0xe0c040, 0x2f3f5f, 0xd8b060, 0xe8c4a0], [0x7a4fb0, 0x3a3a3a, 0x2a1a10, 0x8a5a3a], [0xf2f2f2, 0x5a3a2a, 0x3a2a1a, 0xf0d0b0],
];
// paint clothes onto the plain mannequin: colour each vertex by its height and side
const outfitGeo = {};
function dressedGeometry(geo, i, shirtHex) {
  const key = `${i}:${shirtHex ?? ''}`;
  if (outfitGeo[key]) return outfitGeo[key];
  const g = geo.clone();
  g.computeBoundingBox();
  const bb = g.boundingBox, H = bb.max.y - bb.min.y, W = bb.max.x - bb.min.x;
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const [shirt, pants, hair, skin] = OUTFITS[i % OUTFITS.length].map((c) => new THREE.Color(c));
  if (shirtHex != null) shirt.setHex(shirtHex);
  const shoe = new THREE.Color(0x2a1d14);
  for (let k = 0; k < p.count; k++) {
    const y = (p.getY(k) - bb.min.y) / H, x = Math.abs(p.getX(k) - (bb.min.x + bb.max.x) / 2) / (W / 2);
    let c = pants;
    if (y < 0.06) c = shoe;
    else if (y > 0.93) c = hair;
    else if (y > 0.82) c = skin;
    else if (y > 0.47) c = x > 0.72 ? skin : shirt;           // hands stick out sideways in the T-pose
    col.set([c.r, c.g, c.b], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return (outfitGeo[key] = g);
}
const clip = (name) => src.clips.find((c) => c.name.endsWith(`|${name}`) || c.name === name);
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

export function buildHuman(i = 0, height = 1.75, shirtHex = null) {
  const model = cloneSkinned(src.scene);
  model.traverse((o) => {
    if (o.isMesh) {
      o.geometry = dressedGeometry(o.geometry, i, shirtHex);
      o.material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85 });
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const k = height / (box.max.y - box.min.y || 1);
  model.scale.multiplyScalar(k);
  model.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(model, true);
  model.position.y -= box2.min.y;
  const root = new THREE.Group();
  root.add(model);
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o; });
  const mixer = new THREE.AnimationMixer(model);
  const acts = {};
  for (const n of ['Idle', 'Walk', 'Run', 'Working', 'Jump', 'Punch', 'Death']) {
    const c = clip(n);
    if (!c) continue;
    acts[n] = mixer.clipAction(c);
    if (n === 'Punch' || n === 'Death' || n === 'Jump') { acts[n].setLoop(THREE.LoopOnce, 1); acts[n].clampWhenFinished = true; }
  }
  const h = { root, model, mixer, acts, bones, current: null, seated: false, height };
  play(h, 'Idle');
  mixer.update(Math.random() * 5);
  return h;
}

export function play(h, name, fade = 0.3) {
  const a = h.acts[name] || h.acts.Idle;
  if (!a || h.current === a) return;
  a.reset().play();
  if (h.current) h.current.crossFadeTo(a, fade, false);
  h.current = a;
}

// bend the legs into a riding position (applied after the animation each frame)
export const SIT = {
  LeftUpLeg: [1.3, 0, -0.45], RightUpLeg: [1.3, 0, 0.45],
  LeftLeg: [-1.5, 0, 0], RightLeg: [-1.5, 0, 0],
};
export function updateHuman(h, dt) {
  h.mixer.update(dt);
  if (h.seated) {
    for (const [name, r] of Object.entries(SIT)) {
      const b = h.bones[name];
      if (b) b.quaternion.multiply(_q.setFromEuler(_e.set(r[0], r[1], r[2])));
    }
  }
}

// seat a person on a horse model (gltf animal model from gltfModels.js)
export function seatOn(h, horse) {
  h.seated = true;
  play(h, 'Idle');
  const bodyH = horse.height || 1.6;
  h.root.position.set(0, bodyH * 0.62 - h.height * 0.5, 0.08 * bodyH);
  horse.model.parent.add(h.root);
}

// ---------------------------------------------------------------- farm life
export function createFarmPeople(scene, farm, heightAt, buildHorse, animateHorse) {
  if (!src || !farm) return { update() {} };
  const pen = farm.pen;
  const fx = pen.x + 2, fz = pen.z - 14; // farm centre (the yard)
  const spots = [
    { x: fx - 10, z: fz - 4, work: true },  // stable
    { x: fx + 14, z: fz - 4 },              // farmhouse door
    { x: pen.x - pen.w / 2 + 3, z: pen.z - pen.d / 2 - 1.5, work: true }, // trough side
    { x: fx + 24, z: fz + 10 },             // windmill
    { x: fx + 2, z: fz - 2, work: true },   // hay bales
  ];
  const people = [];
  for (let i = 0; i < 4; i++) {
    const h = buildHuman(i);
    const s = spots[i % spots.length];
    h.x = s.x; h.z = s.z; h.target = spots[(i + 1) % spots.length]; h.wait = Math.random() * 4; h.yaw = 0;
    scene.add(h.root);
    people.push(h);
  }
  // riders trot around the farm on a big loop
  const riders = [];
  for (let i = 0; i < 2; i++) {
    const horse = buildHorse(i === 0 ? 'horse' : 'whiteHorse');
    const person = buildHuman(i + 4);
    seatOn(person, horse);
    scene.add(horse.root);
    riders.push({ horse, person, a: i * Math.PI, r: 34 + i * 5, sp: (i ? -1 : 1) * (0.09 + i * 0.03) });
  }

  function update(t, dt, camPos) {
    for (const h of people) {
      const far = Math.hypot(h.x - camPos.x, h.z - camPos.z) > 120;
      h.root.visible = !far;
      if (h.wait > 0) {
        h.wait -= dt;
        play(h, h.target?.work && h.atSpot ? 'Working' : 'Idle');
      } else {
        const dx = h.target.x - h.x, dz = h.target.z - h.z, d = Math.hypot(dx, dz);
        if (d < 0.6) {
          h.atSpot = true;
          h.wait = 4 + Math.random() * 6;
          const next = spots[Math.floor(Math.random() * spots.length)];
          h.prev = h.target; h.target = next;
        } else {
          h.atSpot = false;
          const v = 1.3;
          h.x += (dx / d) * v * dt; h.z += (dz / d) * v * dt;
          h.yaw = Math.atan2(dx, dz);
          play(h, 'Walk');
        }
      }
      h.root.position.set(h.x, heightAt(h.x, h.z), h.z);
      h.root.rotation.y = h.yaw;
      if (!far) updateHuman(h, dt);
    }
    for (const r of riders) {
      r.a += r.sp * dt;
      const x = fx + Math.cos(r.a) * r.r, z = fz + 12 + Math.sin(r.a) * r.r * 0.8;
      const tx = -Math.sin(r.a) * Math.sign(r.sp), tz = Math.cos(r.a) * 0.8 * Math.sign(r.sp);
      r.horse.root.position.set(x, heightAt(x, z), z);
      r.horse.root.rotation.y = Math.atan2(tx, tz);
      const far = Math.hypot(x - camPos.x, z - camPos.z) > 140;
      r.horse.root.visible = !far;
      if (!far) {
        animateHorse(r.horse, { dt, v: Math.abs(r.sp) * r.r, t });
        updateHuman(r.person, dt);
      }
    }
  }
  return { update };
}

// ---------------------------------------------------------------- playing as a person
export function buildHumanPlayer(shirtHex) {
  const h = buildHuman(5, 1.75, shirtHex);
  h.kind = 'human';
  h.head = h.bones.Head;
  h.mats = [];
  h.root.traverse((o) => { if (o.isMesh && !h.mats.includes(o.material)) h.mats.push(o.material); });
  return h;
}
// st: { dt, v, eating, lunge, dead }
export function animateHumanPlayer(h, st) {
  if (h.seated) play(h, 'Idle');
  else if (st.dead) play(h, 'Death', 0.15);
  else if (st.lunge > 0 && h.acts.Punch) { if (h.current !== h.acts.Punch) play(h, 'Punch', 0.1); }
  else if (h.current === h.acts.Punch && h.current.isRunning()) { /* finish the punch */ }
  else if (st.eating) play(h, 'Working');
  else if (st.v > 4.5) play(h, 'Run');
  else if (st.v > 0.2) play(h, 'Walk');
  else play(h, 'Idle');
  if (h.acts.Walk) h.acts.Walk.timeScale = Math.min(2, 0.4 + st.v / 2.5);
  updateHuman(h, st.dt);
}
