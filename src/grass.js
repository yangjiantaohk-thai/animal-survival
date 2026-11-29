// Dense grass near the player. The ground around the camera is split into 16 m chunks;
// each chunk gets thousands of grass tufts the first time it comes near, and is hidden
// again when far away. The blades sway in the wind (done on the graphics card).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';

const CHUNK = 16;

export function createGrass(scene, heightAt, groundColorAt, biome) {
  const phone = Math.min(innerWidth, innerHeight) < 500;
  const radius = phone ? 34 : 46;
  const density = (biome.id === 'snow' ? 0.25 : 1) * (phone ? 650 : 1100); // tufts per chunk
  const tall = biome.grassScale || 1;

  // one tuft = 5 thin curved blades
  const blade = new THREE.PlaneGeometry(0.05, 0.5, 1, 3).translate(0, 0.25, 0);
  {
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.45) p.setX(i, 0);
      p.setZ(i, (y / 0.5) ** 2 * 0.08); // gentle bend
    }
  }
  const tuft = mergeGeometries([0, 1, 2, 3, 4].map((k) => blade.clone().rotateZ((k - 2) * 0.22).rotateY(k * 1.26)));
  tuft.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       float bend = position.y * position.y * 1.6;
       transformed.x += sin(uTime * 1.7 + wp.x * 0.35 + wp.z * 0.2) * 0.12 * bend;
       transformed.z += cos(uTime * 1.3 + wp.z * 0.3) * 0.06 * bend;`
    );
  };

  const chunks = new Map();
  const dummy = new THREE.Object3D();
  const c = new THREE.Color(), base = new THREE.Color();

  function buildChunk(cx, cz) {
    const rnd = mulberry32((cx * 73856093) ^ (cz * 19349663));
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    groundColorAt(x0 + CHUNK / 2, z0 + CHUNK / 2, base);
    const mesh = new THREE.InstancedMesh(tuft, mat, density);
    let n = 0;
    for (let i = 0; i < density; i++) {
      const x = x0 + rnd() * CHUNK, z = z0 + rnd() * CHUNK;
      const h = heightAt(x, z);
      if (h < 0.8 || h > Math.min(30, biome.palette.snowLine)) continue;
      dummy.position.set(x, h - 0.03, z);
      dummy.rotation.set(0, rnd() * 6.28, 0);
      const s = (0.55 + rnd() * 0.75) * tall;
      dummy.scale.set(s, s * (0.8 + rnd() * 0.6), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      c.copy(base).multiplyScalar(0.85 + rnd() * 0.4);
      if (rnd() < 0.15) c.lerp(new THREE.Color(0.75, 0.7, 0.35), 0.35); // a few dry blades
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
