// Each board has one recommended quest and two optional quests.
// Treasures: eight glowing golden stars hidden in every world.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

// ---------------------------------------------------------------- quests
const MOVEMENT = { sky: 'fly', water: 'swim', land: 'sprint' };

function eligiblePrey(ctx, sp) {
  const type = ctx.SPECIES[sp]?.type;
  return type === ctx.type || (ctx.type === 'sky' && type === 'land');
}

export function questAvailable(q, ctx) {
  switch (q.k) {
    case 'eat': case 'move': return true;
    case 'drink': return ctx.type !== 'water';
    case 'sprint': case 'fly': case 'swim': return q.k === MOVEMENT[ctx.type];
    case 'hunt': return ctx.worldNpcs.includes(q.sp) && eligiblePrey(ctx, q.sp);
    case 'huntAny': return ctx.worldNpcs.some((sp) => eligiblePrey(ctx, sp));
    case 'discover': return ctx.type !== 'water' && ctx.zonesLeft > 0;
    case 'treasure': return ctx.type !== 'water' && ctx.treasuresLeft > 0;
    case 'home': return !ctx.homeFound;
    case 'level': return ctx.level < 30;
    default: return false;
  }
}

export function questMatches(q, k, target, type, SPECIES) {
  if (q.k !== k || (q.sp && q.sp !== target)) return false;
  return k !== 'huntAny' || type !== 'water' || SPECIES[target]?.type === 'water';
}

function recommendationOrder(ctx) {
  return [
    ...(ctx.thirst < 50 ? ['drink'] : []),
    ...(ctx.hunger < 50 ? ['eat'] : []),
    ...(ctx.homeDistance <= 30 ? ['home'] : []),
    MOVEMENT[ctx.type], 'eat', 'drink', 'move',
  ];
}

export function recommendedQuest(list, ctx) {
  for (const k of recommendationOrder(ctx)) {
    const quest = list.find((q) => q.k === k);
    if (quest) return quest;
  }
  return list[0];
}

function newQuest(ctx, list, recommended, previous) {
  const r = Math.random;
  const prey = ctx.worldNpcs.filter((sp) => eligiblePrey(ctx, sp));
  const candidates = [
    { k: 'eat', n: 2 }, { k: 'drink', n: 1 }, { k: 'move', n: 100 },
    { k: 'sprint', n: 60 }, { k: 'fly', n: 10 }, { k: 'swim', n: 60 },
    { k: 'home', n: 1 }, { k: 'level', n: 1 },
    { k: 'discover', n: 1 }, { k: 'treasure', n: 1 },
    { k: 'hunt', n: 1, sp: prey[Math.floor(r() * prey.length)] },
    { k: 'huntAny', n: 2 },
  ];
  const available = candidates.filter((q) => questAvailable(q, ctx) && !list.some((old) => old.k === q.k));
  const alternatives = available.filter((q) => q.k !== previous);
  const choices = alternatives.length ? alternatives : available;
  const q = (recommended && recommendedQuest(choices, ctx)) || choices[Math.floor(r() * choices.length)];
  const base = { eat: 8, drink: 6, move: 8, hunt: 25, huntAny: 20, discover: 20, home: 40, treasure: 25, level: 30, fly: 12, swim: 12, sprint: 12 }[q.k];
  q.p = 0;
  q.coins = base + Math.round(base * 0.15 * q.n * (q.k === 'move' || q.k === 'swim' || q.k === 'sprint' ? 0.01 : 1));
  q.xp = base + 10;
  return q;
}

export function fillQuestBoard(list, ctx, previous) {
  while (list.length < 3) {
    const hasQuickQuest = list.some((q) => recommendationOrder(ctx).includes(q.k));
    list.push(newQuest(ctx, list, !hasQuickQuest, previous));
  }
  return list;
}

export function prepareQuestBoard(save, world, ctx) {
  const worldBoards = ((save.questBoards ||= {})[world] ||= {});
  const list = (worldBoards[ctx.type] ||= []);
  const legacy = save.quests?.[world];
  // Use remaining world objectives to validate a saved board when entering the world.
  // During play, completion events run before any replacement is selected.
  for (let i = list.length - 1; i >= 0; i--) {
    if (!questAvailable(list[i], ctx)) list.splice(i, 1);
  }
  if (legacy) {
    for (const q of [...legacy]) {
      if (list.length === 3) break;
      if (!questAvailable(q, ctx) || list.some((old) => old.k === q.k)) continue;
      legacy.splice(legacy.indexOf(q), 1);
      // Older "any animal" progress cannot be attributed to aquatic prey.
      list.push(ctx.type === 'water' && q.k === 'huntAny' ? { ...q, p: 0 } : q);
    }
  }
  for (const q of list) {
    if (q.k === 'discover') q.n = Math.min(q.n, q.p + ctx.zonesLeft);
    if (q.k === 'treasure') q.n = Math.min(q.n, q.p + ctx.treasuresLeft);
  }
  return fillQuestBoard(list, ctx);
}

export function questText(q, t, nameOf, SPECIES, type) {
  const name = q.sp ? nameOf(SPECIES[q.sp]) : '';
  if (q.k === 'huntAny' && type === 'water') return t('q_huntWater');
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
