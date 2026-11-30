import * as THREE from 'three';
import { mulberry32 } from './noise.js';

function paintTexture(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  paint(ctx, size);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Repeat strokes across the texture borders so they stay continuous on wrapping meshes.
function tileStroke(x, y, size, paint) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) paint(x + dx, y + dy);
  }
}

export function paintCanopy(material) {
  const rnd = mulberry32(12201);
  const map = paintTexture(256, (ctx, size) => {
    ctx.fillStyle = '#879e75';
    ctx.fillRect(0, 0, size, size);
    const shade = ['#6b875f', '#8aab73', '#aec08a', '#c4d298', '#9db67b'];
    for (let i = 0; i < 430; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const a = (rnd() - 0.5) * 2.6;
      const w = 3.0 + rnd() ** 1.4 * 10;
      const h = w * (0.36 + rnd() * 0.38);
      ctx.fillStyle = shade[Math.floor(rnd() * shade.length)];
      tileStroke(x, y, size, (px, py) => {
        ctx.beginPath();
        ctx.ellipse(px, py + 0.9, w, h + 0.2, a, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.canopyPaint = { value: map };
    shader.vertexShader = `varying vec3 vCanopy;
${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCanopy = position;');
    shader.fragmentShader = `uniform sampler2D canopyPaint; varying vec3 vCanopy;
${shader.fragmentShader}`
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 leafAxis = normalize(vCanopy);
        vec3 leafWeight = pow(abs(leafAxis), vec3(5.0));
        leafWeight /= dot(leafWeight, vec3(1.0));
        vec3 leafPaint = texture2D(canopyPaint, vCanopy.zy * 0.72).rgb * leafWeight.x
                       + texture2D(canopyPaint, vCanopy.xz * 0.72).rgb * leafWeight.y
                       + texture2D(canopyPaint, vCanopy.xy * 0.72).rgb * leafWeight.z;
        diffuseColor.rgb *= mix(vec3(0.92), leafPaint * vec3(1.63, 1.52, 1.85) + 0.40, 0.87);
      `);
  };
}

export function createPlainsTrunk() {
  const geometry = new THREE.CylinderGeometry(0.63, 1, 1, 10, 6).translate(0, 0.5, 0);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const flare = 1 + (1 - y) ** 5 * (0.12 + 0.16 * Math.cos(a * 5));
    p.setXYZ(i, p.getX(i) * flare + 0.24 * Math.sin(y * 2.9) * y, y,
      p.getZ(i) * flare - 0.26 * y * y);
  }
  geometry.computeVertexNormals();

  const rnd = mulberry32(806);
  const map = paintTexture(256, (ctx, size) => {
    ctx.fillStyle = '#866149';
    ctx.fillRect(0, 0, size, size);
    const bark = ['#62443c', '#9b7652', '#ad8256', '#734f3d', '#b8875b'];
    for (let i = 0; i < 170; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const length = 24 + rnd() * 84;
      ctx.strokeStyle = bark[Math.floor(rnd() * bark.length)];
      ctx.lineWidth = 0.8 + rnd() * 5;
      ctx.lineCap = 'round';
      const bend = (rnd() - 0.5) * 13;
      tileStroke(x, y, size, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + bend, py + length * 0.44, px + bend * 0.38, py + length);
        ctx.stroke();
      });
    }
  });
  const material = new THREE.MeshStandardMaterial({ color: 0xf2dbc0, roughness: 0.94, map });
  return { geometry, material };
}

export function createMeadowPaint() {
  const rnd = mulberry32(711);
  return paintTexture(256, (ctx, size) => {
    ctx.fillStyle = '#dfdfdf';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1700; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const l = 1.2 + rnd() ** 1.5 * 10;
      const value = Math.round(164 + rnd() * 84);
      const side = (rnd() - 0.5) * l * 1.6;
      ctx.strokeStyle = `rgb(${value},${value},${value})`;
      ctx.lineWidth = 0.6 + rnd() * 1.55;
      ctx.lineCap = 'round';
      tileStroke(x, y, size, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + side * 0.1, py - l * 0.67, px + side, py - l);
        ctx.stroke();
      });
    }
  });
}

export function plantOakDetails(root, oaks, bark, leaves, smallScreen) {
  // Branch silhouettes matter most where players pass under the trees.
  const nearby = oaks.filter(({ x, z }) => Math.hypot(x - 24, z + 8) < (smallScreen ? 65 : 94));
  if (!nearby.length) return;
  const geometry = new THREE.CylinderGeometry(0.42, 1, 1, 7, 2).translate(0, 0.5, 0);
  const branches = new THREE.InstancedMesh(geometry, bark, nearby.length * 3);
  const clusters = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), leaves, nearby.length * 5);
  const rnd = mulberry32(548);
  const pose = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();
  const tint = new THREE.Color();
  let branchIndex = 0, clusterIndex = 0;
  for (const { x, z, h, height, rad, crown } of nearby) {
    const turn = rnd() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const angle = turn + i * Math.PI * 2 / 3;
      const spread = 1.05 + rnd() * 0.94;
      const lift = height * (0.41 - i * 0.055);
      direction.set(Math.cos(angle) * spread, lift, Math.sin(angle) * spread);
      pose.position.set(x, h + height * (0.49 + i * 0.08), z);
      const thickness = rad * (0.65 - i * 0.11);
      pose.scale.set(thickness, direction.length(), thickness);
      pose.quaternion.setFromUnitVectors(up, direction.normalize());
      pose.updateMatrix();
      branches.setMatrixAt(branchIndex++, pose.matrix);
    }
    for (let i = 0; i < 5; i++) {
      const angle = turn + i * Math.PI * 2 / 5;
      const spread = crown * (0.49 + rnd() * 0.24);
      const size = 0.39 + rnd() * 0.36;
      pose.position.set(x + Math.cos(angle) * spread, h + height + 0.74 + rnd() * crown * 0.42,
        z + Math.sin(angle) * spread);
      pose.rotation.set(rnd() - 0.5, angle, rnd() - 0.5);
      pose.scale.set(size * 1.14, size * 0.86, size);
      pose.updateMatrix();
      clusters.setMatrixAt(clusterIndex, pose.matrix);
      clusters.setColorAt(clusterIndex++, tint.setHSL(0.19 + rnd() * 0.08, 0.45, 0.24 + rnd() * 0.10));
    }
  }
  branches.castShadow = true;
  branches.receiveShadow = true;
  clusters.receiveShadow = true;
  root.add(branches, clusters);
}
