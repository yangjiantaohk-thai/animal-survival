// Background life that makes the world feel busy: butterflies near the player and
// flocks of birds in the sky. Drawn with instancing so they cost almost nothing.
import * as THREE from 'three';

const dummy = new THREE.Object3D();

function wingGeo(w, l) {
  // a rounded wing shape, pivoting at x = 0
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(w * 0.4, l * 0.6, w, l * 0.5, w, 0);
  s.bezierCurveTo(w, -l * 0.5, w * 0.4, -l * 0.6, 0, 0);
  const g = new THREE.ShapeGeometry(s, 6);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function createAmbient(scene, heightAt, biomeId) {
  const flowers = biomeId !== 'snow';

  // ---------- butterflies
  const NB = flowers ? 40 : 0;
  const bfMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  const left = new THREE.InstancedMesh(wingGeo(0.16, 0.14), bfMat, Math.max(1, NB));
  const right = new THREE.InstancedMesh(wingGeo(-0.16, 0.14), bfMat, Math.max(1, NB));
  const cols = [0xffb703, 0xfb8500, 0x8ecae6, 0xffffff, 0xe76f51, 0xc77dff, 0x219ebc];
  const bf = [];
  const c = new THREE.Color();
  for (let i = 0; i < NB; i++) {
    c.set(cols[i % cols.length]);
    left.setColorAt(i, c); right.setColorAt(i, c);
    bf.push({ x: 0, y: 0, z: 0, a: Math.random() * 6.28, ph: Math.random() * 6.28, sp: 0.8 + Math.random() * 0.8, placed: false });
  }
  left.count = right.count = NB;
  left.frustumCulled = right.frustumCulled = false;
  scene.add(left, right);

  // ---------- bird flocks
  const FLOCKS = 4, PER = 7;
  const NBird = FLOCKS * PER;
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, side: THREE.DoubleSide, roughness: 0.8 });
  const bl = new THREE.InstancedMesh(wingGeo(0.9, 0.45), birdMat, NBird);
  const br = new THREE.InstancedMesh(wingGeo(-0.9, 0.45), birdMat, NBird);
  const bb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6).scale(1, 0.8, 2.6), birdMat, NBird);
  [bl, br, bb].forEach((m) => { m.frustumCulled = false; scene.add(m); });
  const flocks = [];
  for (let f = 0; f < FLOCKS; f++) flocks.push({ cx: (Math.random() - 0.5) * 300, cz: (Math.random() - 0.5) * 300, r: 40 + Math.random() * 60, h: 32 + Math.random() * 25, a: Math.random() * 6.28, sp: 0.08 + Math.random() * 0.06, dir: Math.random() < 0.5 ? 1 : -1 });

  function update(t, dt, px, pz) {
    // butterflies stay within ~35 m of the player; ones left far behind fly in again nearby
    for (let i = 0; i < NB; i++) {
      const b = bf[i];
      if (!b.placed || Math.hypot(b.x - px, b.z - pz) > 38) {
        const a = Math.random() * 6.28, d = 8 + Math.random() * 25;
        b.x = px + Math.cos(a) * d; b.z = pz + Math.sin(a) * d;
        b.placed = true;
      }
      b.a += (Math.sin(t * 0.7 + b.ph) * 1.6) * dt;
      b.x += Math.cos(b.a) * b.sp * dt;
      b.z += Math.sin(b.a) * b.sp * dt;
      const g = heightAt(b.x, b.z);
      b.y = Math.max(g, 0.2) + 0.6 + Math.sin(t * 2 + b.ph) * 0.35 + (g < 0 ? 1 : 0);
      const flap = Math.sin(t * 22 + b.ph) * 1.1;
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, -b.a + Math.PI / 2, flap);
      dummy.updateMatrix(); left.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(0, -b.a + Math.PI / 2, -flap);
      dummy.updateMatrix(); right.setMatrixAt(i, dummy.matrix);
    }
    if (NB) { left.instanceMatrix.needsUpdate = true; right.instanceMatrix.needsUpdate = true; }

    // flocks circle slowly over the land
    let k = 0;
    for (const fl of flocks) {
      fl.a += fl.sp * fl.dir * dt;
      const fx = fl.cx + Math.cos(fl.a) * fl.r, fz = fl.cz + Math.sin(fl.a) * fl.r;
      const heading = Math.atan2(-Math.sin(fl.a) * fl.dir, Math.cos(fl.a) * fl.dir) ;
      const hx = Math.sin(heading), hz = Math.cos(heading);
      for (let i = 0; i < PER; i++, k++) {
        // V formation
        const row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? 1 : -1);
        const x = fx - hx * row * 2.2 + hz * side * row * 1.8;
        const z = fz - hz * row * 2.2 - hx * side * row * 1.8;
        const y = fl.h + Math.sin(t * 0.8 + i) * 0.6;
        const flap = Math.sin(t * 9 + i * 0.7) * 0.7;
        const yaw = Math.atan2(hx, hz);
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix(); bb.setMatrixAt(k, dummy.matrix);
        dummy.rotation.set(0, yaw, flap); dummy.updateMatrix(); bl.setMatrixAt(k, dummy.matrix);
        dummy.rotation.set(0, yaw, -flap); dummy.updateMatrix(); br.setMatrixAt(k, dummy.matrix);
      }
    }
    bl.instanceMatrix.needsUpdate = br.instanceMatrix.needsUpdate = bb.instanceMatrix.needsUpdate = true;
  }
  return { update };
}
