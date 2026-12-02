import * as THREE from 'three';
import { DEPTH_TOLERANCE, LAKE_PEARLS, TREASURE_BEACON } from './fish-treasure.js';

function glossyMaterial(body, transparent = false) {
  return new THREE.ShaderMaterial({
    fog: true,
    transparent,
    depthWrite: !transparent,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      #include <fog_pars_vertex>
      void main() {
        vec4 point = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          point = instanceMatrix * point;
        #endif
        vec4 mvPosition = modelViewMatrix * point;
        vNormal = normalMatrix * normal;
        vView = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      #include <fog_pars_fragment>
      void main() {
        vec3 n = normalize(vNormal);
        vec3 view = normalize(vView);
        float rim = 1.0 - max(dot(n, view), 0.0);
        float glint = pow(max(dot(n, normalize(view + vec3(-0.42, 0.50, 0.74))), 0.0), 52.0);
        ${body}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function shellGeometry() {
  const shell = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = shell.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const shade = new THREE.Color(0x9e566f);
  const edge = new THREE.Color(0xffdfad);
  const color = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    const rib = Math.cos(Math.atan2(x, z) * 11);
    const scallop = 1 + rib * r * 0.085;
    p.setXYZ(i, x * 1.24 * scallop * (0.89 + z * 0.17), y * 0.44 - rib * r * 0.06, z * scallop);
    color.copy(shade).lerp(edge, THREE.MathUtils.clamp(r * 0.78 + 0.12 * rib + 0.09, 0, 1));
    color.toArray(colors, i * 3);
  }
  shell.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  shell.rotateX(Math.PI);
  shell.translate(0, 0.47, 0);
  shell.computeVertexNormals();
  return shell;
}

function depthArrow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.moveTo(48, 15);
  ctx.lineTo(76, 49);
  ctx.lineTo(62, 49);
  ctx.lineTo(62, 76);
  ctx.lineTo(34, 76);
  ctx.lineTo(34, 49);
  ctx.lineTo(20, 49);
  ctx.closePath();
  ctx.strokeStyle = '#12475f';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#fff0b7';
  ctx.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  arrow.name = 'Pearl depth arrow';
  arrow.scale.setScalar(0.95);
  return arrow;
}

export function createTreasureScenery(heightAt) {
  const root = new THREE.Group();
  root.visible = false;

  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 18), glossyMaterial(`
    float sheen = 0.5 + 0.5 * cos(10.0 * rim + n.y * 2.8 + n.x * 2.1);
    vec3 nacre = mix(vec3(0.42, 0.65, 0.90), vec3(0.92, 0.55, 0.69), sheen);
    vec3 cream = vec3(1.0, 0.88, 0.61) * (0.73 + 0.24 * n.y);
    vec3 color = mix(cream, nacre, smoothstep(0.03, 0.73, rim) * 0.74);
    gl_FragColor = vec4(color + vec3(1.0, 0.95, 0.80) * glint * 1.6, 1.0);
  `));
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.67), new THREE.MeshStandardMaterial({
    color: 0x85ffdc, emissive: 0x26b8af, emissiveIntensity: 0.85, roughness: 0.36,
  }));
  const haloMaterial = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.48, depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.026, 8, 44), haloMaterial);
  halo.rotation.x = Math.PI / 2;

  const shellGeo = shellGeometry();
  const shellMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.70, side: THREE.DoubleSide, emissive: 0x372234, emissiveIntensity: 0.40,
  });
  const shells = LAKE_PEARLS.map((point, index) => {
    const shell = new THREE.Group();
    const bowl = new THREE.Mesh(shellGeo, shellMat);
    bowl.scale.set(0.86, 0.77, 0.80);
    const lid = new THREE.Mesh(shellGeo, shellMat);
    lid.position.set(0, 0.47, -0.55);
    lid.rotation.x = -0.87;
    lid.scale.set(0.84, 0.76, 0.76);
    shell.add(bowl, lid);
    shell.position.set(point.x, heightAt(point.x, point.z) + 0.04, point.z);
    const from = LAKE_PEARLS[index - 1] || TREASURE_BEACON;
    shell.rotation.y = Math.atan2(from.x - point.x, from.z - point.z);
    return shell;
  });

  const arrow = depthArrow();
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), glossyMaterial(`
    vec3 color = mix(vec3(0.22, 0.66, 0.76), vec3(0.63, 0.97, 1.0), rim);
    gl_FragColor = vec4(color + glint, 0.035 + 0.52 * pow(rim, 2.6) + glint * 0.70);
  `, true), 14);
  bubbles.frustumCulled = false;
  const marker = new THREE.Group();
  marker.add(pearl, beacon, halo);
  root.add(...shells, marker, bubbles, arrow);

  const pose = new THREE.Object3D();
  const levelColor = new THREE.Color(0x9dffe0);
  const depthColor = new THREE.Color(0xffdf8d);
  let lastTarget;
  let previous;
  function update(target, player, time) {
    const starting = target === TREASURE_BEACON;
    if (lastTarget !== target) {
      lastTarget = target;
      const index = LAKE_PEARLS.indexOf(target);
      previous = LAKE_PEARLS[index - 1] || TREASURE_BEACON;
      marker.position.set(target.x, target.y, target.z);
      pearl.visible = !starting;
      beacon.visible = starting;
      shells.forEach((shell, i) => { shell.visible = i === index; });
    }
    const depthError = target.y - player.y;
    const level = Math.abs(depthError) <= DEPTH_TOLERANCE;
    haloMaterial.color.copy(level ? levelColor : depthColor);
    halo.scale.setScalar(1 + Math.sin(time * 2.75) * 0.07);
    beacon.rotation.y = time * 1.1;

    arrow.visible = player.inWater && !level && Math.hypot(player.x - target.x, player.z - target.z) < 7;
    if (arrow.visible) {
      arrow.position.set(target.x, target.y + 0.86 + Math.sin(time * 3) * 0.08, target.z);
      arrow.material.rotation = depthError > 0 ? 0 : Math.PI;
    }

    for (let i = 0; i < bubbles.count; i++) {
      const inColumn = starting || i >= 9;
      if (inColumn) {
        const phase = (time * 0.35 + i * 0.29) % 1;
        const angle = i * 2.4 + time * 0.85;
        const distance = 0.58 + (i % 3) * 0.13;
        pose.position.set(target.x + Math.cos(angle) * distance,
          target.y - 1.20 + phase * 2.15, target.z + Math.sin(angle) * distance);
        pose.scale.setScalar(Math.sin(phase * Math.PI) * (0.11 + (i % 3) * 0.04) + 0.015);
      } else {
        const f = 0.13 + i * 0.085;
        const x = THREE.MathUtils.lerp(previous.x, target.x, f);
        const z = THREE.MathUtils.lerp(previous.z, target.z, f);
        const y = THREE.MathUtils.lerp(previous.y, target.y, f) - 0.28;
        pose.position.set(x, y + Math.sin(time * 1.9 + i) * 0.15, z);
        pose.scale.setScalar(0.10 + (i % 3) * 0.055);
      }
      pose.updateMatrix();
      bubbles.setMatrixAt(i, pose.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  }
  return { root, update };
}
