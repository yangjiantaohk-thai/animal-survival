import * as THREE from 'three';

const sphere = new THREE.SphereGeometry(1, 32, 22);
const shellSize = new THREE.Vector3(0.49, 0.73, 0.72);

function tube(points, radius, segments = 20) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 8);
}

// The raised ribbon follows the shell's curved surface on both sides.
const spirals = [-1, 1].map((side) => {
  const points = Array.from({ length: 69 }, (_, i) => {
    const progress = i / 68;
    const angle = (progress * 2.05 + 0.16) * Math.PI * 2;
    const r = 0.08 + progress * 0.86;
    return new THREE.Vector3(
      side * shellSize.x * Math.sqrt(1 - r * r),
      shellSize.y * r * Math.cos(angle),
      side * shellSize.z * r * Math.sin(angle),
    );
  });
  return tube(points, 0.037, 80);
});
const stalkShape = tube([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0.18, 0.075),
  new THREE.Vector3(0, 0.39, 0.135),
], 0.045);
const smileShape = tube([
  new THREE.Vector3(-0.105, 0.015, 0.272),
  new THREE.Vector3(0, -0.041, 0.291),
  new THREE.Vector3(0.105, 0.015, 0.272),
], 0.013);

export function buildStorybookSnail() {
  const root = new THREE.Group();
  const shell = new THREE.Group();
  const head = new THREE.Group();
  shell.position.set(0, 0.95, -0.25);
  head.position.set(0, 0.47, 0.59);
  root.add(shell, head);

  const paint = (color, roughness = 0.68) => new THREE.MeshStandardMaterial({ color, roughness });
  const green = paint(0x82a54d);
  const lime = paint(0xb5ca69);
  const amber = paint(0xbf6938, 0.47);
  const gold = paint(0xf5bd69, 0.52);
  const cream = paint(0xfff1cc);
  const ink = paint(0x342727, 0.4);

  function oval(parent, material, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }

  const foot = oval(root, green, 0, 0.15, 0.03, 0.39, 0.15, 1.04);
  oval(root, lime, 0, 0.25, 0.09, 0.34, 0.18, 0.88);
  oval(shell, amber, 0, 0, 0, shellSize.x, shellSize.y, shellSize.z);
  for (const spiral of spirals) shell.add(new THREE.Mesh(spiral, gold));
  oval(head, lime, 0, 0, 0, 0.32, 0.32, 0.29);
  head.add(new THREE.Mesh(smileShape, ink));

  const stalks = [-1, 1].map((side) => {
    const stalk = new THREE.Group();
    stalk.position.set(side * 0.16, 0.19, 0.055);
    head.add(stalk);
    stalk.add(new THREE.Mesh(stalkShape, green));
    oval(stalk, lime, 0, 0.39, 0.135, 0.155, 0.163, 0.138);
    oval(stalk, cream, 0, 0.405, 0.224, 0.116, 0.123, 0.073);
    oval(stalk, ink, 0, 0.406, 0.284, 0.067, 0.077, 0.025);
    oval(stalk, cream, -0.024, 0.436, 0.305, 0.022, 0.022, 0.008);
    return stalk;
  });

  const model = { kind: 'snail', root, foot, shell, head, stalks, phase: 0 };
  animateStorybookSnail(model, { dt: 0, v: 0, t: 0 });
  return model;
}

export function animateStorybookSnail(model, { dt, v, t, eating, lunge = 0 }) {
  const effort = Math.min(v / 2.5, 1);
  model.phase += dt * v * 2.8;
  const glide = Math.sin(model.phase) * effort;
  model.foot.scale.z = 1.04 + glide * 0.087;
  model.shell.rotation.x = glide * 0.07;
  model.shell.rotation.z = Math.sin(model.phase * 0.5) * effort * 0.045;
  model.head.position.z = 0.59 + glide * 0.07 + lunge * 0.11;
  model.head.rotation.x = eating ? 0.58 + Math.sin(t * 11) * 0.10 : glide * 0.075;
  model.stalks.forEach((stalk, i) => {
    stalk.rotation.z = (i === 0 ? 1 : -1) * 0.24 + Math.sin(t * 2.1 + i) * 0.07;
  });
}
