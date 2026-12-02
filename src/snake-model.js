import * as THREE from 'three';

const LENGTH = 3.45;
const SEGMENTS = 42;
const SIDES = 14;
const SIDE_COUNT = SIDES + 1;
const sphere = new THREE.SphereGeometry(1, 28, 18);
const belly = new THREE.Color(0xf2d585);
const green = new THREE.Color(0x499573);
const band = new THREE.Color(0x275f55);
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const radial = Array.from({ length: SIDE_COUNT }, (_, side) => {
  const angle = side * 2 * Math.PI / SIDES;
  return { across: Math.sin(angle), up: Math.cos(angle) };
});
const smile = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
  new THREE.Vector3(-0.22, -0.045, 0.26),
  new THREE.Vector3(-0.13, -0.086, 0.38),
  new THREE.Vector3(0, -0.092, 0.436),
  new THREE.Vector3(0.13, -0.086, 0.38),
  new THREE.Vector3(0.22, -0.045, 0.26),
]), 20, 0.010, 6);

const rings = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
  const t = i / SEGMENTS;
  const neck = smooth(t, 0, 0.25);
  const radius = (0.20 + neck * 0.08) * (1 - smooth(t, 0.40, 1)) ** 0.72;
  const y = radius * 0.82 + 0.045 + 0.39 * (1 - neck);
  return { t, radius, y };
});

function bodyGeometry() {
  const geometry = new THREE.BufferGeometry();
  const count = rings.length * SIDE_COUNT;
  for (const name of ['position', 'normal']) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  }
  const indices = [];
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (const [i, { t }] of rings.entries()) {
    for (const [j, { up }] of radial.entries()) {
      const a = i * SIDE_COUNT + j;
      const stripe = smooth(Math.cos(t * 2 * Math.PI * 8 + up * 1.5), 0.24, 0.77) * smooth(up, -0.3, 0.85);
      color.copy(green).lerp(band, stripe * 0.87).lerp(belly, 1 - smooth(up, -0.75, -0.2));
      color.toArray(colors, a * 3);
      if (i < SEGMENTS && j < SIDES) {
        const next = a + SIDE_COUNT;
        indices.push(a, a + 1, next, a + 1, next + 1, next);
      }
    }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, -0.57), 2.1);
  return geometry;
}

export function buildStorybookSnake() {
  const root = new THREE.Group();
  const head = new THREE.Group();
  const body = bodyGeometry();
  const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.58 });
  const mint = paint(0x58a783);
  const cream = paint(0xf2d585);
  const white = paint(0xfff2d1);
  const iris = paint(0x936327);
  const dark = paint(0x292e29);
  root.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 })), head);

  function oval(parent, material, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
  }

  oval(head, cream, 0, -0.075, 0.096, 0.322, 0.155, 0.35);
  oval(head, mint, 0, 0.012, 0.052, 0.36, 0.223, 0.43);
  head.add(new THREE.Mesh(smile, dark));
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.259, 0.131, 0.174);
    eye.rotation.y = side * 0.83;
    head.add(eye);
    oval(eye, mint, 0, 0, 0, 0.155, 0.151, 0.096);
    oval(eye, white, 0, 0.006, 0.061, 0.111, 0.118, 0.051);
    oval(eye, iris, -side * 0.017, 0.004, 0.099, 0.063, 0.08, 0.021);
    oval(eye, dark, -side * 0.02, 0.006, 0.115, 0.035, 0.061, 0.013);
    oval(eye, white, -0.026, 0.034, 0.126, 0.014, 0.017, 0.006);
    oval(head, dark, side * 0.103, 0.065, 0.448, 0.021, 0.014, 0.010);
  }

  const model = { kind: 'snake', root, head, body, phase: 0, motion: 0 };
  animateStorybookSnake(model, { dt: 0, v: 0, t: 0 });
  return model;
}

export function animateStorybookSnake(model, { dt, v, t, eating, lunge = 0 }) {
  model.phase = (model.phase + v * dt * 3.8) % (2 * Math.PI);
  model.motion += (clamp(v / 2.2, 0, 1) - model.motion) * (1 - Math.exp(-9 * dt));
  const phase = model.phase + 0.44 * Math.sin(t * 0.7) * (1 - model.motion);
  const amplitude = 0.72 + model.motion * 0.28;
  const reach = lunge * 0.22;
  const positions = model.body.attributes.position;
  const normals = model.body.attributes.normal;

  for (const [i, ring] of rings.entries()) {
    const u = ring.t;
    const angle = phase - 2 * Math.PI * 1.35 * u;
    const width = (0.09 + 0.45 * u) * amplitude;
    const x = Math.sin(angle) * width;
    const y = ring.y;
    const z = 1.12 - LENGTH * u + reach * (1 - u) ** 3;
    const dx = Math.sin(angle) * 0.45 * amplitude - Math.cos(angle) * width * 2 * Math.PI * 1.35;
    const dz = LENGTH + 3 * reach * (1 - u) ** 2;
    const tangentLength = Math.hypot(dx, dz);
    const sideX = dz / tangentLength;
    const sideZ = dx / tangentLength;
    for (const [j, { across, up }] of radial.entries()) {
      const index = i * SIDE_COUNT + j;
      positions.setXYZ(index, x + across * sideX * ring.radius, y + up * ring.radius * 0.82, z + across * sideZ * ring.radius);
      normals.setXYZ(index, across * sideX, up, across * sideZ);
    }
    if (i === 0) {
      model.head.position.set(x, y, z);
      model.head.rotation.set(eating ? 0.18 + Math.sin(t * 9) * 0.045 : -0.06 * lunge, Math.atan2(-dx, dz), 0);
    }
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
}
