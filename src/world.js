// The Grassland world: terrain, water, trees, plants, rocks and animal homes.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeNoise, mulberry32 } from './noise.js';

export const WORLD_SIZE = 500;
export const WORLD_R = 232; // players and animals stay inside this radius

// Lakes and ponds (centre, radius, depth)
export const WATERS = [
  { x: 60, z: 40, r: 46, d: 7 },
  { x: -75, z: -25, r: 18, d: 3.5 },
  { x: 120, z: -130, r: 20, d: 4 },
];

// Named places. Discovering one earns coins.
export const ZONES = [
  { id: 'meadow', x: 0, z: 0, r: 30, en: 'Sunny Meadow', zh: '阳光草地' },
  { id: 'lake', x: 60, z: 40, r: 45, en: 'Blue Mirror Lake', zh: '蓝镜湖' },
  { id: 'oak', x: -60, z: -80, r: 35, en: 'Old Oak Woods', zh: '老橡树林' },
  { id: 'pond', x: -75, z: -25, r: 20, en: 'Frog Pond', zh: '青蛙池塘' },
  { id: 'hills', x: -130, z: 100, r: 45, en: 'Windy Hills', zh: '大风山丘' },
  { id: 'rabbit', x: 110, z: -60, r: 40, en: 'Rabbit Fields', zh: '兔子原野' },
  { id: 'bison', x: 140, z: 120, r: 45, en: 'Bison Valley', zh: '野牛谷' },
  { id: 'wolf', x: -150, z: -150, r: 45, en: 'Wolf Ridge', zh: '狼脊岭' },
  { id: 'spring', x: 120, z: -130, r: 24, en: 'Hidden Spring', zh: '隐秘泉' },
  { id: 'flower', x: 10, z: 160, r: 40, en: 'Flower Slope', zh: '花坡' },
];

// Homes for each starter animal. `y` is filled in after the terrain exists.
export const HOMES = {
  parrot: { x: -60, z: -80, r: 3.2 },   // hole in a big hollow tree
  horse: { x: -21, z: 70, r: 5.5 },     // under a giant oak
  goldfish: { x: 74, z: 54, r: 5 },     // weed cave at the lake bottom
};

const N = makeNoise(7);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;

export function heightAt(x, z) {
  let h = N.fbm(x * 0.007, z * 0.007, 5) * 14 + 6;
  if (h < 1.8) h = 1.8 - (1.8 - h) * 0.2; // no random puddles: lowlands stay just above water
  h += Math.max(0, N.fbm(x * 0.0035 + 40, z * 0.0035 - 20, 3) - 0.05) * 45; // hills

  // flat, safe starting meadow
  const ds = Math.hypot(x, z);
  h = lerp(3, h, smooth((ds - 12) / 30));

  // lakes and ponds
  for (const w of WATERS) {
    let d = Math.hypot(x - w.x, z - w.z) + N.noise(x * 0.06, z * 0.06) * 5;
    const t = smooth((d - w.r * 0.3) / (w.r * 0.85));
    h = lerp(-w.d, h, t);
  }

  // mountains around the edge of the world
  const r = Math.hypot(x, z);
  if (r > 195) h += Math.pow((r - 195) / 40, 2) * 35;
  return h;
}

export function isWater(x, z) {
  return heightAt(x, z) < -0.4;
}

function groundColor(x, z, h, ny, out) {
  const n = N.fbm(x * 0.03 + 9, z * 0.03, 3);
  if (h < -0.2) out.setRGB(0.36, 0.33, 0.24);            // lake bed
  else if (h < 1.3) out.setRGB(0.74, 0.68, 0.48);         // sand
  else {
    out.setRGB(0.3 + n * 0.12, 0.5 + n * 0.1, 0.18);      // grass
    const dry = smooth((N.fbm(x * 0.01, z * 0.01 + 77, 2) - 0.1) * 4);
    out.lerp(new THREE.Color(0.58, 0.58, 0.28), dry * 0.5); // golden patches
    if (h < 2.0) out.lerp(new THREE.Color(0.74, 0.68, 0.48), 1 - (h - 1.3) / 0.7);
  }
  if (ny < 0.8 && h > 1) out.lerp(new THREE.Color(0.45, 0.42, 0.38), smooth((0.8 - ny) * 4)); // steep = rock
  if (h > 28) out.lerp(new THREE.Color(0.55, 0.55, 0.55), smooth((h - 28) / 10));
  if (h > 45) out.lerp(new THREE.Color(0.95, 0.96, 0.98), smooth((h - 45) / 8));        // snowy peaks
  return out;
}

export function groundColorAt(x, z, out = new THREE.Color()) {
  const h = heightAt(x, z);
  const e = 1;
  const nx = heightAt(x - e, z) - heightAt(x + e, z);
  const nz = heightAt(x, z - e) - heightAt(x, z + e);
  const ny = 2 * e / Math.hypot(nx, 2 * e, nz);
  return groundColor(x, z, h, ny, out);
}

export function buildWorld(scene) {
  const rnd = mulberry32(42);
  for (const k in HOMES) HOMES[k].y = heightAt(HOMES[k].x, HOMES[k].z);

  // ---------- terrain
  const SEG = 220;
  const tg = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  tg.computeVertexNormals();
  const nor = tg.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    groundColor(pos.getX(i), pos.getZ(i), pos.getY(i), nor.getY(i), c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ---------- water (gently moving waves)
  const wg = new THREE.PlaneGeometry(WORLD_SIZE + 40, WORLD_SIZE + 40, 120, 120);
  wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({
    color: 0x2b7a94, transparent: true, opacity: 0.72, roughness: 0.12, metalness: 0.15, side: THREE.DoubleSide,
  }));
  water.renderOrder = 1;
  scene.add(water);
  const waterBase = Float32Array.from(wg.attributes.position.array);

  const dummy = new THREE.Object3D();
  const trees = [];   // collision circles
  const bushes = [];  // food for birds
  const plants = [];  // food for fish

  const nearAny = (x, z, list, d) => list.some((p) => Math.hypot(p.x - x, p.z - z) < d);
  const reserved = [{ x: 0, z: 0, d: 16 }, ...Object.values(HOMES).map((h) => ({ x: h.x, z: h.z, d: 9 }))];
  const isReserved = (x, z) => reserved.some((p) => Math.hypot(p.x - x, p.z - z) < p.d);

  // ---------- trees
  const treeSpots = [];
  for (let i = 0; i < 5000 && treeSpots.length < 340; i++) {
    const x = (rnd() - 0.5) * 410, z = (rnd() - 0.5) * 410;
    const h = heightAt(x, z);
    if (h < 1.6 || h > 38 || isReserved(x, z)) continue;
    const forest = N.fbm(x * 0.012 + 100, z * 0.012, 3);
    if (forest < 0.05 && rnd() > 0.12) continue;
    if (nearAny(x, z, treeSpots, 4)) continue;
    treeSpots.push({ x, z, h, pine: h > 17 || (forest > 0.3 && rnd() < 0.3) });
  }
  const broad = treeSpots.filter((t) => !t.pine), pines = treeSpots.filter((t) => t.pine);

  const trunkGeo = new THREE.CylinderGeometry(0.7, 1, 1, 8).translate(0, 0.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4030, roughness: 1 });
  let blobGeo = new THREE.IcosahedronGeometry(1, 4);
  blobGeo.deleteAttribute('normal'); blobGeo.deleteAttribute('uv');
  blobGeo = mergeVertices(blobGeo);
  // make leaf blobs lumpy so they look like real foliage
  {
    const p = blobGeo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + N.noise(v.x * 2.3 + 5, v.y * 2.3 + v.z * 1.7) * 0.28;
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    blobGeo.computeVertexNormals();
  }
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const coneGeo = new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length + 4);
  const blobs = new THREE.InstancedMesh(blobGeo, leafMat, broad.length * 4 + 20);
  const cones = new THREE.InstancedMesh(coneGeo, leafMat, pines.length * 3);
  let ti = 0, bi = 0, ci = 0;
  const leafColor = new THREE.Color();
  for (const t of treeSpots) {
    const height = t.pine ? 2.5 + rnd() * 2 : 3 + rnd() * 2.5;
    const rad = t.pine ? 0.3 : 0.32 + rnd() * 0.15;
    dummy.position.set(t.x, t.h - 0.3, t.z);
    dummy.rotation.set(0, rnd() * 6, 0);
    dummy.scale.set(rad, height + 0.5, rad);
    dummy.updateMatrix();
    trunks.setMatrixAt(ti++, dummy.matrix);
    trees.push({ x: t.x, z: t.z, r: rad + 0.35 });
    if (t.pine) {
      leafColor.setHSL(0.33 + rnd() * 0.04, 0.45, 0.2 + rnd() * 0.06);
      for (let k = 0; k < 3; k++) {
        const w = (2.6 - k * 0.7) * (0.9 + rnd() * 0.2);
        dummy.position.set(t.x, t.h + height * 0.55 + k * 1.6, t.z);
        dummy.scale.set(w, 3.2 - k * 0.4, w);
        dummy.updateMatrix();
        cones.setMatrixAt(ci, dummy.matrix);
        cones.setColorAt(ci++, leafColor);
      }
    } else {
      const n = 3 + Math.floor(rnd() * 2);
      for (let k = 0; k < n; k++) {
        leafColor.setHSL(0.24 + rnd() * 0.07, 0.45 + rnd() * 0.15, 0.24 + rnd() * 0.1);
        const s = 1.5 + rnd() * 1.1;
        const a = rnd() * 6.28, d = k === 0 ? 0 : 1 + rnd() * 0.6;
        dummy.position.set(t.x + Math.cos(a) * d, t.h + height + (k === 0 ? 0.8 : rnd() * 0.8), t.z + Math.sin(a) * d);
        dummy.rotation.set(rnd(), rnd(), rnd());
        dummy.scale.set(s, s * 0.85, s);
        dummy.updateMatrix();
        blobs.setMatrixAt(bi, dummy.matrix);
        blobs.setColorAt(bi++, leafColor);
      }
    }
  }

  // ---------- special home trees
  const homeMeshes = {};
  {
    // Parrot: giant hollow tree with a hole in the trunk
    const H = HOMES.parrot;
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 9, 12).translate(0, 4.5, 0), trunkMat);
    g.add(trunk);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x140c06 }));
    hole.position.set(0, 5.2, 1.1);
    hole.rotation.x = -0.08;
    g.add(hole);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.12, 8, 20), trunkMat);
    rim.position.copy(hole.position);
    g.add(rim);
    g.position.set(H.x, H.y - 0.3, H.z);
    scene.add(g);
    g.traverse((o) => { o.castShadow = true; });
    trees.push({ x: H.x, z: H.z, r: 1.6 });
    for (let k = 0; k < 6; k++) {
      leafColor.setHSL(0.26 + rnd() * 0.05, 0.5, 0.24 + rnd() * 0.08);
      const a = (k / 6) * 6.28, d = k === 0 ? 0 : 2.2;
      dummy.position.set(H.x + Math.cos(a) * d, H.y + 9.5 + rnd(), H.z + Math.sin(a) * d);
      dummy.rotation.set(rnd(), rnd(), rnd());
      dummy.scale.setScalar(2.4 + rnd());
      dummy.updateMatrix();
      blobs.setMatrixAt(bi, dummy.matrix);
      blobs.setColorAt(bi++, leafColor);
    }
    H.y = H.y + 5.2; // target is the hole
    H.z = H.z + 1.6;
    homeMeshes.parrot = g;
  }
  {
    // Horse: a giant spreading oak with a patch of soft hay underneath
    const H = HOMES.horse;
    const tx = H.x - 4, tz = H.z;
    const th = heightAt(tx, tz);
    dummy.position.set(tx, th - 0.3, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1.2, 6, 1.2);
    dummy.updateMatrix();
    trunks.setMatrixAt(ti++, dummy.matrix);
    trees.push({ x: tx, z: tz, r: 1.6 });
    for (let k = 0; k < 9; k++) {
      leafColor.setHSL(0.25 + rnd() * 0.05, 0.5, 0.22 + rnd() * 0.08);
      const a = (k / 8) * 6.28, d = k === 0 ? 0 : 4 + rnd() * 1.5;
      dummy.position.set(tx + Math.cos(a) * d, th + 7 + rnd() * 1.2, tz + Math.sin(a) * d);
      dummy.rotation.set(rnd(), rnd(), rnd());
      dummy.scale.set(3 + rnd(), 2.2, 3 + rnd());
      dummy.updateMatrix();
      blobs.setMatrixAt(bi, dummy.matrix);
      blobs.setColorAt(bi++, leafColor);
    }
    const hay = new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshStandardMaterial({ color: 0xc9a85a, roughness: 1 }));
    hay.rotation.x = -Math.PI / 2;
    hay.position.set(H.x, H.y + 0.06, H.z);
    hay.receiveShadow = true;
    scene.add(hay);
    homeMeshes.horse = hay;
  }
  {
    // Goldfish: an arch of rocks and thick water weeds on the lake bed
    const H = HOMES.goldfish;
    const g = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 1 });
    const rg = new THREE.DodecahedronGeometry(1, 1);
    [[-2, 0.6, 0, 1.5], [2, 0.6, 0, 1.5], [0, 2.1, 0, 1.6], [-1.2, 0.4, -1.5, 1], [1.4, 0.4, 1.4, 1.1]].forEach(([x, y, z, s]) => {
      const r = new THREE.Mesh(rg, rockMat);
      r.position.set(x, y, z);
      r.scale.set(s, s * 0.8, s);
      r.rotation.set(x, z, y);
      g.add(r);
    });
    g.position.set(H.x, H.y, H.z);
    scene.add(g);
    H.y = H.y + 1;
    homeMeshes.goldfish = g;
  }
  trunks.count = ti; blobs.count = bi; cones.count = ci;
  [trunks, blobs, cones].forEach((m) => { m.castShadow = true; m.receiveShadow = true; scene.add(m); });

  // ---------- berry bushes (bird food)
  const bushSpots = [];
  for (let i = 0; i < 3000 && bushSpots.length < 150; i++) {
    const x = (rnd() - 0.5) * 400, z = (rnd() - 0.5) * 400;
    const h = heightAt(x, z);
    if (h < 1.6 || h > 30 || nearAny(x, z, trees, 2.5) || Math.hypot(x, z) < 10) continue;
    bushSpots.push({ x, z, h });
  }
  // a few guaranteed bushes near the start and the parrot home
  [[8, 6], [-6, 9], [-52, -70], [-66, -72]].forEach(([x, z]) => bushSpots.push({ x, z, h: heightAt(x, z) }));
  const bushMesh = new THREE.InstancedMesh(blobGeo, leafMat, bushSpots.length * 2);
  const berryMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.4 }), bushSpots.length * 8);
  let bmi = 0, bri = 0;
  for (const b of bushSpots) {
    for (let k = 0; k < 2; k++) {
      leafColor.setHSL(0.28 + rnd() * 0.05, 0.5, 0.2 + rnd() * 0.06);
      dummy.position.set(b.x + (k ? 0.5 : 0), b.h + 0.5, b.z + (k ? 0.3 : 0));
      dummy.rotation.set(rnd(), rnd(), rnd());
      dummy.scale.set(0.9, 0.7, 0.9);
      dummy.updateMatrix();
      bushMesh.setMatrixAt(bmi, dummy.matrix);
      bushMesh.setColorAt(bmi++, leafColor);
    }
    for (let k = 0; k < 8; k++) {
      const a = rnd() * 6.28, el = rnd() * 1.2;
      dummy.position.set(b.x + 0.25 + Math.cos(a) * Math.cos(el) * 0.95, b.h + 0.5 + Math.sin(el) * 0.7, b.z + 0.15 + Math.sin(a) * Math.cos(el) * 0.95);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      berryMesh.setMatrixAt(bri++, dummy.matrix);
    }
    bushes.push({ x: b.x, z: b.z });
  }
  bushMesh.castShadow = true;
  scene.add(bushMesh, berryMesh);

  // ---------- water weeds (fish food)
  const weedSpots = [];
  for (const w of WATERS) {
    const n = Math.round(w.r * 3);
    for (let i = 0; i < n * 4 && weedSpots.length < 400; i++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * w.r * 0.8;
      const x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d;
      const h = heightAt(x, z);
      if (h > -1.2) continue;
      weedSpots.push({ x, z, h, cluster: false });
    }
  }
  const GH = HOMES.goldfish;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.28, d = 2 + rnd() * 5;
    const x = GH.x + Math.cos(a) * d, z = GH.z + Math.sin(a) * d;
    weedSpots.push({ x, z, h: heightAt(x, z) });
  }
  const weedGeo = new THREE.ConeGeometry(0.12, 1, 5).translate(0, 0.5, 0);
  const weedMesh = new THREE.InstancedMesh(weedGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), weedSpots.length * 4);
  let wi = 0;
  for (const s of weedSpots) {
    for (let k = 0; k < 4; k++) {
      leafColor.setHSL(0.27 + rnd() * 0.08, 0.6, 0.22 + rnd() * 0.12);
      dummy.position.set(s.x + (rnd() - 0.5) * 0.8, s.h, s.z + (rnd() - 0.5) * 0.8);
      dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6, (rnd() - 0.5) * 0.4);
      dummy.scale.set(1, Math.min(-s.h - 0.4, 1.2 + rnd() * 2.2), 1);
      dummy.updateMatrix();
      weedMesh.setMatrixAt(wi, dummy.matrix);
      weedMesh.setColorAt(wi++, leafColor);
    }
    plants.push({ x: s.x, z: s.z, y: s.h });
  }
  scene.add(weedMesh);

  // ---------- grass tufts, flowers, rocks
  const blade = new THREE.PlaneGeometry(0.06, 0.42, 1, 2).translate(0, 0.21, 0);
  {
    const p = blade.attributes.position; // taper to a point
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.4) p.setX(i, 0);
  }
  const tuft = mergeGeometries([0, 1, 2].map((k) => blade.clone().rotateZ((k - 1) * 0.25).rotateY(k * 1.05)));
  const grassSpots = [];
  for (let i = 0; i < 80000 && grassSpots.length < 30000; i++) {
    const x = (rnd() - 0.5) * 420, z = (rnd() - 0.5) * 420;
    const h = heightAt(x, z);
    if (h < 1.5 || h > 26) continue;
    grassSpots.push({ x, z, h });
  }
  const grass = new THREE.InstancedMesh(tuft, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), grassSpots.length);
  grassSpots.forEach((g, i) => {
    dummy.position.set(g.x, g.h - 0.05, g.z);
    dummy.rotation.set(0, rnd() * 6.28, 0);
    dummy.scale.setScalar(0.6 + rnd() * 0.7);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    groundColorAt(g.x, g.z, leafColor).multiplyScalar(0.95 + rnd() * 0.25);
    grass.setColorAt(i, leafColor);
  });
  scene.add(grass);

  const flowerCols = [0xffd23f, 0xffffff, 0xb57edc, 0xff6f91, 0x5ec8f2];
  const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }), 1500);
  let fi = 0;
  for (let i = 0; i < 20000 && fi < 1500; i++) {
    const x = (rnd() - 0.5) * 400, z = (rnd() - 0.5) * 400;
    const h = heightAt(x, z);
    if (h < 1.6 || h > 20) continue;
    const bias = Math.hypot(x - 10, z - 160) < 50 ? 1 : 0.15; // lots on Flower Slope
    if (rnd() > bias) continue;
    dummy.position.set(x, h + 0.35, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    flowers.setMatrixAt(fi, dummy.matrix);
    flowers.setColorAt(fi++, leafColor.set(flowerCols[Math.floor(rnd() * flowerCols.length)]));
  }
  flowers.count = fi;
  scene.add(flowers);

  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), 160);
  let ri = 0;
  for (let i = 0; i < 2000 && ri < 160; i++) {
    const x = (rnd() - 0.5) * 430, z = (rnd() - 0.5) * 430;
    const h = heightAt(x, z);
    if (h < 0.5 || isReserved(x, z)) continue;
    const s = 0.4 + rnd() * rnd() * 2.2;
    dummy.position.set(x, h + s * 0.2, z);
    dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    dummy.scale.set(s, s * 0.7, s * 1.1);
    dummy.updateMatrix();
    rocks.setMatrixAt(ri, dummy.matrix);
    rocks.setColorAt(ri++, leafColor.setHSL(0.08, 0.06, 0.38 + rnd() * 0.15));
    if (s > 0.9) trees.push({ x, z, r: s * 0.9 });
  }
  rocks.count = ri;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  scene.add(rocks);

  function update(time) {
    const p = wg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = waterBase[i * 3], z = waterBase[i * 3 + 2];
      p.setY(i, Math.sin(x * 0.15 + time * 1.3) * 0.06 + Math.cos(z * 0.18 + time * 1.1) * 0.06);
    }
    p.needsUpdate = true;
  }

  return { trees, bushes, plants, homeMeshes, update };
}
