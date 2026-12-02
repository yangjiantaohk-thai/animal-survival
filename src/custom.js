// Customise your animal: body colour, an accessory on the head, and a name shown above you.
import * as THREE from 'three';

export const COLORS = [null, 0xffffff, 0x222222, 0x8b5a2b, 0xd2691e, 0xf2c14e, 0xe63946, 0xff8fab, 0x7b2cbf, 0x3a86ff, 0x2a9d8f, 0x70c050];
export const ACCESSORIES = ['none', 'crown', 'cap', 'party', 'flower', 'bow', 'scarf', 'glasses', 'farmCap', 'flightGoggles', 'pearlCrown', 'fernCrown', 'leafCap'];
export const ACC_ICON = { none: '🚫', crown: '👑', cap: '🧢', party: '🥳', flower: '🌸', bow: '🎀', scarf: '🧣', glasses: '🕶️', farmCap: '🤠', flightGoggles: '🥽', pearlCrown: '🦪', fernCrown: '🌿', leafCap: '🍃' };

const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...extra });

function makeAccessory(id) {
  const g = new THREE.Group();
  if (id === 'fernCrown') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.05, 8, 24), mat(0x927044));
    band.rotation.x = -Math.PI / 2;
    g.add(band);
    const leafShape = new THREE.SphereGeometry(1, 12, 8);
    const leaves = [mat(0x85b44f), mat(0xc1ce63)];
    for (let i = -2; i <= 2; i++) {
      const leaf = new THREE.Mesh(leafShape, leaves[Math.abs(i) % 2]);
      leaf.position.set(i * 0.15, 0.21 - Math.abs(i) * 0.045, 0.32 - i * i * 0.034);
      leaf.scale.set(0.10, 0.27 - Math.abs(i) * 0.046, 0.043);
      leaf.rotation.z = -i * 0.34;
      g.add(leaf);
    }
  } else if (id === 'pearlCrown') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 20), mat(0x70dac6));
    band.rotation.x = -Math.PI / 2;
    g.add(band);
    const pearl = mat(0xffeed9, { roughness: 0.25, emissive: 0x573053 });
    const bead = new THREE.SphereGeometry(0.12, 12, 8);
    for (const angle of [-Math.PI / 3, 0, Math.PI / 3]) {
      const gem = new THREE.Mesh(bead, pearl);
      gem.position.set(0.34 * Math.sin(angle), angle === 0 ? 0.21 : 0.13, 0.34 * Math.cos(angle));
      g.add(gem);
    }
  } else if (id === 'crown') {
    const gold = mat(0xffd23f, { metalness: 0.7, roughness: 0.25, emissive: 0x4a3000 });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 16, 1, true), gold));
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6), gold);
      const a = (i / 6) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.45, 0.33, Math.sin(a) * 0.45);
      g.add(sp);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat([0xe63946, 0x3a86ff, 0x2a9d8f][i % 3]));
      gem.position.set(Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.5);
      g.add(gem);
    }
  } else if (id === 'cap' || id === 'farmCap' || id === 'leafCap') {
    const c = mat({ cap: 0xe63946, farmCap: 0xe4a74e, leafCap: 0x6b9a45 }[id]);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), c);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16, 1, false, -Math.PI / 2, Math.PI), c);
    brim.position.set(0, 0.02, 0.28);
    brim.scale.set(1, 1, 1.4);
    g.add(top, brim);
    if (id === 'farmCap') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.5, 0.09, 16), mat(0x663922));
      band.position.y = 0.055;
      g.add(band);
    }
    if (id === 'leafCap') {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat(0xc8da67));
      leaf.scale.set(0.17, 0.35, 0.07);
      leaf.position.set(0.19, 0.47, 0.16);
      leaf.rotation.z = -0.65;
      g.add(leaf);
    }
  } else if (id === 'party') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 16), mat(0x7b2cbf));
    cone.position.y = 0.45;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(0xffd23f));
    ball.position.y = 0.92;
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 16), mat(0xff8fab));
    stripe.rotation.x = Math.PI / 2; stripe.position.y = 0.3;
    g.add(cone, ball, stripe);
  } else if (id === 'flower') {
    const petal = mat(0xff8fab);
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), petal);
      const a = (i / 6) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.18, 0.1, Math.sin(a) * 0.18);
      p.scale.set(1, 0.4, 1);
      g.add(p);
    }
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(0xffd23f));
    mid.position.y = 0.14;
    g.add(mid);
    g.position.x = 0.25;
  } else if (id === 'bow') {
    const c = mat(0xe63946);
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 10), c);
      w.rotation.z = s * Math.PI / 2;
      w.position.x = s * 0.2;
      g.add(w);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), c));
    g.position.y = 0.1;
  } else if (id === 'scarf') {
    const c = mat(0x3a86ff);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 20), c);
    ring.rotation.x = Math.PI / 2;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.06), c);
    tail.position.set(0.25, -0.3, 0.35);
    g.add(ring, tail);
    g.userData.neck = true;
  } else if (id === 'glasses' || id === 'flightGoggles') {
    const goggles = id === 'flightGoggles';
    const c = mat(goggles ? 0x32679c : 0x111111, { roughness: 0.1, metalness: 0.4 });
    const frame = goggles ? mat(0xf2c14e) : c;
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16), c);
      l.rotation.x = Math.PI / 2;
      l.position.set(s * 0.2, 0, 0.42);
      g.add(l);
      if (goggles) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.038, 8, 16), frame);
        rim.position.copy(l.position);
        g.add(rim);
      }
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), frame);
    bridge.position.z = 0.42;
    g.add(bridge);
    g.userData.face = true;
  }
  return g;
}

// find the head of any kind of model
function headOf(m) {
  if (m.head) return m.head;
  let head = null, neck = null;
  m.root.traverse((o) => {
    if (!o.isBone) return;
    if (!head && /^head$/i.test(o.name)) head = o;
    if (!neck && /neck1|^neck$/i.test(o.name)) neck = o;
  });
  return { head: head || neck, neck: neck || head };
}

function tintPaintedCoat(mesh, color) {
  const { coatVertices, coatColors } = mesh.userData;
  if (color == null && !coatColors) return;
  if (!coatColors) {
    // Pony instances share their source mesh until a player changes its coat.
    mesh.userData.coatColors = mesh.geometry.getAttribute('color');
    mesh.geometry = mesh.geometry.clone();
  }
  const source = mesh.userData.coatColors;
  const painted = mesh.geometry.getAttribute('color');
  const tint = color == null ? null : new THREE.Color(color);
  const vertex = new THREE.Color();
  for (let i = 0; i < coatVertices; i++) {
    vertex.fromBufferAttribute(source, i);
    if (tint) vertex.lerp(tint, 0.6);
    painted.setXYZ(i, vertex.r, vertex.g, vertex.b);
  }
  painted.needsUpdate = true;
}

// cu: { color, acc } ; size: rough head size in metres
export function applyCustom(m, cu, size = 0.4) {
  if (!m) return;
  // colour: blend every material toward the chosen colour (keeping shading and patterns)
  m.root.traverse((o) => {
    if (!o.isMesh || o.userData.isAcc) return;
    if (o.userData.coatVertices) {
      tintPaintedCoat(o, cu?.color);
      return;
    }
    for (const mt of [].concat(o.material)) {
      if (!mt.color) continue;
      mt.userData.orig ??= mt.color.getHex();
      mt.color.setHex(mt.userData.orig);
      if (cu?.color != null) mt.color.lerp(new THREE.Color(cu.color), 0.6);
    }
  });
  if (m.acc) { m.acc.parent?.remove(m.acc); m.acc = null; }
  if (cu?.acc && cu.acc !== 'none') {
    const a = makeAccessory(cu.acc);
    a.traverse((o) => { if (o.isMesh) { o.userData.isAcc = true; o.castShadow = true; } });
    a.scale.setScalar(size);
    m.root.add(a);
    m.acc = a;
    m.accSize = size;
    const h = headOf(m);
    m.accHead = h.head || h; m.accNeck = h.neck || h;
  }
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
// keep the accessory on the head while the animal moves
export function updateCustom(m) {
  if (!m?.acc || !m.accHead) return;
  const target = m.acc.userData.neck ? m.accNeck : m.accHead;
  target.getWorldPosition(_p);
  m.root.worldToLocal(_p);
  const up = m.acc.userData.neck ? -0.05 : m.acc.userData.face ? 0.05 : m.accSize * 0.55;
  m.acc.position.set(_p.x, _p.y + up, _p.z + (m.acc.userData.face ? m.accSize * 0.1 : 0));
  m.acc.rotation.set(0, 0, 0);
  if (m.acc.userData.face) { target.getWorldQuaternion(_q); }
}
