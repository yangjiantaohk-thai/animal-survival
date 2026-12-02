import * as THREE from 'three';
import { FLIGHT_ROUTE } from './flight-course.js';

function hoop(radius, thickness, material) {
  return new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 8, 64), material);
}

function glintGeometry() {
  const sparkle = new THREE.Shape();
  sparkle.moveTo(0, 1);
  sparkle.lineTo(0.13, 0.19);
  sparkle.lineTo(0.70, 0);
  sparkle.lineTo(0.13, -0.19);
  sparkle.lineTo(0, -1);
  sparkle.lineTo(-0.13, -0.19);
  sparkle.lineTo(-0.70, 0);
  sparkle.lineTo(-0.13, 0.19);
  sparkle.closePath();
  return new THREE.ShapeGeometry(sparkle);
}

export function createFlightScenery(reducedMotion, { start, rings, radius } = FLIGHT_ROUTE, advanced = false) {
  const root = new THREE.Group();
  root.visible = false;
  const targetRing = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({
    color: advanced ? 0x6acde8 : 0xfbb633, roughness: 0.38, metalness: 0.22,
    emissive: advanced ? 0x227ca6 : 0xd57513, emissiveIntensity: 0.38,
  });
  const edge = new THREE.MeshBasicMaterial({ color: advanced ? 0xc0f6ff : 0xffdf7d });
  const glow = new THREE.MeshBasicMaterial({
    color: advanced ? 0x87e2ff : 0xffc861, transparent: true, opacity: 0.18, depthWrite: false,
  });

  // Keep the visible opening aligned with the scored crossing plane.
  targetRing.add(hoop(radius + 0.25, 0.25, gold), hoop(radius + 0.59, 0.055, glow));
  for (const side of [-1, 1]) {
    const rim = hoop(radius + 0.26, 0.063, edge);
    rim.position.z = side * 0.224;
    targetRing.add(rim);
  }

  const pose = new THREE.Object3D();
  const bolts = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.18), edge, 8);
  for (let i = 0; i < bolts.count; i++) {
    const a = (i / bolts.count) * Math.PI * 2;
    pose.position.set(Math.cos(a) * (radius + 0.52), Math.sin(a) * (radius + 0.52), 0);
    pose.rotation.z = a;
    pose.scale.set(1, 0.68, 1.8);
    pose.updateMatrix();
    bolts.setMatrixAt(i, pose.matrix);
  }
  targetRing.add(bolts);

  const glintShape = glintGeometry();
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xfff3bd, side: THREE.DoubleSide, transparent: true, opacity: 0.84, depthWrite: false,
  });
  const glints = Array.from({ length: 3 }, () => new THREE.Mesh(glintShape, glintMat));
  targetRing.add(...glints);

  const feedback = new THREE.Group();
  feedback.visible = false;
  const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffec9b, transparent: true, depthWrite: false });
  const passedRing = hoop(radius + 0.35, 0.13, flashMaterial);
  const sparks = new THREE.InstancedMesh(glintShape, glintMat.clone(), 12);
  sparks.frustumCulled = false;
  const sparkPose = new THREE.Object3D();
  feedback.add(passedRing, sparks);
  let crossedAt = -Infinity;

  function markCrossing(target, time) {
    crossedAt = time;
    feedback.position.set(target.x, target.y, target.z);
    feedback.rotation.y = target.yaw;
  }

  function updateCrossing(time, playing) {
    const elapsed = time - crossedAt;
    feedback.visible = playing && elapsed < 0.70;
    if (!feedback.visible) return;
    const f = elapsed / 0.70;
    const motion = !reducedMotion.matches;
    passedRing.scale.setScalar(motion ? 1 + f * 0.16 : 1);
    flashMaterial.opacity = (1 - f) * (motion ? 0.92 : 0.67);
    sparks.visible = motion;
    if (!motion) return;
    sparks.material.opacity = (1 - f) * 0.80;
    for (let i = 0; i < sparks.count; i++) {
      const a = i * Math.PI * 2 / sparks.count;
      const variation = 0.58 + 0.37 * Math.sin(i * 2.42) ** 2;
      const spread = radius + 0.44 + f * variation * 2.52;
      sparkPose.position.set(Math.cos(a) * spread, Math.sin(a) * spread + f * 0.55, Math.sin(i * 1.8) * f * 0.65);
      sparkPose.rotation.z = a - Math.PI / 2;
      sparkPose.scale.setScalar(variation * (0.63 - f * 0.34));
      sparkPose.updateMatrix();
      sparks.setMatrixAt(i, sparkPose.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }

  const beacon = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.96), gold);
  gem.scale.y = 1.36;
  beacon.add(gem, hoop(1.52, 0.07, edge));
  const lowerHalo = hoop(1.41, 0.08, glow);
  lowerHalo.rotation.x = Math.PI / 2;
  lowerHalo.position.y = -0.79;
  beacon.add(lowerHalo);

  const previewGeometry = new THREE.TorusGeometry(radius + 0.12, 0.11, 6, 48);
  const previewMaterial = new THREE.MeshBasicMaterial({
    color: 0xa9e9f1, transparent: true, opacity: 0.38, depthWrite: false,
  });
  const previews = rings.map(({ x, y, z, yaw }) => {
    const ring = new THREE.Mesh(previewGeometry, previewMaterial);
    ring.position.set(x, y, z);
    ring.rotation.y = yaw;
    return ring;
  });

  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a2, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const trail = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14), trailMat, 8);
  // The shared trail moves between legs and otherwise retains its first bounds.
  trail.frustumCulled = false;
  root.add(targetRing, beacon, trail, ...previews);

  let previousTarget;
  function update(target, time) {
    if (target !== previousTarget) {
      previousTarget = target;
      const index = rings.indexOf(target);
      const atBeacon = index < 0;
      targetRing.visible = !atBeacon;
      beacon.visible = atBeacon;
      trail.visible = !atBeacon;
      for (let i = 0; i < previews.length; i++) previews[i].visible = !atBeacon && i > index;
      if (atBeacon) beacon.position.set(target.x, target.y, target.z);
      else {
        targetRing.position.set(target.x, target.y, target.z);
        targetRing.rotation.y = target.yaw;
        const from = rings[index - 1] || start;
        const sideX = Math.cos(target.yaw);
        const sideZ = -Math.sin(target.yaw);
        for (let i = 0; i < trail.count; i++) {
          const f = 0.22 + Math.floor(i / 2) * 0.17;
          const offset = (i % 2 ? 1 : -1) * (1.6 + f * 0.7);
          pose.position.set(
            THREE.MathUtils.lerp(from.x, target.x, f) + sideX * offset,
            THREE.MathUtils.lerp(from.y, target.y, f) - 1.1,
            THREE.MathUtils.lerp(from.z, target.z, f) + sideZ * offset,
          );
          pose.rotation.set(0, target.yaw, 0);
          pose.scale.set(1, 0.77, 2.1);
          pose.updateMatrix();
          trail.setMatrixAt(i, pose.matrix);
        }
        trail.instanceMatrix.needsUpdate = true;
      }
    }

    gem.rotation.y = time * 1.24;
    beacon.rotation.y = time * 0.42;
    trailMat.opacity = 0.45 + Math.sin(time * 2) * 0.12;
    for (let i = 0; i < glints.length; i++) {
      const phase = time * 0.64 + i * Math.PI * 2 / glints.length;
      const distance = radius + 0.45;
      const glint = glints[i];
      glint.scale.setScalar(0.25 + (0.5 + Math.sin(time * 3 + i * 2) * 0.5) * 0.50);
      glint.position.set(Math.cos(phase) * distance, Math.sin(phase) * distance, 0);
    }
  }
  return { root, update, feedback, markCrossing, updateCrossing, clearCrossing() { crossedAt = -Infinity; } };
}
