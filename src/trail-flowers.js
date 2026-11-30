import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const flowerHeight = 0.41;
const ivory = {
  petals: 11, length: 0.126, width: 0.041, lift: 0.026, bowl: 0.018, eye: 0.039,
  root: 0xf1d49a, face: 0xfff8e6, rim: 0xfffff5,
  pollen: [0xbb6b21, 0xf2b644, 0xffdf71],
};
const golden = {
  petals: 5, length: 0.105, width: 0.057, lift: 0.047, bowl: 0.023, eye: 0.033,
  root: 0xd9871f, face: 0xffca48, rim: 0xffe67e,
  pollen: [0xb66e26, 0xefaf39, 0xffd469],
};

function curvedStrip(rows, columns, sample) {
  const positions = [];
  const colors = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const { x, y, z, color } = sample(row / rows, col / columns * 2 - 1);
      positions.push(x, y, z);
      colors.push(color.r, color.g, color.b);
      if (row === rows || col === columns) continue;
      const a = row * (columns + 1) + col;
      const stride = columns + 1;
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

function paint(geometry, sample) {
  geometry.deleteAttribute('uv');
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) sample(position, i).toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function stemGeometry() {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(), new THREE.Vector3(-0.021, 0.21, -0.01), new THREE.Vector3(0, flowerHeight, 0),
  );
  const shadow = new THREE.Color(0x587345);
  const green = new THREE.Color(0x83a459);
  const tint = new THREE.Color();
  const stem = paint(new THREE.TubeGeometry(curve, 5, 0.008, 5, false),
    (p, i) => tint.copy(shadow).lerp(green, THREE.MathUtils.clamp(p.getY(i) / flowerHeight, 0, 1) ** 0.64));
  const leaf = curvedStrip(5, 2, (t, side) => {
    const width = 0.019 * Math.sin(Math.PI * t) ** 0.82;
    const crease = 1 - Math.abs(side);
    return {
      x: width * side,
      y: t * 0.065 + crease * width * 0.38,
      z: t * 0.105,
      color: tint.copy(shadow).lerp(green, 0.42 + 0.49 * crease),
    };
  });
  const second = leaf.clone().scale(0.78, 0.82, 0.79).rotateY(3.8).translate(-0.007, 0.26, 0);
  leaf.rotateY(0.35).translate(-0.011, 0.16, 0);
  const result = mergeGeometries([stem, leaf, second]);
  for (const part of [stem, leaf, second]) part.dispose();
  return result;
}

function flowerGeometry(spec, stem, smallScreen) {
  const root = new THREE.Color(spec.root);
  const face = new THREE.Color(spec.face);
  const rim = new THREE.Color(spec.rim);
  const tint = new THREE.Color();
  const parts = [stem];
  for (let i = 0; i < spec.petals; i++) {
    const swing = Math.sin(i * 6.6);
    const span = spec.length * (1 + swing * 0.09);
    const droop = spec.lift * (1 + Math.cos(i * 4.3) * 0.15);
    const petal = curvedStrip(smallScreen ? 5 : 7, smallScreen ? 2 : 4, (t, side) => {
      const breadth = spec.width * 0.5 * (0.29 * (1 - t) + 0.87 * Math.sin(Math.PI * t) ** 0.64);
      const y = flowerHeight - 0.008 + droop * t * t + spec.bowl * side * side * Math.sin(t * Math.PI)
        + 0.005 * swing * t * side;
      tint.copy(root).lerp(face, THREE.MathUtils.smoothstep(t, 0.02, 0.64));
      tint.lerp(rim, (t ** 2 + side * side * 0.35) * 0.45);
      return { x: breadth * side + span * 0.13 * swing * t * t, y, z: spec.eye * 0.63 + t * span, color: tint };
    });
    petal.rotateY(i * Math.PI * 2 / spec.petals + swing * 0.12);
    parts.push(petal);
  }

  const [ochre, gold, glint] = spec.pollen.map((hex) => new THREE.Color(hex));
  const disk = new THREE.SphereGeometry(1, smallScreen ? 12 : 18, 6)
    .scale(spec.eye, spec.eye * 0.28, spec.eye);
  const positions = disk.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    positions.setY(i, y + (y > 0 ? Math.sin(x * 489 + z * 357) * 0.0014 : 0));
  }
  disk.computeVertexNormals();
  paint(disk, (p, i) => {
    const height = THREE.MathUtils.smoothstep(p.getY(i), -spec.eye * 0.1, spec.eye * 0.29);
    const speckle = 0.5 + 0.5 * Math.sin(p.getX(i) * 667 - p.getZ(i) * 749);
    return tint.copy(ochre).lerp(gold, height).lerp(glint, height * (0.14 + speckle * 0.30));
  });
  parts.push(disk.translate(0, flowerHeight + 0.001, 0));

  const geometry = mergeGeometries(parts);
  for (const part of parts.slice(1)) part.dispose();
  return geometry;
}

export function createTrailFlowers(capacity, smallScreen) {
  const stem = stemGeometry();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.84 });
  const flowers = [ivory, golden].map((spec) =>
    new THREE.InstancedMesh(flowerGeometry(spec, stem, smallScreen), material, capacity));
  stem.dispose();
  return flowers;
}
