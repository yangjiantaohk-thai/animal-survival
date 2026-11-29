// 3D animal models built from smooth shapes, plus species data and animation.
import * as THREE from 'three';

const G = {
  sph: new THREE.SphereGeometry(1, 20, 14),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 12),
};
const mat = (c, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const UP = new THREE.Vector3(0, 1, 0);

function part(geo, m, p, s, parent, rot) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.scale.set(...s);
  if (rot) o.rotation.set(...rot);
  parent.add(o);
  return o;
}

// a tapered limb from point a to point b
function limb(a, b, r1, r2, m, parent) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  const geo = new THREE.CylinderGeometry(r2, r1, d.length(), 10);
  const o = new THREE.Mesh(geo, m);
  o.position.copy(A).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  parent.add(o);
  return o;
}

function eyes(parent, x, y, z, r) {
  const white = mat(0xf4f1ea, 0.3), black = mat(0x0b0b0b, 0.15);
  for (const s of [-1, 1]) {
    part(G.sph, white, [s * x, y, z], [r, r, r], parent);
    part(G.sph, black, [s * (x + r * 0.45), y, z + r * 0.35], [r * 0.62, r * 0.62, r * 0.62], parent);
  }
}

function quadruped(o) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mB = mat(o.color), mD = mat(o.dark ?? o.color), mL = mat(o.leg ?? o.color);
  const L = o.len, R = o.girth, LL = o.legLen;
  const bodyY = LL + R * 0.75;
  body.position.y = bodyY;

  part(G.sph, mB, [0, 0, 0], [R * 0.95, R, L], body);
  if (o.belly) part(G.sph, mat(o.belly), [0, -R * 0.28, 0.05], [R * 0.82, R * 0.75, L * 0.88], body);
  if (o.hump) part(G.sph, mD, [0, R * 0.55, L * 0.42], [R * 0.95, R * 0.85, L * 0.55], body);
  if (o.shaggy) part(G.sph, mD, [0, 0.05, L * 0.45], [R * 1.12, R * 1.12, L * 0.55], body);

  // neck + head
  const head = new THREE.Group();
  const neckBase = [0, R * 0.35, L * 0.75];
  const headPos = [0, R * o.neckUp, L + o.headFwd];
  head.position.set(...headPos);
  body.add(head);
  limb(neckBase, headPos, R * 0.55, o.head * 0.75, mB, body);
  if (o.mane) {
    limb([0, neckBase[1] + R * 0.45, neckBase[2] - 0.1], [0, headPos[1] + o.head * 0.7, headPos[2] - 0.1], 0.09, 0.07, mD, body);
  }

  const hs = o.head;
  part(G.sph, mB, [0, 0, 0], [hs * 0.8, hs * 0.85, hs], head);
  part(G.sph, o.muzzle ? mat(o.muzzle) : mB, [0, -hs * 0.2, hs * 0.55 + o.snout * 0.5], [hs * 0.5, hs * 0.48, o.snout], head);
  part(G.sph, mat(0x161210, 0.3), [0, -hs * 0.1, hs * 0.55 + o.snout * 1.45], [hs * 0.18, hs * 0.14, hs * 0.1], head);
  eyes(head, hs * 0.55, hs * 0.25, hs * 0.55, hs * 0.14);

  if (o.ears === 'pointy') {
    for (const s of [-1, 1]) part(G.cone, mD, [s * hs * 0.45, hs * 0.85, -hs * 0.1], [hs * 0.22, hs * 0.55, hs * 0.12], head, [-0.2, 0, s * -0.25]);
  } else if (o.ears === 'long') {
    for (const s of [-1, 1]) part(G.sph, mB, [s * hs * 0.3, hs * 1.4, -hs * 0.3], [hs * 0.2, hs * 0.9, hs * 0.1], head, [-0.35, 0, s * -0.15]);
  } else if (o.ears === 'round') {
    for (const s of [-1, 1]) part(G.sph, mD, [s * hs * 0.85, hs * 0.35, -hs * 0.2], [hs * 0.25, hs * 0.14, hs * 0.18], head);
  }
  if (o.horns) {
    const hm = mat(0xe8e0cc, 0.4);
    for (const s of [-1, 1]) {
      limb([s * hs * 0.65, hs * 0.5, 0], [s * hs * 1.15, hs * 0.75, 0.05], hs * 0.13, hs * 0.09, hm, head);
      limb([s * hs * 1.15, hs * 0.75, 0.05], [s * hs * 1.15, hs * 1.2, 0.15], hs * 0.09, hs * 0.02, hm, head);
    }
  }
  if (o.beard) part(G.sph, mD, [0, -hs * 0.8, hs * 0.55], [hs * 0.35, hs * 0.5, hs * 0.3], head);

  // legs
  const legs = [];
  const hipY = bodyY - R * 0.3;
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => {
    const g = new THREE.Group();
    g.position.set(sx * R * 0.55, hipY, sz * L * 0.62);
    root.add(g);
    limb([0, 0.1, 0], [0, -hipY + 0.05, 0], o.legR * 1.35, o.legR * 0.85, mL, g);
    if (o.hoof) part(G.cyl, mat(o.hoof, 0.5), [0, -hipY + 0.06, 0], [o.legR * 1.05, 0.12, o.legR * 1.05], g);
    legs.push(g);
  });

  // tail
  const tail = new THREE.Group();
  tail.position.set(0, R * 0.35, -L * 0.95);
  body.add(tail);
  if (o.tail === 'hair') limb([0, 0, 0], [0, -LL * 0.85, -0.25], 0.12, 0.05, mD, tail);
  else if (o.tail === 'bushy') {
    part(G.sph, mB, [0, -R * 0.35, -L * 0.45], [R * 0.32, R * 0.32, L * 0.5], tail, [0.6, 0, 0]);
    if (o.tailTip) part(G.sph, mat(o.tailTip), [0, -R * 0.75, -L * 0.82], [R * 0.2, R * 0.2, R * 0.28], tail, [0.6, 0, 0]);
  } else if (o.tail === 'puff') part(G.sph, mat(0xffffff), [0, 0, -0.04], [R * 0.35, R * 0.35, R * 0.35], tail);
  else limb([0, 0, 0], [0, -R * 0.9, -0.1], 0.06, 0.03, mD, tail);

  return { kind: 'quad', root, body, head, legs, tail, bodyY, phase: Math.random() * 6 };
}

function bird(o) {
  const S = o.S;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.42 * S;
  root.add(body);
  const mB = mat(o.body, 0.6);
  part(G.sph, mB, [0, 0, 0], [0.3 * S, 0.32 * S, 0.52 * S], body, [-0.25, 0, 0]);
  part(G.sph, mat(o.belly, 0.6), [0, -0.08 * S, 0.08 * S], [0.25 * S, 0.25 * S, 0.4 * S], body, [-0.25, 0, 0]);

  const head = new THREE.Group();
  head.position.set(0, 0.3 * S, 0.4 * S);
  body.add(head);
  part(G.sph, mat(o.head, 0.6), [0, 0, 0], [0.22 * S, 0.22 * S, 0.24 * S], head);
  const beak = mat(o.beak, 0.4);
  part(G.cone, beak, [0, -0.03 * S, 0.27 * S], [0.08 * S, 0.2 * S, 0.08 * S], head, [Math.PI / 2 + 0.35, 0, 0]);
  if (o.hooked) part(G.sph, beak, [0, -0.07 * S, 0.22 * S], [0.08 * S, 0.11 * S, 0.09 * S], head);
  if (o.eyePatch) for (const s of [-1, 1]) part(G.sph, mat(o.eyePatch, 0.5), [s * 0.14 * S, 0.04 * S, 0.1 * S], [0.07 * S, 0.08 * S, 0.06 * S], head);
  eyes(head, 0.15 * S, 0.05 * S, 0.12 * S, 0.045 * S);

  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.26 * S, 0.1 * S, 0.08 * S);
    body.add(pivot);
    part(G.sph, mat(o.wing, 0.6), [s * 0.45 * S, 0, -0.05 * S], [0.5 * S, 0.045 * S, 0.28 * S], pivot);
    part(G.sph, mat(o.wingTip, 0.6), [s * 0.95 * S, 0, -0.14 * S], [0.36 * S, 0.035 * S, 0.2 * S], pivot, [0, s * 0.3, 0]);
    pivot.userData.side = s;
    wings.push(pivot);
  }
  const tail = new THREE.Group();
  tail.position.set(0, -0.02 * S, -0.45 * S);
  body.add(tail);
  part(G.sph, mat(o.tail, 0.6), [0, 0, -o.tailLen * 0.5 * S], [0.13 * S, 0.03 * S, o.tailLen * 0.55 * S], tail);

  const legs = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * 0.1 * S, 0.22 * S, 0.02 * S);
    root.add(g);
    limb([0, 0, 0], [0, -0.22 * S, 0.02 * S], 0.025 * S, 0.02 * S, mat(0x6b6158), g);
    legs.push(g);
  }
  return { kind: 'bird', root, body, head, wings, tail, legs, phase: Math.random() * 6 };
}

function fish(o) {
  const S = o.S, Lg = o.len;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mB = mat(o.body, 0.35), mF = new THREE.MeshStandardMaterial({ color: o.fin, roughness: 0.4, transparent: true, opacity: 0.85 });
  part(G.sph, mB, [0, 0, 0], [0.25 * S, 0.38 * S / Math.sqrt(Lg), 0.55 * S * Lg], body);
  if (o.belly) part(G.sph, mat(o.belly, 0.4), [0, -0.08 * S, 0.05 * S], [0.22 * S, 0.25 * S / Math.sqrt(Lg), 0.45 * S * Lg], body);
  if (o.spots) for (let i = 0; i < 10; i++) {
    const z = (Math.random() - 0.5) * 0.7 * S * Lg, s = Math.random() < 0.5 ? -1 : 1;
    part(G.sph, mat(0xd6d68a, 0.5), [s * 0.2 * S, (Math.random() - 0.3) * 0.15 * S, z], [0.04 * S, 0.04 * S, 0.06 * S], body);
  }
  eyes(body, 0.16 * S, 0.08 * S, 0.38 * S * Lg, 0.06 * S);
  part(G.sph, mF, [0, 0.3 * S / Math.sqrt(Lg), -0.05 * S], [0.02 * S, 0.17 * S, 0.3 * S], body);
  for (const s of [-1, 1]) part(G.sph, mF, [s * 0.22 * S, -0.12 * S, 0.12 * S * Lg], [0.15 * S, 0.02 * S, 0.1 * S], body, [0, s * 0.5, s * 0.4]);
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.5 * S * Lg);
  body.add(tail);
  for (const s of [-1, 1]) part(G.sph, mF, [0, s * 0.14 * S, -0.22 * S], [0.025 * S, o.fancy ? 0.3 * S : 0.2 * S, 0.3 * S], tail, [s * 0.55, 0, 0]);
  return { kind: 'fish', root, body, tail, phase: Math.random() * 6 };
}

// type: sky / land / water.  diet: plant / meat.
// ai: 'flee' (plant eaters run away) or 'defend' (meat eaters only fight back after you attack them).
export const SPECIES = {
  parrot: {
    type: 'sky', diet: 'plant', hp: 60, atk: 9, speed: 3.2, flySpeed: 13, radius: 0.35, eye: 0.5,
    en: 'Parrot', zh: '鹦鹉', emoji: '🦜', attack: 'peck',
    build: () => bird({ S: 1, body: 0xd62828, belly: 0xe8452f, head: 0xd62828, wing: 0x1d4ed8, wingTip: 0x16a34a, tail: 0x1d4ed8, tailLen: 1.1, beak: 0xf3ecd2, hooked: true, eyePatch: 0xf5f0e6 }),
  },
  horse: {
    type: 'land', diet: 'plant', hp: 120, atk: 12, speed: 6, sprint: 16, radius: 0.8, eye: 2.0,
    en: 'Horse', zh: '马', emoji: '🐎', attack: 'kick',
    build: () => quadruped({ color: 0x8b5a2b, dark: 0x2b1a10, leg: 0x7a4c22, muzzle: 0x6d4524, len: 1.25, girth: 0.6, legLen: 1.25, legR: 0.11, neckUp: 1.35, headFwd: 0.55, head: 0.3, snout: 0.42, ears: 'pointy', tail: 'hair', mane: true, hoof: 0x222222 }),
  },
  goldfish: {
    type: 'water', diet: 'plant', hp: 50, atk: 7, speed: 6, dash: 15, radius: 0.35, eye: 0.3,
    en: 'Goldfish', zh: '金鱼', emoji: '🐠', attack: 'bite',
    build: () => fish({ S: 0.8, len: 1, body: 0xf58220, belly: 0xffb15c, fin: 0xffc078, fancy: true }),
  },
  rabbit: {
    type: 'land', diet: 'plant', ai: 'flee', hp: 20, atk: 0, speed: 7, radius: 0.3, coins: 5, xp: 12, count: 14, zone: 'rabbit',
    en: 'Rabbit', zh: '兔子',
    build: () => quadruped({ color: 0xa88b6c, belly: 0xece3d6, len: 0.3, girth: 0.25, legLen: 0.12, legR: 0.05, neckUp: 0.75, headFwd: 0.04, head: 0.19, snout: 0.09, ears: 'long', tail: 'puff' }),
  },
  deer: {
    type: 'land', diet: 'plant', ai: 'flee', hp: 70, atk: 0, speed: 9, radius: 0.7, coins: 14, xp: 30, count: 8,
    en: 'Deer', zh: '鹿',
    build: () => quadruped({ color: 0xa0683a, belly: 0xefe2cc, leg: 0x8a5a30, muzzle: 0x8a5a30, len: 0.85, girth: 0.38, legLen: 0.95, legR: 0.07, neckUp: 1.4, headFwd: 0.3, head: 0.22, snout: 0.25, ears: 'pointy', tail: 'puff', hoof: 0x2a2a2a }),
  },
  bison: {
    type: 'land', diet: 'plant', ai: 'flee', hp: 160, atk: 0, speed: 6.5, radius: 1.5, coins: 30, xp: 60, count: 6, zone: 'bison',
    en: 'Bison', zh: '野牛',
    build: () => quadruped({ color: 0x4a3221, dark: 0x2a1a10, len: 1.4, girth: 0.9, legLen: 0.85, legR: 0.16, neckUp: 0.15, headFwd: 0.3, head: 0.48, snout: 0.28, ears: 'round', horns: true, hump: true, shaggy: true, tail: 'short', beard: true, hoof: 0x1a1a1a }),
  },
  fox: {
    type: 'land', diet: 'meat', ai: 'defend', hp: 45, atk: 6, speed: 8, radius: 0.45, coins: 14, xp: 28, count: 6,
    en: 'Fox', zh: '狐狸',
    build: () => quadruped({ color: 0xd2691e, belly: 0xf5efe6, leg: 0x3a2418, len: 0.55, girth: 0.25, legLen: 0.36, legR: 0.05, neckUp: 0.75, headFwd: 0.14, head: 0.21, snout: 0.22, ears: 'pointy', tail: 'bushy', tailTip: 0xffffff, muzzle: 0xf5efe6 }),
  },
  wolf: {
    type: 'land', diet: 'meat', ai: 'defend', hp: 85, atk: 11, speed: 9, radius: 0.7, coins: 28, xp: 55, count: 6, zone: 'wolf',
    en: 'Wolf', zh: '狼',
    build: () => quadruped({ color: 0x7d7d80, dark: 0x55555a, belly: 0xd8d6d0, leg: 0x6b6b6e, muzzle: 0xd8d6d0, len: 0.85, girth: 0.36, legLen: 0.6, legR: 0.07, neckUp: 0.75, headFwd: 0.2, head: 0.26, snout: 0.28, ears: 'pointy', tail: 'bushy' }),
  },
  hawk: {
    type: 'sky', diet: 'meat', ai: 'defend', hp: 50, atk: 8, speed: 11, radius: 0.6, coins: 22, xp: 45, count: 4,
    en: 'Hawk', zh: '老鹰',
    build: () => bird({ S: 1.5, body: 0x7a5230, belly: 0xdcc6a2, head: 0xe9dfcc, wing: 0x6b4423, wingTip: 0x3b2a1a, tail: 0x9a6535, tailLen: 0.7, beak: 0xf2c14e, hooked: true }),
  },
  pike: {
    type: 'water', diet: 'meat', ai: 'defend', hp: 55, atk: 8, speed: 6.5, radius: 0.6, coins: 22, xp: 45, count: 6,
    en: 'Pike', zh: '狗鱼',
    build: () => fish({ S: 1.1, len: 1.7, body: 0x5f7d3a, belly: 0xc9cf9a, fin: 0x8a9a4a, spots: true }),
  },
  minnow: {
    type: 'water', diet: 'plant', ai: 'flee', hp: 12, atk: 0, speed: 6, radius: 0.25, coins: 4, xp: 10, count: 14,
    en: 'Minnow', zh: '小鲦鱼',
    build: () => fish({ S: 0.45, len: 1.2, body: 0x9fb3c0, belly: 0xe6eef2, fin: 0xc8d6e0 }),
  },
};

export function buildModel(sp) {
  const m = SPECIES[sp].build();
  m.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  m.mats = [];
  m.root.traverse((o) => { if (o.isMesh && !m.mats.includes(o.material)) m.mats.push(o.material); });
  return m;
}

export function flash(m, on) {
  for (const mt of m.mats) mt.emissive.setHex(on ? 0x992222 : 0x000000);
}

// st: { dt, v (speed m/s), flying, swimming, eating, lunge (0..1), t }
export function animate(m, st) {
  if (m.kind === 'quad') {
    m.phase += st.dt * st.v * 2.2;
    const a = Math.min(0.75, st.v * 0.12);
    const s = Math.sin(m.phase);
    m.legs[0].rotation.x = s * a; m.legs[3].rotation.x = s * a;
    m.legs[1].rotation.x = -s * a; m.legs[2].rotation.x = -s * a;
    m.body.position.y = m.bodyY + Math.abs(Math.cos(m.phase)) * a * 0.08;
    const targetHead = st.eating ? 0.9 + Math.sin(st.t * 8) * 0.08 : st.lunge > 0 ? -0.35 : 0;
    m.head.rotation.x += (targetHead - m.head.rotation.x) * Math.min(1, st.dt * 8);
    m.body.rotation.x = st.lunge > 0 ? -0.12 * st.lunge : 0;
    m.tail.rotation.y = Math.sin(st.t * 3 + m.phase * 0.5) * 0.25;
  } else if (m.kind === 'bird') {
    m.phase += st.dt * (st.flying ? 11 : st.v * 6);
    for (const w of m.wings) {
      const s = w.userData.side;
      if (st.flying) {
        w.rotation.y += (0 - w.rotation.y) * Math.min(1, st.dt * 8);
        w.rotation.z = s * Math.sin(m.phase) * (st.diving ? 0.1 : 0.75) + (st.diving ? -s * 0.6 : 0);
      } else {
        w.rotation.y += (-s * 1.35 - w.rotation.y) * Math.min(1, st.dt * 8);
        w.rotation.z = s * -0.15;
      }
    }
    m.legs[0].rotation.x = st.flying ? 1 : Math.sin(m.phase) * 0.6;
    m.legs[1].rotation.x = st.flying ? 1 : -Math.sin(m.phase) * 0.6;
    const targetHead = st.eating ? 0.8 + Math.sin(st.t * 10) * 0.15 : st.lunge > 0 ? 0.5 : 0;
    m.head.rotation.x += (targetHead - m.head.rotation.x) * Math.min(1, st.dt * 10);
  } else {
    m.phase += st.dt * (4 + st.v * 2.5);
    m.tail.rotation.y = Math.sin(m.phase) * 0.55;
    m.body.rotation.y = Math.sin(m.phase - 1) * 0.08;
    m.body.rotation.z = st.swimming ? 0 : Math.PI / 2 * 0.9; // flops on its side out of water
  }
}
