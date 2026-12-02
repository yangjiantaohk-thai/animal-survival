// Dense grass near the player. The ground around the camera is split into 16 m chunks;
// each chunk gets thousands of grass tufts the first time it comes near, and is hidden
// again when far away. The blades sway in the wind (done on the graphics card).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { farmTrailDistance, farmYardCoverage } from './storybook.js';

const CHUNK = 16;

export function createGrass(scene, heightAt, groundColorAt, biome) {
  const phone = Math.min(innerWidth, innerHeight) < 500;
  const radius = phone ? 34 : 46;
  // each world has its own ground cover
  const KIND = { grassland: 'lawn', snow: 'none', rainforest: 'fern', mountain: 'alpine', super: 'savanna' }[biome.id] || 'lawn';
  const per = { lawn: 2600, alpine: 2200, savanna: 2400, fern: 420, none: 0 }[KIND];
  const density = Math.round(per * (phone ? 0.58 : 1)); // tufts per chunk (16 x 16 m)
  const tall = { lawn: 1, alpine: 0.6, savanna: 2.4, fern: 0.62, none: 1 }[KIND];
  const pen = biome.pen; // the farm paddock: short grazed grass

  // one tuft = 5 thin curved blades
  const blade = new THREE.PlaneGeometry(0.028, 0.32, 1, 2).translate(0, 0.16, 0);
  {
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.3) p.setX(i, 0);
      p.setZ(i, (y / 0.32) ** 2 * 0.05); // gentle bend
    }
  }
  // a small tuft: 4 fine blades spread a little apart so the ground looks like a lawn, not bushes
  let tuft = mergeGeometries([0, 1, 2, 3].map((k) => blade.clone().rotateZ((k - 1.5) * 0.12).translate(Math.cos(k * 1.9) * 0.05, 0, Math.sin(k * 1.9) * 0.05).rotateY(k * 1.57)));
  if (KIND === 'fern') {
    // a fern: 7 arching fronds
    const frond = new THREE.PlaneGeometry(0.22, 1.1, 1, 5).translate(0, 0.55, 0);
    const p = frond.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * Math.sin((y / 1.1) * Math.PI) * 1.4); p.setZ(i, (y / 1.1) ** 2 * 0.7); }
    tuft = mergeGeometries([0, 1, 2, 3, 4, 5, 6].map((k) => frond.clone().rotateX(-0.25).rotateY((k / 7) * Math.PI * 2)));
  }
  tuft.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       float bend = position.y * position.y * 4.0;
       transformed.x += sin(uTime * 1.7 + wp.x * 0.35 + wp.z * 0.2) * 0.06 * bend;
       transformed.z += cos(uTime * 1.3 + wp.z * 0.3) * 0.03 * bend;`
    );
  };

  const chunks = new Map();
  const dummy = new THREE.Object3D();
  const c = new THREE.Color(), base = new THREE.Color();
  const verge = new THREE.Color(0x83a052);

  function buildChunk(cx, cz) {
    if (!density) return new THREE.Group();
    const rnd = mulberry32((cx * 73856093) ^ (cz * 19349663));
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    groundColorAt(x0 + CHUNK / 2, z0 + CHUNK / 2, base);
    const mesh = new THREE.InstancedMesh(tuft, mat, density);
    let n = 0;
    for (let i = 0; i < density; i++) {
      const x = x0 + rnd() * CHUNK, z = z0 + rnd() * CHUNK;
      const h = heightAt(x, z);
      if (h < 0.8 || h > Math.min(KIND === 'alpine' ? 45 : 30, biome.palette.snowLine)) continue;
      const yard = biome.id === 'grassland' ? farmYardCoverage(x, z) : 0;
      if (biome.id === 'grassland' && (farmTrailDistance(x, z) < 1.8 || (yard > 0 && rnd() < yard * 0.96))) continue;
      dummy.position.set(x, h - 0.03, z);
      dummy.rotation.set(0, rnd() * 6.28, 0);
      const grazed = pen && Math.abs(x - pen.x) < pen.w / 2 && Math.abs(z - pen.z) < pen.d / 2;
      const s = (0.75 + rnd() * 0.5) * tall * (grazed ? 0.55 : 1) * (1 - yard * 0.56);
      dummy.scale.set(s, s * (0.7 + rnd() * 0.6), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      c.copy(base).lerp(verge, yard * 0.70).multiplyScalar(0.92 + rnd() * 0.22);
      if (KIND === 'savanna') c.setRGB(0.78, 0.66, 0.36).multiplyScalar(0.85 + rnd() * 0.3);
      if (KIND === 'fern') c.setRGB(0.18, 0.42, 0.14).multiplyScalar(0.8 + rnd() * 0.5);
      if (KIND === 'alpine' && rnd() < 0.06) c.set([0x8a6ad0, 0xffffff, 0xf2c030][Math.floor(rnd() * 3)]); // tiny flowers
      if (rnd() < 0.08) c.lerp(new THREE.Color(0.72, 0.68, 0.38), 0.3); // a few dry blades
      if (biome.id === 'snow') c.lerp(new THREE.Color(0.55, 0.55, 0.4), 0.6);
      mesh.setColorAt(n++, c);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + CHUNK / 2, base ? heightAt(x0 + CHUNK / 2, z0 + CHUNK / 2) : 0, z0 + CHUNK / 2), CHUNK);
    scene.add(mesh);
    return mesh;
  }

  let lastKey = '';
  const queue = [];
  function update(t, px, pz) {
    uTime.value = t;
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    const key = `${pcx},${pcz}`;
    if (key !== lastKey) {
      lastKey = key;
      const R = Math.ceil(radius / CHUNK);
      const want = new Set();
      for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
        const cx = pcx + dx, cz = pcz + dz;
        const ccx = (cx + 0.5) * CHUNK, ccz = (cz + 0.5) * CHUNK;
        if (Math.hypot(ccx - px, ccz - pz) > radius + CHUNK * 0.7) continue;
        const k = `${cx},${cz}`;
        want.add(k);
        if (!chunks.has(k) && !queue.some((q) => q.k === k)) queue.push({ k, cx, cz, d: Math.hypot(ccx - px, ccz - pz) });
      }
      queue.sort((a, b) => a.d - b.d);
      for (const [k, m] of chunks) m.visible = want.has(k);
      // forget chunks that are very far away to save memory
      if (chunks.size > 160) for (const [k, m] of chunks) if (!want.has(k)) { scene.remove(m); m.dispose(); chunks.delete(k); }
    }
    // build at most two new chunks per frame so the game never stutters
    for (let i = 0; i < 2 && queue.length; i++) {
      const q = queue.shift();
      if (!chunks.has(q.k)) chunks.set(q.k, buildChunk(q.cx, q.cz));
    }
  }
  return { update };
}
