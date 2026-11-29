// Things that give each world its own character: ice spires and aurora in the snow,
// palms, tropical flowers and lily pads in the jungle, boulders, cairns and clouds in the
// mountains, baobabs, termite mounds and Pride Rock on the savanna, wildflowers on the plains.
import * as THREE from 'three';

const dummy = new THREE.Object3D();
const col = new THREE.Color();

function scatter(rnd, n, tries, pick) {
  const out = [];
  for (let i = 0; i < tries && out.length < n; i++) {
    const p = pick(rnd);
    if (p) out.push(p);
  }
  return out;
}
function instanced(geo, mat, list, place, root, shadow = true) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const colored = place.length >= 3;
  list.forEach((p, i) => { dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); place(p, dummy, col); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (colored) m.setColorAt(i, col); });
  m.castShadow = shadow; m.receiveShadow = true;
  root.add(m);
  return m;
}
const softTex = (() => {
  let t;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const g = x.createRadialGradient(64 + (Math.random() - 0.5) * 50, 64 + (Math.random() - 0.5) * 24, 2, 64, 64, 40 + Math.random() * 20);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();

function clouds(root, rnd, n, color, yMin, yMax, size, opacity) {
  const group = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: softTex(), color, transparent: true, opacity, depthWrite: false, fog: false });
    const cl = new THREE.Group();
    const parts = 3 + Math.floor(rnd() * 4);
    for (let k = 0; k < parts; k++) {
      const s = new THREE.Sprite(m);
      const sz = size * (0.6 + rnd() * 0.7);
      s.scale.set(sz * 1.6, sz, 1);
      s.position.set((k - parts / 2) * size * 0.55, rnd() * size * 0.15, (rnd() - 0.5) * size * 0.4);
      cl.add(s);
    }
    cl.position.set((rnd() - 0.5) * 520, yMin + rnd() * (yMax - yMin), (rnd() - 0.5) * 520);
    cl.userData.v = 0.6 + rnd() * 1.2;
    group.add(cl);
  }
  root.add(group);
  return (dt) => {
    for (const c of group.children) {
      c.position.x += c.userData.v * dt;
      if (c.position.x > 300) c.position.x = -300;
    }
  };
}

export function buildDecor(root, B, heightAt, rnd, colliders, isReserved) {
  const updates = [];
  const land = (minH = 1.6, maxH = 40) => (r) => {
    const x = (r() - 0.5) * 420, z = (r() - 0.5) * 420, h = heightAt(x, z);
    return h > minH && h < maxH && !isReserved(x, z) ? { x, z, h } : null;
  };

  // ------------------------------------------------------------ plains
  if (B.id === 'grassland') {
    // wildflower meadows: patches of colour
    const cols = [0xffd23f, 0xff6f91, 0xffffff, 0xb57edc, 0xff8c42];
    const patches = scatter(rnd, 40, 400, land(1.6, 18));
    const pts = [];
    for (const p of patches) {
      const c = cols[Math.floor(rnd() * cols.length)];
      for (let k = 0; k < 60; k++) {
        const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 7, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        const h = heightAt(x, z);
        if (h > 1.4) pts.push({ x, z, h, c: rnd() < 0.8 ? c : cols[Math.floor(rnd() * cols.length)] });
      }
    }
    const fgeo = new THREE.SphereGeometry(0.07, 6, 4).scale(1, 0.6, 1).translate(0, 0.32, 0);
    const stem = new THREE.CylinderGeometry(0.008, 0.008, 0.32, 3).translate(0, 0.16, 0);
    instanced(fgeo, new THREE.MeshStandardMaterial({ color: 0xffffff }), pts, (p, d, c) => { d.position.set(p.x, p.h, p.z); d.scale.setScalar(0.8 + rnd() * 0.6); c.set(p.c); }, root, false);
    instanced(stem, new THREE.MeshLambertMaterial({ color: 0x4a7a2a }), pts, (p, d) => { d.position.set(p.x, p.h, p.z); }, root, false);
    updates.push(clouds(root, rnd, 18, 0xffffff, 70, 110, 28, 0.9));
  }

  // ------------------------------------------------------------ snow
  if (B.id === 'snow') {
    const ice = new THREE.MeshStandardMaterial({ color: 0xa8dcff, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.85, emissive: 0x16324a });
    const spires = scatter(rnd, 45, 600, land(1.5, 40));
    const cone = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
    const parts = [];
    for (const p of spires) {
      const n = 2 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) parts.push({ x: p.x + (rnd() - 0.5) * 2.5, z: p.z + (rnd() - 0.5) * 2.5, h: p.h - 0.3, s: 0.35 + rnd() * 0.6, t: 2 + rnd() * 5, tilt: (rnd() - 0.5) * 0.5 });
      colliders.push({ x: p.x, z: p.z, r: 1.6 });
    }
    instanced(cone, ice, parts, (p, d) => { d.position.set(p.x, p.h, p.z); d.rotation.set(p.tilt, rnd() * 6, p.tilt * 0.6); d.scale.set(p.s, p.t, p.s); }, root);
    // snowdrifts
    const drifts = scatter(rnd, 220, 1500, land(1.5, 40));
    instanced(new THREE.SphereGeometry(1, 14, 8), new THREE.MeshStandardMaterial({ color: 0xf6f9fc, roughness: 0.9 }), drifts,
      (p, d) => { const s = 1 + rnd() * 3; d.position.set(p.x, p.h - 0.2, p.z); d.rotation.set(0, rnd() * 6, 0); d.scale.set(s * 1.6, s * 0.35, s); }, root);
    // ice floes on the water
    const floes = scatter(rnd, 120, 4000, (r) => { const x = (r() - 0.5) * 420, z = (r() - 0.5) * 420; return heightAt(x, z) < -1 ? { x, z } : null; });
    instanced(new THREE.CylinderGeometry(1, 1, 0.2, 7), new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: 0.4 }), floes,
      (p, d) => { const s = 0.8 + rnd() * 2.5; d.position.set(p.x, 0.05, p.z); d.rotation.set(0, rnd() * 6, 0); d.scale.set(s, 1, s * (0.6 + rnd() * 0.6)); }, root, false);
    // aurora ribbons
    const auroraMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime;
        void main(){
          float wave = sin(vUv.x * 18.0 + uTime * 0.6) * 0.5 + sin(vUv.x * 7.0 - uTime * 0.3) * 0.5;
          float band = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
          vec3 c = mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.3, 1.0), vUv.y);
          gl_FragColor = vec4(c, band * (0.35 + 0.25 * wave));
        }`,
    });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.PlaneGeometry(900, 120, 60, 1);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 0.008 + i) * 80);
      const m = new THREE.Mesh(g, auroraMat);
      m.position.set(0, 190 + i * 25, -260 + i * 120);
      m.rotation.y = i * 0.5;
      m.renderOrder = -1;
      root.add(m);
    }
    updates.push((dt, t) => { auroraMat.uniforms.uTime.value = t; });
  }

  // ------------------------------------------------------------ jungle
  if (B.id === 'rainforest') {
    // palm trees along water
    const palms = scatter(rnd, 70, 6000, (r) => { const x = (r() - 0.5) * 420, z = (r() - 0.5) * 420, h = heightAt(x, z); if (h < 1.3 || h > 6 || isReserved(x, z)) return null; return heightAt(x + 6, z) < 0 || heightAt(x - 6, z) < 0 || heightAt(x, z + 6) < 0 || heightAt(x, z - 6) < 0 || r() < 0.1 ? { x, z, h } : null; });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8a2a, roughness: 0.8, side: THREE.DoubleSide });
    const seg = new THREE.CylinderGeometry(0.22, 0.28, 1, 7).translate(0, 0.5, 0);
    const leaf = new THREE.PlaneGeometry(0.9, 4, 1, 4).translate(0, 2, 0);
    { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -((y / 4) ** 2) * 1.6); if (y > 3.6) p.setX(i, p.getX(i) * 0.2); } leaf.computeVertexNormals(); }
    const segs = [], leaves = [];
    for (const p of palms) {
      const lean = (rnd() - 0.5) * 0.5, dir = rnd() * 6.28, H = 6 + rnd() * 4;
      let x = p.x, z = p.z, y = p.h - 0.3;
      for (let k = 0; k < 6; k++) {
        segs.push({ x, y, z, len: H / 6, lean: lean * (k / 6), dir });
        x += Math.sin(dir) * Math.sin(lean * k / 6) * H / 6; z += Math.cos(dir) * Math.sin(lean * k / 6) * H / 6; y += H / 6;
      }
      for (let k = 0; k < 8; k++) leaves.push({ x, y, z, a: (k / 8) * 6.28 + rnd() * 0.3, tilt: 0.9 + rnd() * 0.5 });
      colliders.push({ x: p.x, z: p.z, r: 0.5 });
    }
    instanced(seg, trunkMat, segs, (p, d) => { d.position.set(p.x, p.y, p.z); d.rotation.set(p.lean, p.dir, 0); d.scale.set(1, p.len, 1); }, root);
    instanced(leaf, leafMat, leaves, (p, d) => { d.position.set(p.x, p.y, p.z); d.rotation.set(0, p.a, 0); d.rotateX(p.tilt); }, root);
    // tropical flowers (heliconia-like)
    const flowers = scatter(rnd, 260, 3000, land(1.5, 30));
    instanced(new THREE.ConeGeometry(0.12, 0.45, 5).rotateX(Math.PI / 2.4).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), flowers,
      (p, d, c) => { d.position.set(p.x, p.h, p.z); d.rotation.set(0, rnd() * 6, 0); d.scale.setScalar(0.8 + rnd() * 0.8); c.set([0xff3b30, 0xff9500, 0xff2d92, 0xffd60a][Math.floor(rnd() * 4)]); }, root, false);
    // lily pads with a few pink flowers
    const pads = scatter(rnd, 400, 12000, (r) => { const x = (r() - 0.5) * 420, z = (r() - 0.5) * 420, h = heightAt(x, z); return h < -0.8 && h > -4 ? { x, z } : null; });
    const pad = new THREE.CircleGeometry(0.6, 14, 0.3, Math.PI * 1.85).rotateX(-Math.PI / 2);
    instanced(pad, new THREE.MeshStandardMaterial({ color: 0x3e8a3a, roughness: 0.6, side: THREE.DoubleSide }), pads,
      (p, d) => { d.position.set(p.x, 0.06, p.z); d.rotation.set(0, rnd() * 6, 0); d.scale.setScalar(0.6 + rnd() * 1.1); }, root, false);
    const lotus = pads.filter(() => rnd() < 0.15);
    instanced(new THREE.SphereGeometry(0.18, 8, 6).scale(1, 0.7, 1), new THREE.MeshStandardMaterial({ color: 0xff9ec8 }), lotus,
      (p, d) => { d.position.set(p.x + 0.2, 0.18, p.z); }, root, false);
    // low mist
    updates.push(clouds(root, rnd, 30, 0xd9e8dc, 8, 22, 22, 0.35));
  }

  // ------------------------------------------------------------ mountains
  if (B.id === 'mountain') {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 1, flatShading: true });
    const boulders = scatter(rnd, 90, 2000, land(2, 60));
    instanced(new THREE.DodecahedronGeometry(1, 0), rockMat, boulders, (p, d) => {
      const s = 2 + rnd() * 5;
      d.position.set(p.x, p.h + s * 0.3, p.z); d.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); d.scale.set(s, s * (0.6 + rnd() * 0.6), s * (0.8 + rnd() * 0.5));
      colliders.push({ x: p.x, z: p.z, r: s * 0.95 });
    }, root);
    // stacked-stone cairns on high ground
    const cairns = scatter(rnd, 18, 3000, land(14, 50));
    const stones = [];
    for (const p of cairns) { let y = p.h; for (let k = 0; k < 5; k++) { const s = 0.5 - k * 0.07; stones.push({ x: p.x + (rnd() - 0.5) * 0.1, y: y + s * 0.5, z: p.z, s }); y += s * 0.85; } colliders.push({ x: p.x, z: p.z, r: 0.6 }); }
    instanced(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 1 }), stones, (p, d) => { d.position.set(p.x, p.y, p.z); d.rotation.set(0, rnd() * 3, 0); d.scale.set(p.s * 1.3, p.s * 0.6, p.s); }, root);
    // clouds drifting around the peaks
    updates.push(clouds(root, rnd, 45, 0xffffff, 30, 75, 30, 0.85));
  }

  // ------------------------------------------------------------ savanna
  if (B.id === 'super') {
    // baobab trees
    const baobabs = scatter(rnd, 22, 2000, land(1.6, 25));
    const bark = new THREE.MeshStandardMaterial({ color: 0x9a8270, roughness: 1 });
    const crown = new THREE.MeshStandardMaterial({ color: 0x6f8a3a, roughness: 0.9 });
    const trunks = [], branches = [], tops = [];
    for (const p of baobabs) {
      const H = 7 + rnd() * 4, R = 1.3 + rnd() * 0.8;
      trunks.push({ ...p, H, R });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.28 + rnd(), L = 2 + rnd() * 2;
        branches.push({ x: p.x, y: p.h + H, z: p.z, a, L });
        tops.push({ x: p.x + Math.cos(a) * L * 0.8, y: p.h + H + L * 0.55, z: p.z + Math.sin(a) * L * 0.8 });
      }
      colliders.push({ x: p.x, z: p.z, r: R + 0.3 });
    }
    instanced(new THREE.CylinderGeometry(0.8, 1, 1, 12).translate(0, 0.5, 0), bark, trunks, (p, d) => { d.position.set(p.x, p.h - 0.3, p.z); d.rotation.set(0, 0, 0); d.scale.set(p.R, p.H, p.R); }, root);
    instanced(new THREE.CylinderGeometry(0.12, 0.3, 1, 6).translate(0, 0.5, 0), bark, branches, (p, d) => { d.position.set(p.x, p.y - 0.4, p.z); d.rotation.set(0, -p.a + Math.PI / 2, 0); d.rotateZ(-0.9); d.scale.set(1, p.L, 1); }, root);
    instanced(new THREE.IcosahedronGeometry(1, 1), crown, tops, (p, d) => { d.position.set(p.x, p.y, p.z); d.scale.set(1.3, 0.6, 1.3); }, root);
    // termite mounds
    const mounds = scatter(rnd, 45, 2000, land(1.6, 25));
    instanced(new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xb5643a, roughness: 1 }), mounds, (p, d) => {
      const s = 0.8 + rnd() * 0.8;
      d.position.set(p.x, p.h - 0.2, p.z); d.rotation.set((rnd() - 0.5) * 0.15, rnd() * 6, 0); d.scale.set(s, s * (2.5 + rnd() * 2), s);
      colliders.push({ x: p.x, z: p.z, r: s });
    }, root);
    // Pride Rock in the lions' plain
    const pr = B.zones.find((z) => z.id === 'lion');
    if (pr) {
      const g = new THREE.Group();
      const h0 = heightAt(pr.x, pr.z);
      g.position.set(pr.x, h0, pr.z);
      const rm = new THREE.MeshStandardMaterial({ color: 0xb08a62, roughness: 1, flatShading: true });
      const blocks = [[0, 4, 0, 9, 8, 7], [5, 8, 2, 6, 5, 5], [-4, 3, -3, 6, 6, 6], [9, 10.5, 3, 7, 1.4, 3.2], [-2, 9, 1, 5, 4, 4]];
      for (const [x, y, z, sx, sy, sz] of blocks) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rm);
        m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(0.1, x * 0.1, 0.05);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
      }
      root.add(g);
      colliders.push({ x: pr.x, z: pr.z, r: 9 }, { x: pr.x + 6, z: pr.z + 2, r: 5 });
    }
    updates.push(clouds(root, rnd, 14, 0xffc2a0, 80, 120, 34, 0.8));
  }

  return { update(dt, t) { for (const u of updates) u(dt, t); } };
}
