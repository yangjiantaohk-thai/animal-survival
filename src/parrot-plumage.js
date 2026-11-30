import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

let sharedPlumage;

// Work in the right wing's local coordinates. The left wing mirrors the same mesh.
function feather(start, end, width, rootColor, tipColor, arch = 0.018) {
  const [x0, y0, z0] = start;
  const [x1, y1, z1] = end;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const length = Math.hypot(dx, dz);
  const acrossX = -dz / length;
  const acrossZ = dx / length;
  const from = new THREE.Color(rootColor);
  const to = new THREE.Color(tipColor);
  const shade = new THREE.Color();
  const positions = [], colors = [], indices = [];
  const rows = 12, columns = 4;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const outline = (0.05 + 0.95 * Math.sin(Math.PI * t) ** 0.54) * (0.73 + t * 0.27);
    for (let j = 0; j <= columns; j++) {
      const v = j / columns * 2 - 1;
      const offset = (v * outline + 0.22 * t * (1 - t)) * width;
      const fold = (1 - v * v) * outline;
      positions.push(
        x0 + dx * t + acrossX * offset,
        y0 + (y1 - y0) * t + arch * (Math.sin(Math.PI * t) + 0.62 * fold),
        z0 + dz * t + acrossZ * offset,
      );
      shade.copy(from).lerp(to, Math.pow(t, 0.73)).multiplyScalar(0.82 + 0.16 * fold + (j === 2 ? 0.09 : 0));
      colors.push(shade.r, shade.g, shade.b);
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j;
        indices.push(a, a + columns + 1, a + 1, a + 1, a + columns + 1, a + columns + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function batch(geometries) {
  const result = mergeGeometries(geometries);
  geometries.forEach((geo) => geo.dispose());
  return result;
}

function plumageGeometry() {
  if (sharedPlumage) return sharedPlumage;
  const secondaries = [];
  const primaries = [];
  for (let i = 0; i < 8; i++) {
    const x = 0.025 + i * 0.062;
    secondaries.push(feather([x, -0.024, 0.08], [x + 0.11, -0.045, -0.30 - i * 0.017],
      0.064, 0xe96832, i % 2 ? 0xffcb49 : 0xffdf68));
    secondaries.push(feather([x, 0.031, 0.095], [x + 0.086, 0.018, -0.20 - i * 0.006],
      0.060, 0xde2b26, i % 2 ? 0xef5834 : 0xf6753a));
    primaries.push(feather([0.015 + i * 0.024, 0, 0.07 - i * 0.014],
      [0.62 - i * 0.059, -0.055 - i * 0.004, -0.13 - i * 0.055],
      0.061, i % 2 ? 0x08758e : 0x1163a0, i < 3 ? 0x52d5bd : 0x2998bd, 0.028));
  }
  for (let i = 0; i < 5; i++) {
    const x = i * 0.059;
    primaries.push(feather([x, 0.026, 0.076], [x + 0.18, 0.011, -0.168 - i * 0.025],
      0.058, 0x165789, i % 2 ? 0x38c3af : 0x54c8ca, 0.016));
  }
  sharedPlumage = {
    inner: batch(secondaries),
    outer: batch(primaries),
    tailCenter: feather([0, 0, 0], [0, -0.036, -1.18], 0.077, 0xa93438, 0xe9603c, 0.027),
    tailEdge: feather([0, 0, 0], [0, -0.050, -0.85], 0.065, 0x205781, 0x4fcabd, 0.024),
  };
  return sharedPlumage;
}

export function createParrotPlumage() {
  const geometry = plumageGeometry();
  // Geometry is shared; each bird can keep its own dye and hit-flash colors.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, side: THREE.DoubleSide });
  const part = (shape, scale, side = 1) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.scale.set(side * scale, scale, scale);
    return mesh;
  };
  return {
    inner: (side, scale) => part(geometry.inner, scale, side),
    outer: (side, scale) => part(geometry.outer, scale, side),
    tail: (index, scale) => part(Math.abs(index) <= 1 ? geometry.tailCenter : geometry.tailEdge, scale),
  };
}
