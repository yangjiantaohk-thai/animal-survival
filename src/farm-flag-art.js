import * as THREE from 'three';
import { FARM_FLAGS } from './farm-flag-hunt.js';

export function createFarmFlagMarkers(heightAt, makeIcon, reducedMotion) {
  const root = new THREE.Group();
  const poleShape = new THREE.CylinderGeometry(0.055, 0.075, 2.6, 8);
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x805a36, roughness: 0.8 });
  const flagOutline = new THREE.Shape();
  flagOutline.moveTo(0, 0.55);
  flagOutline.lineTo(1.12, 0.30);
  flagOutline.lineTo(0.77, 0.08);
  flagOutline.lineTo(1.12, -0.16);
  flagOutline.lineTo(0, -0.34);
  flagOutline.closePath();
  const flagShape = new THREE.ShapeGeometry(flagOutline);
  const flags = FARM_FLAGS.map(({ x, z, color }) => {
    const marker = new THREE.Group();
    const pole = new THREE.Mesh(poleShape, poleMaterial);
    pole.position.y = 1.3;
    pole.castShadow = true;
    const flag = new THREE.Mesh(flagShape, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.65 }));
    flag.position.y = 1.95;
    const icon = makeIcon(color);
    icon.position.y = 3.25;
    marker.position.set(x, heightAt(x, z), z);
    marker.add(pole, flag, icon);
    marker.visible = false;
    root.add(marker);
    return { marker, flag };
  });
  root.visible = false;
  return {
    root,
    update(state, time) {
      root.visible = !!state;
      if (!state) return;
      flags.forEach(({ marker, flag }, index) => {
        marker.visible = state.finders[index] === null;
        if (marker.visible) flag.rotation.y = -0.26 + (reducedMotion.matches ? 0 : Math.sin(time * 2.8 + index) * 0.38);
      });
    },
  };
}
