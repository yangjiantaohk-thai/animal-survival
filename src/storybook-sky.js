import * as THREE from 'three';
import { makeNoise, mulberry32 } from './noise.js';

const width = 1024;
const height = 256;
export const storybookCloudCeiling = 0.62;
let cloudTexture;

// Paint the cloud banks once into a wraparound atlas for the sky shader.
function paintClouds() {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  const noise = makeNoise(712);
  const random = mulberry32(1842);
  const smooth = THREE.MathUtils.smoothstep;

  const banks = Array.from({ length: 14 }, (_, i) => [
    (i + random() * 0.4) * width / 14,
    78 + random() * 109,
    42 + random() * 32,
    14 + random() * 15,
  ]);
  // Leave a gap behind the sails and frame them with larger cloud banks.
  banks.push([width * 0.305, 144, 98, 38], [width * 0.426, 126, 92, 32]);
  for (const [centerX, centerY, spread, rise] of banks) {
    const billows = [
      [-0.30, 0.11, 0.21, 0.33], [-0.19, -0.09, 0.22, 0.53],
      [-0.02, -0.27, 0.24, 0.70], [0.17, -0.03, 0.24, 0.51],
      [0.33, 0.14, 0.17, 0.27], [0, 0.27, 0.42, 0.25],
    ];

    for (let y = Math.max(0, Math.floor(centerY - rise * 1.22)); y < Math.min(height, centerY + rise * 0.7); y++) {
      for (let x = Math.floor(centerX - spread * 0.62); x < centerX + spread * 0.62; x++) {
        const u = (x - centerX) / spread;
        const v = (y - centerY) / rise;
        let distance = 3;
        let inner = 3;
        for (const [bx, by, rx, ry] of billows) {
          distance = Math.min(distance, Math.hypot((u - bx) / rx, (v - by) / ry));
          inner = Math.min(inner, Math.hypot((u - bx + 0.07) / rx, (v - by + 0.23) / ry));
        }
        const broad = noise.noise(x * 0.15, y * 0.15);
        const grain = noise.noise(x * 0.44 + 40, y * 0.38);
        const outline = distance + 0.19 * broad + 0.07 * grain;
        const opacity = 1 - smooth(outline, 0.87, 1.10);
        const light = 0.23 + 0.77 * (1 - smooth(inner + 0.18 * broad, 0.54, 1.05)) * (1 - smooth(v, -0.17, 0.60));
        const at = (y * width + ((x + width) % width)) * 4;
        if (opacity * 255 <= image.data[at + 3]) continue;
        image.data.set([
          168 + light * 86 + grain * 7,
          200 + light * 53 + grain * 6,
          229 + light * 21 + grain * 5,
          opacity * 255,
        ], at);
      }
    }
  }

  ctx.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

export function storybookClouds() {
  return (cloudTexture ??= paintClouds());
}

export function createStorybookSky(sunDir) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: sunDir }, clouds: { value: storybookClouds() }, cloudCeiling: { value: storybookCloudCeiling }, wind: { value: 0 } },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform sampler2D clouds;
        uniform vec3 sunDir;
        uniform float cloudCeiling;
        uniform float wind;

        // Broad silhouette with smaller asymmetric shoulders and crests.
        float ridge(float a, float phase) {
          float wave = sin(a * 5.0 + phase) + 0.46 * sin(a * 9.0 - phase * 1.7);
          float crest = pow(clamp(wave * 0.32 + 0.52, 0.0, 1.0), 1.75);
          return crest + 0.08 * sin(a * 18.0 + phase) + 0.033 * sin(a * 33.0 - phase);
        }

        vec3 paintRidge(vec3 sky, vec3 foot, vec3 crest, float h, float top, float relief) {
          vec3 color = mix(foot, crest, smoothstep(top - 0.14, top, h));
          return mix(sky, color * relief, 1.0 - smoothstep(top - 0.002, top + 0.002, h));
        }

        void main() {
          vec3 dir = normalize(vDir);
          float a = atan(dir.z, dir.x);
          float h = dir.y;
          float blue = 1.0 - exp(-max(h, 0.0) * 6.0);
          vec3 col = mix(vec3(0.72, 0.89, 0.96), vec3(0.17, 0.57, 0.87), blue);
          float sun = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.87, 0.67) * (pow(sun, 500.0) * 1.2 + pow(sun, 18.0) * 0.14);

          vec2 cloudUV = vec2(a / 6.2831853 + 0.5 + wind, clamp(h / cloudCeiling, 0.0, 1.0));
          vec4 cloud = texture2D(clouds, cloudUV);
          col = mix(col, cloud.rgb, cloud.a * smoothstep(0.035, 0.09, h));

          float far = 0.157 + ridge(a, 1.9) * 0.155;
          float middle = 0.123 + ridge(a, 4.3) * 0.133;
          float near = 0.080 + ridge(a, 6.5) * 0.103;
          col = paintRidge(col, vec3(0.67, 0.82, 0.87), vec3(0.49, 0.68, 0.80), h, far, 0.98 + sin(15.0*a - 31.0*h) * 0.025);
          col = paintRidge(col, vec3(0.60, 0.77, 0.80), vec3(0.39, 0.63, 0.71), h, middle, 0.96 + sin(18.0*a + 44.0*h) * 0.035);
          col = paintRidge(col, vec3(0.69, 0.84, 0.93), vec3(0.36, 0.58, 0.61), h, near, 0.97 + sin(23.0*a - 29.0*h) * 0.035);
          col = mix(vec3(0.69, 0.84, 0.93), col, smoothstep(-0.12, 0.015, h));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  return sky;
}
