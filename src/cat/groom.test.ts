import { DataTexture, InstancedBufferGeometry, InstancedMesh, Mesh, ShaderMaterial } from 'three';
import { expect, it } from 'vitest';
import { createCat } from './rig';

it('shares the animated surface with the outer coat at both detail levels', () => {
  const counts: number[] = [];
  for (const small of [false,true]) {
    const cat = createCat(small);
    cat.animate('sit',0,0,0,1);
    for (const name of ['cheeks','fold','sculpt','tail']) {
      const skin = cat.root.getObjectByName(name) as Mesh;
      const down = skin.getObjectByName('nap') as InstancedMesh;
      expect(down, name).toBeInstanceOf(InstancedMesh);
      expect(down.count).toBeGreaterThan(1);
      expect(down.geometry).toBe(skin.geometry);
      expect((down.material as ShaderMaterial).uniforms).toBe((skin.material as ShaderMaterial).uniforms);
      if (name === 'cheeks') counts.push(down.count);
    }
    cat.animate('stretch',1,0,0,1);
    const body = cat.root.getObjectByName('sculpt') as Mesh;
    expect((body.getObjectByName('nap') as InstancedMesh).geometry.drawRange.count)
      .toBe(body.geometry.drawRange.count);
    cat.dispose();
  }
  expect(counts[0]).toBeGreaterThan(counts[1]);
});

it('anchors tapered guard hairs to the live skin and leaves eye and nose surfaces bare', () => {
  const cat = createCat();
  for (const pose of ['sit','walk','both','sleep'] as const) {
    cat.animate(pose,.46,0,0,1);
    for (const name of ['cheeks','fold','sculpt','tail']) {
      const skin = cat.root.getObjectByName(name) as Mesh;
      const hair = skin.getObjectByName('guard-hairs') as Mesh;
      expect(hair, name).toBeInstanceOf(Mesh);
      const geo = hair.geometry as InstancedBufferGeometry;
      expect(geo).toBeInstanceOf(InstancedBufferGeometry);
      expect(geo.instanceCount).toBeGreaterThan(1500);
      expect(geo.instanceCount).toBeLessThan(130000);
      if (name === 'sculpt' || name === 'tail') {
        expect(geo.getAttribute('anchor').array).toBe(skin.geometry.getAttribute('position').array);
      }
    }
    for (const name of ['nose','eye-left','eye-right']) {
      expect(cat.root.getObjectByName(name)?.getObjectByName('guard-hairs')).toBeUndefined();
    }
  }
  cat.dispose();
});

it('keeps the soft undercoat on a software renderer without the per-hair geometry', () => {
  const cat = createCat(false,false);
  cat.animate('sit',0,0,0,1);
  const face = cat.root.getObjectByName('cheeks')!;
  expect(face.getObjectByName('guard-hairs')).toBeUndefined();
  expect((face.getObjectByName('nap') as InstancedMesh).count).toBeGreaterThan(1);
  cat.dispose();
});

it('keeps individual fibres sharper across their width than along their length', () => {
  const cat = createCat();
  const skin = cat.root.getObjectByName('cheeks') as Mesh;
  const texture = (skin.material as ShaderMaterial).uniforms.flock.value as DataTexture;
  const { width, height, data } = texture.image;
  function change(dx: number, dy: number, channel: number) {
    let sum = 0;
    for (let y=2; y<height-2; y+=3) for (let x=2; x<width-2; x+=3) {
      const index = (y*width+x)*4+channel;
      sum += Math.abs(data![index] - data![index+4*(dy*width+dx)]);
    }
    return sum;
  }
  for (const [channel,x,y] of [[0,0,1],[1,1,1],[2,1,0],[3,1,-1]]) {
    expect(change(-y,x,channel)).toBeGreaterThan(1.9 * change(x,y,channel));
  }
  expect(texture.generateMipmaps).toBe(true);
  cat.dispose();
});
