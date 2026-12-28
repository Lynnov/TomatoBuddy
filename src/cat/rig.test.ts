import { describe, expect, it } from 'vitest';
import { Group, Mesh, Vector3 } from 'three';
import { createCat } from './rig';
import { actions } from './actions';

describe('Sukiyaki articulated model', () => {
  it('pushes a planted paw backwards and swings it forwards in the air', () => {
    const cat = createCat();
    const pawAt = (phase: number) => {
      cat.animate('walk', phase / 9, 0, 0, 1);
      return cat.root.getObjectByName('front-left')!.position.clone();
    };
    const lift = pawAt(0.3), land = pawAt(Math.PI - 0.3);
    const contact = pawAt(Math.PI + 0.3), push = pawAt(Math.PI * 2 - 0.3);
    expect(land.z).toBeGreaterThan(lift.z);
    expect(push.z).toBeLessThan(contact.z);
    expect(push.y).toBeLessThan(lift.y);
    expect(pawAt(0).z).toBeCloseTo(pawAt(2 * Math.PI).z);
    cat.dispose();
  });
  it('sculpts the torso, legs and paws as one closed surface in each pose', () => {
    const cat = createCat();
    for (const pose of Object.keys(actions)) {
      cat.animate(pose as keyof typeof actions, 0.36, 0, 0, 1);
      const body = cat.root.getObjectByName('sculpt') as Mesh;
      expect(body).toBeInstanceOf(Mesh);
      const { index, drawRange, attributes } = body.geometry;
      expect(drawRange.count).toBeGreaterThan(2000);
      const edges = new Map<number, number>();
      for (let i = 0; i < drawRange.count; i++) {
        const a = index!.getX(i), b = index!.getX(i % 3 === 2 ? i - 2 : i + 1);
        if (!Number.isFinite(attributes.position.getY(a))) throw new Error('Invalid vertex');
        const key = Math.min(a, b) * 65536 + Math.max(a, b);
        edges.set(key, 1 + (edges.get(key) ?? 0));
      }
      expect([...edges.values()].every(count => count % 2 === 0), pose).toBe(true);
    }
    cat.dispose();
  });
  it('has distinct poses with finite joint positions and mirrored paw controls', () => {
    const cat = createCat();
    const { root } = cat;
    expect(root).toBeInstanceOf(Group);
    const poses = new Set<string>();
    for (const pose of Object.keys(actions)) {
      cat.animate(pose as keyof typeof actions, 0.24, 0, 0, 1);
      root.updateMatrixWorld(true);
      const joints = ['head','front-left','front-right','hind-left','tail-tip'].map((name) => {
        const v = root.getObjectByName(name)!.getWorldPosition(new Vector3());
        expect(v.toArray().every(Number.isFinite)).toBe(true);
        return v;
      });
      if (pose === 'paw') expect(joints[1].y).toBeGreaterThan(joints[2].y + 0.6);
      if (pose === 'other-paw') expect(joints[2].y).toBeGreaterThan(joints[1].y + 0.6);
      if (pose === 'sleep') expect(joints[0].y).toBeLessThan(1.3);
      if (pose === 'both') expect(Math.min(joints[1].y, joints[2].y)).toBeGreaterThan(1);
      poses.add(JSON.stringify(joints.map(v => v.toArray().map(n => n.toFixed(3)))));
    }
    expect(poses.size).toBe(Object.keys(actions).length);
    cat.dispose();
  });

  it('advances the gait and moves the tail independently of the body', () => {
    const cat = createCat();
    const joint = (name: string) => cat.root.getObjectByName(name)!.getWorldPosition(new Vector3());
    cat.animate('walk', 0, 0, 0, 1);
    const paw = joint('front-left'), tail = joint('tail-tip');
    cat.animate('walk', 0.18, 0, 0, 1);
    expect(joint('front-left').distanceTo(paw)).toBeGreaterThan(0.15);
    expect(joint('tail-tip').distanceTo(tail)).toBeGreaterThan(0.05);
    cat.dispose();
  });
});
