import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FARM_STAR, FARM_CHECKPOINTS } from './farm-ride.js';
import { mulberry32 } from './noise.js';

const trail = [{ x: 0, z: 4 }, FARM_STAR, ...FARM_CHECKPOINTS];
const segments = trail.slice(1).map((end, index) => {
  const start = trail[index];
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  return { ...start, ux: dx / length, uz: dz / length, length };
});

export function farmTrailDistance(x, z) {
  if (x < -8 || x > 85 || z < -55 || z > 12) return Infinity;
  let distance = Infinity;
  for (const s of segments) {
    const dx = x - s.x;
    const dz = z - s.z;
    const along = Math.max(0, Math.min(s.length, dx * s.ux + dz * s.uz));
    distance = Math.min(distance, Math.hypot(dx - along * s.ux, dz - along * s.uz));
  }
  return distance;
}

export function plantTrailFlowers(root, heightAt) {
  const rnd = mulberry32(8301);
  const colors = [0xffdd55, 0xfff7df, 0xf7a140, 0xe995b9, 0xb290df].map((hex) => new THREE.Color(hex));
  const petal = new THREE.SphereGeometry(1, 5, 3).scale(0.102, 0.026, 0.16);
  const petals = Array.from({ length: 6 }, (_, i) =>
    petal.clone().rotateX(-0.18).translate(0, 0.47, 0.13).rotateY(i * Math.PI / 3));
  const bloomGeo = mergeGeometries(petals);
  petal.dispose();
  petals.forEach((geo) => geo.dispose());
  const centerGeo = new THREE.SphereGeometry(0.085, 8, 5).translate(0, 0.49, 0);
  const stalk = new THREE.CylinderGeometry(0.014, 0.02, 0.48, 4).translate(0, 0.24, 0);
  const leaves = [-1, 1].map((side) => new THREE.SphereGeometry(1, 4, 3)
    .scale(0.043, 0.018, 0.11).rotateX(-side * 0.45).translate(0, 0.24 + 0.048 * side, side * 0.08));
  const stemGeo = mergeGeometries([stalk, ...leaves]);
  for (const geo of [stalk, ...leaves]) geo.dispose();
  const flowersPerSegment = 120;
  const capacity = segments.length * flowersPerSegment;
  const blooms = new THREE.InstancedMesh(bloomGeo, new THREE.MeshStandardMaterial({ roughness: 0.88 }), capacity);
  const centers = new THREE.InstancedMesh(centerGeo, new THREE.MeshStandardMaterial({ color: 0xe59c27 }), capacity);
  const stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshLambertMaterial({ color: 0x588138 }), capacity);
  const pose = new THREE.Object3D();
  let count = 0;
  for (const s of segments) {
    for (let i = 0; i < flowersPerSegment; i++) {
      const patch = Math.floor(i / 12);
      const along = THREE.MathUtils.clamp((patch + 0.5) * s.length / 10 + (rnd() - 0.5) * 4.8, 0, s.length);
      const edge = (2.9 + rnd() ** 1.5 * 3.6) * (patch % 2 ? -1 : 1);
      const x = s.x + s.ux * along - s.uz * edge;
      const z = s.z + s.uz * along + s.ux * edge;
      const y = heightAt(x, z);
      if (y < 1 || farmTrailDistance(x, z) < 2.6) continue;
      pose.position.set(x, y, z);
      pose.rotation.set((rnd() - 0.5) * 0.58, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.58);
      pose.scale.setScalar(0.55 + rnd() ** 1.5 * 1.02);
      pose.updateMatrix();
      blooms.setColorAt(count, colors[(patch + (rnd() < 0.75 ? 0 : 1)) % colors.length]);
      for (const mesh of [blooms, centers, stems]) mesh.setMatrixAt(count, pose.matrix);
      count++;
    }
  }
  for (const mesh of [blooms, centers, stems]) mesh.count = count;
  root.add(blooms, centers, stems);
}

export function lakeRibbonGeometry() {
  const ribbon = new THREE.PlaneGeometry(0.32, 1, 1, 8).translate(0, 0.5, 0);
  const positions = ribbon.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const h = positions.getY(i);
    const width = Math.sin(Math.PI * (0.14 + h * 0.86)) ** 0.7;
    positions.setX(i, positions.getX(i) * width + 0.20 * h * h);
    positions.setZ(i, Math.sin(h * Math.PI * 1.3) * 0.16 * h);
  }
  ribbon.computeVertexNormals();
  return ribbon;
}

// Two layered ripples drive both the surface and its highlights. This replaces the
// grassland's CPU-side geometry update and leaves the collision waterline unchanged.
export function storybookWater(material, clock, sunDirection) {
  const sunlight = { value: new THREE.Vector3(...sunDirection).normalize() };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.storyTime = clock;
    shader.uniforms.storySun = sunlight;
    shader.vertexShader = `uniform float storyTime;
      varying vec3 vStoryWater;
      ${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed.y += 0.045 * sin(dot(position.xz, vec2(0.71, 0.43)) - storyTime * 1.7)
                     + 0.035 * cos(dot(position.xz, vec2(-0.33, 1.16)) + storyTime * 1.3);
      vStoryWater = transformed;
    `);
    shader.fragmentShader = `uniform float storyTime;
      uniform vec3 storySun;
      varying vec3 vStoryWater;
      ${shader.fragmentShader}`.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 storyXZ = vStoryWater.xz;
      vec3 storyView = normalize(cameraPosition - vStoryWater);
      vec2 storySlope = 0.10 * sin(dot(storyXZ, vec2(0.71, 0.43)) - storyTime * 1.7) * vec2(0.71, 0.43)
                      + 0.08 * cos(dot(storyXZ, vec2(-0.33, 1.16)) + storyTime * 1.3) * vec2(-0.33, 1.16);
      vec3 storyNormal = normalize(vec3(storySlope.x, 1.0, storySlope.y));
      float storyFacing = clamp(abs(dot(storyNormal, storyView)), 0.0, 1.0);
      float storyEdge = pow(1.0 - storyFacing, 4.0);
      float storyGlint = pow(max(dot(storyNormal, normalize(storyView + storySun)), 0.0), 90.0);
      vec3 storyBlue = mix(vec3(0.055, 0.46, 0.51), vec3(0.28, 0.63, 0.79), storyEdge);
      float storyBands = 0.5 + 0.5 * sin(storyXZ.x * 1.1 + storyXZ.y * 1.65 + storyTime * 1.6 + sin(storyXZ.y * 0.65) * 1.6);
      diffuseColor.rgb = storyBlue * (0.76 + 0.24 * storyBands) + vec3(0.68, 0.54, 0.29) * storyGlint;
      diffuseColor.a *= cameraPosition.y < 0.0 ? 0.68 : mix(0.75, 1.0, storyEdge);
    `);
  };
}

// Animated interlaced light on the lake bed, rendered in the existing terrain pass.
export function storybookLakeBed(material, clock) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.storyTime = clock;
    shader.vertexShader = `varying vec3 vStoryGround;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vStoryGround = position;
    `);
    shader.fragmentShader = `uniform float storyTime;
      varying vec3 vStoryGround;
      ${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      if (vStoryGround.y < 0.6) {
        vec2 storyUV = vStoryGround.xz * 1.45;
        float storyA = sin(storyUV.x + sin(storyUV.y * 0.79 - storyTime * 0.85) * 1.25 + storyTime * 0.32);
        float storyB = sin(storyUV.y + cos(storyUV.x * 0.91 + storyTime * 0.65) * 1.2);
        float storyLight = pow(max(1.0 - abs(storyA + storyB) * 0.5, 0.0), 4.0);
        float storyFade = smoothstep(-11.0, -2.0, vStoryGround.y) * (1.0 - smoothstep(-0.4, 0.05, vStoryGround.y));
        float storyShore = (1.0 - smoothstep(0.03, 0.46, abs(vStoryGround.y + 0.02))) * (0.25 + 0.25 * storyB);
        totalEmissiveRadiance += vec3(0.09, 0.23, 0.19) * storyLight * storyFade + vec3(0.22, 0.24, 0.16) * storyShore;
      }
    `);
  };
}
