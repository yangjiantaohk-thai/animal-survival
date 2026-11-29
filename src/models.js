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
  if (o.lionMane) {
    const mm = mat(o.lionMane, 0.95);
    part(G.sph, mm, [0, -hs * 0.05, -hs * 0.25], [hs * 1.35, hs * 1.4, hs * 0.9], head);
    limb([0, R * 0.3, L * 0.7], [0, R * o.neckUp - hs * 0.3, L + o.headFwd - hs * 0.4], R * 0.75, hs * 1.0, mm, body);
  }
  if (o.trunk) {
    const t1 = [0, -hs * 0.3, hs * 0.9], t2 = [0, -hs * 1.2, hs * 1.15], t3 = [0, -hs * 2.1, hs * 1.05];
    limb(t1, t2, hs * 0.28, hs * 0.2, mB, head);
    limb(t2, t3, hs * 0.2, hs * 0.13, mB, head);
  }
  if (o.bigEars) for (const s of [-1, 1]) part(G.sph, mB, [s * hs * 0.95, hs * 0.1, -hs * 0.15], [hs * 0.12, hs * 0.85, hs * 0.75], head, [0, s * 0.35, 0]);
  if (o.tusks) for (const s of [-1, 1]) limb([s * hs * 0.35, -hs * 0.45, hs * 0.75], [s * hs * 0.4, -hs * 0.9, hs * 1.45], hs * 0.09, hs * 0.04, mat(0xf3ead2, 0.4), head);
  if (o.noseHorn) {
    const hm = mat(0xd9cdb4, 0.5);
    part(G.cone, hm, [0, hs * 0.15, hs * 0.55 + o.snout * 1.1], [hs * 0.2, hs * 0.75, hs * 0.2], head, [0.35, 0, 0]);
    part(G.cone, hm, [0, hs * 0.2, hs * 0.65], [hs * 0.13, hs * 0.4, hs * 0.13], head, [0.2, 0, 0]);
  }
  if (o.antlers) {
    const am = mat(0xb89a72, 0.6);
    for (const s of [-1, 1]) {
      const a0 = [s * hs * 0.3, hs * 0.75, -hs * 0.1], a1 = [s * hs * 0.9, hs * 1.9, -hs * 0.45];
      limb(a0, a1, hs * 0.07, hs * 0.05, am, head);
      limb(a1, [s * hs * 1.5, hs * 2.6, -hs * 0.2], hs * 0.05, hs * 0.02, am, head);
      limb(a1, [s * hs * 0.8, hs * 2.8, -hs * 0.8], hs * 0.05, hs * 0.02, am, head);
      limb([s * hs * 0.6, hs * 1.3, -hs * 0.25], [s * hs * 0.75, hs * 1.6, hs * 0.4], hs * 0.04, hs * 0.02, am, head);
    }
  }
  if (o.goatHorns) {
    const hm = mat(0x7d6b55, 0.6);
    for (const s of [-1, 1]) {
      limb([s * hs * 0.3, hs * 0.7, 0], [s * hs * 0.45, hs * 1.4, -hs * 0.6], hs * 0.12, hs * 0.07, hm, head);
      limb([s * hs * 0.45, hs * 1.4, -hs * 0.6], [s * hs * 0.55, hs * 1.1, -hs * 1.3], hs * 0.07, hs * 0.02, hm, head);
    }
  }
  // patterns on the body
  if (o.spots || o.stripes) {
    const rnd = (() => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
    if (o.spots) {
      const sm = mat(o.spots, 0.8);
      for (let i = 0; i < (o.spotCount || 26); i++) {
        const zz = (rnd() * 1.6 - 0.8) * L;
        const f = Math.sqrt(Math.max(0.05, 1 - (zz / L) ** 2));
        const a = rnd() * Math.PI * 1.3 - 0.15 * Math.PI; // upper body
        const sz = (o.spotSize || 0.12) * R * 2;
        part(G.sph, sm, [Math.cos(a) * R * 0.95 * f * 1.01, Math.sin(a) * R * f * 1.01, zz], [sz, sz, sz * 1.3], body);
      }
    }
    if (o.stripes) {
      const st = mat(o.stripes, 0.8);
      for (let k = -4; k <= 4; k++) {
        const zz = k * L * 0.18;
        const f = Math.sqrt(Math.max(0.05, 1 - (zz / L) ** 2));
        part(G.sph, st, [0, R * 0.05, zz], [R * 0.97 * f, R * 1.02 * f, L * 0.035], body, [0.15 * (k % 2), 0, 0]);
      }
    }
  }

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
  else if (o.tail === 'long') limb([0, 0, 0], [0, -R * 0.3, -L * (o.tailLen || 1.2)], R * 0.45, R * 0.06, o.tailColor ? mat(o.tailColor) : mB, tail);
  else if (o.tail === 'tuft') {
    limb([0, 0, 0], [0, -LL * 0.8, -0.2], 0.04, 0.03, mB, tail);
    part(G.sph, mD, [0, -LL * 0.85, -0.22], [0.09, 0.14, 0.09], tail);
  } else limb([0, 0, 0], [0, -R * 0.9, -0.1], 0.06, 0.03, mD, tail);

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
  const bk = o.beakSize || 1;
  part(G.cone, beak, [0, -0.03 * S, (0.2 + 0.07 * bk) * S], [0.08 * S * Math.sqrt(bk), 0.2 * S * bk, 0.08 * S * Math.sqrt(bk)], head, [Math.PI / 2 + 0.35, 0, 0]);
  if (o.face) part(G.sph, mat(o.face, 0.8), [0, 0, 0.12 * S], [0.2 * S, 0.19 * S, 0.06 * S], head);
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
  if (o.bigFin) part(G.cone, mat(o.body, 0.35), [0, 0.42 * S / Math.sqrt(Lg), -0.05 * S], [0.05 * S, 0.45 * S, 0.22 * S], body, [-0.45, 0, 0]);
  else if (!o.noFin) part(G.sph, mF, [0, 0.3 * S / Math.sqrt(Lg), -0.05 * S], [0.02 * S, 0.17 * S, 0.3 * S], body);
  if (o.patch) for (const s2 of [-1, 1]) part(G.sph, mat(o.patch, 0.4), [s2 * 0.18 * S, 0.12 * S, 0.3 * S * Lg], [0.06 * S, 0.06 * S, 0.14 * S], body);
  for (const s of [-1, 1]) part(G.sph, mF, [s * 0.22 * S, -0.12 * S, 0.12 * S * Lg], [0.15 * S, 0.02 * S, 0.1 * S], body, [0, s * 0.5, s * 0.4]);
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.5 * S * Lg);
  body.add(tail);
  for (const s of [-1, 1]) {
    if (o.flatTail) part(G.sph, mat(o.body, 0.35), [s * 0.16 * S, 0, -0.2 * S], [0.24 * S, 0.03 * S, 0.18 * S], tail, [0, s * -0.5, 0]);
    else part(G.sph, mF, [0, s * 0.14 * S, -0.22 * S], [0.025 * S, o.fancy ? 0.3 * S : 0.2 * S, 0.3 * S], tail, [s * 0.55, 0, 0]);
  }
  return { kind: 'fish', root, body, tail, phase: Math.random() * 6 };
}

// type: sky / land / water.  diet: plant / meat.
// ai: 'flee' (plant eaters run away) or 'defend' (meat eaters only fight back after you attack them).
// price 0 = free starter. Every animal can be bought in the Animal Shop.
const Q = quadruped, Bd = bird, F = fish;
export const SPECIES = {
  // ---------------- SKY
  parrot: { type: 'sky', diet: 'plant', hp: 60, atk: 9, speed: 3.2, flySpeed: 13, radius: 0.35, eye: 0.5, price: 0, emoji: '🦜', en: 'Parrot', zh: '鹦鹉', attack: 'peck',
    build: () => Bd({ S: 1, body: 0xd62828, belly: 0xe8452f, head: 0xd62828, wing: 0x1d4ed8, wingTip: 0x16a34a, tail: 0x1d4ed8, tailLen: 1.1, beak: 0xf3ecd2, hooked: true, eyePatch: 0xf5f0e6 }) },
  parrotNpc: { ai: 'flee', alias: 'parrot', type: 'sky', diet: 'plant', hp: 30, atk: 0, speed: 9, radius: 0.35, coins: 10, xp: 18, en: 'Parrot', zh: '鹦鹉',
    build: () => Bd({ S: 1, body: 0x2fa84f, belly: 0x9be15d, head: 0xf1c40f, wing: 0x1d4ed8, wingTip: 0xd62828, tail: 0x2fa84f, tailLen: 1.1, beak: 0x333333, hooked: true }) },
  toucan: { type: 'sky', diet: 'plant', ai: 'flee', hp: 65, atk: 10, speed: 3.2, flySpeed: 13.5, radius: 0.4, eye: 0.55, price: 150, coins: 12, xp: 22, emoji: '🐦', en: 'Toucan', zh: '巨嘴鸟', attack: 'peck',
    build: () => Bd({ S: 1.05, body: 0x111111, belly: 0xffffff, head: 0x111111, face: 0xffd23f, wing: 0x1a1a1a, wingTip: 0x0a0a0a, tail: 0x111111, tailLen: 0.8, beak: 0xff8c1a, beakSize: 2.2 }) },
  owl: { type: 'sky', diet: 'meat', ai: 'defend', hp: 75, atk: 13, speed: 3, flySpeed: 12.5, radius: 0.45, eye: 0.6, price: 400, coins: 20, xp: 40, emoji: '🦉', en: 'Snowy Owl', zh: '雪鸮', attack: 'claw',
    build: () => Bd({ S: 1.2, body: 0xf4f4f0, belly: 0xffffff, head: 0xf4f4f0, face: 0xffffff, wing: 0xe8e6df, wingTip: 0x9a9a94, tail: 0xe8e6df, tailLen: 0.5, beak: 0x333333, hooked: true }) },
  hawk: { type: 'sky', diet: 'meat', ai: 'defend', hp: 85, atk: 15, speed: 3.2, flySpeed: 15, radius: 0.6, eye: 0.7, price: 600, coins: 22, xp: 45, emoji: '🪶', en: 'Hawk', zh: '鹰', attack: 'claw',
    build: () => Bd({ S: 1.5, body: 0x7a5230, belly: 0xdcc6a2, head: 0xe9dfcc, wing: 0x6b4423, wingTip: 0x3b2a1a, tail: 0x9a6535, tailLen: 0.7, beak: 0xf2c14e, hooked: true }) },
  eagle: { type: 'sky', diet: 'meat', ai: 'defend', hp: 120, atk: 22, speed: 3.4, flySpeed: 17, radius: 0.8, eye: 0.9, price: 1200, coins: 35, xp: 70, emoji: '🦅', en: 'Eagle', zh: '老鹰', attack: 'claw',
    build: () => Bd({ S: 1.9, body: 0x4a2f1b, belly: 0x5a3a22, head: 0xffffff, wing: 0x3d2716, wingTip: 0x22160c, tail: 0xffffff, tailLen: 0.6, beak: 0xf2b705, hooked: true }) },

  // ---------------- LAND (plant eaters)
  horse: { type: 'land', diet: 'plant', hp: 120, atk: 12, speed: 6, sprint: 16, radius: 0.8, eye: 2.0, price: 0, emoji: '🐎', en: 'Horse', zh: '马', attack: 'kick',
    build: () => Q({ color: 0x8b5a2b, dark: 0x2b1a10, leg: 0x7a4c22, muzzle: 0x6d4524, len: 1.25, girth: 0.6, legLen: 1.25, legR: 0.11, neckUp: 1.35, headFwd: 0.55, head: 0.3, snout: 0.42, ears: 'pointy', tail: 'hair', mane: true, hoof: 0x222222 }) },
  rabbit: { type: 'land', diet: 'plant', ai: 'flee', hp: 35, atk: 5, speed: 5, sprint: 12, radius: 0.3, eye: 0.4, price: 50, coins: 5, xp: 12, emoji: '🐇', en: 'Rabbit', zh: '兔子', attack: 'kick',
    build: () => Q({ color: 0xa88b6c, belly: 0xece3d6, len: 0.3, girth: 0.25, legLen: 0.12, legR: 0.05, neckUp: 0.75, headFwd: 0.04, head: 0.19, snout: 0.09, ears: 'long', tail: 'puff' }) },
  arcticHare: { type: 'land', diet: 'plant', ai: 'flee', hp: 35, atk: 5, speed: 5, sprint: 12, radius: 0.32, eye: 0.4, price: 80, coins: 6, xp: 12, emoji: '🐇', en: 'Arctic Hare', zh: '北极兔', attack: 'kick',
    build: () => Q({ color: 0xf6f6f2, belly: 0xffffff, len: 0.34, girth: 0.27, legLen: 0.14, legR: 0.05, neckUp: 0.75, headFwd: 0.04, head: 0.2, snout: 0.09, ears: 'long', tail: 'puff', dark: 0x333333 }) },
  marmot: { type: 'land', diet: 'plant', ai: 'flee', hp: 40, atk: 6, speed: 4.5, sprint: 10, radius: 0.35, eye: 0.4, price: 90, coins: 7, xp: 14, emoji: '🐿️', en: 'Marmot', zh: '旱獭', attack: 'bite',
    build: () => Q({ color: 0x8a6a45, belly: 0xc9a77a, len: 0.4, girth: 0.3, legLen: 0.12, legR: 0.06, neckUp: 0.6, headFwd: 0.05, head: 0.2, snout: 0.1, ears: 'round', tail: 'bushy' }) },
  capybara: { type: 'land', diet: 'plant', ai: 'flee', hp: 70, atk: 7, speed: 4.5, sprint: 10, radius: 0.5, eye: 0.7, price: 120, coins: 9, xp: 18, emoji: '🦫', en: 'Capybara', zh: '水豚', attack: 'bite',
    build: () => Q({ color: 0x8b6142, dark: 0x6a4a32, len: 0.6, girth: 0.38, legLen: 0.25, legR: 0.08, neckUp: 0.55, headFwd: 0.15, head: 0.26, snout: 0.22, ears: 'round', tail: 'short' }) },
  deer: { type: 'land', diet: 'plant', ai: 'flee', hp: 80, atk: 10, speed: 6, sprint: 17, radius: 0.7, eye: 1.6, price: 150, coins: 14, xp: 30, emoji: '🦌', en: 'Deer', zh: '鹿', attack: 'kick',
    build: () => Q({ color: 0xa0683a, belly: 0xefe2cc, leg: 0x8a5a30, muzzle: 0x8a5a30, len: 0.85, girth: 0.38, legLen: 0.95, legR: 0.07, neckUp: 1.4, headFwd: 0.3, head: 0.22, snout: 0.25, ears: 'pointy', tail: 'puff', hoof: 0x2a2a2a, antlers: true }) },
  goat: { type: 'land', diet: 'plant', ai: 'flee', hp: 90, atk: 13, speed: 5.5, sprint: 13, radius: 0.55, eye: 1.1, price: 300, coins: 14, xp: 28, emoji: '🐐', en: 'Mountain Goat', zh: '山羊', attack: 'headbutt', climber: true,
    build: () => Q({ color: 0xf1ede4, dark: 0xd8d2c4, len: 0.65, girth: 0.4, legLen: 0.55, legR: 0.08, neckUp: 0.95, headFwd: 0.2, head: 0.22, snout: 0.2, ears: 'pointy', tail: 'short', beard: true, goatHorns: true, hoof: 0x333333, shaggy: true }) },
  reindeer: { type: 'land', diet: 'plant', ai: 'flee', hp: 110, atk: 14, speed: 6, sprint: 15, radius: 0.8, eye: 1.7, price: 300, coins: 16, xp: 32, emoji: '🦌', en: 'Reindeer', zh: '驯鹿', attack: 'headbutt',
    build: () => Q({ color: 0x7a5c44, belly: 0xe8e0d2, dark: 0xe8e0d2, leg: 0x5e4634, len: 0.95, girth: 0.45, legLen: 0.9, legR: 0.09, neckUp: 1.2, headFwd: 0.3, head: 0.25, snout: 0.26, ears: 'pointy', tail: 'puff', hoof: 0x2a2a2a, antlers: true, shaggy: true }) },
  tapir: { type: 'land', diet: 'plant', ai: 'flee', hp: 130, atk: 12, speed: 5, sprint: 11, radius: 0.8, eye: 1.1, price: 350, coins: 16, xp: 32, emoji: '🐗', en: 'Tapir', zh: '貘', attack: 'headbutt',
    build: () => Q({ color: 0x2a2a2a, belly: 0xe8e8e8, len: 0.95, girth: 0.5, legLen: 0.45, legR: 0.1, neckUp: 0.5, headFwd: 0.25, head: 0.3, snout: 0.35, ears: 'round', tail: 'short' }) },
  zebra: { type: 'land', diet: 'plant', ai: 'flee', hp: 130, atk: 14, speed: 6, sprint: 16, radius: 0.8, eye: 1.9, price: 450, coins: 18, xp: 34, emoji: '🦓', en: 'Zebra', zh: '斑马', attack: 'kick',
    build: () => Q({ color: 0xf5f5f0, dark: 0x111111, leg: 0xe8e8e2, muzzle: 0x222222, len: 1.15, girth: 0.56, legLen: 1.1, legR: 0.1, neckUp: 1.3, headFwd: 0.5, head: 0.29, snout: 0.4, ears: 'pointy', tail: 'tuft', mane: true, hoof: 0x111111, stripes: 0x151515 }) },
  bison: { type: 'land', diet: 'plant', ai: 'flee', hp: 200, atk: 18, speed: 5, sprint: 12, radius: 1.5, eye: 2.0, price: 700, coins: 30, xp: 60, emoji: '🦬', en: 'Bison', zh: '野牛', attack: 'headbutt',
    build: () => Q({ color: 0x4a3221, dark: 0x2a1a10, len: 1.4, girth: 0.9, legLen: 0.85, legR: 0.16, neckUp: 0.15, headFwd: 0.3, head: 0.48, snout: 0.28, ears: 'round', horns: true, hump: true, shaggy: true, tail: 'short', beard: true, hoof: 0x1a1a1a }) },
  giraffe: { type: 'land', diet: 'plant', ai: 'flee', hp: 180, atk: 16, speed: 5.5, sprint: 14, radius: 0.9, eye: 4.4, price: 900, coins: 26, xp: 50, emoji: '🦒', en: 'Giraffe', zh: '长颈鹿', attack: 'kick',
    build: () => Q({ color: 0xe0a94a, dark: 0x6b3d1a, leg: 0xe8c07a, len: 0.95, girth: 0.55, legLen: 1.9, legR: 0.1, neckUp: 5.5, headFwd: 0.9, head: 0.28, snout: 0.3, ears: 'pointy', tail: 'tuft', mane: true, hoof: 0x2a2a2a, spots: 0x7a4419, spotCount: 34, spotSize: 0.16 }) },
  rhino: { type: 'land', diet: 'plant', ai: 'flee', hp: 300, atk: 26, speed: 5, sprint: 12, radius: 1.4, eye: 1.8, price: 1600, coins: 40, xp: 80, emoji: '🦏', en: 'Rhino', zh: '犀牛', attack: 'headbutt',
    build: () => Q({ color: 0x8a8781, len: 1.4, girth: 0.85, legLen: 0.7, legR: 0.18, neckUp: 0.25, headFwd: 0.4, head: 0.45, snout: 0.45, ears: 'pointy', tail: 'tuft', noseHorn: true, hoof: 0x55524d }) },
  elephant: { type: 'land', diet: 'plant', ai: 'flee', hp: 420, atk: 30, speed: 4.5, sprint: 10, radius: 2.0, eye: 3.2, price: 2200, coins: 50, xp: 100, emoji: '🐘', en: 'Elephant', zh: '大象', attack: 'stomp',
    build: () => Q({ color: 0x8e8b86, len: 1.6, girth: 1.2, legLen: 1.4, legR: 0.28, neckUp: 0.5, headFwd: 0.3, head: 0.75, snout: 0.25, tail: 'tuft', trunk: true, bigEars: true, tusks: true }) },

  // ---------------- LAND (meat eaters)
  fox: { type: 'land', diet: 'meat', ai: 'defend', hp: 70, atk: 11, speed: 5.5, sprint: 14, radius: 0.45, eye: 0.7, price: 250, coins: 14, xp: 28, emoji: '🦊', en: 'Fox', zh: '狐狸', attack: 'bite',
    build: () => Q({ color: 0xd2691e, belly: 0xf5efe6, leg: 0x3a2418, len: 0.55, girth: 0.25, legLen: 0.36, legR: 0.05, neckUp: 0.75, headFwd: 0.14, head: 0.21, snout: 0.22, ears: 'pointy', tail: 'bushy', tailTip: 0xffffff, muzzle: 0xf5efe6 }) },
  arcticFox: { type: 'land', diet: 'meat', ai: 'defend', hp: 70, atk: 11, speed: 5.5, sprint: 14, radius: 0.45, eye: 0.7, price: 300, coins: 15, xp: 30, emoji: '🦊', en: 'Arctic Fox', zh: '北极狐', attack: 'bite',
    build: () => Q({ color: 0xf4f4f0, belly: 0xffffff, leg: 0xe0e0dc, dark: 0x222222, len: 0.55, girth: 0.27, legLen: 0.32, legR: 0.05, neckUp: 0.75, headFwd: 0.14, head: 0.21, snout: 0.2, ears: 'pointy', tail: 'bushy', muzzle: 0xffffff }) },
  wolf: { type: 'land', diet: 'meat', ai: 'defend', hp: 120, atk: 17, speed: 6, sprint: 16, radius: 0.7, eye: 1.0, price: 500, coins: 28, xp: 55, emoji: '🐺', en: 'Wolf', zh: '狼', attack: 'bite',
    build: () => Q({ color: 0x7d7d80, dark: 0x55555a, belly: 0xd8d6d0, leg: 0x6b6b6e, muzzle: 0xd8d6d0, len: 0.85, girth: 0.36, legLen: 0.6, legR: 0.07, neckUp: 0.75, headFwd: 0.2, head: 0.26, snout: 0.28, ears: 'pointy', tail: 'bushy' }) },
  jaguar: { type: 'land', diet: 'meat', ai: 'defend', hp: 150, atk: 22, speed: 6, sprint: 17, radius: 0.8, eye: 1.0, price: 900, coins: 32, xp: 62, emoji: '🐆', en: 'Jaguar', zh: '美洲豹', attack: 'claw',
    build: () => Q({ color: 0xd9a441, belly: 0xf3e6c8, leg: 0xcf9a3a, dark: 0x3a2a14, len: 0.95, girth: 0.38, legLen: 0.5, legR: 0.09, neckUp: 0.6, headFwd: 0.2, head: 0.27, snout: 0.16, ears: 'round', tail: 'long', spots: 0x2a1d0e, spotCount: 40, spotSize: 0.1 }) },
  snowLeopard: { type: 'land', diet: 'meat', ai: 'defend', hp: 160, atk: 23, speed: 6, sprint: 17, radius: 0.8, eye: 1.0, price: 1000, coins: 34, xp: 66, emoji: '🐆', en: 'Snow Leopard', zh: '雪豹', attack: 'claw', climber: true,
    build: () => Q({ color: 0xe6e3dc, belly: 0xffffff, leg: 0xdedad2, dark: 0x5a5a5a, len: 0.95, girth: 0.37, legLen: 0.45, legR: 0.09, neckUp: 0.6, headFwd: 0.2, head: 0.26, snout: 0.16, ears: 'round', tail: 'long', tailLen: 1.5, spots: 0x55534f, spotCount: 34, spotSize: 0.1 }) },
  bear: { type: 'land', diet: 'meat', ai: 'defend', hp: 260, atk: 28, speed: 5, sprint: 13, radius: 1.1, eye: 1.4, price: 1200, coins: 40, xp: 80, emoji: '🐻', en: 'Brown Bear', zh: '棕熊', attack: 'claw',
    build: () => Q({ color: 0x5c3d24, dark: 0x4a301c, muzzle: 0x8a6a4a, len: 1.0, girth: 0.75, legLen: 0.6, legR: 0.17, neckUp: 0.4, headFwd: 0.25, head: 0.4, snout: 0.22, ears: 'round', tail: 'short', hump: true }) },
  polarBear: { type: 'land', diet: 'meat', ai: 'defend', hp: 300, atk: 30, speed: 5, sprint: 13, radius: 1.2, eye: 1.5, price: 1500, coins: 45, xp: 90, emoji: '🐻‍❄️', en: 'Polar Bear', zh: '北极熊', attack: 'claw',
    build: () => Q({ color: 0xf2efe6, dark: 0xe6e1d4, len: 1.15, girth: 0.75, legLen: 0.62, legR: 0.17, neckUp: 0.5, headFwd: 0.4, head: 0.38, snout: 0.25, ears: 'round', tail: 'short' }) },
  tiger: { type: 'land', diet: 'meat', ai: 'defend', hp: 260, atk: 32, speed: 6, sprint: 18, radius: 1.0, eye: 1.2, price: 2000, coins: 50, xp: 100, emoji: '🐅', en: 'Tiger', zh: '老虎', attack: 'claw',
    build: () => Q({ color: 0xe07b1f, belly: 0xf8f0e0, leg: 0xd87520, dark: 0x1a1a1a, muzzle: 0xf8f0e0, len: 1.15, girth: 0.48, legLen: 0.6, legR: 0.11, neckUp: 0.6, headFwd: 0.25, head: 0.34, snout: 0.18, ears: 'round', tail: 'long', stripes: 0x1a1210 }) },
  lion: { type: 'land', diet: 'meat', ai: 'defend', hp: 280, atk: 33, speed: 6, sprint: 18, radius: 1.0, eye: 1.3, price: 2500, coins: 55, xp: 110, emoji: '🦁', en: 'Lion', zh: '狮子', attack: 'claw',
    build: () => Q({ color: 0xd6a85a, belly: 0xeed9ae, leg: 0xcf9f52, dark: 0x5a3416, len: 1.15, girth: 0.5, legLen: 0.65, legR: 0.11, neckUp: 0.65, headFwd: 0.25, head: 0.34, snout: 0.18, ears: 'round', tail: 'tuft', lionMane: 0x7a4a1e }) },

  // ---------------- WATER
  goldfish: { type: 'water', diet: 'plant', hp: 50, atk: 7, speed: 6, dash: 15, radius: 0.35, eye: 0.3, price: 0, emoji: '🐠', en: 'Goldfish', zh: '金鱼', attack: 'bite', landTime: 9,
    build: () => F({ S: 0.8, len: 1, body: 0xf58220, belly: 0xffb15c, fin: 0xffc078, fancy: true }) },
  minnow: { type: 'water', diet: 'plant', ai: 'flee', hp: 25, atk: 4, speed: 6, dash: 14, radius: 0.25, eye: 0.25, price: 30, coins: 4, xp: 10, emoji: '🐟', en: 'Minnow', zh: '小鲦鱼', attack: 'bite', landTime: 6,
    build: () => F({ S: 0.45, len: 1.2, body: 0x9fb3c0, belly: 0xe6eef2, fin: 0xc8d6e0 }) },
  salmon: { type: 'water', diet: 'meat', ai: 'flee', hp: 70, atk: 9, speed: 7, dash: 17, radius: 0.45, eye: 0.35, price: 100, coins: 8, xp: 16, emoji: '🐟', en: 'Salmon', zh: '三文鱼', attack: 'bite', landTime: 8,
    build: () => F({ S: 0.9, len: 1.5, body: 0xb7c3c9, belly: 0xf3a38a, fin: 0x8fa0a8 }) },
  trout: { type: 'water', diet: 'meat', ai: 'flee', hp: 65, atk: 9, speed: 7, dash: 16, radius: 0.4, eye: 0.35, price: 100, coins: 8, xp: 16, emoji: '🐟', en: 'Trout', zh: '鳟鱼', attack: 'bite', landTime: 8,
    build: () => F({ S: 0.8, len: 1.5, body: 0x7f9a6a, belly: 0xe8b4a6, fin: 0x9aaa80, spots: true }) },
  piranha: { type: 'water', diet: 'meat', ai: 'defend', hp: 60, atk: 14, speed: 7, dash: 17, radius: 0.35, eye: 0.3, price: 300, coins: 12, xp: 24, emoji: '🐟', en: 'Piranha', zh: '食人鱼', attack: 'bite', landTime: 7,
    build: () => F({ S: 0.75, len: 0.9, body: 0x6b7a80, belly: 0xd63a2a, fin: 0x55606a }) },
  pike: { type: 'water', diet: 'meat', ai: 'defend', hp: 90, atk: 14, speed: 6.5, dash: 16, radius: 0.6, eye: 0.4, price: 400, coins: 22, xp: 45, emoji: '🐟', en: 'Pike', zh: '狗鱼', attack: 'bite', landTime: 8,
    build: () => F({ S: 1.1, len: 1.7, body: 0x5f7d3a, belly: 0xc9cf9a, fin: 0x8a9a4a, spots: true }) },
  seal: { type: 'water', diet: 'meat', ai: 'flee', hp: 140, atk: 15, speed: 6, dash: 15, radius: 0.8, eye: 0.6, price: 500, coins: 20, xp: 40, emoji: '🦭', en: 'Seal', zh: '海豹', attack: 'bite', landTime: 60,
    build: () => F({ S: 1.5, len: 1.4, body: 0x7d7a74, belly: 0xb8b4aa, fin: 0x6a6660, noFin: true, flatTail: true }) },
  dolphin: { type: 'water', diet: 'meat', ai: 'flee', hp: 180, atk: 20, speed: 8, dash: 20, radius: 1.0, eye: 0.7, price: 900, coins: 30, xp: 60, emoji: '🐬', en: 'Dolphin', zh: '海豚', attack: 'headbutt', landTime: 10,
    build: () => F({ S: 1.8, len: 1.7, body: 0x7f96a8, belly: 0xe6edf2, fin: 0x7f96a8, bigFin: true, flatTail: true }) },
  crocodile: { type: 'water', diet: 'meat', ai: 'defend', hp: 260, atk: 28, speed: 4.5, dash: 14, radius: 1.0, eye: 0.6, price: 1300, coins: 40, xp: 80, emoji: '🐊', en: 'Crocodile', zh: '鳄鱼', attack: 'bite', landTime: 90,
    build: () => Q({ color: 0x4a5a2a, belly: 0xb7b07a, leg: 0x44522a, dark: 0x2f3a1a, len: 1.2, girth: 0.38, legLen: 0.22, legR: 0.09, neckUp: 0.15, headFwd: 0.35, head: 0.28, snout: 0.7, ears: 'none', tail: 'long', tailLen: 1.7 }) },
  shark: { type: 'water', diet: 'meat', ai: 'defend', hp: 280, atk: 32, speed: 7.5, dash: 20, radius: 1.3, eye: 0.8, price: 2000, coins: 50, xp: 100, emoji: '🦈', en: 'Shark', zh: '鲨鱼', attack: 'bite', landTime: 6,
    build: () => F({ S: 2.2, len: 1.9, body: 0x6f7d88, belly: 0xeef1f3, fin: 0x6f7d88, bigFin: true }) },
  orca: { type: 'water', diet: 'meat', ai: 'defend', hp: 400, atk: 38, speed: 7, dash: 20, radius: 1.8, eye: 1.0, price: 3000, coins: 70, xp: 140, emoji: '🐋', en: 'Orca', zh: '虎鲸', attack: 'bite', landTime: 6,
    build: () => F({ S: 3, len: 1.8, body: 0x111214, belly: 0xffffff, fin: 0x111214, bigFin: true, flatTail: true, patch: 0xffffff }) },
};

// Animals shown in the shop, in order
export const SHOP_ORDER = Object.keys(SPECIES).filter((k) => !SPECIES[k].alias)
  .sort((a, b) => (SPECIES[a].price - SPECIES[b].price));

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
