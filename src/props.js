// Buildings and landmarks: the farm with a stable, igloos, jungle temple, mountain cabin, castle ruins.
import * as THREE from 'three';
import { farmWallMaterial, finishFarmhouse, finishPaddockFence, finishStable, makeFarmTimber, makeStorybookWindmill, placeHayBales } from './farm-art.js';

function canvasTex(draw, rep = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  draw(c.getContext('2d'), 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...rep);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const TEX = {};
const planks = () => (TEX.planks ||= canvasTex((x, s) => {
  x.fillStyle = '#c9c9c9'; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 8; i++) {
    const g = 175 + Math.random() * 60;
    x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(0, i * 32 + 2, s, 29);
    x.strokeStyle = 'rgba(80,80,80,.35)';
    for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(0, i * 32 + 6 + k * 4 + Math.random() * 3); x.lineTo(s, i * 32 + 6 + k * 4 + Math.random() * 3); x.stroke(); }
  }
}));
const stones = () => (TEX.stones ||= canvasTex((x, s) => {
  x.fillStyle = '#777'; x.fillRect(0, 0, s, s);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) {
    const g = 150 + Math.random() * 70;
    x.fillStyle = `rgb(${g},${g},${g - 8})`;
    x.fillRect(c * 52 + (r % 2) * 26 + 2, r * 32 + 2, 48, 28);
  }
}));
const shingles = () => (TEX.shingles ||= canvasTex((x, s) => {
  x.fillStyle = '#bbb'; x.fillRect(0, 0, s, s);
  for (let r = 0; r < 12; r++) for (let c = 0; c < 10; c++) {
    const g = 140 + Math.random() * 80;
    x.fillStyle = `rgb(${g},${g},${g})`;
    x.fillRect(c * 26 + (r % 2) * 13, r * 22, 24, 20);
  }
}, [3, 3]));

const M = {
  wood: (c = 0x8b5a2b) => new THREE.MeshStandardMaterial({ color: c, map: planks(), roughness: 0.9 }),
  stone: (c = 0xb0aaa0) => new THREE.MeshStandardMaterial({ color: c, map: stones(), roughness: 0.95 }),
  roof: (c = 0x8e2f24) => new THREE.MeshStandardMaterial({ color: c, map: shingles(), roughness: 0.85 }),
  plain: (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r }),
};

function box(w, h, d, mat, x, y, z, parent, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
// gable roof over a w x d footprint
function gable(w, d, h, mat, y, parent) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.4, 0); shape.lineTo(0, h); shape.lineTo(w / 2 + 0.4, 0); shape.lineTo(-w / 2 - 0.4, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d + 0.8, bevelEnabled: false });
  g.translate(0, 0, -(d + 0.8) / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.y = y;
  m.castShadow = true;
  parent.add(m);
  return m;
}

// colliders: circles along a rectangle's walls
function wallColliders(list, cx, cz, w, d, ry, r = 0.9) {
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const add = (lx, lz) => list.push({ x: cx + lx * cos + lz * sin, z: cz - lx * sin + lz * cos, r });
  for (let x = -w / 2; x <= w / 2; x += 1.5) { add(x, -d / 2); add(x, d / 2); }
  for (let z = -d / 2; z <= d / 2; z += 1.5) { add(-w / 2, z); add(w / 2, z); }
}

// ---------------------------------------------------------------- farm
export function buildFarm(root, at, heightAt, colliders) {
  const g = new THREE.Group();
  g.position.set(at.x, at.h, at.z);
  root.add(g);
  const wood = M.wood(0x9a4a2c), woodLight = M.wood(0xc49a6c);
  const timber = makeFarmTimber();
  const bales = [];

  // stable: long building, open front with stalls
  {
    const s = new THREE.Group();
    s.position.set(-10, 0, -8);
    g.add(s);
    const W = 14, D = 6, H = 3.6;
    box(W, H, 0.3, wood, 0, H / 2, -D / 2, s);                 // back wall
    box(0.3, H, D, wood, -W / 2, H / 2, 0, s);                 // side walls
    box(0.3, H, D, wood, W / 2, H / 2, 0, s);
    for (let i = -2; i <= 2; i++) box(0.2, H * 0.6, D * 0.8, woodLight, i * (W / 5) + W / 10, H * 0.3, -0.3, s); // stall walls
    for (let i = -3; i <= 3; i++) box(0.25, H, 0.25, wood, i * (W / 6), H / 2, D / 2, s);          // front posts
    box(W, 0.3, 0.3, wood, 0, H, D / 2, s);
    gable(D, W, 2.2, M.roof(0xa75b43), H, s).rotation.y = Math.PI / 2;
    for (let i = -2; i <= 2; i++) bales.push({ x: -10 + i * (W / 5) + 0.8, z: -9.6, radius: 0.5, width: 0.9 });
    finishStable(s, W, D, H, timber);
    wallColliders(colliders, at.x - 10, at.z - 8 - 0.4, W, D - 0.8, 0, 0.6);
  }

  // farmhouse
  {
    const h = new THREE.Group();
    h.position.set(14, 0, -10);
    g.add(h);
    const W = 8, D = 7, H = 3.4;
    box(W, H, D, farmWallMaterial(), 0, H / 2, 0, h);
    gable(W, D, 2.6, M.plain(0xb7664b), H, h);
    finishFarmhouse(h, W, D, H);
    wallColliders(colliders, at.x + 14, at.z - 10, W, D, 0, 0.8);
  }

  // windmill with turning blades
  const blades = makeStorybookWindmill(g);
  colliders.push({ x: at.x + 26, z: at.z + 6, r: 2.8 });

  // paddock fence (where the farm animals live)
  const pen = { x: at.x - 2, z: at.z + 14, w: 30, d: 18 };
  {
    const fence = new THREE.Group();
    fence.position.set(pen.x - at.x, 0, pen.z - at.z);
    g.add(fence);
    const sides = [[-pen.w / 2, -pen.d / 2, pen.w / 2, -pen.d / 2], [pen.w / 2, -pen.d / 2, pen.w / 2, pen.d / 2], [pen.w / 2, pen.d / 2, -pen.w / 2, pen.d / 2], [-pen.w / 2, pen.d / 2, -pen.w / 2, -pen.d / 2]];
    const posts = new Map();
    const spans = [];
    const GATE = 3.6;
    const side = (x1, z1, x2, z2, gateAtEnd = false, gateAtStart = false) => {
      const length = Math.hypot(x2 - x1, z2 - z1);
      const boards = Math.max(1, Math.round(length / 2.5));
      const normal = [(z1 - z2) / length, (x2 - x1) / length];
      let previousX = x1, previousZ = z1;
      for (let i = 0; i <= boards; i++) {
        const x = THREE.MathUtils.lerp(x1, x2, i / boards);
        const z = THREE.MathUtils.lerp(z1, z2, i / boards);
        const key = `${x}:${z}`;
        const post = posts.get(key) ?? { x, z, gate: false, faces: [] };
        if ((i === 0 && gateAtStart) || (i === boards && gateAtEnd)) post.gate = true;
        post.faces.push(normal, normal.map((value) => -value));
        posts.set(key, post);
        if (i > 0) spans.push([previousX, previousZ, x, z]);
        previousX = x;
        previousZ = z;
      }
      // Keep the existing collision sampling for all sides and the entrance gap.
      const n = Math.max(1, Math.ceil(length / 0.7));
      for (let i = 0; i <= n; i++) colliders.push({ x: pen.x + x1 + ((x2 - x1) * i) / n, z: pen.z + z1 + ((z2 - z1) * i) / n, r: 0.35 });
    };
    sides.forEach(([x1, z1, x2, z2], i) => {
      if (i === 0) {
        side(x1, z1, -GATE / 2, z1, true);
        side(GATE / 2, z1, x2, z2, false, true);
      } else side(x1, z1, x2, z2);
    });
    finishPaddockFence(fence, [...posts.values()], spans, timber);

    const troughX = -pen.w / 2 + 3;
    box(3, 0.37, 1, timber, troughX, 0.185, 0, fence);
    for (const side of [-1, 1]) {
      box(3, 0.25, 0.12, timber, troughX, 0.475, side * 0.44, fence);
      box(0.14, 0.25, 0.88, timber, troughX + side * 1.43, 0.475, 0, fence);
    }
    box(2.78, 0.025, 0.80, M.plain(0x5cb3be, 0.24), troughX, 0.49, 0, fence);
    for (let i = 0; i < 3; i++) {
      bales.push({ x: pen.x - at.x + pen.w / 2 - 3, z: pen.z - at.z - 4 + i * 2.2, radius: 0.7, width: 1.1, yaw: i * 0.11 });
    }
  }

  // dirt yard and paths
  const dirt = new THREE.Mesh(new THREE.CircleGeometry(20, 32), M.plain(0x9b7f58, 1));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.set(2, 0.07, -6);
  dirt.scale.set(1.5, 0.7, 1);
  dirt.receiveShadow = true;
  g.add(dirt);
  // scattered hay bales
  for (const [x, z] of [[-1, -2], [0.6, -1.2], [5, 3], [-18, 2]]) {
    bales.push({ x, z, radius: 0.6, width: 1, yaw: Math.sin(x) * 0.7 });
  }
  placeHayBales(g, bales);

  return {
    pen,
    update(t) { blades.rotation.z = t * 0.6; },
  };
}

// ---------------------------------------------------------------- landmarks for the other worlds
export function buildLandmark(root, biome, at, colliders) {
  const g = new THREE.Group();
  g.position.set(at.x, at.h, at.z);
  root.add(g);
  if (biome === 'snow') {
    // igloo village with a campfire
    const ice = M.plain(0xf2f7fb, 0.4);
    [[0, 0, 3], [8, 3, 2.4], [-6, 6, 2.2]].forEach(([x, z, r]) => {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), ice);
      dome.position.set(x, 0, z); dome.castShadow = true; g.add(dome);
      const door = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, r * 0.9, 12, 1, false, 0, Math.PI), ice);
      door.rotation.z = Math.PI / 2; door.position.set(x, 0, z + r * 0.9); door.rotation.y = Math.PI / 2; g.add(door);
      colliders.push({ x: at.x + x, z: at.z + z, r });
    });
    const fire = new THREE.Group(); fire.position.set(2, 0, 7); g.add(fire);
    for (let i = 0; i < 5; i++) { const l = cyl(0.12, 0.12, 1.4, M.wood(0x5a3a22), 0, 0.2, 0, fire); l.rotation.set(Math.PI / 2, (i * Math.PI) / 5 * 2, 0.3); }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 8), new THREE.MeshBasicMaterial({ color: 0xff8a20 }));
    flame.position.y = 0.7; fire.add(flame);
    const light = new THREE.PointLight(0xff8a30, 6, 12); light.position.y = 1.2; fire.add(light);
    return { update(t) { flame.scale.y = 1 + Math.sin(t * 13) * 0.15; light.intensity = 5 + Math.sin(t * 17) * 1.2; } };
  }
  if (biome === 'rainforest') {
    // stepped stone temple with stairs
    const st = M.stone(0x8f9a7e);
    for (let i = 0; i < 5; i++) box(16 - i * 3, 1.6, 16 - i * 3, st, 0, 0.8 + i * 1.6, 0, g);
    box(3, 8, 6, M.stone(0x7f8a6e), 0, 4, 8, g).rotation.x = -0.62;
    box(3.2, 2.6, 3.2, st, 0, 9.3, 0, g);
    box(1.2, 1.8, 0.3, M.plain(0x111111), 0, 8.9, 1.55, g);
    // vines
    for (let i = 0; i < 10; i++) { const v = cyl(0.05, 0.05, 3 + Math.random() * 3, M.plain(0x2f6a2a), -7 + Math.random() * 14, 4, 7.6 - Math.random() * 2, g, 5); v.rotation.z = (Math.random() - 0.5) * 0.3; }
    colliders.push({ x: at.x, z: at.z, r: 8.5 });
    return { update() {} };
  }
  if (biome === 'mountain') {
    // log cabin and a wooden lookout tower
    const log = M.wood(0x7a5634);
    const c = new THREE.Group(); g.add(c);
    for (let i = 0; i < 7; i++) {
      for (const [w, d, x, z] of [[7, 0.5, 0, -2.5], [7, 0.5, 0, 2.5], [0.5, 5, -3.5, 0], [0.5, 5, 3.5, 0]]) box(w, 0.48, d, log, x, 0.25 + i * 0.48, z, c);
    }
    gable(5, 7, 2, M.roof(0x3a3a3a), 3.4, c).rotation.y = Math.PI / 2;
    box(1.1, 2, 0.1, M.plain(0x3a2414), 0, 1, 2.8, c);
    wallColliders(colliders, at.x, at.z, 7, 5, 0, 0.7);
    const t = new THREE.Group(); t.position.set(10, 0, -4); g.add(t);
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) box(0.3, 7, 0.3, log, x, 3.5, z, t);
    box(3.4, 0.25, 3.4, log, 0, 7, 0, t);
    for (const [w, d, x, z] of [[3.4, 0.12, 0, 1.6], [3.4, 0.12, 0, -1.6], [0.12, 3.4, 1.6, 0], [0.12, 3.4, -1.6, 0]]) box(w, 0.9, d, log, x, 7.6, z, t);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.8, 4), M.roof(0x3a3a3a)); roof.position.y = 9; roof.rotation.y = Math.PI / 4; t.add(roof);
    colliders.push({ x: at.x + 10, z: at.z - 4, r: 2 });
    return { update() {} };
  }
  if (biome === 'super') {
    // golden castle ruins: towers, broken walls and a big arch
    const st = M.stone(0xd8c08a), gold = M.plain(0xe0b040, 0.35);
    [[-9, -9], [9, -9], [-9, 9], [9, 9]].forEach(([x, z], i) => {
      cyl(2, 2.3, 9 - i, st, x, (9 - i) / 2, z, g, 12);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3, 12), gold); cone.position.set(x, 9 - i + 1.5, z); cone.castShadow = true; g.add(cone);
      colliders.push({ x: at.x + x, z: at.z + z, r: 2.4 });
    });
    box(18, 4, 1, st, 0, 2, -9, g); box(1, 3, 18, st, -9, 1.5, 0, g); box(1, 2, 10, st, 9, 1, -4, g);
    wallColliders(colliders, at.x, at.z - 9, 18, 0.1, 0, 0.8);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.6, 10, 20, Math.PI), st);
    arch.position.set(0, 4, 9); arch.castShadow = true; g.add(arch);
    box(1.2, 4, 1.2, st, -3.2, 2, 9, g); box(1.2, 4, 1.2, st, 3.2, 2, 9, g);
    const throne = new THREE.Group(); throne.position.set(0, 0, -6); g.add(throne);
    box(2, 1, 2, gold, 0, 0.5, 0, throne); box(2, 3, 0.4, gold, 0, 2, -0.8, throne);
    return { update() {} };
  }
  return { update() {} };
}
