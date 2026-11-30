import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAKE_PEARLS, TREASURE_BEACON } from './fish-treasure.js';
import { mulberry32 } from './noise.js';
import { reflectLakeLight } from './underwater-light.js';

const pearlRoute = [TREASURE_BEACON, ...LAKE_PEARLS];

function distanceToSwimRoute(x, z) {
  let nearest = Infinity;
  for (let i = 1; i < pearlRoute.length; i++) {
    const from = pearlRoute[i - 1], to = pearlRoute[i];
    const dx = to.x - from.x, dz = to.z - from.z;
    const f = THREE.MathUtils.clamp(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - from.x - dx * f, z - from.z - dz * f));
  }
  return nearest;
}

function shoreAt(angle, lake, heightAt) {
  const ux = Math.cos(angle), uz = Math.sin(angle);
  let lower = lake.r * 0.40, upper = lake.r * 1.09;
  for (let i = 0; i < 11; i++) {
    const r = (lower + upper) * 0.5;
    if (heightAt(lake.x + r * ux, lake.z + r * uz) < 0) lower = r;
    else upper = r;
  }
  const r = (lower + upper) * 0.5;
  return { x: lake.x + r * ux, z: lake.z + r * uz, ux, uz };
}

function stoneShape() {
  const source = new THREE.IcosahedronGeometry(1, 2);
  source.deleteAttribute('normal');
  source.deleteAttribute('uv');
  const geometry = mergeVertices(source);
  source.dispose();
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const base = new THREE.Color(0x718d84), top = new THREE.Color(0xe6d6a6);
  const tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const surface = Math.sin(x * 9 + z * 5) * Math.cos(y * 8 - z * 4);
    const contour = 1 + surface * 0.10;
    p.setXYZ(i, x * contour + y * 0.16, y * contour, z * contour);
    tint.copy(base).lerp(top, THREE.MathUtils.clamp(0.46 + y * 0.46 + surface * 0.21, 0, 1));
    const seam = 0.91 + 0.09 * Math.sin(y * 18 + x * 4);
    tint.multiplyScalar(seam).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function plantStones(root, points, rnd, clock) {
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  const palette = [0xa9b7a8, 0xbcc9b4, 0xabbdb8, 0xbeb9ae, 0xd0c8ba];
  const material = new THREE.MeshStandardMaterial({ roughness: 0.91, vertexColors: true });
  reflectLakeLight(material, clock);
  const rocks = new THREE.InstancedMesh(stoneShape(), material, points.length);
  points.forEach(({ x, y, z, size }, i) => {
    pose.position.set(x, y + size * 0.10, z);
    pose.rotation.set((rnd() - 0.5) * 0.25, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.27);
    pose.scale.set(size, size * (0.35 + rnd() * 0.46), size * (0.62 + rnd() * 0.43));
    pose.updateMatrix();
    rocks.setMatrixAt(i, pose.matrix);
    rocks.setColorAt(i, tint.setHex(palette[i % palette.length]));
  });
  rocks.receiveShadow = true;
  root.add(rocks);
}

function plantReeds(root, points, rnd, clock) {
  const blade = new THREE.PlaneGeometry(0.11, 1, 2, 7).translate(0, 0.5, 0);
  const positions = blade.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i);
    positions.setXYZ(i, x * Math.sin(Math.PI * (0.22 + 0.78 * y)) + y * y * 0.27, y, Math.abs(x) * y * -0.7);
  }
  blade.computeVertexNormals();
  const leaves = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide });
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.reedTime = clock;
    shader.vertexShader = `uniform float reedTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 reedOrigin = instanceMatrix[3].xyz;
      transformed.x += sin(reedTime * 1.9 + dot(reedOrigin.xz, vec2(0.34, 0.58))) * position.y * position.y * 0.072;
    `);
  };
  const reeds = new THREE.InstancedMesh(blade, leaves, points.length * 4);
  const heads = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.048, 0.20, 3, 7),
    new THREE.MeshStandardMaterial({ color: 0x87623e, roughness: 0.94 }), points.length);
  // A thin stem holds the seed head above the blades.
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.018, 1, 5).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0x737d42 }), points.length);
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  points.forEach(({ x, y, z, size }, index) => {
    pose.position.set(x, y, z);
    pose.rotation.set(0, 0, 0);
    pose.scale.set(1, size * 1.30, 1);
    pose.updateMatrix();
    stems.setMatrixAt(index, pose.matrix);
    pose.position.y = y + size * 1.32;
    pose.scale.setScalar(size);
    pose.updateMatrix();
    heads.setMatrixAt(index, pose.matrix);
    for (let i = 0; i < 4; i++) {
      pose.position.set(x + (rnd() - 0.5) * 0.19, y, z + (rnd() - 0.5) * 0.19);
      pose.rotation.set(0, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.28);
      pose.scale.set(0.8 + rnd() * 0.30, size * (0.59 + rnd() * 0.47), 1);
      pose.updateMatrix();
      reeds.setMatrixAt(index * 4 + i, pose.matrix);
      reeds.setColorAt(index * 4 + i, tint.setHSL(0.19 + rnd() * 0.13, 0.47, 0.27 + rnd() * 0.12));
    }
  });
  reeds.receiveShadow = true;
  root.add(reeds, stems, heads);
}

function plantWaterLilies(root, points, rnd) {
  const leaf = new THREE.CircleGeometry(1, 17, 0.19, Math.PI * 2 - 0.40).rotateX(-Math.PI / 2);
  const p = leaf.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const green = new THREE.Color(0x709c4d);
  const rib = new THREE.Color(0xc8d47b);
  const tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const rim = Math.hypot(x, z);
    p.setXYZ(i, x * (1 + 0.04 * Math.cos(a * 6)), rim * rim * (0.035 + 0.032 * Math.sin(a * 4)), z * 0.89);
    tint.copy(green).lerp(rib, 0.26 + Math.sin(a * 5) * 0.20).toArray(colors, i * 3);
  }
  leaf.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  leaf.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(leaf,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65 }), points.length);
  const pose = new THREE.Object3D();
  points.forEach(({ x, z, size }, index) => {
    pose.position.set(x, 0.079, z);
    pose.rotation.set(0, rnd() * Math.PI * 2, 0);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    mesh.setMatrixAt(index, pose.matrix);
    mesh.setColorAt(index, tint.setScalar(0.78 + rnd() * 0.22));
  });
  mesh.receiveShadow = true;
  root.add(mesh);
}

export function detailBlueMirrorLake(root, heightAt, lake, clock, smallScreen) {
  const rnd = mulberry32(81623);
  const stones = [], reeds = [], pads = [];
  const banks = smallScreen ? 24 : 36;
  for (let i = 0; i < banks; i++) {
    const angle = (i + rnd() * 0.49) / banks * Math.PI * 2;
    const shore = shoreAt(angle, lake, heightAt);
    const { x, z, ux, uz } = shore;
    for (let j = 0; j < 4; j++) {
      const offset = (rnd() - 0.5) * 3.1;
      const out = (rnd() - 0.34) * 2.6;
      const px = x - uz * offset + ux * out, pz = z + ux * offset + uz * out;
      const y = heightAt(px, pz);
      if (y > -0.8 && y < 0.95) stones.push({ x: px, y, z: pz, size: 0.18 + rnd() ** 2 * 0.57 });
      if (i % 3 !== 1 && y > -0.28 && y < 0.64) reeds.push({ x: px, y, z: pz, size: 0.57 + rnd() * 0.45 });
    }
    if (i % 3 === 0) {
      for (let j = 0; j < 4; j++) {
        const along = (rnd() - 0.5) * 3.0;
        const inset = 1.5 + rnd() * 2.7;
        const px = x - ux * inset - uz * along, pz = z - uz * inset + ux * along;
        const bed = heightAt(px, pz);
        if (bed < -0.20 && bed > -3.4) pads.push({ x: px, z: pz, size: 0.25 + rnd() * 0.30 });
      }
    }
  }

  for (const point of pearlRoute) {
    for (let i = 0; i < (smallScreen ? 9 : 15); i++) {
      const a = rnd() * Math.PI * 2, r = 2.45 + rnd() * 3.0;
      const x = point.x + Math.cos(a) * r, z = point.z + Math.sin(a) * r;
      const y = heightAt(x, z);
      if (y > -1.45 || distanceToSwimRoute(x, z) < 2.3) continue;
      stones.push({ x, y, z, size: 0.27 + rnd() ** 1.45 * 0.81 });
    }
  }

  plantStones(root, stones, rnd, clock);
  plantReeds(root, reeds, rnd, clock);
  plantWaterLilies(root, pads, rnd);
}
