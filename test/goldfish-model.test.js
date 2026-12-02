import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { buildStorybookGoldfish } from '../src/goldfish-model.js';

test('the goldfish shares its mesh but bends its own tail while the face stays in place', (t) => {
  const originalDocument = globalThis.document;
  const context = Object.fromEntries(
    ['fillRect', 'beginPath', 'moveTo', 'quadraticCurveTo', 'stroke'].map((name) => [name, () => {}]),
  );
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });

  const fish = buildStorybookGoldfish();
  const other = buildStorybookGoldfish();
  const mesh = fish.body.children.find((child) => child.isSkinnedMesh);
  const otherMesh = other.body.children.find((child) => child.isSkinnedMesh);
  assert.equal(mesh.geometry, otherMesh.geometry);
  assert.notEqual(mesh.material, otherMesh.material);
  assert.notEqual(fish.rear, other.rear);

  const positions = mesh.geometry.attributes.position;
  const weight = mesh.geometry.attributes.skinWeight;
  let face = -1;
  let tail = -1;
  for (let i = 0; i < positions.count; i++) {
    assert.ok(Math.abs(weight.getX(i) + weight.getY(i) - 1) < 1e-6);
    if (positions.getZ(i) > 0.4) face = i;
    if (positions.getZ(i) < -0.55) tail = i;
  }
  assert.ok(face >= 0 && tail >= 0);
  function position(index) {
    return mesh.applyBoneTransform(index, new Vector3().fromBufferAttribute(positions, index));
  }
  fish.root.updateMatrixWorld(true);
  const faceBefore = position(face);
  const tailBefore = position(tail);
  fish.rear.rotation.y = 0.35;
  fish.root.updateMatrixWorld(true);
  assert.ok(position(face).distanceTo(faceBefore) < 1e-6);
  assert.ok(position(tail).distanceTo(tailBefore) > 0.1);
  assert.equal(other.rear.rotation.y, 0);
});
