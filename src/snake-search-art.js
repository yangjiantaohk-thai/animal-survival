import * as THREE from 'three';
import { SNAKE_REVEAL_RADIUS } from './snake-search.js';

export function createSnakeSearchScenery(heightAt, reducedMotion, startIcon, closeIcon) {
  const root = new THREE.Group();
  const grass = new THREE.Group();
  const bug = new THREE.Group();
  bug.visible = false;
  const blade = new THREE.Shape();
  blade.moveTo(-0.095, 0);
  blade.quadraticCurveTo(-0.24, 0.72, 0.24, 1.42);
  blade.quadraticCurveTo(0.11, 0.82, 0.095, 0);
  const leafGeometry = new THREE.ShapeGeometry(blade, 9);
  const leafPaints = [0x5b952f, 0x79ac3e, 0x9ebd4b, 0xbacb5c].map((color) => (
    new THREE.MeshStandardMaterial({ color, roughness: 0.82, side: THREE.DoubleSide })
  ));
  const leaves = Array.from({ length: 15 }, (_, i) => {
    const leaf = new THREE.Mesh(leafGeometry, leafPaints[i % leafPaints.length]);
    const angle = i * 2.4;
    const radius = 0.27 + (i % 4) * 0.14;
    leaf.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    leaf.rotation.y = angle;
    leaf.scale.set(1.1 + (i % 3) * 0.32, 0.9 + (i % 5) * 0.15, 1);
    grass.add(leaf);
    return leaf;
  });

  const sphere = new THREE.SphereGeometry(1, 18, 12);
  const black = new THREE.MeshStandardMaterial({ color: 0x322234, roughness: 0.65 });
  const red = new THREE.MeshStandardMaterial({ color: 0xed5334, roughness: 0.48 });
  function oval(material, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    bug.add(mesh);
  }
  oval(black, 0, 0, 0.27, 0.22, 0.20, 0.22);
  oval(black, 0, 0, -0.04, 0.36, 0.19, 0.40);
  for (const side of [-1, 1]) {
    oval(red, side * 0.125, 0.085, -0.06, 0.23, 0.23, 0.37);
    oval(black, side * 0.20, 0.277, -0.04, 0.071, 0.041, 0.075);
    oval(black, side * 0.13, 0.265, -0.23, 0.045, 0.032, 0.054);
  }
  startIcon.position.y = 2.35;
  root.add(grass, bug, startIcon, closeIcon);
  root.visible = false;

  return {
    root,
    update(target, searching, player, distance, time) {
      const still = reducedMotion.matches;
      const revealed = searching && distance <= SNAKE_REVEAL_RADIUS;
      const ground = heightAt(target.x, target.z);
      root.position.set(target.x, ground + 0.04, target.z);
      if (revealed && !bug.visible) {
        // Step out of the grass on the side the snake approached from.
        const yaw = Math.atan2(player.x - target.x, player.z - target.z);
        bug.position.x = Math.sin(yaw) * 1.05;
        bug.position.z = Math.cos(yaw) * 1.05;
        bug.rotation.y = yaw;
      }
      startIcon.visible = !searching;
      closeIcon.visible = revealed;
      bug.visible = revealed;
      if (revealed) {
        const edge = heightAt(target.x + bug.position.x, target.z + bug.position.z);
        const bounce = still ? 0 : Math.max(0, Math.sin(time * 6)) * 0.12;
        bug.position.y = edge - ground + 0.29 + bounce;
        closeIcon.position.set(bug.position.x, bug.position.y + 0.87, bug.position.z);
      }
      for (const [i, leaf] of leaves.entries()) {
        leaf.rotation.z = (i % 2 ? 1 : -1) * 0.14 + (still ? 0 : Math.sin(time * 5 + i * 0.6) * 0.29);
      }
    },
  };
}
