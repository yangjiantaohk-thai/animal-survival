// Quests: always three small goals on screen. Finishing one pays coins + XP and a new one appears.
// Treasures: eight glowing golden stars hidden in every world.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

// ---------------------------------------------------------------- quests
// ctx: { biome, species (player), save, worldNpcs (species ids in this world), zonesLeft, homeFound, t, nameOf, SPECIES }
export function newQuest(ctx, avoid = []) {
  const r = Math.random;
  const pool = [];
  const s = ctx.species;
  pool.push({ k: 'eat', n: 3 + Math.floor(r() * 4) });
  if (s.type !== 'water') pool.push({ k: 'drink', n: 2 + Math.floor(r() * 3) });
  pool.push({ k: 'move', n: 300 + Math.floor(r() * 5) * 100 });
  const prey = ctx.worldNpcs.filter((sp) => ctx.SPECIES[sp] && (ctx.SPECIES[sp].type === s.type || (s.type === 'sky' && ctx.SPECIES[sp].type === 'land')));
  if (prey.length) {
    const sp = prey[Math.floor(r() * prey.length)];
    pool.push({ k: 'hunt', sp, n: 1 + Math.floor(r() * 3) });
  }
  pool.push({ k: 'huntAny', n: 3 + Math.floor(r() * 3) });
  if (ctx.zonesLeft > 0) pool.push({ k: 'discover', n: Math.min(ctx.zonesLeft, 1 + Math.floor(r() * 2)) });
  if (!ctx.homeFound) pool.push({ k: 'home', n: 1 });
  if (ctx.treasuresLeft > 0) pool.push({ k: 'treasure', n: Math.min(ctx.treasuresLeft, 1 + Math.floor(r() * 2)) });
  pool.push({ k: 'level', n: 1 });
  if (s.type === 'sky') pool.push({ k: 'fly', n: 30 + Math.floor(r() * 4) * 10 });
  if (s.type === 'water') pool.push({ k: 'swim', n: 200 + Math.floor(r() * 4) * 100 });
  if (s.type === 'land') pool.push({ k: 'sprint', n: 150 + Math.floor(r() * 4) * 50 });
  const choices = pool.filter((q) => !avoid.includes(q.k));
  const q = choices[Math.floor(r() * choices.length)] || pool[0];
  const base = { eat: 15, drink: 12, move: 15, hunt: 25, huntAny: 30, discover: 30, home: 40, treasure: 35, level: 30, fly: 20, swim: 20, sprint: 20 }[q.k];
  q.p = 0;
  q.coins = base + Math.round(base * 0.15 * q.n * (q.k === 'move' || q.k === 'swim' || q.k === 'sprint' ? 0.01 : 1));
  q.xp = base + 10;
  return q;
}

export function questText(q, t, nameOf, SPECIES) {
  const name = q.sp ? nameOf(SPECIES[q.sp]) : '';
  return t(`q_${q.k}`, { n: q.n, name });
}

// ---------------------------------------------------------------- treasures
export function createTreasures(scene, biome, heightAt, worldR, collected) {
  const rnd = mulberry32(biome.seed * 977 + 31);
  const spots = [];
  // spread over the map; each is the highest point nearby (mountain tops, hill crests) or next to a landmark
  for (let i = 0; spots.length < 8 && i < 400; i++) {
    let x = (rnd() - 0.5) * 360, z = (rnd() - 0.5) * 360;
    if (Math.hypot(x, z) > worldR - 30) continue;
    if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 60)) continue;
    if (i % 3 === 0) { // climb to the local top
      for (let k = 0; k < 25; k++) {
        let best = null, bh = heightAt(x, z);
        for (let a = 0; a < 6; a++) {
          const nx = x + Math.cos(a) * 4, nz = z + Math.sin(a) * 4, h = heightAt(nx, nz);
          if (h > bh && Math.hypot(nx, nz) < worldR - 30) { bh = h; best = [nx, nz]; }
        }
        if (!best) break;
        [x, z] = best;
      }
    }
    const h = heightAt(x, z);
    if (h < 0.6) continue; // not under water
    spots.push({ x, z, y: h + 1.4, id: spots.length });
  }
  if (biome.landmark && spots.length) { const L = biome.landmark; spots[0] = { x: L.x + L.r * 0.6, z: L.z + L.r * 0.6, y: heightAt(L.x + L.r * 0.6, L.z + L.r * 0.6) + 1.4, id: 0 }; }

  const gold = new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xb07800, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.25 });
  const star = (() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.22 : 0.5;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).center();
  })();
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const items = spots.map((p) => {
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    const m = new THREE.Mesh(star, gold);
    m.castShadow = true;
    g.add(m);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 30, 10, 1, true), beamMat);
    beam.position.y = 15;
    g.add(beam);
    g.visible = !collected.includes(p.id);
    scene.add(g);
    return { ...p, g, m, got: collected.includes(p.id) };
  });

  return {
    items,
    left: () => items.filter((i) => !i.got).length,
    // returns the treasure picked up this frame, if any
    update(t, px, py, pz) {
      let got = null;
      for (const it of items) {
        if (it.got) continue;
        it.m.rotation.y = t * 2;
        it.m.position.y = Math.sin(t * 2 + it.id) * 0.2;
        const d = Math.hypot(it.x - px, it.z - pz);
        it.g.children[1].visible = d > 8; // the light beam helps find it from far away
        if (d < 2.2 && Math.abs(it.y - py) < 3.5) { it.got = true; it.g.visible = false; got = it; }
      }
      return got;
    },
  };
}
