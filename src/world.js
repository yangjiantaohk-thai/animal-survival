// Builds one world (biome): terrain, water, trees, plants, rocks, weather and homes.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeNoise, mulberry32 } from './noise.js';
import { BIOMES } from './biomes.js';
import { buildFarm, buildLandmark } from './props.js';
import { buildDecor } from './decor.js';
import { farmTrailDistance, farmYardCoverage, lakeRibbonGeometry, plantTrailFlowers, plantTrailVerge, storybookGroundLight, swayLakePlants } from './storybook.js';
import { createMeadowPaint, createPlainsTrunk, paintCanopy, plantOakDetails } from './painted-plains.js';
import { detailBlueMirrorLake } from './lake-art.js';
import { paintLakeSurface } from './lake-surface.js';

export const WORLD_SIZE = 500;
export const WORLD_R = 232; // players and animals stay inside this radius

// Live bindings, filled by setBiome()
export let B = BIOMES.grassland;
export let WATERS = B.waters;
export let ZONES = B.zones;
// Homes by animal type. Positions are found after the terrain exists.
export const HOMES = { sky: null, land: null, water: null };
export const SPAWN = { land: { x: 0, z: 4 }, water: { x: 0, z: 0, y: -2 } };

let N = makeNoise(B.seed);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;

export function setBiome(id) {
  B = BIOMES[id] || BIOMES.grassland;
  WATERS = B.waters;
  ZONES = B.zones;
  N = makeNoise(B.seed);
}

export function heightAt(x, z) {
  const T = B.terrain;
  let h = N.fbm(x * T.freq, z * T.freq, 5) * T.amp + T.base;
  if (h < T.floor) h = T.floor - (T.floor - h) * 0.2; // no random puddles
  h += Math.max(0, N.fbm(x * T.hillFreq + 40, z * T.hillFreq - 20, 3) - 0.05) * T.hills;
  if (T.ridge) h += Math.pow(1 - Math.abs(N.fbm(x * 0.006 + 300, z * 0.006, 4)) * 1.6, 3) * T.ridge * 0.5;

  // flat, safe starting meadow
  const ds = Math.hypot(x, z);
  h = lerp(3, h, smooth((ds - 12) / 30));
  // flat ground under buildings
  const L = B.landmark;
  if (L) { const d = Math.hypot(x - L.x, z - L.z); h = lerp(L.h, h, smooth((d - L.r * 0.75) / (L.r * 0.5))); }

  if (B.river) {
    const R = B.river;
    const cx = R.off + Math.sin(z * R.freq) * R.amp + N.noise(z * 0.03, 3) * 6;
    const t = smooth((Math.abs(x - cx) - R.w * 0.25) / R.w);
    h = lerp(-R.d, h, t);
  }
  for (const w of WATERS) {
    const d = Math.hypot(x - w.x, z - w.z) + N.noise(x * 0.06, z * 0.06) * 5;
    const t = smooth((d - w.r * 0.3) / (w.r * 0.85));
    h = lerp(-w.d, h, t);
  }

  // mountains around the edge of the world
  const r = Math.hypot(x, z);
  if (r > 195) h += Math.pow((r - 195) / 40, 2) * 35;
  return h;
}

export const isWater = (x, z) => heightAt(x, z) < -0.4;

const _c1 = new THREE.Color(), _c2 = new THREE.Color();
const trailColor = new THREE.Color(0xc59b60);
const hillGrass = new THREE.Color(0x79af52);
const yardColor = new THREE.Color(0xc6a46c);
const wetShore = new THREE.Color(0xb8a67b);
const lakeShelf = new THREE.Color(0x648f83);
function groundColor(x, z, h, ny, out) {
  const P = B.palette;
  const n = N.fbm(x * 0.03 + 9, z * 0.03, 3);
  if (h < -0.2) out.setRGB(...P.bed);
  else if (h < 1.3) out.setRGB(...P.sand);
  else {
    out.setRGB(P.grass[0] + n * 0.12, P.grass[1] + n * 0.1, P.grass[2] + n * 0.05);
    const dry = smooth((N.fbm(x * 0.01, z * 0.01 + 77, 2) - 0.1) * 4);
    out.lerp(_c1.setRGB(...P.grass2), dry * 0.55);
    if (h < 2.0) out.lerp(_c1.setRGB(...P.sand), 1 - (h - 1.3) / 0.7);
  }
  if (ny < 0.8 && h > 1) out.lerp(_c1.setRGB(...P.rock), smooth((0.8 - ny) * 4));
  if (h > 28 && P.snowLine > 28) out.lerp(_c1.setRGB(...P.rock), smooth((h - 28) / 10) * 0.7);
  if (h > P.snowLine && ny > 0.6) out.lerp(_c2.setRGB(0.95, 0.96, 0.98), smooth((h - P.snowLine) / 8));
  if (B.id === 'grassland' && h > 1.2) {
    const slopeLight = smooth((h - 3) / 8) * smooth((ny - 0.78) / 0.16);
    out.lerp(hillGrass, slopeLight * (0.12 + 0.48 * smooth(n * 2 + 0.5)));
    out.lerp(yardColor, farmYardCoverage(x, z) * (0.84 + n * 0.21));
    const edge = farmTrailDistance(x, z) + n * 1.8;
    out.lerp(trailColor, (1 - smooth((edge - 1.1) / 1.6)) * 0.88);
  } else if (B.id === 'grassland' && h > -3.2) {
    const wet = 1 - smooth(Math.abs(h + 0.08) / 1.42);
    const shelf = smooth((-h - 0.37) / 1.25) * smooth((h + 3.2) / 1.35);
    out.lerp(wetShore, wet * (0.58 + n * 0.32));
    out.lerp(lakeShelf, shelf * (0.45 + n * 0.35));
  }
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

// nearest spot to (px,pz) that passes test()
function findSpot(px, pz, test) {
  for (let r = 0; r < 150; r += 2) {
    const steps = Math.max(1, Math.round(r * 0.8));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (test(x, z, heightAt(x, z))) return { x, z };
    }
  }
  return { x: px, z: pz };
}

export function buildWorld(scene, { smallScreen = false } = {}) {
  const rnd = mulberry32(B.seed * 13 + 5);
  const storybook = B.id === 'grassland';
  const root = new THREE.Group();
  scene.add(root);

  // ---------- homes and spawn points (found first so trees avoid them)
  const sky = findSpot(...B.homes.sky, (x, z, h) => h > 2 && h < 22 && Math.hypot(x, z) > 25);
  const land = findSpot(...B.homes.land, (x, z, h) => h > 2 && h < 22 && Math.hypot(x, z) > 25 && Math.hypot(x - sky.x, z - sky.z) > 20);
  const water = findSpot(...B.homes.water, (x, z, h) => h < -2.8);
  const wspawn = findSpot(0, 0, (x, z, h) => h < -1.6);
  SPAWN.water = { x: wspawn.x, z: wspawn.z, y: Math.max(heightAt(wspawn.x, wspawn.z) + 0.8, -1.2) };
  SPAWN.land = { x: 0, z: 4 };

  const dummy = new THREE.Object3D();
  const trees = [], bushes = [], plants = [];
  const nearAny = (x, z, list, d) => list.some((p) => Math.hypot(p.x - x, p.z - z) < d);
  const reserved = [{ x: 0, z: 0, d: 16 }, { ...sky, d: 9 }, { ...land, d: 11 }];
  if (B.landmark) reserved.push({ x: B.landmark.x, z: B.landmark.z, d: B.landmark.r * 1.05 });
  const isReserved = (x, z) => reserved.some((p) => Math.hypot(p.x - x, p.z - z) < p.d);

  // ---------- terrain
  const SEG = 220;
  const tg = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let y = heightAt(x, z);
    if (storybook) {
      // Feather the mesh past the playable rim into the painted horizon.
      y = lerp(y, 4, smooth((Math.hypot(x, z) - WORLD_R - 4) / 21));
    }
    pos.setY(i, y);
  }
  tg.computeVertexNormals();
  const nor = tg.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    groundColor(pos.getX(i), pos.getZ(i), pos.getY(i), nor.getY(i), c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // fine grass texture on the ground so it reads as a lawn from close up
  const detail = storybook ? createMeadowPaint() : (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, 256, 256);
    if (B.id === 'snow') {
      // soft snow with sparkles
      for (let i = 0; i < 4000; i++) { const v = 215 + Math.random() * 40; x.fillStyle = `rgb(${v},${v},${v + 5})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
      for (let i = 0; i < 300; i++) { x.fillStyle = '#fff'; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); }
    } else if (B.id === 'mountain') {
      // gritty rock and short turf
      for (let i = 0; i < 2500; i++) { const v = 150 + Math.random() * 100; x.fillStyle = `rgba(${v},${v},${v},0.6)`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 0.5 + Math.random() * 2.2, 0, 7); x.fill(); }
      x.strokeStyle = 'rgba(90,90,90,.35)';
      for (let i = 0; i < 40; i++) { let px = Math.random() * 256, py = Math.random() * 256; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (Math.random() - 0.5) * 20; py += (Math.random() - 0.5) * 20; x.lineTo(px, py); } x.stroke(); }
    } else if (B.id === 'super') {
      // dry savanna earth: cracks and dry grass
      x.strokeStyle = 'rgba(120,110,100,.45)';
      for (let i = 0; i < 70; i++) { let px = Math.random() * 256, py = Math.random() * 256; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 30; py += (Math.random() - 0.5) * 30; x.lineTo(px, py); } x.stroke(); }
      for (let i = 0; i < 5000; i++) { const v = 180 + Math.random() * 70; x.strokeStyle = `rgba(${v},${v},${v - 20},0.5)`; const px = Math.random() * 256, py = Math.random() * 256; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 4, py - 3 - Math.random() * 4); x.stroke(); }
    } else {
      // moss and leaf litter
      const n = B.id === 'rainforest' ? 6000 : 9000;
      for (let i = 0; i < n; i++) {
        const v = 170 + Math.random() * 85;
        x.strokeStyle = `rgba(${v},${v},${v},0.55)`;
        x.lineWidth = 1;
        const px = Math.random() * 256, py = Math.random() * 256, a = -Math.PI / 2 + (Math.random() - 0.5) * 0.9, l = 2 + Math.random() * 5;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
      }
      if (B.id === 'rainforest') for (let i = 0; i < 400; i++) { const v = 120 + Math.random() * 60; x.fillStyle = `rgba(${v},${v - 10},${v - 30},0.5)`; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 3, 1.6, Math.random() * 3, 0, 7); x.fill(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(180, 180);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();
  if (storybook) detail.repeat.set(70, 70);
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: detail }));
  const storyClock = { value: 0 };
  if (storybook) storybookGroundLight(terrain.material, storyClock);
  terrain.receiveShadow = true;
  root.add(terrain);

  // ---------- water
  const wg = new THREE.PlaneGeometry(WORLD_SIZE + 40, WORLD_SIZE + 40, 120, 120);
  wg.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({
    color: B.water, transparent: true, opacity: 0.74, roughness: 0.12, metalness: 0.15, side: THREE.DoubleSide,
  }));
  if (storybook) paintLakeSurface(waterMesh.material, storyClock, B.sky.sunDir, pos, WORLD_SIZE, SEG + 1);
  waterMesh.renderOrder = 1;
  root.add(waterMesh);
  const waterBase = storybook ? null : Float32Array.from(wg.attributes.position.array);

  // ---------- shared shapes
  const { geometry: trunkGeo, material: trunkMat } = storybook ? createPlainsTrunk() : {
    geometry: new THREE.CylinderGeometry(0.7, 1, 1, 8).translate(0, 0.5, 0),
    material: new THREE.MeshStandardMaterial({ color: B.id === 'snow' ? 0x4a3a30 : 0x5b4030, roughness: 1 }),
  };
  let blobGeo = new THREE.IcosahedronGeometry(1, storybook ? (smallScreen ? 2 : 3) : (smallScreen ? 3 : 4));
  blobGeo.deleteAttribute('normal'); blobGeo.deleteAttribute('uv');
  blobGeo = mergeVertices(blobGeo);
  {
    const p = blobGeo.attributes.position, v = new THREE.Vector3();
    const paint = storybook ? new Float32Array(p.count * 3) : null;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const clump = N.noise(v.x * 2.3 + 5, v.y * 2.3 + v.z * 1.7);
      const freckle = storybook ? N.noise(v.x * 6.2 - v.y * 3.2, v.z * 6 + 34) : 0;
      const k = 1 + clump * 0.28 + freckle * 0.13;
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
      if (paint) {
        const light = 0.70 + 0.30 * v.y + clump * 0.24 + freckle * 0.17;
        paint.set([light * 1.10, light * 1.05, light * 0.86], i * 3);
      }
    }
    if (paint) blobGeo.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    blobGeo.computeVertexNormals();
  }
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const blobMat = storybook ? leafMat.clone() : leafMat;
  blobMat.vertexColors = storybook;
  if (storybook) paintCanopy(blobMat);
  const coneGeo = new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0);
  const leafColor = new THREE.Color();
  const leaf = (l = 0.24) => leafColor.setHSL(B.leafHue[0] + rnd() * B.leafHue[1], 0.45 + rnd() * 0.15, l + rnd() * 0.1);

  // ---------- trees
  const spots = [];
  for (let i = 0; i < 9000 && spots.length < B.trees.count; i++) {
    const x = (rnd() - 0.5) * 410, z = (rnd() - 0.5) * 410;
    const h = heightAt(x, z);
    if (h < 1.6 || h > 42 || isReserved(x, z)) continue;
    const forest = N.fbm(x * 0.012 + 100, z * 0.012, 3);
    if (forest < 0.05 && rnd() > 0.15) continue;
    if (nearAny(x, z, spots, B.id === 'rainforest' ? 6 : 4)) continue;
    spots.push({ x, z, h, kind: B.trees.kind(h, rnd()) });
  }
  const max = spots.length + 8;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, max);
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, max * 5 + 40);
  const cones = new THREE.InstancedMesh(coneGeo, leafMat, max * 3);
  const snowCaps = new THREE.InstancedMesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.8 }), max * 3);
  let ti = 0, bi = 0, ci = 0, si = 0;
  const oaks = [];
  const addTrunk = (x, y, z, rad, height) => {
    dummy.position.set(x, y - 0.3, z);
    dummy.rotation.set(0, rnd() * 6, 0);
    dummy.scale.set(rad, height + 0.5, rad);
    dummy.updateMatrix();
    trunks.setMatrixAt(ti++, dummy.matrix);
  };
  const addBlob = (x, y, z, sx, sy, sz, l) => {
    leaf(l);
    dummy.position.set(x, y, z);
    dummy.rotation.set(rnd(), rnd(), rnd());
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    blobs.setMatrixAt(bi, dummy.matrix);
    blobs.setColorAt(bi++, leafColor);
  };
  for (const t of spots) {
    if (t.kind === 'pine' || t.kind === 'snowpine') {
      const height = 2.5 + rnd() * 2;
      addTrunk(t.x, t.h, t.z, 0.3, height);
      leafColor.setHSL(0.33 + rnd() * 0.04, 0.45, 0.18 + rnd() * 0.06);
      for (let k = 0; k < 3; k++) {
        const w = (2.6 - k * 0.7) * (0.9 + rnd() * 0.2);
        dummy.position.set(t.x, t.h + height * 0.55 + k * 1.6, t.z);
        dummy.rotation.set(0, rnd() * 6, 0);
        dummy.scale.set(w, 3.2 - k * 0.4, w);
        dummy.updateMatrix();
        cones.setMatrixAt(ci, dummy.matrix);
        cones.setColorAt(ci++, leafColor);
        if (t.kind === 'snowpine') {
          dummy.position.y += 1.2;
          dummy.scale.set(w * 0.75, 2.1 - k * 0.3, w * 0.75);
          dummy.updateMatrix();
          snowCaps.setMatrixAt(si++, dummy.matrix);
        }
      }
      trees.push({ x: t.x, z: t.z, r: 0.65 });
    } else if (t.kind === 'jungle') {
      const height = 9 + rnd() * 7;
      addTrunk(t.x, t.h, t.z, 0.45 + rnd() * 0.2, height);
      addBlob(t.x, t.h + height + 0.5, t.z, 4 + rnd() * 1.5, 1.4, 4 + rnd() * 1.5, 0.16);
      for (let k = 0; k < 3; k++) {
        const a = rnd() * 6.28;
        addBlob(t.x + Math.cos(a) * 3, t.h + height - 0.5 + rnd(), t.z + Math.sin(a) * 3, 2.2, 1.1, 2.2, 0.14);
      }
      addBlob(t.x, t.h + height * 0.5, t.z, 1.4, 1.2, 1.4, 0.18); // vines / epiphytes
      trees.push({ x: t.x, z: t.z, r: 0.9 });
    } else if (t.kind === 'acacia') {
      const height = 3.5 + rnd() * 1.5;
      addTrunk(t.x, t.h, t.z, 0.28, height);
      addBlob(t.x, t.h + height + 0.6, t.z, 4.2 + rnd(), 0.7, 3.8 + rnd(), 0.22);
      trees.push({ x: t.x, z: t.z, r: 0.6 });
    } else {
      const height = 3 + rnd() * 2.5;
      const rad = 0.32 + rnd() * 0.15;
      addTrunk(t.x, t.h, t.z, rad, height);
      const n = 3 + Math.floor(rnd() * 2);
      for (let k = 0; k < n; k++) {
        const s = 1.5 + rnd() * 1.1;
        if (storybook && k === 0) oaks.push({ ...t, height, rad, crown: s });
        const a = rnd() * 6.28, d = k === 0 ? 0 : 1 + rnd() * 0.6;
        addBlob(t.x + Math.cos(a) * d, t.h + height + (k === 0 ? 0.8 : rnd() * 0.8), t.z + Math.sin(a) * d, s, s * 0.85, s, 0.24);
      }
      trees.push({ x: t.x, z: t.z, r: rad + 0.35 });
    }
  }

  // ---------- sky home: giant hollow tree with a hole in the trunk
  {
    const h0 = heightAt(sky.x, sky.z);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 9, 12).translate(0, 4.5, 0), trunkMat));
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x140c06 }));
    hole.position.set(0, 5.2, 1.1);
    hole.rotation.x = -0.08;
    g.add(hole);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.12, 8, 20), trunkMat);
    rim.position.copy(hole.position);
    g.add(rim);
    g.position.set(sky.x, h0 - 0.3, sky.z);
    g.traverse((o) => { o.castShadow = true; });
    root.add(g);
    trees.push({ x: sky.x, z: sky.z, r: 1.6 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.28, d = k === 0 ? 0 : 2.2;
      const s = 2.4 + rnd();
      addBlob(sky.x + Math.cos(a) * d, h0 + 9.5 + rnd(), sky.z + Math.sin(a) * d, s, s, s, 0.24);
    }
    HOMES.sky = { x: sky.x, y: h0 + 5.2, z: sky.z + 1.6, r: 3.2, ground: { x: sky.x, z: sky.z + 2.5 } };
  }
  // ---------- land home: giant tree with soft hay underneath
  {
    const tx = land.x - 4, tz = land.z;
    const th = heightAt(tx, tz);
    addTrunk(tx, th, tz, 1.2, 5.5);
    trees.push({ x: tx, z: tz, r: 1.6 });
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * 6.28, d = k === 0 ? 0 : 4 + rnd() * 1.5;
      addBlob(tx + Math.cos(a) * d, th + 7 + rnd() * 1.2, tz + Math.sin(a) * d, 3 + rnd(), 2.2, 3 + rnd(), 0.22);
    }
    const lh = heightAt(land.x, land.z);
    const hay = new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshStandardMaterial({ color: 0xc9a85a, roughness: 1 }));
    hay.rotation.x = -Math.PI / 2;
    hay.position.set(land.x, lh + 0.08, land.z);
    hay.receiveShadow = true;
    root.add(hay);
    HOMES.land = { x: land.x, y: lh, z: land.z, r: 5.5 };
  }
  // ---------- water home: an arch of rocks on the lake bed
  {
    const wh = heightAt(water.x, water.z);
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
    g.position.set(water.x, wh, water.z);
    root.add(g);
    HOMES.water = { x: water.x, y: wh + 1, z: water.z, r: 5 };
  }
  trunks.count = ti; blobs.count = bi; cones.count = ci; snowCaps.count = si;
  [trunks, blobs, cones, snowCaps].forEach((m) => { m.castShadow = true; m.receiveShadow = true; root.add(m); });
  if (storybook) plantOakDetails(root, oaks, trunkMat, leafMat, smallScreen);

  // ---------- berry bushes (plant food for birds)
  const bushSpots = [];
  for (let i = 0; i < 4000 && bushSpots.length < B.bushes; i++) {
    const x = (rnd() - 0.5) * 400, z = (rnd() - 0.5) * 400;
    const h = heightAt(x, z);
    if (h < 1.6 || h > 30 || nearAny(x, z, trees, 2.5) || Math.hypot(x, z) < 10) continue;
    bushSpots.push({ x, z, h });
  }
  const H = HOMES.sky.ground;
  [[8, 6], [-6, 9], [H.x + 6, H.z + 4], [H.x - 6, H.z + 6]].forEach(([x, z]) => bushSpots.push({ x, z, h: heightAt(x, z) }));
  const bushMesh = new THREE.InstancedMesh(blobGeo, blobMat, bushSpots.length * 2);
  const berryMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({ color: B.berry, roughness: 0.4 }), bushSpots.length * 8);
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
  root.add(bushMesh, berryMesh);

  // ---------- water weeds (plant food for fish)
  const weedSpots = [];
  for (let i = 0; i < 20000 && weedSpots.length < 420; i++) {
    const x = (rnd() - 0.5) * 420, z = (rnd() - 0.5) * 420;
    const h = heightAt(x, z);
    if (h > -1.2) continue;
    weedSpots.push({ x, z, h });
  }
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.28, d = 2 + rnd() * 5;
    const x = water.x + Math.cos(a) * d, z = water.z + Math.sin(a) * d;
    weedSpots.push({ x, z, h: heightAt(x, z) });
  }
  const weedGeo = storybook ? lakeRibbonGeometry() : new THREE.ConeGeometry(0.12, 1, 5).translate(0, 0.5, 0);
  const weedMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: storybook, side: storybook ? THREE.DoubleSide : THREE.FrontSide });
  if (storybook) swayLakePlants(weedMaterial, storyClock);
  const weedMesh = new THREE.InstancedMesh(weedGeo, weedMaterial, weedSpots.length * 4);
  let wi = 0;
  for (const s of weedSpots) {
    for (let k = 0; k < 4; k++) {
      leafColor.setHSL(0.27 + rnd() * 0.08, 0.6, 0.22 + rnd() * 0.12);
      dummy.position.set(s.x + (rnd() - 0.5) * 0.8, s.h, s.z + (rnd() - 0.5) * 0.8);
      dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6, (rnd() - 0.5) * 0.4);
      dummy.scale.set(1, Math.max(0.3, Math.min(-s.h - 0.4, 1.2 + rnd() * 2.2)), 1);
      dummy.updateMatrix();
      weedMesh.setMatrixAt(wi, dummy.matrix);
      weedMesh.setColorAt(wi++, leafColor);
    }
    plants.push({ x: s.x, z: s.z, y: s.h });
  }
  root.add(weedMesh);

  // ---------- grass tufts, flowers, rocks
  const blade = new THREE.PlaneGeometry(0.06, 0.42, 1, 2).translate(0, 0.21, 0);
  {
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.4) p.setX(i, 0);
  }
  const tuft = mergeGeometries([0, 1, 2].map((k) => blade.clone().rotateZ((k - 1) * 0.25).rotateY(k * 1.05)));
  const grassSpots = [];
  for (let i = 0; i < B.grass * 3 && grassSpots.length < B.grass; i++) {
    const x = (rnd() - 0.5) * 420, z = (rnd() - 0.5) * 420;
    const h = heightAt(x, z);
    if (h < 1.5 || h > Math.min(26, B.palette.snowLine)) continue;
    grassSpots.push({ x, z, h });
  }
  const grass = new THREE.InstancedMesh(tuft, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), Math.max(1, grassSpots.length));
  grassSpots.forEach((g, i) => {
    dummy.position.set(g.x, g.h - 0.05, g.z);
    dummy.rotation.set(0, rnd() * 6.28, 0);
    dummy.scale.setScalar((0.45 + rnd() * 0.4) * Math.min(1.4, B.grassScale));
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    groundColorAt(g.x, g.z, leafColor).multiplyScalar(B.id === 'snow' ? 0.75 : 0.95 + rnd() * 0.25);
    if (B.id === 'snow') leafColor.lerp(_c1.setRGB(0.55, 0.55, 0.4), 0.5); // dry grass poking out of the snow
    grass.setColorAt(i, leafColor);
  });
  grass.count = grassSpots.length;
  root.add(grass);

  if (B.flowers) {
    const flowerCols = [0xffd23f, 0xffffff, 0xb57edc, 0xff6f91, 0x5ec8f2];
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }), B.flowers);
    let fi = 0;
    for (let i = 0; i < 20000 && fi < B.flowers; i++) {
      const x = (rnd() - 0.5) * 400, z = (rnd() - 0.5) * 400;
      const h = heightAt(x, z);
      if (h < 1.6 || h > 24) continue;
      dummy.position.set(x, h + 0.35, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      flowers.setMatrixAt(fi, dummy.matrix);
      flowers.setColorAt(fi++, leafColor.set(flowerCols[Math.floor(rnd() * flowerCols.length)]));
    }
    flowers.count = fi;
    root.add(flowers);
  }

  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), B.rocks);
  let ri = 0;
  for (let i = 0; i < 4000 && ri < B.rocks; i++) {
    const x = (rnd() - 0.5) * 430, z = (rnd() - 0.5) * 430;
    const h = heightAt(x, z);
    if (h < 0.5 || isReserved(x, z)) continue;
    const s = 0.4 + rnd() * rnd() * 2.4;
    dummy.position.set(x, h + s * 0.2, z);
    dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    dummy.scale.set(s, s * 0.7, s * 1.1);
    dummy.updateMatrix();
    rocks.setMatrixAt(ri, dummy.matrix);
    groundColorAt(x, z, leafColor).lerp(_c1.setRGB(...B.palette.rock), 0.75);
    rocks.setColorAt(ri++, leafColor);
    if (s > 0.45) trees.push({ x, z, r: s * 1.05 }); // anything bigger than a pebble blocks the way
  }
  rocks.count = ri;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  root.add(rocks);

  // ---------- buildings
  let farm = null, landmark = null;
  if (B.landmark) {
    const L = B.landmark, at = { x: L.x, z: L.z, h: L.h };
    if (L.kind === 'farm') farm = buildFarm(root, at, heightAt, trees);
    else landmark = buildLandmark(root, L.kind, at, trees);
  }

  // ---------- this world's own scenery
  const decor = buildDecor(root, B, heightAt, rnd, trees, isReserved);
  if (storybook) {
    plantTrailFlowers(root, heightAt, smallScreen);
    plantTrailVerge(root, heightAt, smallScreen);
    detailBlueMirrorLake(root, heightAt, WATERS[0], storyClock, smallScreen);
  }

  // ---------- weather (snow flakes or rain drops around the camera)
  let weather = null;
  if (B.weather) {
    const n = B.weather === 'snow' ? 3500 : 4500;
    const g = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([(rnd() - 0.5) * 80, rnd() * 40, (rnd() - 0.5) * 80], i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const m = new THREE.PointsMaterial({
      color: B.weather === 'snow' ? 0xffffff : 0xaac4d0, size: B.weather === 'snow' ? 0.18 : 0.08,
      transparent: true, opacity: B.weather === 'snow' ? 0.9 : 0.6, depthWrite: false,
    });
    weather = new THREE.Points(g, m);
    weather.frustumCulled = false;
    root.add(weather);
  }

  function update(time, dt, cam) {
    farm?.update(time);
    decor.update(dt, time);
    landmark?.update(time);
    if (storybook) storyClock.value = time;
    else {
      const p = wg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = waterBase[i * 3], z = waterBase[i * 3 + 2];
        p.setY(i, Math.sin(x * 0.15 + time * 1.3) * 0.06 + Math.cos(z * 0.18 + time * 1.1) * 0.06);
      }
      p.needsUpdate = true;
    }
    if (weather) {
      const a = weather.geometry.attributes.position;
      const fall = B.weather === 'snow' ? 2.2 : 22;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) - fall * dt;
        let x = a.getX(i);
        if (B.weather === 'snow') x += Math.sin(time + i) * 0.4 * dt;
        if (y < 0) y += 40;
        a.setXY(i, x, y);
      }
      a.needsUpdate = true;
      weather.position.set(Math.round(cam.x / 80) * 80 - 0, cam.y - 15, Math.round(cam.z / 80) * 80);
      weather.position.set(cam.x, cam.y - 15, cam.z);
    }
  }

  return { root, trees, bushes, plants, update, farm };
}
