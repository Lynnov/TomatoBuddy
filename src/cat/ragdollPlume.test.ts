import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createTail } from './tail';
import { createCat } from './rig';

it.each(['walk','run'] as const)('unrolls the seated plume into a %s without folding its distal half',pose=>{
  const cat=createCat(false,true,'ragdoll');
  try {
    const tail=cat.root.getObjectByName('tail') as Mesh;
    const position=tail.geometry.getAttribute('position');
    const point=new Vector3(),previous=new Vector3(),center=new Vector3();
    const delta=new Vector3(),tangent=new Vector3();
    // Measure the visible ring centres, including the original floor flattening.
    // The distal half spans 1.24 units seated and about .55 in a steady gait.
    for(let i=0;i<=14;i++) {
      const blend=1-Math.exp(-1000/60/72);
      cat.animate(i?pose:'sit',1.12+i/60,0,0,i?blend:1);
      let arc=0,bend=0;
      for(let ring=36;ring<=72;ring++) {
        center.set(0,0,0);
        const first=1+(ring-1)*48;
        for(let j=first;j<first+48;j++)center.add(point.fromBufferAttribute(position,j));
        center.divideScalar(48);
        if(ring>36) {
          delta.subVectors(center,previous);
          arc+=delta.length();
          if(ring>37)bend=Math.max(bend,tangent.angleTo(delta));
          tangent.copy(delta);
        }
        previous.copy(center);
      }
      const seated=(1-blend)**i;
      expect(arc,'length at frame '+i).toBeGreaterThan(.49+.65*seated);
      expect(bend,'bend at frame '+i).toBeLessThan(Math.PI/9);
    }
  } finally {cat.dispose();}
});

it('rests the broad part of the ragdoll tail on the floor, releasing it during a stride',()=>{
  const root=new Group();
  const material=new ShaderMaterial();
  const tail=createTail(root,material,false,'ragdoll');
  const mesh=root.getObjectByName('tail') as Mesh;
  const {position,uv}=mesh.geometry.attributes;
  const hip=new Vector3(0,.601,-.54);
  try {
    for(const sleep of [false,true])for(const t of [.16,.53,1.12,1.78,2.22]) {
      tail.animate(t,1,false,false,sleep,0,false,hip);
      let minimum=Infinity,first=1,last=0;
      for(let i=0;i<position.count;i++) {
        const y=position.getY(i);
        minimum=Math.min(minimum,y);
        if(y<.01) {
          first=Math.min(first,uv.getY(i));
          last=Math.max(last,uv.getY(i));
        }
      }
      expect(minimum).toBeGreaterThanOrEqual(0);
      expect(last-first).toBeGreaterThan(.24);
    }
    tail.animate(.82,1,true,false,false,0,false,hip.set(0,1.08,-.688));
    expect(tail.tip.position.y).toBeGreaterThan(2);
    let above=Infinity;
    for(let i=0;i<position.count;i++)above=Math.min(above,position.getY(i));
    expect(above).toBeGreaterThan(.9);
  } finally {mesh.geometry.dispose(); material.dispose();}
});

it('anchors curved locks to the moving ragdoll tail, including when raised',()=>{
  const cat=createCat(false,true,'ragdoll');
  try {
    const tail=cat.root.getObjectByName('tail') as Mesh;
    const plume=tail.getObjectByName('plume') as Mesh;
    expect(plume).toBeInstanceOf(Mesh);
    expect(plume.geometry.getAttribute('position').count).toBeGreaterThan(12);
    const roots=plume.geometry.getAttribute('root');
    const skin=tail.geometry.getAttribute('position');
    const p=new Vector3(),q=new Vector3();
    const previous=new Vector3();
    for(const pose of ['sit','walk','sleep','run','pet'] as const) {
      cat.animate(pose,1.12,0,0,1);
      p.fromBufferAttribute(roots,0);
      expect(p.distanceTo(previous)).toBeGreaterThan(.5);
      previous.copy(p);
      for(let i=0;i<roots.count;i+=31) {
        p.fromBufferAttribute(roots,i);
        let nearest=Infinity;
        for(let j=0;j<skin.count;j++)nearest=Math.min(nearest,p.distanceTo(q.fromBufferAttribute(skin,j)));
        expect(nearest).toBeLessThan(.06);
      }
    }
  } finally {cat.dispose();}
});

it('keeps the plume between the coat and cheek fringe without reordering on a turn',()=>{
  const cat=createCat(false,true,'ragdoll');
  try {
    const tail=cat.root.getObjectByName('tail')!;
    const plume=tail.getObjectByName('plume')!;
    const guard=tail.getObjectByName('guard-hairs')!;
    const coat=cat.root.getObjectByName('sculpt')!.getObjectByName('guard-hairs')!;
    const fringe=cat.root.getObjectByName('cheek-locks')!;
    const chest=cat.root.getObjectByName('ruff')!;
    cat.animate('sit',1.22,0,0,1);
    const seatedOrder=plume.renderOrder;
    for(let i=1;i<=4;i++)cat.animate('run',1.22+i/30,0,0,1-Math.exp(-1000/30/72));
    expect(cat.tail.position.z).toBeLessThan(0);
    expect(plume.renderOrder).toBeLessThan(fringe.renderOrder);
    expect(plume.renderOrder).toBeLessThan(chest.renderOrder);
    expect(guard.renderOrder).toBeLessThan(plume.renderOrder);
    expect(coat.renderOrder).toBeLessThan(plume.renderOrder);
    expect(plume.renderOrder).toBe(seatedOrder);
    cat.root.rotation.y=Math.PI;
    cat.animate('run',1.41,0,0,1);
    expect(plume.renderOrder).toBe(seatedOrder);
    cat.root.rotation.y=0;
    cat.animate('sit',1.53,0,0,1);
    expect(plume.renderOrder).toBe(seatedOrder);
  } finally {cat.dispose();}
});

it('casts a local contact shadow only while the curled plume touches down',()=>{
  const cat=createCat(false,true,'ragdoll');
  try {
    cat.animate('sit',1.12,0,0,1);
    const shadow=cat.root.getObjectByName('plume-contact');
    expect(shadow?.visible).toBe(true);
    cat.animate('run',.42,0,0,1);
    expect(shadow?.visible).toBe(false);
    cat.animate('sleep',1,0,0,1);
    expect(shadow?.visible).toBe(true);
  } finally {cat.dispose();}
});

it('reserves the plume for a full or explicitly sampled ragdoll coat',()=>{
  for(const [small,hairs,model] of [[true,true,'ragdoll'],[false,false,'ragdoll'],[false,true,'snow']] as const) {
    const cat=createCat(small,hairs,model);
    try {
      expect(cat.root.getObjectByName('tail')).toBeInstanceOf(Mesh);
      expect(cat.root.getObjectByName('tail-tip')).toBe(cat.tail);
      expect(cat.root.getObjectByName('plume')).toBeUndefined();
      expect(cat.root.getObjectByName('plume-contact')).toBeUndefined();
    } finally {cat.dispose();}
  }
});
