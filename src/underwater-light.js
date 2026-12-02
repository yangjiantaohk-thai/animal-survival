import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export const lakeCausticGLSL = `
  vec2 lakeLightWaves(vec2 xz, float time) {
    vec2 uv = xz * 1.45;
    return vec2(
      sin(uv.x + sin(uv.y * 0.79 - time * 0.85) * 1.25 + time * 0.32),
      sin(uv.y + cos(uv.x * 0.91 + time * 0.65) * 1.2)
    );
  }
  float lakeLightStrength(vec2 waves) {
    return pow(max(1.0 - abs(waves.x + waves.y) * 0.5, 0.0), 4.0);
  }
`;

export function reflectLakeLight(material, clock) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const baseKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${baseKey}:lake-light`;
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.uniforms.lakeLightTime = clock;
    shader.vertexShader = `varying vec3 vLakeLitWorld;\n${shader.vertexShader}`
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 lakeLitPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lakeLitPoint = instanceMatrix * lakeLitPoint;
        #endif
        vLakeLitWorld = (modelMatrix * lakeLitPoint).xyz;
      `);
    shader.fragmentShader = `uniform float lakeLightTime; varying vec3 vLakeLitWorld;\n${lakeCausticGLSL}\n${shader.fragmentShader}`
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (vLakeLitWorld.y < 0.0) {
          float link = lakeLightStrength(lakeLightWaves(vLakeLitWorld.xz + vLakeLitWorld.y * vec2(0.28, -0.24), lakeLightTime));
          float surfaceFade = 1.0 - smoothstep(-0.55, 0.0, vLakeLitWorld.y);
          totalEmissiveRadiance += vec3(0.077, 0.21, 0.18) * surfaceFade * link * (cameraPosition.y < 0.0 ? 1.0 : 0.24);
        }
      `);
  };
}

function lightShafts(heightAt, sunDir, clock) {
  const entryPoints = [
    [42.1, 28.0, 0.83], [45.8, 29.0, 0.66], [47.6, 32.2, 0.72], [51.2, 35.3, 1.03],
    [54.1, 39.8, 0.82], [57.2, 37.0, 0.65], [57.6, 44.2, 1.2], [53.6, 47.7, 0.86],
    [64.8, 36.7, 0.77], [66.8, 47.1, 1.12], [72.4, 40.9, 0.83], [63.7, 53.4, 0.92],
  ];

  const beamParams = new Float32Array(entryPoints.length * 3);
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: { rayClock: clock, lightAxis: { value: sunDir.clone().negate() } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform vec3 lightAxis;
      attribute vec3 beamParams;
      varying vec2 vBeam;
      varying float vPhase;
      varying float vStrength;
      void main() {
        vec3 anchor = instanceMatrix[3].xyz;
        vec3 across = normalize(cross(lightAxis, cameraPosition - anchor) + vec3(0.0001, 0.0, 0.0));
        vec3 offset = lightAxis * beamParams.x * uv.y
          + across * (uv.x - 0.5) * beamParams.y * (0.39 + uv.y * 1.13);
        vBeam = uv;
        vPhase = anchor.x * 0.47 + anchor.z * 0.35;
        vStrength = beamParams.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(anchor + offset, 1.0);
      }`,
    fragmentShader: `
      uniform float rayClock;
      varying vec2 vBeam;
      varying float vPhase;
      varying float vStrength;
      void main() {
        float h = vBeam.y;
        float x = vBeam.x * 2.0 - 1.0;
        float shift = sin(rayClock * 0.61 + vPhase + h * 3.8) * 0.11;
        float width = 1.0 - smoothstep(0.26, 1.0, abs(x));
        float center = (x + shift) * 2.6;
        float filament = (x - 0.31 - shift * 0.5) * 5.9;
        float softCore = exp(-center * center);
        float thread = exp(-filament * filament);
        float reach = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.20, 1.0, h));
        float shimmer = 0.78 + 0.22 * sin(rayClock * 0.89 + vPhase);
        float alpha = width * reach * shimmer * vStrength * (softCore * 0.26 + thread * 0.095);
        gl_FragColor = vec4(mix(vec3(0.24, 0.75, 0.79), vec3(0.75, 0.94, 0.77), 1.0 - h), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const shafts = new THREE.InstancedMesh(geometry, material, entryPoints.length);
  const axisY = Math.max(0.3, sunDir.y);
  const matrix = new THREE.Matrix4();
  const rnd = mulberry32(8706);
  entryPoints.forEach(([x, z, width], i) => {
    const depth = Math.max(1.2, Math.min(-heightAt(x, z) - 0.25, 5.8));
    beamParams.set([depth / axisY, width * 1.8, 0.5 + rnd() * 0.30], i * 3);
    shafts.setMatrixAt(i, matrix.makeTranslation(x, -0.17, z));
  });
  geometry.setAttribute('beamParams', new THREE.InstancedBufferAttribute(beamParams, 3));
  shafts.frustumCulled = false;
  shafts.renderOrder = 2;
  return shafts;
}

function floatingSpecks(heightAt, clock, smallScreen) {
  const rnd = mulberry32(781);
  const positions = [], seeds = [];
  for (let i = 0; i < (smallScreen ? 150 : 250); i++) {
    const angle = rnd() * Math.PI * 2;
    const rad = Math.sqrt(rnd()) * 25;
    const x = 54 + Math.cos(angle) * rad, z = 36 + Math.sin(angle) * rad;
    const floor = heightAt(x, z);
    if (floor > -1.5) continue;
    positions.push(x, THREE.MathUtils.lerp(floor + 0.55, -0.64, rnd()), z);
    seeds.push(rnd());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { speckTime: clock },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float speckTime;
      attribute float seed;
      varying float vStrength;
      void main() {
        vec3 p = position
          + vec3(sin(speckTime * 0.38 + seed * 31.8), sin(speckTime * 0.59 + seed * 47.4),
                 cos(speckTime * 0.46 + seed * 27.1)) * vec3(0.32, 0.17, 0.33);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vStrength = smoothstep(0.50, 1.80, d) * (1.0 - smoothstep(8.0, 22.0, d)) * (0.075 + seed * 0.21);
        gl_PointSize = clamp((6.0 + seed * 11.0) / max(d, 0.1), 0.8, 3.7);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vStrength;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(0.49, 0.76, 0.69, (1.0 - smoothstep(0.12, 1.0, d)) * vStrength);
        #include <colorspace_fragment>
      }`,
  });
  const specks = new THREE.Points(geometry, material);
  specks.renderOrder = 2;
  return specks;
}

export function createUnderwaterLight(heightAt, sunDir, smallScreen) {
  const root = new THREE.Group();
  const clock = { value: 0 };
  root.visible = false;
  root.add(lightShafts(heightAt, sunDir, clock), floatingSpecks(heightAt, clock, smallScreen));
  return {
    root,
    update(underwater, time) {
      root.visible = underwater;
      clock.value = time;
    },
  };
}
