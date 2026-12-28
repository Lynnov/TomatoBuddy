import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createCat } from './rig';
import { cameraSlope, framing } from './stage';

it.each([true, false])('leaves room for both ears through a full head shake at any yaw (cursor %s)', small => {
  const cat = createCat(small, false);
  const { center, extent } = framing('dizzy');
  const point = new Vector3();
  const face = cat.root.getObjectByName('cheeks') as Mesh;
  const ears = ['left', 'right'].map(side => cat.root.getObjectByName('ear-' + side)!.children[0] as Mesh);
  let highest = 0;
  for (let i = 0; i < 32; i++) {
    cat.animate('dizzy', 2.35 + i * .025, 0, 0, 1);
    cat.root.updateMatrixWorld(true);
    for (const mesh of [face, ...ears]) {
      const position = mesh.geometry.getAttribute('position');
      for (let k = 0; k < position.count; k++) {
        point.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld);
        // Rotating the furthest point to the rear gives its highest screen Y.
        const h = (point.y - center + cameraSlope * Math.hypot(point.x, point.z)) / Math.hypot(1, cameraSlope);
        highest = Math.max(highest, h);
      }
    }
  }
  cat.dispose();
  expect(extent - highest).toBeGreaterThan(.055);
});
