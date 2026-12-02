import * as THREE from 'three';
import { storybookCloudCeiling, storybookClouds } from './storybook-sky.js';

const lowestBed = -9;
const highestBank = 4;
const heightRange = highestBank - lowestBed;

// The ground mesh already holds the heights seen by the renderer. Sharing its
// grid keeps the reflected shallows and shoreline marks aligned to the mesh.
function waterHeightMap(positions, size) {
  const buffer = new Uint8Array(positions.count);
  for (let i = 0; i < positions.count; i++) {
    buffer[i] = Math.round(255 * THREE.MathUtils.clamp((positions.getY(i) - lowestBed) / heightRange, 0, 1));
  }
  const texture = new THREE.DataTexture(buffer, size, size, THREE.RedFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function paintLakeSurface(material, clock, sunDirection, terrain, terrainWidth, gridSize) {
  const heightMap = waterHeightMap(terrain, gridSize);
  const sunlight = new THREE.Vector3(...sunDirection).normalize();
  const clouds = storybookClouds();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lakeTime = clock;
    shader.uniforms.lakeSun = { value: sunlight };
    shader.uniforms.lakeDepth = { value: heightMap };
    shader.uniforms.lakeClouds = { value: clouds };
    shader.vertexShader = `
      uniform float lakeTime;
      varying vec3 vLakePosition;
      ${shader.vertexShader}
    `.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed.y += 0.042 * sin(dot(position.xz, vec2(0.66, 0.44)) - lakeTime * 1.46)
                     + 0.030 * sin(dot(position.xz, vec2(-0.41, 1.04)) + lakeTime * 1.12);
      vLakePosition = transformed;
    `);
    shader.fragmentShader = `
      uniform float lakeTime;
      uniform vec3 lakeSun;
      uniform sampler2D lakeDepth;
      uniform sampler2D lakeClouds;
      varying vec3 vLakePosition;
      ${shader.fragmentShader}
    `.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 waterXZ = vLakePosition.xz;
      vec3 waterView = normalize(cameraPosition - vLakePosition);
      vec2 longWave = vec2(0.66, 0.44), crossWave = vec2(-0.41, 1.04), shortWave = vec2(2.32, -1.27);
      float waveA = dot(waterXZ, longWave) - lakeTime * 1.46;
      float waveB = dot(waterXZ, crossWave) + lakeTime * 1.12;
      float waveC = dot(waterXZ, shortWave) - lakeTime * 2.37 + sin(waveB) * 0.53;
      vec2 slope = longWave * (0.081 * cos(waveA))
                   + crossWave * (0.066 * cos(waveB))
                   + shortWave * (0.017 * cos(waveC));
      vec3 surfaceNormal = normalize(vec3(-slope.x, 1.0, -slope.y));
      float facing = clamp(abs(dot(surfaceNormal, waterView)), 0.0, 1.0);
      float grazing = pow(1.0 - facing, 3.2);
      bool fromBelow = cameraPosition.y < 0.0;

      vec3 paintedLight = vec3(0.0);
      if (fromBelow) {
        vec3 below = mix(vec3(0.022, 0.37, 0.58), vec3(0.09, 0.57, 0.73), grazing);
        diffuseColor.rgb = below * (0.83 + 0.17 * sin(waveA + waveB));
        diffuseColor.a *= mix(0.45, 0.77, grazing);
        float glimmer = smoothstep(0.4, 1.61, sin(waveA * 1.54) + sin(waveB * 1.27) * 0.76);
        paintedLight = vec3(0.010, 0.075, 0.12)
          + vec3(0.035, 0.19, 0.24) * glimmer * (1.0 - 0.58 * grazing);
      } else {
        vec2 depthUV = ((waterXZ / ${terrainWidth.toFixed(1)} + 0.5) * ${(gridSize - 1).toFixed(1)} + 0.5) / ${gridSize.toFixed(1)};
        float bed = texture2D(lakeDepth, depthUV).r * ${heightRange.toFixed(1)} + (${lowestBed.toFixed(1)});
        float waterDepth = max(0.0, vLakePosition.y - bed);
        float deep = smoothstep(0.38, 6.7, waterDepth);
        vec3 waterTint = mix(vec3(0.073, 0.52, 0.48), vec3(0.015, 0.27, 0.47), deep);
        diffuseColor.rgb = waterTint * (0.86 + 0.13 * sin(waveA + 0.51 * sin(waveB)));
        diffuseColor.a = min(0.94, mix(0.26, 0.79, deep) + grazing * 0.24);

        // The same illustrated sky texture supplies the reflected cloud shapes.
        vec3 reflected = reflect(-waterView, surfaceNormal);
        reflected.y = max(reflected.y, 0.01);
        float skyAngle = atan(reflected.z, reflected.x) / 6.2831853 + 0.5 + lakeTime * 0.00032;
        vec2 skyUV = vec2(skyAngle, clamp(reflected.y / ${storybookCloudCeiling.toFixed(2)}, 0.0, 1.0));
        vec4 cloud = texture2D(lakeClouds, skyUV);
        vec3 sky = mix(vec3(0.45, 0.71, 0.84), vec3(0.052, 0.34, 0.69), 1.0 - exp(-reflected.y * 6.0));
        sky = mix(sky, pow(cloud.rgb, vec3(2.2)),
          cloud.a * smoothstep(0.045, 0.12, reflected.y) * 0.72);
        float sunlight = pow(max(dot(surfaceNormal, normalize(waterView + lakeSun)), 0.0), 106.0);
        float silk = smoothstep(0.48, 1.43, sin(waveB + 0.67 * sin(waveA)) + sin(waveC * 0.82) * 0.52);
        float margin = (1.0 - smoothstep(0.10, 0.50, waterDepth)) * smoothstep(0.015, 0.13, waterDepth);
        float lace = margin * smoothstep(0.17, 0.88, cos(waveA * 2.6 + sin(waveB * 1.61)))
          * smoothstep(0.08, 0.91, 0.5 + 0.5 * sin(waveB * 1.36 + waveC * 0.26));
        paintedLight = waterTint * 0.12 + sky * (0.14 + grazing * 0.41)
          + vec3(0.75, 0.98, 0.95) * (silk * (0.037 + 0.036 * grazing) + lace * 0.52)
          + vec3(1.0, 0.83, 0.56) * sunlight * 0.78;
        diffuseColor.a = max(diffuseColor.a, lace * 0.61);
      }
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += paintedLight;
    `);
  };
}
