import * as THREE from 'three';
import { FARM_STAR, FARM_CHECKPOINTS } from './farm-ride.js';
import { mulberry32 } from './noise.js';
import { createTrailFlowers } from './trail-flowers.js';

const trail = [{ x: 0, z: 4 }, FARM_STAR, ...FARM_CHECKPOINTS];
const segments = trail.slice(1).map((end, index) => {
  const start = trail[index];
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  return { ...start, ux: dx / length, uz: dz / length, length };
});

export function farmYardCoverage(x, z) {
  const dx = (x - 47) / 30, dz = (z + 46) / 20;
  if (Math.abs(dx) > 1.16 || Math.abs(dz) > 1.16) return 0;
  const edge = (dx * dx + dz * dz)
    + 0.12 * Math.sin(x * 0.44 + z * 0.27)
    + 0.055 * Math.sin(x * 1.12 - z * 0.73);
  return 1 - THREE.MathUtils.smoothstep(edge, 0.49, 1.10);
}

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

export function plantTrailFlowers(root, heightAt, smallScreen) {
  const rnd = mulberry32(8301);
  const patches = 10;
  const flowersPerPatch = smallScreen ? 7 : 10;
  const entranceBeds = [[50.8, -9.8, 0], [53.2, -8.6, 1], [53.9, -17.0, 0]];
  const flowers = createTrailFlowers((segments.length * patches + entranceBeds.length) * flowersPerPatch, smallScreen);
  flowers.forEach((flower) => { flower.count = 0; });
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  function plant(x, z, kind) {
    const y = heightAt(x, z);
    if (y < 1 || farmTrailDistance(x, z) < 2.55) return;
    const flower = flowers[kind];
    const size = 0.59 + rnd() ** 1.1 * 0.38;
    pose.position.set(x, y - 0.018, z);
    pose.rotation.set((rnd() - 0.5) * 0.52, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.52);
    pose.scale.set(size, size * (0.76 + rnd() * 0.42), size);
    pose.updateMatrix();
    flower.setMatrixAt(flower.count, pose.matrix);
    flower.setColorAt(flower.count++, tint.setScalar(0.76 + rnd() * 0.24));
  }
  for (const [leg, s] of segments.entries()) {
    for (let patch = 0; patch < patches; patch++) {
      const side = patch % 2 ? -1 : 1;
      const center = (patch + 0.21 + rnd() * 0.58) * s.length / patches;
      const shoulder = 3.0 + rnd() * 2.2;
      const mainKind = (patch + leg * 2) % 5 < 3 ? 0 : 1;
      for (let i = 0; i < flowersPerPatch; i++) {
        const angle = rnd() * Math.PI * 2;
        const radius = Math.sqrt(rnd());
        const along = THREE.MathUtils.clamp(center + Math.cos(angle) * radius * 1.65, 0, s.length);
        const edge = (shoulder + Math.sin(angle) * radius * 0.95) * side;
        const x = s.x + s.ux * along - s.uz * edge;
        const z = s.z + s.uz * along + s.ux * edge;
        plant(x, z, rnd() < 0.82 ? mainKind : 1 - mainKind);
      }
    }
  }
  // Keep a few fuller beds by the windmill approach, where the path opens up.
  for (const [x, z, kind] of entranceBeds) {
    for (let i = 0; i < flowersPerPatch; i++) {
      const angle = i * 2.39996;
      const radius = Math.sqrt(i / flowersPerPatch) * 0.81;
      plant(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, i % 5 === 4 ? 1 - kind : kind);
    }
  }
  root.add(...flowers);
}

export function plantTrailVerge(root, heightAt, smallScreen) {
  const rnd = mulberry32(6205);
  const stonesPerLeg = smallScreen ? 33 : 55;
  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }), stonesPerLeg * segments.length);
  const colors = [0xb49c77, 0xdbc7a1, 0xa2947e, 0xc39e73].map((hex) => new THREE.Color(hex));
  const pose = new THREE.Object3D();
  let count = 0;
  for (const segment of segments) {
    const { x: startX, z: startZ, ux, uz, length } = segment;
    for (let i = 0; i < stonesPerLeg; i++) {
      const cluster = Math.floor(i / 5);
      const along = THREE.MathUtils.clamp((cluster + 0.5) * length / Math.ceil(stonesPerLeg / 5) + (rnd() - 0.5) * 1.85, 0, length);
      const edge = (1.43 + rnd() * 1.32) * (cluster % 2 ? -1 : 1);
      const x = startX + ux * along - uz * edge;
      const z = startZ + uz * along + ux * edge;
      const y = heightAt(x, z);
      if (y < 1.2 || farmTrailDistance(x, z) < 1.25) continue;
      const size = 0.055 + rnd() ** 2 * 0.145;
      pose.position.set(x, y + size * 0.15, z);
      pose.rotation.set(rnd() * 0.65, rnd() * Math.PI * 2, rnd() * 0.65);
      pose.scale.set(size, size * 0.54, size * (0.72 + rnd() * 0.39));
      pose.updateMatrix();
      stones.setMatrixAt(count, pose.matrix);
      stones.setColorAt(count++, colors[i % colors.length]);
    }
  }
  stones.count = count;
  stones.receiveShadow = true;
  root.add(stones);
}

export function lakeRibbonGeometry() {
  const ribbon = new THREE.PlaneGeometry(0.41, 1, 2, 10).translate(0, 0.5, 0);
  const positions = ribbon.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const root = new THREE.Color(0x9ead72), tip = new THREE.Color(0xa9f5cc);
  const tint = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const h = positions.getY(i);
    const x = positions.getX(i);
    const width = Math.sin(Math.PI * (0.14 + h * 0.86)) ** 0.77;
    const crease = Math.abs(x) / 0.205;
    positions.setX(i, x * width + 0.29 * h * h);
    positions.setZ(i, Math.sin(h * Math.PI * 1.38) * 0.22 * h
      + crease * width * (0.036 + 0.048 * Math.sin(h * 14.8)));
    tint.copy(root).lerp(tip, h * 0.78).multiplyScalar(1 - crease * (0.16 + 0.08 * Math.cos(h * 27)));
    tint.toArray(colors, i * 3);
  }
  ribbon.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ribbon.computeVertexNormals();
  return ribbon;
}

export function swayLakePlants(material, clock) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lakePlantTime = clock;
    shader.vertexShader = `uniform float lakePlantTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 plantOrigin = instanceMatrix[3].xyz;
      float currentPhase = lakePlantTime * 1.25 + dot(plantOrigin.xz, vec2(0.46, 0.30));
      transformed.x += sin(currentPhase + 2.3 * position.y) * position.y * position.y * 0.11;
      transformed.z += cos(currentPhase * 0.72) * position.y * position.y * 0.066;
    `);
  };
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
      bool storyUnder = cameraPosition.y < 0.0;
      vec3 storyBlue = storyUnder
        ? mix(vec3(0.026, 0.44, 0.64), vec3(0.22, 0.65, 0.86), storyEdge)
        : mix(vec3(0.043, 0.48, 0.63), vec3(0.26, 0.65, 0.83), storyEdge);
      float storyBands = 0.5 + 0.5 * sin(storyXZ.x * 1.1 + storyXZ.y * 1.65 + storyTime * 1.6 + sin(storyXZ.y * 0.65) * 1.6);
      diffuseColor.rgb = storyBlue * (0.67 + 0.33 * storyBands) + vec3(0.68, 0.54, 0.29) * storyGlint;
      diffuseColor.a *= storyUnder ? mix(0.44, 0.78, storyEdge) : mix(0.75, 1.0, storyEdge);
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      if (storyUnder) {
        float ripple = sin(storyXZ.x * 0.91 + storyXZ.y * 0.66 + storyTime * 0.75);
        ripple += 0.75 * sin(storyXZ.y * 1.31 - storyXZ.x * 0.42 - storyTime * 1.15);
        float glimmer = smoothstep(0.4, 1.60, ripple) * (1.0 - 0.62 * storyEdge);
        totalEmissiveRadiance += vec3(0.010, 0.09, 0.13) + vec3(0.036, 0.19, 0.23) * glimmer;
      }
    `);
  };
}

// Sunlit patches on the meadow and moving caustics in the existing terrain pass.
export function storybookGroundLight(material, clock) {
  const roadLegs = segments.map(({ x, z, ux, uz }) => new THREE.Vector4(x, z, ux, uz));
  const roadLengths = segments.map(({ length }) => length);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.storyTime = clock;
    shader.uniforms.roadLegs = { value: roadLegs };
    shader.uniforms.roadLengths = { value: roadLengths };
    shader.vertexShader = `varying vec3 vStoryGround;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vStoryGround = position;
    `);
    shader.fragmentShader = `uniform float storyTime;
      uniform vec4 roadLegs[${segments.length}];
      uniform float roadLengths[${segments.length}];
      varying vec3 vStoryGround;
      ${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      if (vStoryGround.y > 1.2) {
        vec2 meadow = vStoryGround.xz;
        float sweep = sin(meadow.x * 0.14 + meadow.y * 0.062 + sin(meadow.y * 0.16) * 1.3);
        sweep += 0.5 * cos(meadow.y * 0.19 - meadow.x * 0.24);
        float lightWash = smoothstep(0.05, 1.25, sweep) * smoothstep(1.2, 3.6, vStoryGround.y);
        diffuseColor.rgb *= mix(vec3(0.90, 0.97, 1.04), vec3(1.13, 1.06, 0.94), lightWash);
        totalEmissiveRadiance += vec3(0.033, 0.028, 0.009) * lightWash;
        if (meadow.x > -4.0 && meadow.x < 82.0 && meadow.y > -52.0 && meadow.y < 9.0) {
          float verge = 100.0;
          for (int i = 0; i < ${segments.length}; i++) {
            vec2 leg = meadow - roadLegs[i].xy;
            vec2 forward = roadLegs[i].zw;
            float along = clamp(dot(leg, forward), 0.0, roadLengths[i]);
            verge = min(verge, length(leg - forward * along));
          }
          float brokenEdge = sin(dot(meadow, vec2(2.7, -2.0))) * 0.12
                           + sin(dot(meadow, vec2(0.48, 1.2))) * 0.23;
          float dirt = 1.0 - smoothstep(1.38, 2.29, verge + brokenEdge);
          float rut = 1.0 - smoothstep(0.11, 0.34, abs(verge - 0.88 + brokenEdge * 0.30));
          vec3 sandyTracks = mix(vec3(0.53, 0.34, 0.16), vec3(0.68, 0.47, 0.25), rut);
          #ifdef USE_MAP
            sandyTracks *= 0.60 + 0.85 * sampledDiffuseColor.r;
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, sandyTracks, dirt * 0.78);
        }
      } else if (vStoryGround.y < 0.6) {
        vec2 storyUV = vStoryGround.xz * 1.45;
        float storyA = sin(storyUV.x + sin(storyUV.y * 0.79 - storyTime * 0.85) * 1.25 + storyTime * 0.32);
        float storyB = sin(storyUV.y + cos(storyUV.x * 0.91 + storyTime * 0.65) * 1.2);
        float storyLight = pow(max(1.0 - abs(storyA + storyB) * 0.5, 0.0), 4.0);
        float storyFade = smoothstep(-11.0, -2.0, vStoryGround.y) * (1.0 - smoothstep(-0.4, 0.05, vStoryGround.y));
        float storyShore = (1.0 - smoothstep(0.03, 0.46, abs(vStoryGround.y + 0.02))) * (0.25 + 0.25 * storyB);
        totalEmissiveRadiance += vec3(0.08, 0.30, 0.31) * storyLight * storyFade + vec3(0.22, 0.24, 0.16) * storyShore;
      }
    `);
  };
}
