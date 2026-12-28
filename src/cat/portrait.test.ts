import { expect, it } from 'vitest';
import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { createCat } from './rig';

// Bounds use the traced front view, with tolerance for the low-poly cursor LOD.
it.each([false,true])('retains folded ears, recessed eyes and a rounded tail at cursor LOD %s', small => {
  const cat = createCat(small);
  cat.animate('sit',0,0,0,1);
  const head = cat.root.getObjectByName('head')!;
  cat.root.updateMatrixWorld(true);
  for (const side of ['left','right']) {
    const ear = head.getObjectByName('ear-' + side)!;
    expect(ear.children).toHaveLength(1);
    const folded = ear.children[0] as Mesh;
    const bounds = new Box3().setFromBufferAttribute(folded.geometry.getAttribute('position'))
      .applyMatrix4(ear.matrix);
    expect(bounds.max.y).toBeLessThan(.81);
    expect(bounds.min.y).toBeGreaterThan(.07);
    expect(bounds.getSize(new Vector3()).z).toBeGreaterThan(.75);
    expect(folded.geometry.index!.count).toBeGreaterThan(2500);
    const eye = head.getObjectByName('eye-' + side) as Mesh;
    const open = new Box3().setFromBufferAttribute(eye.geometry.getAttribute('position'));
    const closed = new Box3().setFromBufferAttribute(eye.geometry.getAttribute('lid'));
    const center = open.getCenter(new Vector3());
    expect(Math.abs(center.x)).toBeCloseTo(67/170,2);
    expect(open.getSize(new Vector3()).y).toBeCloseTo(67/170,2);
    expect(closed.getSize(new Vector3()).y).toBeLessThan(.07);
  }
  const tail = cat.root.getObjectByName('tail-tip')!;
  expect(tail.position.x).toBeLessThan(-.7);
  expect(tail.position.y).toBeCloseTo(.32,1);
  cat.dispose();
});

it.each([false,true])('keeps the rolled ear rim clear of the temple as it twitches (cursor %s)', small => {
  const cat = createCat(small);
  const head = cat.root.getObjectByName('head')!;
  const cheek = head.getObjectByName('cheeks') as Mesh;
  const ray = new Raycaster();
  const probe = new Vector3(), direction = new Vector3();
  // Cast towards the face in head space so the rocking of the head does not
  // change the measurement. The lip sits just over halfway along the fold.
  for (const time of [0,.675,1.32]) {
    cat.animate('sit',time,0,0,1);
    cat.root.updateMatrixWorld(true);
    direction.set(0,0,-1).transformDirection(head.matrixWorld);
    for (const side of ['left','right']) {
      const leaf = head.getObjectByName('ear-'+side)!.children[0] as Mesh;
      const { uv, position } = leaf.geometry.attributes;
      for (const u of [.35,.417,.46]) {
        let nearest = Infinity, vertex = 0;
        for (let i=0; i<uv.count; ++i) {
          const d = (uv.getX(i)-u)**2 + (uv.getY(i)-.56)**2;
          if (d < nearest) { nearest = d; vertex = i; }
        }
        probe.fromBufferAttribute(position,vertex).applyMatrix4(leaf.matrixWorld);
        ray.set(probe.addScaledVector(direction,-1),direction);
        const hit = ray.intersectObject(cheek,false)[0];
        expect(hit?.distance,side+' ear at '+time).toBeGreaterThan(1.015);
      }
    }
  }
  cat.dispose();
});

it('eases the seated haunches into a walk when the pointer starts moving', () => {
  const cat = createCat(true);
  const body = cat.root.getObjectByName('sculpt') as Mesh;
  const width = () => {
    const bounds = new Box3();
    const position = body.geometry.getAttribute('position');
    const point = new Vector3();
    for (let i=0; i<body.geometry.drawRange.count; i++) {
      bounds.expandByPoint(point.fromBufferAttribute(position,body.geometry.index!.getX(i)));
    }
    return bounds.max.x - bounds.min.x;
  };
  cat.animate('sit',0,0,0,1);
  const atRest = width();
  cat.animate('walk',.01,0,0,.015);
  expect(Math.abs(width() - atRest)).toBeLessThan(.06);
  cat.animate('walk',.2,0,0,1);
  expect(width()).toBeLessThan(atRest - .25);
  cat.dispose();
});

it('keeps all four paws and the tail against the floor without clipping through it', () => {
  const cat = createCat();
  for (const t of [0,.4,1.2,2,2.9]) {
    cat.animate('sit',t,0,0,1);
    const tail = cat.root.getObjectByName('tail') as Mesh;
    const pos = tail.geometry.getAttribute('position');
    const ground = new Box3().setFromBufferAttribute(pos).min.y;
    expect(ground).toBeGreaterThanOrEqual(-.019);
    expect(ground).toBeLessThan(.014);
    const skin = cat.root.getObjectByName('sculpt') as Mesh;
    const p = skin.geometry.getAttribute('position');
    for (const paw of cat.paws) {
      let contact = Infinity;
      for (let i=0; i<skin.geometry.drawRange.count; i++) {
        const index = skin.geometry.index!.getX(i);
        if (Math.abs(p.getX(index)-paw.position.x)<.123 && Math.abs(p.getZ(index)-paw.position.z)<.15)
          contact = Math.min(contact,p.getY(index));
      }
      expect(contact).toBeCloseTo(0,1);
    }
  }
  cat.dispose();
});
