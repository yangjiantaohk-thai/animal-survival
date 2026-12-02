import * as THREE from 'three';

export function createDewScenery(heightAt, reducedMotion, leafIcon) {
  const root = new THREE.Group();
  const drops = new THREE.Group();
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  const paint = (color, extra) => new THREE.MeshStandardMaterial({ color, ...extra });
  const leaf = paint(0x63973d, { roughness: 0.72 });
  const petal = paint(0xffeed5, { roughness: 0.66 });
  const gold = paint(0xffbb57, { roughness: 0.63 });
  function oval(parent, material, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const sprig = new THREE.Group();
    sprig.rotation.y = angle;
    root.add(sprig);
    oval(sprig, leaf, 0, 0.20, 0.28, 0.17, 0.05, 0.42).rotation.x = 0.53;
    if (i % 2 === 0) {
      const flower = new THREE.Group();
      flower.position.set(0, 0.40, 0.60);
      flower.rotation.x = 0.2;
      sprig.add(flower);
      for (let j = 0; j < 5; j++) {
        const a = j * Math.PI * 2 / 5;
        const p = oval(flower, petal, Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13, 0.07, 0.028, 0.14);
        p.rotation.y = a;
      }
      oval(flower, gold, 0, 0.024, 0, 0.084, 0.052, 0.084);
    }
  }
  const profile = [[0, 0], [0.19, 0.06], [0.31, 0.20], [0.32, 0.36], [0.25, 0.53], [0.11, 0.73], [0, 0.91]];
  const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 24);
  const dew = paint(0x83dcf0, { roughness: 0.28, metalness: 0.06, emissive: 0x235b72 });
  drops.add(new THREE.Mesh(shape, dew));
  oval(drops, paint(0xf1fdff, { emissive: 0x435667 }), -0.14, 0.45, 0.215, 0.059, 0.14, 0.04).rotation.z = -0.26;
  leafIcon.position.y = 1.85;
  root.add(drops, leafIcon);
  root.visible = false;
  return {
    root,
    update(target, collecting, time) {
      root.position.set(target.x, heightAt(target.x, target.z) + 0.06, target.z);
      leafIcon.visible = !collecting;
      drops.visible = collecting;
      drops.position.y = reducedMotion.matches ? 0.39 : 0.39 + Math.sin(time * 3) * 0.08;
    },
  };
}
