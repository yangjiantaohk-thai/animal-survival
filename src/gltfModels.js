// Real animated animal models (Quaternius, CC0, from poly.pizza) loaded from public/models.
// Each copy gets its own skeleton, materials and animation mixer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

// game species -> model file, size (body length in metres) and optional colour tint
export const GLTF_MAP = {
  horse: { file: 'horse', length: 2.3 },
  deer: { file: 'deer', length: 1.7 },
  reindeer: { file: 'deer', length: 1.9, tint: [0x8a6a50, 0.35] },
  wolf: { file: 'wolf', length: 1.5 },
  fox: { file: 'fox', length: 1.0 },
  arcticFox: { file: 'fox', length: 1.0, tint: [0xffffff, 0.85] },
  bison: { file: 'bull', length: 2.8, tint: [0x3a2414, 0.55] },
  cow: { file: 'cow', length: 2.3 },
  donkey: { file: 'donkey', length: 1.9 },
  alpaca: { file: 'alpaca', length: 1.6 },
  whiteHorse: { file: 'whitehorse', length: 2.3 },
};

const cache = {};
const base = import.meta.env.BASE_URL || './';
const CHESTNUT_PALETTE = { Main: 0xb86631, Main_Dark: 0x864725, Main_Light: 0xd89356, Hair: 0x62341e, Muzzle: 0xd7a474 };

export async function loadModels() {
  const loader = new GLTFLoader();
  const files = [...new Set(Object.values(GLTF_MAP).map((m) => m.file))];
  await Promise.all(files.map(async (f) => {
    try {
      const g = await loader.loadAsync(`${base}models/${f}.glb`);
      // keep only the clean clip names (drop the "AnimalArmature|..." duplicates)
      const clips = g.animations.filter((a) => !a.name.includes('|'));
      cache[f] = { scene: g.scene, clips: clips.length ? clips : g.animations };
    } catch (e) {
      console.warn('model failed to load, using the built-in shape instead:', f, e);
    }
  }));
}

export const hasGltf = (sp) => !!(GLTF_MAP[sp] && cache[GLTF_MAP[sp].file]);

const findClip = (clips, ...names) => {
  for (const n of names) {
    const c = clips.find((a) => a.name.toLowerCase() === n.toLowerCase());
    if (c) return c;
  }
  for (const n of names) {
    const c = clips.find((a) => a.name.toLowerCase().includes(n.toLowerCase()));
    if (c) return c;
  }
  return null;
};

export function buildGltf(sp) {
  const cfg = GLTF_MAP[sp];
  const src = cache[cfg.file];
  const model = cloneSkinned(src.scene);
  // own materials so hit-flashes and tints only affect this animal
  const tint = cfg.tint ? new THREE.Color(cfg.tint[0]) : null;
  model.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      for (const m of [].concat(o.material)) {
        if (tint && m.color) m.color.lerp(tint, cfg.tint[1]);
        m.roughness = Math.max(m.roughness ?? 0.8, 0.7);
        if (sp === 'horse') {
          const paint = CHESTNUT_PALETTE[m.name];
          if (paint !== undefined) m.color.setHex(paint);
          m.metalness = 0;
          m.roughness = m.name.startsWith('Eye') ? 0.32 : 0.82;
        }
      }
      o.castShadow = true;
      o.frustumCulled = false; // skinned meshes can be culled wrongly while animating
    }
  });
  // scale to the wanted body length and stand the feet on y = 0
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const len = Math.max(size.x, size.z);
  const k = cfg.length / (len || 1);
  model.scale.multiplyScalar(k);
  // the models face +Z already if their length runs along Z; otherwise turn them
  if (size.x > size.z * 1.2) model.rotation.y = -Math.PI / 2;
  model.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(model, true);
  model.position.y -= box2.min.y;
  const root = new THREE.Group();
  root.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clips = src.clips;
  const act = (c, once) => {
    if (!c) return null;
    const a = mixer.clipAction(c);
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    return a;
  };
  const actions = {
    idle: act(findClip(clips, 'Idle')),
    idle2: act(findClip(clips, 'Idle_2', 'Idle_Headlow', 'Idle_2_HeadLow')),
    walk: act(findClip(clips, 'Walk')),
    run: act(findClip(clips, 'Gallop', 'Run')),
    eat: act(findClip(clips, 'Eating', 'Idle_Eating')),
    attack: act(findClip(clips, 'Attack_Headbutt', 'Attack', 'Headbutt', 'Attack_Kick'), true),
    hit: act(findClip(clips, 'Idle_HitReact_Left', 'HitReact'), true),
    death: act(findClip(clips, 'Death'), true),
  };
  const m = { kind: 'gltf', root, model, mixer, actions, current: null, height: box2.max.y - box2.min.y, phase: Math.random() * 10 };
  play(m, 'idle', 0);
  mixer.update(m.phase); // so a herd doesn't move in sync
  return m;
}

function play(m, name, fade = 0.25) {
  const a = m.actions[name] || m.actions.idle;
  if (!a || m.current === a) return a;
  a.reset();
  a.enabled = true;
  a.setEffectiveWeight(1);
  a.play();
  if (m.current) m.current.crossFadeTo(a, fade, false);
  m.current = a;
  return a;
}

// st: { dt, v, eating, lunge, dead, t }
export function animateGltf(m, st) {
  if (st.dead) {
    play(m, 'death', 0.15);
  } else if (st.lunge > 0 && m.actions.attack) {
    if (m.current !== m.actions.attack) play(m, 'attack', 0.1);
  } else if (m.current === m.actions.attack && m.current.isRunning()) {
    // let the attack finish
  } else if (st.eating) {
    play(m, 'eat');
  } else if (st.v > 5.5) {
    const a = play(m, 'run');
    if (a) a.timeScale = Math.min(1.8, st.v / 9);
  } else if (st.v > 0.2) {
    const a = play(m, 'walk');
    if (a) a.timeScale = Math.min(2.2, 0.5 + st.v / 3);
  } else {
    play(m, Math.sin(st.t * 0.15 + m.phase) > 0.75 && m.actions.idle2 ? 'idle2' : 'idle', 0.4);
  }
  m.mixer.update(st.dt);
}
