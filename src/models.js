// 3D animal models built from smooth shapes, plus species data and animation.
// Realism comes from: procedural fur / feather / scale / hide textures (colour + bump),
// countershading (darker back, lighter belly), jointed legs, layered feathers,
// two-part fish bodies and glossy eyes.
import * as THREE from 'three';
import { hasGltf, buildGltf, animateGltf } from './gltfModels.js';
import { hasHuman, buildHumanPlayer, animateHumanPlayer } from './people.js';
import { buildStorybookGoldfish } from './goldfish-model.js';
import { createParrotPlumage } from './parrot-plumage.js';
import { buildStorybookSnail, animateStorybookSnail } from './snail-model.js';
import { buildStorybookSnake, animateStorybookSnake } from './snake-model.js';

const UP = new THREE.Vector3(0, 1, 0);

// ---------- shared geometry
function withShade(geo, top, bottom) {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = (p.getY(i) + 1) / 2; // 0 bottom .. 1 top
    const v = bottom + (top - bottom) * Math.pow(k, 0.8);
    col.set([v, v, v], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// one smooth torso: deeper chest at the front, slimmer waist, rounded rump
function torsoGeo() {
  const g = new THREE.SphereGeometry(1, 40, 28);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i);
    const z = p.getZ(i);
    const chest = 1 + 0.1 * z;                    // bigger toward the front (+z)
    const waist = 1 - 0.07 * Math.exp(-((z + 0.1) ** 2) / 0.12);
    x *= chest * waist;
    y *= chest * waist;
    if (y < 0) y *= 1 - 0.1 * (1 - z * z);       // belly tucks up a little
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return withShade(g, 0.72, 1.12);
}
const G = {
  torso: torsoGeo(),
  body: withShade(new THREE.SphereGeometry(1, 32, 24), 0.72, 1.12), // countershaded
  sph: new THREE.SphereGeometry(1, 18, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  hoof: new THREE.CylinderGeometry(0.85, 1.15, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 14),
};

// ---------- procedural textures (made once, shared by every animal)
function canvasTex(draw, size = 256, rep = 2) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  draw(x, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const R = Math.random;
const MAKE = {
  fur: () => canvasTex((x, s) => {
    x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const px = R() * s, py = R() * s, len = 3 + R() * 6, a = Math.PI / 2 + (R() - 0.5) * 0.7;
      const g = 150 + R() * 105;
      x.strokeStyle = `rgba(${g},${g},${g},0.3)`;
      x.lineWidth = 0.6 + R() * 0.8;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    }
  }, 256, 5),
  feather: () => canvasTex((x, s) => {
    x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, s, s);
    const st = 16;
    for (let row = -1; row < s / st + 1; row++) for (let col = -1; col < s / st + 1; col++) {
      const cx = col * st + (row % 2 ? st / 2 : 0), cy = row * st;
      const g = x.createRadialGradient(cx, cy, 1, cx, cy, st * 0.8);
      g.addColorStop(0, '#f2f2f2'); g.addColorStop(0.75, '#cfcfcf'); g.addColorStop(1, '#9a9a9a');
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, st * 0.78, 0, Math.PI); x.fill();
      x.strokeStyle = 'rgba(120,120,120,.35)'; x.lineWidth = 0.6;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx, cy + st * 0.7); x.stroke(); // rachis
    }
  }, 256, 3),
  scales: () => canvasTex((x, s) => {
    x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, s, s);
    const st = 11;
    for (let row = -1; row < s / st + 1; row++) for (let col = -1; col < s / st + 1; col++) {
      const cx = col * st + (row % 2 ? st / 2 : 0), cy = row * st * 0.8;
      const g = x.createRadialGradient(cx, cy - 2, 1, cx, cy, st * 0.75);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#d4d4d4'); g.addColorStop(1, '#8a8a8a');
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, st * 0.7, 0, Math.PI); x.fill();
    }
  }, 256, 4),
  hide: () => canvasTex((x, s) => {
    x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const g = 160 + R() * 80;
      x.fillStyle = `rgba(${g},${g},${g},0.35)`;
      x.beginPath(); x.arc(R() * s, R() * s, 1 + R() * 5, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(90,90,90,.45)';
    for (let i = 0; i < 90; i++) {
      let px = R() * s, py = R() * s;
      x.lineWidth = 0.5 + R();
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += (R() - 0.5) * 22; py += (R() - 0.3) * 10; x.lineTo(px, py); }
      x.stroke();
    }
  }, 256, 3),
  plates: () => canvasTex((x, s) => { // crocodile scutes
    x.fillStyle = '#bdbdbd'; x.fillRect(0, 0, s, s);
    const st = 22;
    for (let py = 0; py < s; py += st) for (let px = (py / st) % 2 ? st / 2 : 0; px < s; px += st) {
      const g = x.createRadialGradient(px + st / 2, py + st / 2, 2, px + st / 2, py + st / 2, st * 0.7);
      g.addColorStop(0, '#ededed'); g.addColorStop(1, '#7a7a7a');
      x.fillStyle = g;
      x.fillRect(px + 1.5, py + 1.5, st - 3, st - 3);
    }
  }, 256, 3),
  fin: () => canvasTex((x, s) => {
    x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, s, s);
    x.strokeStyle = 'rgba(110,110,110,.55)'; x.lineWidth = 2;
    for (let i = 0; i < 18; i++) { const px = (i / 18) * s; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + 6, s); x.stroke(); }
  }, 128, 1),
};
const TEX = {};
const tex = (k) => (TEX[k] ||= MAKE[k]());

// Material with a skin texture. vc = uses the countershaded geometry.
function skin(color, kind = 'fur', vc = false, extra = {}) {
  const o = { color, vertexColors: vc, roughness: 0.92 };
  if (kind) {
    o.map = tex(kind);
    o.bumpMap = tex(kind);
    o.bumpScale = kind === 'fur' ? 0.6 : kind === 'feather' ? 1 : 0.8;
  }
  if (kind === 'scales') { o.roughness = 0.32; o.metalness = 0.04; }
  if (kind === 'hide' || kind === 'plates') o.roughness = 0.8;
  return new THREE.MeshStandardMaterial({ ...o, ...extra });
}
const plain = (c, r = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const glossy = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });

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
  const geo = new THREE.CylinderGeometry(r2, r1, d.length(), 12, 1);
  const o = new THREE.Mesh(geo, m);
  o.position.copy(A).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  parent.add(o);
  return o;
}
// flattened disc lying on a surface point with normal n
function patch(m, pos, n, size, flat, parent) {
  const o = new THREE.Mesh(G.sph, m);
  o.position.copy(pos);
  o.quaternion.setFromUnitVectors(UP, n);
  o.scale.set(size, flat, size * 1.25);
  parent.add(o);
  return o;
}

function eyePair(parent, x, y, z, r, iris = 0x24160c, pupil = null, outward = 0.5) {
  const ir = glossy(iris), pu = pupil ? glossy(pupil) : null;
  for (const s of [-1, 1]) {
    const e = part(G.sph, ir, [s * x, y, z], [r * 0.75, r, r], parent);
    e.rotation.y = s * outward;
    if (pu) part(G.sph, pu, [s * (x + r * 0.45), y, z + r * 0.25], [r * 0.4, r * 0.55, r * 0.5], parent);
  }
}

// ======================================================================
function quadruped(o) {
  const kind = o.skin || 'fur';
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Group();
  body.add(torso);
  const mB = skin(o.color, kind, true), mBp = skin(o.color, kind), mD = skin(o.dark ?? o.color, kind, true), mDp = skin(o.dark ?? o.color, kind);
  const mL = skin(o.leg ?? o.color, kind), mLvc = skin(o.leg ?? o.color, kind, true);
  const L = o.len, Rg = o.girth, LL = o.legLen;
  const bodyY = LL + Rg * 0.7;
  body.position.y = bodyY;

  // torso: chest, barrel and rump blend into one shape
  part(G.torso, mB, [0, 0, 0], [Rg * 0.86, Rg * 0.94, L * 1.04], torso);
  if (o.belly) part(G.body, skin(o.belly, kind, true), [0, -Rg * 0.3, 0.02], [Rg * 0.7, Rg * 0.55, L * 0.8], torso);
  if (o.hump) part(G.body, mD, [0, Rg * 0.55, L * 0.42], [Rg * 0.95, Rg * 0.85, L * 0.55], torso);
  if (o.shaggy) part(G.body, mD, [0, Rg * 0.05, L * 0.45], [Rg * 1.12, Rg * 1.12, L * 0.55], torso);

  // neck
  const head = new THREE.Group();
  const neckBase = [0, Rg * 0.35, L * 0.72];
  const headPos = [0, Rg * o.neckUp, L + o.headFwd];
  head.position.set(...headPos);
  body.add(head);
  part(G.body, mB, neckBase, [Rg * 0.5, Rg * 0.58, Rg * 0.5], body);
  limb(neckBase, headPos, Rg * 0.52, o.head * 0.62, mBp, body);
  if (o.mane) {
    const mm = skin(o.dark ?? 0x222222, 'fur');
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = 0, y = neckBase[1] + (headPos[1] - neckBase[1]) * k + Rg * 0.42 * (1 - k * 0.4);
      const z = neckBase[2] + (headPos[2] - neckBase[2]) * k - 0.08;
      part(G.sph, mm, [x + 0.03, y, z], [0.05, Rg * 0.28, Rg * 0.16], body, [0.5, 0, 0.25]);
    }
    part(G.sph, mm, [0.02, o.head * 0.7, o.head * 0.35], [0.05, o.head * 0.45, o.head * 0.3], head, [0.6, 0, 0.2]); // forelock
  }

  // head
  const hs = o.head;
  const muzzle = o.muzzle ? skin(o.muzzle, kind, true) : mB;
  part(G.body, mB, [0, 0, 0], [hs * 0.76, hs * 0.8, hs * 0.95], head);
  part(G.body, mB, [0, -hs * 0.2, hs * 0.5 + o.snout * 0.5], [hs * 0.48, hs * 0.44, o.snout], head);
  if (o.muzzle) part(G.body, muzzle, [0, -hs * 0.36, hs * 0.5 + o.snout * 0.55], [hs * 0.42, hs * 0.3, o.snout * 0.92], head);
  part(G.body, muzzle, [0, -hs * 0.48, hs * 0.35 + o.snout * 0.35], [hs * 0.36, hs * 0.2, o.snout * 0.75], head); // jaw
  if (o.cat) {
    // broad cat face: whisker pads and a brow
    for (const s of [-1, 1]) part(G.body, muzzle, [s * hs * 0.17, -hs * 0.28, hs * 0.55 + o.snout * 0.9], [hs * 0.22, hs * 0.2, hs * 0.2], head);
    part(G.body, mB, [0, hs * 0.3, hs * 0.35], [hs * 0.6, hs * 0.3, hs * 0.5], head);
  }
  const noseZ = hs * 0.5 + o.snout * 1.45;
  if (!o.trunk) {
    const nose = glossy(0x1a1412);
    part(G.sph, nose, [0, -hs * 0.12, noseZ], [hs * 0.17, hs * 0.13, hs * 0.08], head);
    for (const s of [-1, 1]) part(G.sph, plain(0x050505, 0.9), [s * hs * 0.08, -hs * 0.14, noseZ + hs * 0.04], [hs * 0.04, hs * 0.05, hs * 0.03], head);
  }
  const prey = o.ears === 'long' || !!o.hoof;
  eyePair(head, hs * (prey ? 0.66 : 0.52), hs * 0.22, hs * (prey ? 0.35 : 0.55), hs * 0.13, o.iris ?? (o.hoof ? 0x1b120c : 0x4a3410), o.hoof ? null : 0x050505, prey ? 1.1 : 0.4);

  const ears = [];
  const inner = plain(o.innerEar ?? 0xc99a90, 0.9);
  const addEar = (s, build) => {
    const p = new THREE.Group();
    build(p);
    head.add(p);
    p.userData.side = s;
    ears.push(p);
  };
  if (o.ears === 'pointy') {
    for (const s of [-1, 1]) addEar(s, (p) => {
      p.position.set(s * hs * 0.42, hs * 0.7, -hs * 0.15);
      p.rotation.set(-0.15, 0, s * -0.28);
      part(G.cone, mDp, [0, hs * 0.22, 0], [hs * 0.27, hs * 0.48, hs * 0.11], p);
      part(G.cone, inner, [0, hs * 0.2, hs * 0.05], [hs * 0.17, hs * 0.36, hs * 0.04], p);
    });
  } else if (o.ears === 'long') {
    for (const s of [-1, 1]) addEar(s, (p) => {
      p.position.set(s * hs * 0.28, hs * 0.7, -hs * 0.3);
      p.rotation.set(-0.35, 0, s * -0.15);
      part(G.sph, mBp, [0, hs * 0.75, 0], [hs * 0.2, hs * 0.85, hs * 0.09], p);
      part(G.sph, inner, [0, hs * 0.75, hs * 0.05], [hs * 0.13, hs * 0.72, hs * 0.04], p);
    });
  } else if (o.ears === 'round') {
    for (const s of [-1, 1]) addEar(s, (p) => {
      p.position.set(s * hs * 0.62, hs * 0.55, -hs * 0.2);
      p.rotation.z = s * -0.4;
      part(G.sph, mDp, [0, hs * 0.1, 0], [hs * 0.24, hs * 0.22, hs * 0.1], p);
      part(G.sph, plain(0x3a2a22, 0.9), [0, hs * 0.1, hs * 0.05], [hs * 0.15, hs * 0.13, hs * 0.04], p);
    });
  }
  if (o.horns) {
    const hm = glossy(0x2b2622);
    for (const s of [-1, 1]) {
      limb([s * hs * 0.6, hs * 0.45, 0], [s * hs * 1.1, hs * 0.65, 0.05], hs * 0.14, hs * 0.09, hm, head);
      limb([s * hs * 1.1, hs * 0.65, 0.05], [s * hs * 1.12, hs * 1.15, 0.15], hs * 0.09, hs * 0.015, hm, head);
    }
  }
  if (o.beard) part(G.sph, mDp, [0, -hs * 0.8, hs * 0.5], [hs * 0.3, hs * 0.5, hs * 0.26], head);
  if (o.lionMane) {
    const mm = skin(o.lionMane, 'fur', true);
    part(G.body, mm, [0, -hs * 0.05, -hs * 0.25], [hs * 1.35, hs * 1.4, hs * 0.9], head);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      part(G.body, mm, [Math.cos(a) * hs * 1.05, Math.sin(a) * hs * 1.05 - hs * 0.1, -hs * 0.05], [hs * 0.42, hs * 0.42, hs * 0.55], head, [0, 0, a]);
    }
    limb([0, Rg * 0.3, L * 0.7], [0, Rg * o.neckUp - hs * 0.3, L + o.headFwd - hs * 0.4], Rg * 0.78, hs * 1.0, skin(o.lionMane, 'fur'), body);
  }
  if (o.trunk) {
    const pts = [[0, -hs * 0.25, hs * 0.85], [0, -hs * 1.0, hs * 1.15], [0, -hs * 1.8, hs * 1.15], [0, -hs * 2.4, hs * 1.3]];
    for (let i = 0; i < 3; i++) limb(pts[i], pts[i + 1], hs * (0.3 - i * 0.07), hs * (0.23 - i * 0.06), mBp, head);
  }
  if (o.bigEars) for (const s of [-1, 1]) addEar(s, (p) => {
    p.position.set(s * hs * 0.7, hs * 0.2, -hs * 0.2);
    part(G.sph, mBp, [s * hs * 0.35, 0, 0], [hs * 0.12, hs * 0.85, hs * 0.75], p, [0, s * 0.35, 0]);
  });
  if (o.tusks) for (const s of [-1, 1]) limb([s * hs * 0.35, -hs * 0.45, hs * 0.75], [s * hs * 0.45, -hs * 0.95, hs * 1.5], hs * 0.09, hs * 0.035, glossy(0xf3ead2), head);
  if (o.noseHorn) {
    const hm = skin(0xb9ad98, 'hide');
    part(G.cone, hm, [0, hs * 0.18, hs * 0.5 + o.snout * 1.15], [hs * 0.2, hs * 0.8, hs * 0.2], head, [0.35, 0, 0]);
    part(G.cone, hm, [0, hs * 0.22, hs * 0.65], [hs * 0.13, hs * 0.4, hs * 0.13], head, [0.2, 0, 0]);
  }
  if (o.antlers) {
    const am = skin(0xa88b66, 'hide');
    for (const s of [-1, 1]) {
      const a0 = [s * hs * 0.3, hs * 0.75, -hs * 0.1], a1 = [s * hs * 0.9, hs * 1.9, -hs * 0.45];
      limb(a0, a1, hs * 0.07, hs * 0.05, am, head);
      limb(a1, [s * hs * 1.5, hs * 2.6, -hs * 0.2], hs * 0.05, hs * 0.015, am, head);
      limb(a1, [s * hs * 0.8, hs * 2.8, -hs * 0.8], hs * 0.05, hs * 0.015, am, head);
      limb([s * hs * 0.6, hs * 1.3, -hs * 0.25], [s * hs * 0.75, hs * 1.6, hs * 0.4], hs * 0.04, hs * 0.015, am, head);
    }
  }
  if (o.goatHorns) {
    const hm = skin(0x5d5045, 'hide');
    for (const s of [-1, 1]) {
      limb([s * hs * 0.3, hs * 0.7, 0], [s * hs * 0.45, hs * 1.4, -hs * 0.6], hs * 0.12, hs * 0.07, hm, head);
      limb([s * hs * 0.45, hs * 1.4, -hs * 0.6], [s * hs * 0.55, hs * 1.1, -hs * 1.3], hs * 0.07, hs * 0.015, hm, head);
    }
  }

  // coat patterns
  if (o.spots || o.stripes) {
    let a = 7;
    const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    const n = new THREE.Vector3(), p = new THREE.Vector3();
    if (o.spots) {
      const sm = skin(o.spots, kind);
      for (let i = 0; i < (o.spotCount || 26); i++) {
        const zz = (rnd() * 1.7 - 0.85) * L;
        const f = Math.sqrt(Math.max(0.05, 1 - (zz / (L * 1.05)) ** 2));
        const ang = rnd() * Math.PI * 1.25 - 0.12 * Math.PI;
        n.set(Math.cos(ang) / (Rg * 0.92), Math.sin(ang) / Rg, zz / (L * L)).normalize();
        p.set(Math.cos(ang) * Rg * 0.9 * f, Math.sin(ang) * Rg * 0.97 * f, zz);
        patch(sm, p, n, (o.spotSize || 0.12) * Rg * 2, Rg * 0.06, torso);
      }
    }
    if (o.stripes) {
      const st = skin(o.stripes, kind);
      for (let k = -7; k <= 7; k++) {
        const zz = k * L * 0.12;
        const f = Math.sqrt(Math.max(0.05, 1 - (zz / (L * 1.02)) ** 2));
        part(G.sph, st, [0, Rg * 0.12, zz], [Rg * 0.86 * f, Rg * 0.9 * f, L * 0.014], torso, [0.25 * (k % 2), 0, 0.15 * (k % 3 - 1)]);
      }
    }
  }

  // jointed legs: thigh, knee/hock, lower leg, hoof or paw
  const legs = [];
  const hipY = bodyY - Rg * 0.25;
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => {
    const front = sz > 0;
    const hip = new THREE.Group();
    hip.position.set(sx * Rg * 0.55, hipY, sz * L * 0.6);
    root.add(hip);
    const up = hipY * 0.48, kz = front ? 0.03 * LL : -0.16 * LL;
    part(G.body, mLvc, [0, -up * 0.12, kz * 0.15], [o.legR * 2.0, up * 0.58, o.legR * (front ? 2.3 : 2.8)], hip);
    limb([0, 0, 0], [0, -up, kz], o.legR * 1.5, o.legR * 1.0, mL, hip);
    const knee = new THREE.Group();
    knee.position.set(0, -up, kz);
    hip.add(knee);
    part(G.sph, mL, [0, 0, 0], [o.legR * 1.05, o.legR * 1.1, o.legR * 1.1], knee);
    const low = hipY - up;
    limb([0, 0, 0], [0, -low + 0.02, -kz], o.legR * 1.0, o.legR * 0.72, mL, knee);
    if (o.hoof) part(G.hoof, glossy(o.hoof), [0, -low + 0.06, -kz], [o.legR * 0.95, 0.12, o.legR * 0.95], knee);
    else part(G.body, mL, [0, -low + o.legR * 0.55, -kz + o.legR * 0.5], [o.legR * 1.25, o.legR * 0.65, o.legR * 1.7], knee); // paw
    legs.push({ hip, knee, front });
  });

  // tail as a chain of segments so it can curve and sway
  const tail = [];
  const tailRoot = new THREE.Group();
  tailRoot.position.set(0, Rg * 0.4, -L * 0.98);
  body.add(tailRoot);
  const chain = (segs, droop, curl, m, shape = 'limb') => {
    let parent = tailRoot;
    segs.forEach(([len, r1, r2], i) => {
      const g = new THREE.Group();
      g.rotation.x = i === 0 ? -droop : -curl;
      parent.add(g);
      if (shape === 'limb') limb([0, 0, 0], [0, 0, -len], r1, r2, m, g);
      else part(G.body, m, [0, 0, -len * 0.5], [r1, r1, len * 0.8], g);
      const end = new THREE.Group();
      end.position.z = -len * 0.92;
      g.add(end);
      tail.push(g);
      parent = end;
    });
    return parent;
  };
  if (o.tail === 'hair') {
    const hm = skin(o.dark ?? 0x222222, 'fur');
    chain([[0.18, 0.09, 0.08]], 0.5, 0, mBp);
    const strands = tail[0];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      g.position.set((i - 2) * 0.03, 0, -0.15);
      g.rotation.set(-0.85 - (i % 2) * 0.1, 0, (i - 2) * 0.06);
      strands.add(g);
      part(G.sph, hm, [0, 0, -LL * 0.4], [0.05, 0.05, LL * 0.45], g);
    }
  } else if (o.tail === 'bushy') {
    const end = chain([[L * 0.45, Rg * 0.24, 0], [L * 0.4, Rg * 0.27, 0]], 0.75, -0.15, mB, 'blob');
    if (o.tailTip) part(G.body, skin(o.tailTip, 'fur', true), [0, 0, -L * 0.06], [Rg * 0.17, Rg * 0.17, L * 0.1], end);
  } else if (o.tail === 'puff') {
    part(G.body, skin(0xffffff, 'fur', true), [0, 0, -0.03], [Rg * 0.33, Rg * 0.33, Rg * 0.33], tailRoot);
  } else if (o.tail === 'long') {
    const tl = L * (o.tailLen || 1.2) / 3;
    chain([[tl, Rg * 0.32, Rg * 0.22], [tl, Rg * 0.22, Rg * 0.14], [tl, Rg * 0.14, Rg * 0.06]], 0.8, -0.25, mBp);
  } else if (o.tail === 'tuft') {
    const end = chain([[LL * 0.4, 0.04, 0.035], [LL * 0.4, 0.035, 0.025]], 1.35, 0, mBp);
    part(G.sph, skin(o.dark ?? 0x222222, 'fur'), [0, 0, -0.04], [0.08, 0.08, 0.15], end);
  } else {
    chain([[Rg * 0.5, 0.06, 0.04]], 1.3, 0, mDp);
  }

  return { kind: 'quad', root, body, torso, head, legs, ears, tail, bodyY, legLen: LL, phase: Math.random() * 6, idle: Math.random() * 6, twitch: 0 };
}

// ======================================================================
function bird(o) {
  const S = o.S;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.42 * S;
  root.add(body);
  const torso = new THREE.Group();
  body.add(torso);
  const mB = skin(o.body, 'feather', true), mBel = skin(o.belly, 'feather', true);
  part(G.body, mB, [0, 0, 0], [0.3 * S, 0.31 * S, 0.52 * S], torso);
  part(G.body, mBel, [0, -0.07 * S, 0.12 * S], [0.25 * S, 0.26 * S, 0.36 * S], torso);
  part(G.body, skin(o.head, 'feather', true), [0, 0.2 * S, 0.33 * S], [0.17 * S, 0.21 * S, 0.17 * S], torso); // neck

  const head = new THREE.Group();
  head.position.set(0, 0.34 * S, 0.42 * S);
  torso.add(head);
  part(G.body, skin(o.head, 'feather', true), [0, 0, 0], [0.2 * S, 0.2 * S, 0.22 * S], head);
  if (o.face) part(G.body, skin(o.face, 'feather', true), [0, 0, 0.12 * S], [0.19 * S, 0.18 * S, 0.07 * S], head);
  const beak = glossy(o.beak);
  const bk = o.beakSize || 1;
  if (o.storybook) {
    const tip = plain(0x695145, 0.49);
    part(G.sph, beak, [0, -0.02 * S, 0.22 * S], [0.10 * S, 0.09 * S, 0.095 * S], head, [-0.32, 0, 0]);
    part(G.sph, tip, [0, -0.073 * S, 0.28 * S], [0.065 * S, 0.089 * S, 0.05 * S], head, [-0.48, 0, 0]);
    const crest = skin(0xf96332, 'feather');
    part(G.sph, crest, [0, 0.181 * S, -0.038 * S], [0.054 * S, 0.049 * S, 0.14 * S], head, [0.31, 0, 0]);
  } else {
    part(G.cone, beak, [0, -0.01 * S, (0.2 + 0.08 * bk) * S], [0.075 * S * Math.sqrt(bk), 0.2 * S * bk, 0.07 * S * Math.sqrt(bk)], head, [Math.PI / 2 + 0.3, 0, 0]);
    part(G.cone, beak, [0, -0.06 * S, (0.17 + 0.05 * bk) * S], [0.055 * S * Math.sqrt(bk), 0.13 * S * bk, 0.05 * S], head, [Math.PI / 2 + 0.05, 0, 0]);
    if (o.hooked) part(G.sph, beak, [0, -0.06 * S, (0.2 + 0.1 * bk) * S], [0.06 * S, 0.09 * S, 0.07 * S], head);
  }
  if (o.eyePatch) for (const s of [-1, 1]) part(G.sph, plain(o.eyePatch, 0.6), [s * 0.14 * S, 0.04 * S, 0.08 * S], [0.07 * S, 0.08 * S, 0.06 * S], head);
  eyePair(head, 0.155 * S, 0.05 * S, 0.08 * S, (o.storybook ? 0.058 : 0.042) * S, o.iris ?? 0x1a1208, o.iris ? 0x050505 : null, 1.2);
  if (o.storybook) {
    const shine = new THREE.MeshBasicMaterial({ color: 0xfff8e2 });
    for (const s of [-1, 1]) part(G.sph, shine, [s * 0.196 * S, 0.072 * S, 0.113 * S], [0.011 * S, 0.013 * S, 0.011 * S], head);
  }

  // wings: shoulder (arm) + hand, with secondary and primary feathers
  const plumage = o.storybook ? createParrotPlumage() : null;
  const mW = skin(o.wing, 'feather'), mT = skin(o.wingTip, 'feather');
  const shoulderCover = skin(o.wing, 'feather', true);
  const handCover = skin(o.wingTip, 'feather', true);
  const wings = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.24 * S, 0.12 * S, 0.1 * S);
    torso.add(shoulder);
    part(G.body, shoulderCover, [s * 0.28 * S, 0, -0.05 * S], [0.32 * S, 0.05 * S, 0.2 * S], shoulder);
    const hand = new THREE.Group();
    hand.position.set(s * 0.56 * S, 0, -0.02 * S);
    shoulder.add(hand);
    part(G.body, handCover, [s * 0.16 * S, 0, -0.02 * S], [0.2 * S, 0.035 * S, 0.13 * S], hand);
    if (plumage) {
      shoulder.add(plumage.inner(s, S));
      hand.add(plumage.outer(s, S));
    } else {
      for (let k = 0; k < 5; k++) part(G.sph, mW, [s * (0.1 + 0.1 * k) * S, -0.01 * S, -0.26 * S], [0.055 * S, 0.012 * S, 0.22 * S], shoulder, [0, s * 0.1, 0]);
      for (let k = 0; k < 6; k++) {
        const len = (0.26 + k * 0.025) * S;
        const f = new THREE.Group();
        f.position.set(s * (0.08 + 0.055 * k) * S, -0.005 * S, -0.04 * S);
        f.rotation.y = s * (0.55 - k * 0.16);
        hand.add(f);
        part(G.sph, mT, [s * len * 0.15, 0, -len * 0.5], [0.045 * S, 0.01 * S, len * 0.55], f);
      }
    }
    wings.push({ shoulder, hand, side: s });
  }
  // tail fan
  const tail = new THREE.Group();
  tail.position.set(0, -0.03 * S, -0.44 * S);
  torso.add(tail);
  const tailFeathers = [];
  const mTail = skin(o.tail, 'feather');
  for (let k = -3; k <= 3; k++) {
    const f = new THREE.Group();
    f.rotation.y = k * 0.07;
    tail.add(f);
    if (plumage) f.add(plumage.tail(k, S));
    else part(G.sph, mTail, [0, 0, -o.tailLen * 0.5 * S], [0.05 * S, 0.012 * S, o.tailLen * 0.55 * S], f);
    f.userData.k = k;
    tailFeathers.push(f);
  }

  const legs = [];
  const fm = plain(o.feet ?? 0x6b6158, 0.6);
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * 0.1 * S, 0.24 * S, 0.02 * S);
    root.add(g);
    limb([0, 0, 0], [0, -0.22 * S, 0.02 * S], 0.028 * S, 0.02 * S, fm, g);
    for (const a of [-0.45, 0, 0.45]) limb([0, -0.22 * S, 0.02 * S], [Math.sin(a) * 0.1 * S, -0.235 * S, 0.02 * S + Math.cos(a) * 0.1 * S], 0.012 * S, 0.008 * S, fm, g);
    limb([0, -0.22 * S, 0.02 * S], [0, -0.235 * S, -0.06 * S], 0.012 * S, 0.008 * S, fm, g);
    legs.push(g);
  }
  return { kind: 'bird', root, body, torso, head, wings, tail, tailFeathers, legs, sweepFold: !!plumage, phase: Math.random() * 6, idle: Math.random() * 6 };
}

// ======================================================================
function fish(o) {
  const S = o.S, Lg = o.len;
  const mammal = !!o.flatTail;
  const kind = mammal ? 'hide' : 'scales';
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mB = skin(o.body, kind, true, mammal ? { roughness: 0.35 } : {});
  const finMat = new THREE.MeshStandardMaterial({ color: o.fin, map: tex('fin'), roughness: 0.4, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
  const hgt = 0.38 * S / Math.sqrt(Lg);

  // front half
  part(G.body, mB, [0, 0, 0.16 * S * Lg], [0.25 * S, hgt, 0.4 * S * Lg], body);
  if (o.belly) part(G.body, skin(o.belly, kind, true), [0, -hgt * 0.35, 0.14 * S * Lg], [0.21 * S, hgt * 0.6, 0.36 * S * Lg], body);
  if (o.patch) for (const s of [-1, 1]) part(G.sph, plain(o.patch, 0.3), [s * 0.17 * S, hgt * 0.3, 0.36 * S * Lg], [0.05 * S, 0.06 * S, 0.13 * S], body);
  const eyeZ = 0.42 * S * Lg;
  eyePair(body, 0.17 * S, hgt * 0.25, eyeZ, 0.065 * S, mammal ? 0x111111 : 0xd9b44a, mammal ? null : 0x050505, 1.4);
  const head = new THREE.Object3D();
  head.position.set(0, hgt * 0.4, eyeZ);
  body.add(head);
  if (!mammal) for (const s of [-1, 1]) part(G.sph, plain(0x000000, 0.8), [s * 0.2 * S, 0, eyeZ - 0.15 * S], [0.01 * S, hgt * 0.65, 0.04 * S], body); // gill line
  part(G.sph, plain(0x2a1a14, 0.6), [0, -hgt * 0.15, 0.55 * S * Lg], [0.08 * S, 0.035 * S, 0.03 * S], body); // mouth

  // pectoral fins (flap)
  const pecs = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * 0.22 * S, -hgt * 0.35, 0.22 * S * Lg);
    body.add(g);
    part(G.sph, mammal ? mB : finMat, [s * 0.1 * S, 0, -0.06 * S], [0.14 * S, 0.015 * S, 0.09 * S], g, [0, s * 0.5, s * 0.3]);
    pecs.push(g);
  }
  if (o.bigFin) part(G.cone, skin(o.body, kind), [0, hgt * 1.05, 0.05 * S], [0.05 * S, 0.45 * S, 0.22 * S], body, [-0.45, 0, 0]);
  else if (!o.noFin) part(G.sph, finMat, [0, hgt * 0.92, 0], [0.015 * S, hgt * 0.5, 0.3 * S], body);

  // back half bends for swimming
  const rear = new THREE.Group();
  body.add(rear);
  part(G.body, mB, [0, 0, -0.22 * S * Lg], [0.22 * S, hgt * 0.88, 0.38 * S * Lg], rear);
  if (o.belly) part(G.body, skin(o.belly, kind, true), [0, -hgt * 0.35, -0.18 * S * Lg], [0.18 * S, hgt * 0.5, 0.32 * S * Lg], rear);
  limb([0, 0, -0.4 * S * Lg], [0, 0, -0.56 * S * Lg], 0.1 * S, 0.05 * S, skin(o.body, kind), rear);
  if (!o.noFin && !mammal) part(G.sph, finMat, [0, -hgt * 0.85, -0.3 * S * Lg], [0.012 * S, hgt * 0.3, 0.14 * S], rear); // anal fin
  if (o.spots) for (let i = 0; i < 12; i++) {
    const z = (Math.random() - 0.5) * 0.6 * S * Lg, s = Math.random() < 0.5 ? -1 : 1;
    part(G.sph, plain(0xd6d68a, 0.5), [s * 0.2 * S, (Math.random() - 0.3) * hgt * 0.5, z], [0.035 * S, 0.035 * S, 0.05 * S], z > 0 ? body : rear);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.56 * S * Lg);
  rear.add(tail);
  for (const s of [-1, 1]) {
    if (mammal) part(G.body, mB, [s * 0.16 * S, 0, -0.14 * S], [0.22 * S, 0.035 * S, 0.14 * S], tail, [0, s * -0.55, 0]);
    else part(G.sph, finMat, [0, s * 0.13 * S, -0.2 * S], [0.015 * S, o.fancy ? 0.3 * S : 0.2 * S, 0.27 * S], tail, [s * 0.6, 0, 0]);
  }
  return { kind: 'fish', root, body, head, rear, tail, pecs, phase: Math.random() * 6 };
}

// type: sky / land / water.  diet: plant / meat.
// ai: 'flee' (plant eaters run away) or 'defend' (meat eaters only fight back after you attack them).
// price 0 = free starter. Every animal can be bought in the Animal Shop.
const Q = quadruped, Bd = bird, F = fish;
export const SPECIES = {
  // ---------------- SKY
  parrot: { type: 'sky', diet: 'plant', hp: 60, atk: 9, speed: 3.2, flySpeed: 13, radius: 0.35, eye: 0.5, price: 0, emoji: '🦜', en: 'Parrot', zh: '鹦鹉', attack: 'peck',
    build: () => Bd({ S: 1, body: 0xe6392c, belly: 0xf56334, head: 0xe6392c, face: 0xffe9c4, wing: 0xd84734, wingTip: 0x168fa2, tail: 0x197cbd, tailLen: 1.1, beak: 0x59453c, hooked: true, eyePatch: 0xf5f0e6, iris: 0x6e4328, feet: 0x5a5a5a, storybook: true }) },
  parrotNpc: { ai: 'flee', alias: 'parrot', type: 'sky', diet: 'plant', hp: 30, atk: 0, speed: 9, radius: 0.35, coins: 10, xp: 18, en: 'Parrot', zh: '鹦鹉',
    build: () => Bd({ S: 1, body: 0x2fa84f, belly: 0x9be15d, head: 0xf1c40f, wing: 0x1d4ed8, wingTip: 0xd62828, tail: 0x2fa84f, tailLen: 1.1, beak: 0x333333, hooked: true }) },
  toucan: { type: 'sky', diet: 'plant', ai: 'flee', hp: 65, atk: 10, speed: 3.2, flySpeed: 13.5, radius: 0.4, eye: 0.55, price: 150, coins: 12, xp: 22, emoji: '🐦', en: 'Toucan', zh: '巨嘴鸟', attack: 'peck',
    build: () => Bd({ S: 1.05, body: 0x111111, belly: 0xffffff, head: 0x111111, face: 0xffd23f, wing: 0x1a1a1a, wingTip: 0x0a0a0a, tail: 0x111111, tailLen: 0.8, beak: 0xff8c1a, beakSize: 2.2 }) },
  owl: { type: 'sky', diet: 'meat', ai: 'defend', hp: 75, atk: 13, speed: 3, flySpeed: 12.5, radius: 0.45, eye: 0.6, price: 400, coins: 20, xp: 40, emoji: '🦉', en: 'Snowy Owl', zh: '雪鸮', attack: 'claw',
    build: () => Bd({ S: 1.2, body: 0xf4f4f0, belly: 0xffffff, head: 0xf4f4f0, face: 0xffffff, wing: 0xe8e6df, wingTip: 0x9a9a94, tail: 0xe8e6df, tailLen: 0.5, beak: 0x333333, hooked: true, iris: 0xf2c200, feet: 0xeeeeee }) },
  hawk: { type: 'sky', diet: 'meat', ai: 'defend', hp: 85, atk: 15, speed: 3.2, flySpeed: 15, radius: 0.6, eye: 0.7, price: 600, coins: 22, xp: 45, emoji: '🪶', en: 'Hawk', zh: '鹰', attack: 'claw',
    build: () => Bd({ S: 1.5, body: 0x7a5230, belly: 0xdcc6a2, head: 0xe9dfcc, wing: 0x6b4423, wingTip: 0x3b2a1a, tail: 0x9a6535, tailLen: 0.7, beak: 0xf2c14e, hooked: true, iris: 0xe0a020, feet: 0xe8c040 }) },
  eagle: { type: 'sky', diet: 'meat', ai: 'defend', hp: 120, atk: 22, speed: 3.4, flySpeed: 17, radius: 0.8, eye: 0.9, price: 1200, coins: 35, xp: 70, emoji: '🦅', en: 'Eagle', zh: '老鹰', attack: 'claw',
    build: () => Bd({ S: 1.9, body: 0x4a2f1b, belly: 0x5a3a22, head: 0xffffff, wing: 0x3d2716, wingTip: 0x22160c, tail: 0xffffff, tailLen: 0.6, beak: 0xf2b705, hooked: true, iris: 0xd9a520, feet: 0xf2c030 }) },

  // ---------------- PERSON (playable; can ride horses)
  human: { type: 'land', diet: 'plant', human: true, hp: 100, atk: 10, speed: 4.2, sprint: 8.5, radius: 0.4, eye: 1.45, price: 0, emoji: '🧑', en: 'Person', zh: '人', attack: 'punch',
    build: () => { const root = new THREE.Group(); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1, 6, 12), new THREE.MeshStandardMaterial({ color: 0x3d6fb6 })); b.position.y = 0.8; root.add(b); return { kind: 'static', root }; } },

  // ---------------- LAND (plant eaters)
  horse: { type: 'land', diet: 'plant', hp: 120, atk: 12, speed: 6, sprint: 16, radius: 0.8, eye: 2.0, price: 0, emoji: '🐎', en: 'Horse', zh: '马', attack: 'kick',
    build: () => Q({ color: 0x8b5a2b, dark: 0x2b1a10, leg: 0x7a4c22, muzzle: 0x6d4524, len: 1.25, girth: 0.6, legLen: 1.25, legR: 0.11, neckUp: 1.35, headFwd: 0.55, head: 0.3, snout: 0.42, ears: 'pointy', tail: 'hair', mane: true, hoof: 0x222222 }) },
  snail: { type: 'land', diet: 'plant', hp: 60, atk: 5, speed: 2.8, sprint: 5.2, radius: 0.6, eye: 1.05, price: 25, emoji: '🐌', en: 'Snail', zh: '蜗牛', attack: 'bite',
    build: buildStorybookSnail },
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
    build: () => Q({ color: 0x2a2a2a, belly: 0xe8e8e8, len: 0.95, girth: 0.5, legLen: 0.45, legR: 0.1, neckUp: 0.5, headFwd: 0.25, head: 0.3, snout: 0.35, ears: 'round', tail: 'short', skin: 'hide' }) },
  zebra: { type: 'land', diet: 'plant', ai: 'flee', hp: 130, atk: 14, speed: 6, sprint: 16, radius: 0.8, eye: 1.9, price: 450, coins: 18, xp: 34, emoji: '🦓', en: 'Zebra', zh: '斑马', attack: 'kick',
    build: () => Q({ color: 0xf5f5f0, dark: 0x111111, leg: 0xe8e8e2, muzzle: 0x222222, len: 1.15, girth: 0.56, legLen: 1.1, legR: 0.1, neckUp: 1.3, headFwd: 0.5, head: 0.29, snout: 0.4, ears: 'pointy', tail: 'tuft', mane: true, hoof: 0x111111, stripes: 0x151515 }) },
  bison: { type: 'land', diet: 'plant', ai: 'flee', hp: 200, atk: 18, speed: 5, sprint: 12, radius: 1.5, eye: 2.0, price: 700, coins: 30, xp: 60, emoji: '🦬', en: 'Bison', zh: '野牛', attack: 'headbutt',
    build: () => Q({ color: 0x4a3221, dark: 0x2a1a10, len: 1.4, girth: 0.9, legLen: 0.85, legR: 0.16, neckUp: 0.15, headFwd: 0.3, head: 0.48, snout: 0.28, ears: 'round', horns: true, hump: true, shaggy: true, tail: 'short', beard: true, hoof: 0x1a1a1a }) },
  giraffe: { type: 'land', diet: 'plant', ai: 'flee', hp: 180, atk: 16, speed: 5.5, sprint: 14, radius: 0.9, eye: 4.4, price: 900, coins: 26, xp: 50, emoji: '🦒', en: 'Giraffe', zh: '长颈鹿', attack: 'kick',
    build: () => Q({ color: 0xe0a94a, dark: 0x6b3d1a, leg: 0xe8c07a, len: 0.95, girth: 0.55, legLen: 1.9, legR: 0.1, neckUp: 5.5, headFwd: 0.9, head: 0.28, snout: 0.3, ears: 'pointy', tail: 'tuft', mane: true, hoof: 0x2a2a2a, spots: 0x7a4419, spotCount: 34, spotSize: 0.16 }) },
  rhino: { type: 'land', diet: 'plant', ai: 'flee', hp: 300, atk: 26, speed: 5, sprint: 12, radius: 1.4, eye: 1.8, price: 1600, coins: 40, xp: 80, emoji: '🦏', en: 'Rhino', zh: '犀牛', attack: 'headbutt',
    build: () => Q({ color: 0x8a8781, len: 1.4, girth: 0.85, legLen: 0.7, legR: 0.18, neckUp: 0.25, headFwd: 0.4, head: 0.45, snout: 0.45, ears: 'pointy', tail: 'tuft', noseHorn: true, skin: 'hide', hoof: 0x55524d }) },
  elephant: { type: 'land', diet: 'plant', ai: 'flee', hp: 420, atk: 30, speed: 4.5, sprint: 10, radius: 2.0, eye: 3.2, price: 2200, coins: 50, xp: 100, emoji: '🐘', en: 'Elephant', zh: '大象', attack: 'stomp',
    build: () => Q({ color: 0x8e8b86, len: 1.6, girth: 1.2, legLen: 1.4, legR: 0.28, neckUp: 0.5, headFwd: 0.3, head: 0.75, snout: 0.25, tail: 'tuft', trunk: true, bigEars: true, tusks: true, skin: 'hide' }) },

  // ---------------- FARM (live in the paddock at Sunny Farm)
  cow: { type: 'land', diet: 'plant', ai: 'flee', farm: true, hp: 160, atk: 14, speed: 4, sprint: 10, radius: 1.1, eye: 1.5, price: 200, coins: 8, xp: 20, emoji: '🐄', en: 'Cow', zh: '奶牛', attack: 'headbutt',
    build: () => Q({ color: 0xf2efe8, dark: 0x222222, len: 1.2, girth: 0.7, legLen: 0.8, legR: 0.13, neckUp: 0.4, headFwd: 0.35, head: 0.36, snout: 0.25, ears: 'round', horns: true, tail: 'tuft', hoof: 0x333333, spots: 0x1a1a1a, spotCount: 14, spotSize: 0.3 }) },
  donkey: { type: 'land', diet: 'plant', ai: 'flee', farm: true, hp: 130, atk: 13, speed: 5, sprint: 12, radius: 0.8, eye: 1.6, price: 250, coins: 8, xp: 20, emoji: '🫏', en: 'Donkey', zh: '驴', attack: 'kick',
    build: () => Q({ color: 0x8a8580, dark: 0x3a3632, len: 1.0, girth: 0.5, legLen: 0.95, legR: 0.1, neckUp: 1.1, headFwd: 0.45, head: 0.3, snout: 0.4, ears: 'long', tail: 'tuft', mane: true, hoof: 0x222222 }) },
  alpaca: { type: 'land', diet: 'plant', ai: 'flee', farm: true, hp: 110, atk: 11, speed: 5, sprint: 12, radius: 0.7, eye: 2.0, price: 300, coins: 8, xp: 20, emoji: '🦙', en: 'Alpaca', zh: '羊驼', attack: 'kick',
    build: () => Q({ color: 0xe8dcc4, len: 0.8, girth: 0.5, legLen: 0.9, legR: 0.09, neckUp: 2.5, headFwd: 0.3, head: 0.24, snout: 0.2, ears: 'pointy', tail: 'puff', shaggy: true, hoof: 0x333333 }) },
  whiteHorse: { type: 'land', diet: 'plant', ai: 'flee', farm: true, hp: 130, atk: 13, speed: 6.5, sprint: 17, radius: 0.8, eye: 2.0, price: 800, coins: 10, xp: 24, emoji: '🐴', en: 'White Horse', zh: '白马', attack: 'kick',
    build: () => Q({ color: 0xf4f2ec, dark: 0xdedad0, leg: 0xeae6dc, len: 1.25, girth: 0.6, legLen: 1.25, legR: 0.11, neckUp: 1.35, headFwd: 0.55, head: 0.3, snout: 0.42, ears: 'pointy', tail: 'hair', mane: true, hoof: 0x444444 }) },

  // ---------------- LAND (meat eaters)
  snake: { type: 'land', diet: 'meat', hp: 70, atk: 12, speed: 4, sprint: 9, radius: 0.58, eye: 0.82, price: 125, emoji: '🐍', en: 'Snake', zh: '蛇', attack: 'bite',
    build: buildStorybookSnake },
  fox: { type: 'land', diet: 'meat', ai: 'defend', hp: 70, atk: 11, speed: 5.5, sprint: 14, radius: 0.45, eye: 0.7, price: 250, coins: 14, xp: 28, emoji: '🦊', en: 'Fox', zh: '狐狸', attack: 'bite',
    build: () => Q({ color: 0xd2691e, belly: 0xf5efe6, leg: 0x3a2418, len: 0.55, girth: 0.25, legLen: 0.36, legR: 0.05, neckUp: 0.75, headFwd: 0.14, head: 0.21, snout: 0.22, ears: 'pointy', tail: 'bushy', tailTip: 0xffffff, muzzle: 0xf5efe6 }) },
  arcticFox: { type: 'land', diet: 'meat', ai: 'defend', hp: 70, atk: 11, speed: 5.5, sprint: 14, radius: 0.45, eye: 0.7, price: 300, coins: 15, xp: 30, emoji: '🦊', en: 'Arctic Fox', zh: '北极狐', attack: 'bite',
    build: () => Q({ color: 0xf4f4f0, belly: 0xffffff, leg: 0xe0e0dc, dark: 0x222222, len: 0.55, girth: 0.27, legLen: 0.32, legR: 0.05, neckUp: 0.75, headFwd: 0.14, head: 0.21, snout: 0.2, ears: 'pointy', tail: 'bushy', muzzle: 0xffffff }) },
  wolf: { type: 'land', diet: 'meat', ai: 'defend', hp: 120, atk: 17, speed: 6, sprint: 16, radius: 0.7, eye: 1.0, price: 500, coins: 28, xp: 55, emoji: '🐺', en: 'Wolf', zh: '狼', attack: 'bite',
    build: () => Q({ color: 0x7d7d80, dark: 0x55555a, belly: 0xd8d6d0, leg: 0x6b6b6e, muzzle: 0xd8d6d0, len: 0.85, girth: 0.36, legLen: 0.6, legR: 0.07, neckUp: 0.75, headFwd: 0.2, head: 0.26, snout: 0.28, ears: 'pointy', tail: 'bushy' }) },
  jaguar: { type: 'land', diet: 'meat', ai: 'defend', hp: 150, atk: 22, speed: 6, sprint: 17, radius: 0.8, eye: 1.0, price: 900, coins: 32, xp: 62, emoji: '🐆', en: 'Jaguar', zh: '美洲豹', attack: 'claw',
    build: () => Q({ color: 0xd9a441, belly: 0xf3e6c8, leg: 0xcf9a3a, dark: 0x3a2a14, len: 0.95, girth: 0.38, legLen: 0.5, legR: 0.09, neckUp: 0.6, headFwd: 0.2, head: 0.27, snout: 0.16, ears: 'round', tail: 'long', cat: true, spots: 0x2a1d0e, spotCount: 40, spotSize: 0.1 }) },
  snowLeopard: { type: 'land', diet: 'meat', ai: 'defend', hp: 160, atk: 23, speed: 6, sprint: 17, radius: 0.8, eye: 1.0, price: 1000, coins: 34, xp: 66, emoji: '🐆', en: 'Snow Leopard', zh: '雪豹', attack: 'claw', climber: true,
    build: () => Q({ color: 0xe6e3dc, belly: 0xffffff, leg: 0xdedad2, dark: 0x5a5a5a, len: 0.95, girth: 0.37, legLen: 0.45, legR: 0.09, neckUp: 0.6, headFwd: 0.2, head: 0.26, snout: 0.16, ears: 'round', tail: 'long', tailLen: 1.5, cat: true, spots: 0x55534f, spotCount: 34, spotSize: 0.1 }) },
  bear: { type: 'land', diet: 'meat', ai: 'defend', hp: 260, atk: 28, speed: 5, sprint: 13, radius: 1.1, eye: 1.4, price: 1200, coins: 40, xp: 80, emoji: '🐻', en: 'Brown Bear', zh: '棕熊', attack: 'claw',
    build: () => Q({ color: 0x5c3d24, dark: 0x4a301c, muzzle: 0x8a6a4a, len: 1.0, girth: 0.75, legLen: 0.6, legR: 0.17, neckUp: 0.4, headFwd: 0.25, head: 0.4, snout: 0.22, ears: 'round', tail: 'short', hump: true }) },
  polarBear: { type: 'land', diet: 'meat', ai: 'defend', hp: 300, atk: 30, speed: 5, sprint: 13, radius: 1.2, eye: 1.5, price: 1500, coins: 45, xp: 90, emoji: '🐻‍❄️', en: 'Polar Bear', zh: '北极熊', attack: 'claw',
    build: () => Q({ color: 0xf2efe6, dark: 0xe6e1d4, len: 1.15, girth: 0.75, legLen: 0.62, legR: 0.17, neckUp: 0.5, headFwd: 0.4, head: 0.38, snout: 0.25, ears: 'round', tail: 'short' }) },
  tiger: { type: 'land', diet: 'meat', ai: 'defend', hp: 260, atk: 32, speed: 6, sprint: 18, radius: 1.0, eye: 1.2, price: 2000, coins: 50, xp: 100, emoji: '🐅', en: 'Tiger', zh: '老虎', attack: 'claw',
    build: () => Q({ color: 0xe07b1f, belly: 0xf8f0e0, leg: 0xd87520, dark: 0x1a1a1a, muzzle: 0xf8f0e0, len: 1.3, girth: 0.44, legLen: 0.72, legR: 0.13, neckUp: 0.55, headFwd: 0.25, head: 0.3, snout: 0.16, ears: 'round', tail: 'long', cat: true, stripes: 0x1a1210 }) },
  lion: { type: 'land', diet: 'meat', ai: 'defend', hp: 280, atk: 33, speed: 6, sprint: 18, radius: 1.0, eye: 1.3, price: 2500, coins: 55, xp: 110, emoji: '🦁', en: 'Lion', zh: '狮子', attack: 'claw',
    build: () => Q({ color: 0xd6a85a, belly: 0xeed9ae, leg: 0xcf9f52, dark: 0x5a3416, len: 1.3, girth: 0.46, legLen: 0.75, legR: 0.13, neckUp: 0.6, headFwd: 0.25, head: 0.31, snout: 0.17, ears: 'round', tail: 'tuft', cat: true, lionMane: 0x7a4a1e }) },

  // ---------------- WATER
  goldfish: { type: 'water', diet: 'plant', hp: 50, atk: 7, speed: 6, dash: 15, radius: 0.35, eye: 0.3, price: 0, emoji: '🐠', en: 'Goldfish', zh: '金鱼', attack: 'bite', landTime: 9,
    build: buildStorybookGoldfish },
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
    build: () => Q({ color: 0x4a5a2a, belly: 0xb7b07a, leg: 0x44522a, dark: 0x2f3a1a, len: 1.2, girth: 0.38, legLen: 0.22, legR: 0.09, neckUp: 0.15, headFwd: 0.35, head: 0.28, snout: 0.7, ears: 'none', tail: 'long', tailLen: 1.7, skin: 'plates', iris: 0xc9b23a }) },
  shark: { type: 'water', diet: 'meat', ai: 'defend', hp: 280, atk: 32, speed: 7.5, dash: 20, radius: 1.3, eye: 0.8, price: 2000, coins: 50, xp: 100, emoji: '🦈', en: 'Shark', zh: '鲨鱼', attack: 'bite', landTime: 6,
    build: () => F({ S: 2.2, len: 1.9, body: 0x6f7d88, belly: 0xeef1f3, fin: 0x6f7d88, bigFin: true }) },
  orca: { type: 'water', diet: 'meat', ai: 'defend', hp: 400, atk: 38, speed: 7, dash: 20, radius: 1.8, eye: 1.0, price: 3000, coins: 70, xp: 140, emoji: '🐋', en: 'Orca', zh: '虎鲸', attack: 'bite', landTime: 6,
    build: () => F({ S: 3, len: 1.8, body: 0x111214, belly: 0xffffff, fin: 0x111214, bigFin: true, flatTail: true, patch: 0xffffff }) },
};

// Animals shown in the shop, in order
export const SHOP_ORDER = Object.keys(SPECIES).filter((k) => !SPECIES[k].alias)
  .sort((a, b) => (SPECIES[a].price - SPECIES[b].price));

export function buildModel(sp, opts = {}) {
  if (sp === 'human' && hasHuman()) { const h = buildHumanPlayer(opts.shirt); h.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return h; }
  const m = hasGltf(sp) ? buildGltf(sp) : SPECIES[sp].build();
  m.root.traverse((o) => { if (o.isMesh && !o.userData.skipShadow) o.castShadow = true; });
  m.mats = [];
  m.root.traverse((o) => { if (o.isMesh && !m.mats.includes(o.material)) m.mats.push(o.material); });
  return m;
}

export function flash(m, on) {
  for (const mt of m.mats) if (mt.emissive) mt.emissive.setHex(on ? 0x992222 : 0x000000);
}

const approach = (cur, target, k) => cur + (target - cur) * Math.min(1, k);

// st: { dt, v (speed m/s), flying, diving, swimming, eating, lunge (0..1), t }
export function animate(m, st) {
  if (m.kind === 'gltf') { animateGltf(m, st); return; }
  if (m.kind === 'human') { animateHumanPlayer(m, st); return; }
  if (m.kind === 'snail') { animateStorybookSnail(m, st); return; }
  if (m.kind === 'snake') { animateStorybookSnake(m, st); return; }
  if (m.kind === 'static') return;
  const { dt, t } = st;
  const sc = m.root.scale.x || 1;
  if (m.kind === 'quad') {
    const LLs = m.legLen * sc;
    const v = st.v;
    m.phase += dt * (v / Math.max(0.15, LLs * 2.6)) * Math.PI * 2 * 0.5;
    const a = Math.min(0.62, v / (LLs * 5 + 0.5));
    const gallop = v > LLs * 7;
    const offs = gallop ? [0, 0.35, Math.PI, Math.PI + 0.35] : [0, Math.PI, Math.PI, 0];
    m.legs.forEach((L, i) => {
      const p = m.phase + offs[i];
      L.hip.rotation.x = Math.sin(p) * a;
      const lift = Math.max(0, -Math.cos(p)) * a;
      L.knee.rotation.x = L.front ? lift * 1.7 : -lift * 1.1;
    });
    const bob = v > 0.1 ? Math.abs(Math.sin(m.phase)) * a * 0.08 * m.legLen : 0;
    m.body.position.y = m.bodyY + bob;
    m.body.rotation.x = gallop ? Math.sin(m.phase * 2) * 0.05 : (st.lunge > 0 ? -0.12 * st.lunge : 0);
    m.body.rotation.z = v > 0.1 && !gallop ? Math.sin(m.phase) * 0.02 : 0;
    // breathing
    const br = 1 + Math.sin(t * (v > 3 ? 5 : 2.2) + m.idle) * (v > 3 ? 0.025 : 0.014);
    m.torso.scale.set(br, br, 1);
    // head: eat, attack, look around when standing still
    const hx = st.eating ? 0.9 + Math.sin(t * 8) * 0.08 : st.lunge > 0 ? -0.35 : (v < 0.2 ? Math.sin(t * 0.35 + m.idle) * 0.08 : 0.05);
    m.head.rotation.x = approach(m.head.rotation.x, hx, dt * 8);
    m.head.rotation.y = approach(m.head.rotation.y, v < 0.2 && !st.eating ? Math.sin(t * 0.27 + m.idle * 2) * 0.35 : 0, dt * 3);
    // ears flick now and then
    m.twitch -= dt;
    if (m.twitch < -Math.random() * 6) m.twitch = 0.25;
    for (const e of m.ears) {
      const tw = m.twitch > 0 && e.userData.side > 0 ? Math.sin(m.twitch * 40) * 0.25 : 0;
      e.rotation.y = tw + Math.sin(t * 1.3 + e.userData.side) * 0.05;
    }
    // tail sways, lifts when running
    m.tail.forEach((g, i) => {
      g.rotation.y = Math.sin(t * (v > 1 ? 4 : 1.6) + i * 0.7 + m.idle) * (0.12 + i * 0.08);
      if (i === 0) {
        g.userData.base ??= g.rotation.x;
        g.rotation.x = g.userData.base + Math.min(0.6, v * 0.05);
      }
    });
  } else if (m.kind === 'bird') {
    const fly = st.flying;
    const glide = fly && !st.diving && Math.sin(t * 0.8 + m.idle) > 0.35;
    m.phase += dt * (fly ? (glide ? 2 : 12) : st.v * 7);
    m.torso.rotation.x = approach(m.torso.rotation.x, fly ? 0.05 : -0.28, dt * 5);
    for (const w of m.wings) {
      const s = w.side;
      if (fly) {
        const amp = st.diving ? 0.05 : glide ? 0.08 : 0.85;
        w.shoulder.rotation.y = approach(w.shoulder.rotation.y, 0, dt * 8);
        w.hand.rotation.y = approach(w.hand.rotation.y, 0, dt * 8);
        w.shoulder.rotation.z = s * Math.sin(m.phase) * amp + (st.diving ? -s * 0.7 : glide ? s * 0.08 : 0);
        w.hand.rotation.z = s * Math.sin(m.phase - 0.7) * amp * 0.6 + (st.diving ? -s * 0.4 : 0);
      } else {
        w.shoulder.rotation.y = approach(w.shoulder.rotation.y, s * (m.sweepFold ? 1.25 : -1.3), dt * 8);
        w.hand.rotation.y = approach(w.hand.rotation.y, s * (m.sweepFold ? 0.62 : 2.6), dt * 8);
        w.shoulder.rotation.z = approach(w.shoulder.rotation.z, -s * (m.sweepFold ? 0.22 : 0.12), dt * 8);
        w.hand.rotation.z = approach(w.hand.rotation.z, 0, dt * 8);
      }
    }
    for (const f of m.tailFeathers) f.rotation.y = f.userData.k * (fly ? 0.16 : 0.06);
    m.tail.rotation.x = fly ? 0.05 : -0.25 + Math.sin(t * 2 + m.idle) * 0.04;
    m.legs[0].rotation.x = fly ? 1.2 : Math.sin(m.phase) * 0.6;
    m.legs[1].rotation.x = fly ? 1.2 : -Math.sin(m.phase) * 0.6;
    const hx = st.eating ? 0.8 + Math.sin(t * 12) * 0.2 : st.lunge > 0 ? 0.5 : (!fly && st.v > 0.2 ? Math.sin(m.phase) * 0.15 : 0);
    m.head.rotation.x = approach(m.head.rotation.x, hx, dt * 12);
    // quick bird-like head turns when standing
    if (!fly && st.v < 0.2 && Math.sin(t * 0.9 + m.idle) > 0.97) m.head.userData.look = (Math.random() - 0.5) * 1.4;
    m.head.rotation.y = approach(m.head.rotation.y, fly ? 0 : (m.head.userData.look || 0), dt * 14);
    const br = 1 + Math.sin(t * 3 + m.idle) * 0.015;
    m.torso.scale.set(br, br, 1);
  } else {
    const swim = st.swimming;
    m.phase += dt * (swim ? 5 + st.v * 2.2 : 14);
    const a = swim ? 0.22 + Math.min(0.15, st.v * 0.02) : 0.4;
    m.body.rotation.y = Math.sin(m.phase + 0.8) * a * 0.25;
    m.rear.rotation.y = Math.sin(m.phase) * a;
    m.tail.rotation.y = Math.sin(m.phase - 1.1) * a * 1.8;
    for (const p of m.pecs) p.rotation.y = Math.sin(t * 4 + p.position.x) * 0.3;
    m.body.rotation.z = approach(m.body.rotation.z, swim ? 0 : Math.PI / 2 * 0.9, dt * 6); // flops on its side out of water
  }
}
