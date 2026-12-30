import { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { expect, it } from 'vitest';
import { strandCoverage } from './breedLocks';
import { createWebGLCat } from './scene';

it.each([
  ['cursor',true,false],
  ['software WebGL',false,true],
  ['software WebGL cursor',true,true],
] as const)('retains a sparse moving ragdoll coat in the %s',(_label,small,software)=>{
  const cat=createWebGLCat(small,software,'ragdoll');
  try {
    expect(cat.root.getObjectByName('guard-hairs')).toBeUndefined();
    for(const name of ['sculpt','cheeks','tail']) {
      const nap=cat.root.getObjectByName(name)?.getObjectByName('nap');
      expect(nap?.visible,name).toBe(!software);
    }
    let strands=0;
    for(const name of ['cheek-locks','ruff','plume']) {
      const mesh=cat.root.getObjectByName(name) as Mesh<InstancedBufferGeometry,ShaderMaterial>;
      expect(mesh,name).toBeInstanceOf(Mesh);
      expect(mesh.geometry.instanceCount).toBeGreaterThan(100);
      const coverage=strandCoverage(software?24:6);
      expect(mesh.material.uniforms.coverage?.value,name).toMatchObject({x:coverage.width,y:coverage.opacity});
      strands+=mesh.geometry.instanceCount;
    }
    expect(strands).toBeLessThan(19000);
    const plume=cat.root.getObjectByName('plume') as Mesh;
    if(software) {
      expect(strands).toBeLessThan(5800);
      expect(plume.geometry.getAttribute('position').count).toBeLessThanOrEqual(14);
    }
    const ruff=cat.root.getObjectByName('ruff')!;
    const root=plume.geometry.getAttribute('root');
    cat.animate('sit',1.12,0,0,1);
    expect(ruff.visible).toBe(true);
    const rest=root.getY(42);
    cat.animate('run',.42,0,0,1);
    expect(ruff.visible).toBe(false);
    expect(root.getY(42)).toBeGreaterThan(rest+.25);
    for(const attr of ['root','shoulder','middle','bend','tip']) {
      expect(plume.geometry.getAttribute(attr).array.every(Number.isFinite),attr).toBe(true);
    }
  } finally {cat.dispose();}
});

it('preserves the full ragdoll portrait and other breeds on their usual WebGL paths',()=>{
  const full=createWebGLCat(false,false,'ragdoll');
  const other=createWebGLCat(true,false,'snow');
  try {
    expect(full.root.getObjectByName('guard-hairs')).toBeInstanceOf(Mesh);
    expect(full.root.getObjectByName('nap')?.visible).toBe(true);
    expect(other.root.getObjectByName('nap')?.visible).toBe(true);
    const cheek=full.root.getObjectByName('cheek-locks') as Mesh<InstancedBufferGeometry>;
    expect(cheek.geometry.instanceCount).toBeGreaterThan(40000);
    for(const name of ['guard-hairs','cheek-locks','ruff','plume'])
      expect(other.root.getObjectByName(name)).toBeUndefined();
  } finally {
    full.dispose();
    other.dispose();
  }
});
