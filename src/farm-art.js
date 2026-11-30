import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { paintedClay, paintedPlaster, paintedSail, paintedStraw, paintedTimber } from './farm-materials.js';

const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.84, ...options });
const sunWood = material(0xa66a36);
const darkWood = material(0x68402b);
const ivory = material(0xffe0ad);
const skyGlass = material(0x57859a, { roughness: 0.48, emissive: 0x342114, emissiveIntensity: 0.17 });

function mount(parent, geometry, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function beam(parent, w, h, d, mat, x, y, z) {
  return mount(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}

function batchTrim(root, movable) {
  root.updateWorldMatrix(true, true);
  const local = root.matrixWorld.clone().invert();
  const parts = new Map();
  function collect(node) {
    if (node === movable) return;
    if (node.isMesh && !node.isInstancedMesh && !Array.isArray(node.material)) {
      if (!parts.has(node.material)) parts.set(node.material, []);
      parts.get(node.material).push(node);
    }
    node.children.forEach(collect);
  }
  collect(root);
  for (const [mat, meshes] of parts) {
    if (meshes.length < 2) continue;
    const centered = meshes.map((mesh) =>
      (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone())
        .applyMatrix4(new THREE.Matrix4().multiplyMatrices(local, mesh.matrixWorld)));
    const combined = mergeGeometries(centered);
    centered.forEach((geo) => geo.dispose());
    if (!combined) continue;
    meshes.forEach((mesh) => mesh.removeFromParent());
    mount(root, combined, mat);
  }
}

function sailGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 24);
  const positions = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < positions.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const width = 1.51 + 0.25 * Math.sin(v * Math.PI) - 0.54 * v ** 2;
    const mast = 0.054 + 0.048 * Math.sin(v * Math.PI * 1.25);
    const billow = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
    positions.setXYZ(i,
      mast + u * width,
      1.16 + 4.19 * v + 0.17 * Math.sin(u * Math.PI * 0.8) * (1 - v),
      0.043 + 0.25 * billow + 0.043 * billow * Math.sin(5.5 * u + 8.7 * v));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function curvedTile(length, width) {
  const geometry = new THREE.PlaneGeometry(length, width, 3, 7).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const cross = Math.max(0, Math.cos(Math.PI * z / width));
    positions.setY(i, 0.075 * cross ** 1.5 + 0.065 * (x / length + 0.5) ** 3);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function farmWallMaterial() {
  return material(0xffffff, { map: paintedPlaster(false) });
}

function arches(parent, width, height, depth, frame, fill, x, y, z, rotation = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotation;
  parent.add(group);
  function archedShape(w, h) {
    const shape = new THREE.Shape();
    const r = w / 2;
    shape.moveTo(-r, 0);
    shape.lineTo(r, 0);
    shape.lineTo(r, h - r);
    shape.absarc(0, h - r, r, 0, Math.PI);
    shape.lineTo(-r, 0);
    return shape;
  }
  mount(group, new THREE.ExtrudeGeometry(archedShape(width, height), { depth, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.035, bevelSegments: 2, steps: 1 }), frame);
  mount(group, new THREE.ShapeGeometry(archedShape(width - 0.18, height - 0.15)), fill, 0, 0.06, depth + 0.04);
  return group;
}

export function makeStorybookWindmill(parent) {
  const mill = new THREE.Group();
  mill.position.set(26, 0, 6);
  mill.rotation.y = -0.48;
  parent.add(mill);
  const turn = (rings, mat, segments = 36) =>
    mount(mill, new THREE.LatheGeometry(rings.map(([r, h]) => new THREE.Vector2(r, h)), segments), mat);
  turn([[0, 0], [2.33, 0], [2.52, 0.15], [2.52, 0.47], [2.4, 0.63], [2.32, 1.12],
    [1.97, 5.67], [1.74, 8.48], [1.68, 8.91], [0, 8.91]], material(0xffffff, { map: paintedPlaster(true) }));
  const trim = material(0xcd9a62);
  turn([[2.33, 0.65], [2.47, 0.65], [2.46, 0.78], [2.35, 0.87], [2.29, 0.87]], trim);
  turn([[1.65, 8.62], [1.94, 8.62], [1.98, 8.75], [1.97, 8.94], [1.67, 9.03]], sunWood);
  const paintedRoof = paintedClay();
  paintedRoof.wrapS = paintedRoof.wrapT = THREE.RepeatWrapping;
  paintedRoof.repeat.set(14, 6);
  const roof = material(0xe99467, { map: paintedRoof });
  turn([[1.80, 6.31], [1.95, 6.31], [1.94, 6.44], [1.80, 6.44]], sunWood);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + 0.21;
    const trim = beam(mill, 0.15, 2.13, 0.14, sunWood, 1.81 * Math.sin(a), 7.49, 1.81 * Math.cos(a));
    trim.rotation.set(-0.084, a, 0, 'YXZ');
  }
  const roofLip = material(0xc87552);
  turn([[0, 8.96], [2.04, 8.96], [2.16, 9.08], [2.02, 9.26], [1.57, 9.83], [0.9, 10.73],
    [0.45, 11.31], [0.21, 11.46], [0.11, 11.56], [0, 11.59]], roof);
  for (const [radius, y] of [[1.98, 9.28], [1.73, 9.62], [1.47, 9.98], [1.21, 10.35], [0.93, 10.72], [0.65, 11.08]]) {
    turn([[radius - 0.07, y - 0.05], [radius + 0.055, y - 0.03], [radius + 0.04, y + 0.03], [radius - 0.05, y + 0.08]], roofLip);
  }
  mount(mill, new THREE.SphereGeometry(0.16, 12, 8), material(0xe5a64a), 0, 11.64, 0);

  const door = arches(mill, 1.28, 2.42, 0.16, ivory, darkWood, 0, 0.08, 2.24);
  for (const x of [-0.32, -0.11, 0.11, 0.32]) beam(door, 0.025, 1.62, 0.016, sunWood, x, 0.87, 0.205);
  mount(door, new THREE.SphereGeometry(0.068, 9, 7), trim, 0.31, 0.91, 0.285);
  for (const angle of [-1.05, 0.85, 2.2, -2.5]) {
    const side = arches(mill, 0.7, 1.13, 0.12, ivory, skyGlass, Math.sin(angle) * 2.02, 4.12, Math.cos(angle) * 2.02, angle);
    beam(side, 0.043, 0.75, 0.05, ivory, 0, 0.47, 0.18);
    beam(side, 0.46, 0.046, 0.05, ivory, 0, 0.39, 0.18);
    beam(side, 0.9, 0.13, 0.35, sunWood, 0, -0.05, 0.13);
  }

  const rotor = new THREE.Group();
  rotor.position.set(0, 8.23, 2.11);
  mill.add(rotor);
  const axle = mount(mill, new THREE.CylinderGeometry(0.27, 0.31, 0.9, 16), darkWood, 0, 8.23, 1.94);
  axle.rotation.x = Math.PI / 2;
  mount(rotor, new THREE.SphereGeometry(0.43, 16, 10), sunWood, 0, 0, 0.18).scale.z = 0.55;
  mount(rotor, new THREE.SphereGeometry(0.16, 12, 8), trim, 0, 0, 0.39);
  const canvas = sailGeometry();
  const linen = material(0xffffff, { map: paintedSail(), side: THREE.DoubleSide, roughness: 0.92 });
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = i * Math.PI / 2;
    rotor.add(arm);
    beam(arm, 0.19, 5.7, 0.16, sunWood, 0, 2.76, 0.062);
    mount(arm, canvas, linen);
    for (const [y, width] of [[1.32, 1.52], [2.25, 1.61], [3.26, 1.50], [4.24, 1.27], [5.19, 0.99]]) {
      beam(arm, width, 0.065, 0.098, sunWood, width / 2, y, -0.018);
    }
  }
  batchTrim(mill, rotor);
  batchTrim(rotor);
  return rotor;
}

export function finishFarmhouse(parent, width, depth, height) {
  const terracotta = [0xbd573b, 0xdc8050, 0xc76b48, 0xe29463, 0xc35f40].map((hex) => new THREE.Color(hex));
  const half = width / 2 + 0.4;
  const angle = Math.atan(2.6 / half);
  const spacing = (depth + 0.72) / 15;
  const roofTile = curvedTile(Math.hypot(half, 2.6) / 9 * 1.24, spacing * 1.08);
  const tiles = new THREE.InstancedMesh(roofTile,
    material(0xffffff, { map: paintedClay(), side: THREE.DoubleSide }), 2 * 9 * 15);
  const pose = new THREE.Object3D();
  const rnd = mulberry32(97355);
  let count = 0;
  for (const side of [-1, 1]) {
    for (let course = 0; course < 9; course++) {
      const x = (course + 0.5) * half / 9;
      for (let j = 0; j < 15; j++) {
        const z = (j - 7) * spacing + (course % 2 ? 0.12 : -0.07);
        pose.position.set(side * x, height + (1 - x / half) * 2.6 + 0.095, z);
        pose.rotation.set(0, side < 0 ? Math.PI : 0, -angle * side, 'ZYX');
        pose.updateMatrix();
        tiles.setMatrixAt(count, pose.matrix);
        tiles.setColorAt(count++, terracotta[Math.floor(rnd() * terracotta.length)]);
      }
    }
  }
  tiles.castShadow = tiles.receiveShadow = true;
  parent.add(tiles);
  const ridge = mount(parent, new THREE.CylinderGeometry(0.16, 0.16, depth + 0.86, 10), material(0xbd694b), 0, height + 2.73, 0);
  ridge.rotation.x = Math.PI / 2;
  const face = depth / 2;
  for (const side of [-1, 1]) {
    const edge = beam(parent, Math.hypot(half, 2.6) + 0.13, 0.18, 0.24, sunWood,
      side * half * 0.5, height + 1.30, face + 0.41);
    edge.rotation.z = -side * angle;
  }
  const chimney = material(0xb27b62, { map: paintedPlaster(true) });
  beam(parent, 0.69, 1.96, 0.68, chimney, 2.20, height + 1.57, -1.50);
  beam(parent, 0.83, 0.14, 0.82, darkWood, 2.20, height + 2.48, -1.50);
  beam(parent, 0.72, 0.18, 0.71, chimney, 2.20, height + 2.60, -1.50);
  const shutter = material(0x64847c);
  const windowFlowers = [material(0xea8e90), material(0xf8cd55)];
  arches(parent, 1.38, 2.35, 0.06, ivory, darkWood, 0, 0.03, face + 0.08);
  for (const x of [-2.6, 2.6]) {
    const frame = arches(parent, 1.38, 1.32, 0.08, ivory, skyGlass, x, 1.39, face + 0.09);
    beam(frame, 0.052, 0.98, 0.055, ivory, 0, 0.54, 0.15);
    beam(frame, 1.12, 0.052, 0.055, ivory, 0, 0.48, 0.15);
    for (const side of [-1, 1]) beam(parent, 0.35, 0.95, 0.09, shutter, x + side * 0.89, 1.98, face + 0.13);
    beam(parent, 1.40, 0.24, 0.44, sunWood, x, 1.31, face + 0.19);
    for (let i = 0; i < 5; i++) {
      mount(parent, new THREE.SphereGeometry(0.12, 8, 6), windowFlowers[i % 2], x + (i - 2) * 0.23, 1.52 + (i % 2) * 0.12, face + 0.26);
    }
  }
  batchTrim(parent);
}

export function createCoursePennants() {
  const root = new THREE.Group();
  const pole = new THREE.CylinderGeometry(0.065, 0.095, 2.85, 10);
  const knob = new THREE.SphereGeometry(0.10, 9, 7);
  const cloth = new THREE.PlaneGeometry(1.08, 0.72, 9, 4).translate(0.54, 0, 0);
  const poses = cloth.attributes.position;
  const base = Float32Array.from(poses.array);
  const colors = [0xe95442, 0xefb63a, 0x46a3ca];
  const silk = material(colors[0], { side: THREE.DoubleSide, roughness: 0.92 });
  for (const side of [-1, 1]) {
    const post = new THREE.Group();
    post.position.x = side * 2.4;
    root.add(post);
    mount(post, pole, darkWood, 0, 1.0, 0);
    mount(post, knob, ivory, 0, 2.47, 0);
    const flag = mount(post, cloth, silk, 0, 1.94, 0);
    flag.scale.x = -side;
    flag.castShadow = false;
  }
  return {
    root,
    update(time, gate, heightAt) {
      silk.color.setHex(colors[gate % colors.length]);
      for (let i = 0; i < poses.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        poses.setY(i, y * (1 - x * 0.42) - x * 0.15);
        poses.setZ(i, Math.sin(x * 5.4 - time * 5.0) * x * 0.17);
      }
      poses.needsUpdate = true;
      cloth.computeVertexNormals();
      const yaw = root.parent.rotation.y;
      for (const post of root.children) {
        const x = root.parent.position.x + Math.cos(yaw) * post.position.x;
        const z = root.parent.position.z - Math.sin(yaw) * post.position.x;
        post.position.y = heightAt(x, z) - root.parent.position.y;
      }
    },
  };
}

export function makeFarmTimber() {
  return material(0xffffff, { map: paintedTimber(), roughness: 0.93 });
}

export function finishStable(parent, width, depth, height, timber) {
  const doorPaint = material(0x637b69);
  const hinges = material(0x57463b, { roughness: 0.65 });
  const brass = material(0xd3a668, { roughness: 0.63 });
  const lampGlass = material(0xffd88b, { emissive: 0xe9a840, emissiveIntensity: 0.36 });
  const front = depth / 2 + 0.09;
  const bay = width / 6;

  // The middle bays remain open, framed by the outer half doors.
  for (const i of [-2.5, -1.5, 1.5, 2.5]) {
    const x = i * bay;
    const panel = bay - 0.40;
    beam(parent, panel, 0.71, 0.083, doorPaint, x, 0.76, front);
    beam(parent, panel + 0.08, 0.13, 0.12, timber, x, 1.10, front + 0.025);
    beam(parent, panel + 0.08, 0.11, 0.12, timber, x, 0.43, front + 0.025);
    const diagonal = beam(parent, panel - 0.12, 0.092, 0.10, timber, x, 0.75, front + 0.072);
    diagonal.rotation.z = i < 0 ? 0.28 : -0.28;
    for (const side of [-1, 1]) {
      beam(parent, 0.10, 0.73, 0.106, timber, x + side * panel / 2, 0.76, front + 0.032);
    }
    beam(parent, 0.29, 0.061, 0.12, hinges, x + Math.sign(i) * panel * 0.34, 0.98, front + 0.089);
  }

  for (const i of [-2, 2]) {
    const x = i * bay;
    beam(parent, 0.09, 0.10, 0.36, hinges, x, 2.98, front + 0.14);
    beam(parent, 0.23, 0.30, 0.20, lampGlass, x, 2.67, front + 0.30);
    mount(parent, new THREE.ConeGeometry(0.23, 0.20, 4), hinges, x, 2.91, front + 0.30).rotation.y = Math.PI / 4;
    beam(parent, 0.28, 0.055, 0.25, hinges, x, 2.49, front + 0.30);
    for (const side of [-1, 1]) {
      beam(parent, 0.024, 0.31, 0.033, brass, x + side * 0.092, 2.67, front + 0.40);
    }
  }

  const plaque = mount(parent, new RoundedBoxGeometry(1.05, 0.75, 0.13, 2, 0.07), timber, 0, height + 0.12, front + 0.14);
  const shoe = mount(parent, new THREE.TorusGeometry(0.225, 0.036, 8, 28, Math.PI * 1.53), brass, 0, -0.026, 0.079);
  shoe.rotation.z = 2.31;
  plaque.add(shoe);
  batchTrim(parent);
}

export function finishPaddockFence(parent, posts, spans, timber) {
  const rnd = mulberry32(28419);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const rails = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 0.141, 0.105, 2, 0.027), timber, spans.length * 2);
  let i = 0;
  for (const [x1, z1, x2, z2] of spans) {
    const yaw = -Math.atan2(z2 - z1, x2 - x1);
    const length = Math.hypot(x2 - x1, z2 - z1);
    for (const y of [0.55, 1.05]) {
      pose.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      pose.rotation.set(0, yaw, (rnd() - 0.5) * 0.016);
      pose.scale.set(length, 0.89 + rnd() * 0.17, 1);
      pose.updateMatrix();
      rails.setMatrixAt(i, pose.matrix);
      rails.setColorAt(i++, color.setScalar(0.74 + rnd() * 0.24));
    }
  }

  const postGrain = timber.map.clone();
  postGrain.center.set(0.5, 0.5);
  postGrain.rotation = Math.PI / 2;
  const upright = timber.clone();
  upright.map = postGrain;
  const postsMesh = new THREE.InstancedMesh(new RoundedBoxGeometry(0.255, 1.47, 0.255, 2, 0.047), upright, posts.length);
  const pegCount = posts.reduce((count, post) => count + post.faces.length * 2, 0);
  const pegs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.026), darkWood, pegCount);
  let nail = 0;
  posts.forEach(({ x, z, gate, faces }, index) => {
    const height = gate ? 1.19 : 0.97 + rnd() * 0.06;
    pose.position.set(x, 0.73 * height, z);
    pose.rotation.set(0, (rnd() - 0.5) * 0.11, 0);
    pose.scale.set(gate ? 1.16 : 1, height, gate ? 1.16 : 1);
    pose.updateMatrix();
    postsMesh.setMatrixAt(index, pose.matrix);
    postsMesh.setColorAt(index, color.setScalar(0.76 + rnd() * 0.24));
    for (const [dx, dz] of faces) {
      const offset = gate ? 0.148 : 0.129;
      for (const y of [0.55, 1.05]) {
        pose.position.set(x + dx * offset, y, z + dz * offset);
        pose.rotation.set(0, Math.atan2(dx, dz), 0);
        pose.scale.set(1, 1, 0.6);
        pose.updateMatrix();
        pegs.setMatrixAt(nail++, pose.matrix);
      }
    }
  });
  pegs.count = nail;
  for (const mesh of [rails, postsMesh]) {
    mesh.castShadow = mesh.receiveShadow = true;
  }
  parent.add(rails, postsMesh, pegs);
}

export function placeHayBales(parent, bales) {
  const rolled = new THREE.CylinderGeometry(1, 1, 1, 30, 7);
  const position = rolled.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const a = Math.atan2(z, x);
    const warp = (1 - 0.082 * Math.abs(2 * y) ** 5) * (1 + 0.022 * Math.sin(a * 11 + y * 3) + 0.013 * Math.cos(a * 19));
    position.setXYZ(i, x * warp, y, z * warp);
  }
  rolled.computeVertexNormals();
  const barrel = material(0xffffff, { map: paintedStraw(false), roughness: 0.98 });
  const end = material(0xffffff, { map: paintedStraw(true), roughness: 0.98 });
  const hay = new THREE.InstancedMesh(rolled, [barrel, end, end], bales.length);
  const loops = new THREE.InstancedMesh(new THREE.TorusGeometry(0.998, 0.023, 6, 32), material(0xaa783e), 2 * bales.length);
  const pose = new THREE.Object3D();
  const twine = new THREE.Matrix4();
  const twist = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const color = new THREE.Color();
  const rnd = mulberry32(57623);

  bales.forEach(({ x, z, radius, width, yaw = 0 }, index) => {
    pose.position.set(x, radius * 0.97, z);
    pose.rotation.set(0, yaw, Math.PI / 2, 'YXZ');
    pose.scale.set(radius, width, radius);
    pose.updateMatrix();
    hay.setMatrixAt(index, pose.matrix);
    hay.setColorAt(index, color.setScalar(0.90 + rnd() * 0.13));
    for (const side of [-1, 1]) {
      twine.makeTranslation(0, side * 0.26, 0).multiply(twist).premultiply(pose.matrix);
      loops.setMatrixAt(index * 2 + Number(side > 0), twine);
    }
  });
  hay.castShadow = hay.receiveShadow = true;
  loops.receiveShadow = true;
  parent.add(hay, loops);
}
