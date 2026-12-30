import { describe, expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { createCat } from './rig';
import { eye } from './softwarePaint';
import { Vector2 } from 'three';
import { actions, type Pose } from './actions';

const kittens=['snow','ragdoll','siamese'] as const;
const residents=[...kittens,'dachshund'] as const;
type Rig=ReturnType<typeof createCat>;
const mesh=(buddy:Rig,name:string)=>buddy.root.getObjectByName(name) as Mesh;
function extent(buddy:Rig,name:string) {
  const shape=mesh(buddy,name);
  const p=shape.geometry.getAttribute('position');
  const lo=new Vector3(Infinity,Infinity,Infinity),hi=lo.clone().negate(),q=new Vector3();
  for(let i=0;i<(name==='sculpt'?buddy.vertexCount:p.count);i++) {
    q.fromBufferAttribute(p,i).applyMatrix4(shape.matrixWorld);
    lo.min(q);hi.max(q);
  }
  return {lo,hi,size:hi.clone().sub(lo)};
}
describe('four new residents',()=>{
  it.each(residents)('keeps each %s software catchlight aligned with its own cornea',id=>{
    const rgb=new Uint8ClampedArray(4);
    const brightness=(u:number,side:number)=>{
      eye(rgb,0,u,.416,new Vector2(),0,id,side);
      return rgb[0]+rgb[1]+rgb[2];
    };
    expect(brightness(.051,1)).toBeGreaterThan(brightness(.051,-1)+130);
    expect(brightness(.287,-1)).toBeGreaterThan(brightness(.287,1)+130);
  });
  it.each(kittens)('keeps the carried fish at the lips and below the %s nose',id=>{
    const cat=createCat(false,false,id);
    try {
      for(const time of [.06,.28,.81]) {
        cat.animate('fish',time,.2,0,1);
        const fish=mesh(cat,'fish'),nose=mesh(cat,'nose');
        expect(fish.parent).toBe(nose.parent);
        const pos=nose.geometry.getAttribute('position');
        let lowest=Infinity;
        for(let i=0;i<pos.count;i++)lowest=Math.min(lowest,pos.getY(i));
        const top=fish.position.y+fish.children[0].scale.y*fish.scale.y;
        expect(lowest-top).toBeGreaterThan(.012);
        expect(lowest-top).toBeLessThan(.09);
      }
    } finally {cat.dispose();}
  });
  it('keeps the ragdoll paw pads in front of the ruff when waving',()=>{
    const cat=createCat(false,false,'ragdoll');
    try {
      for(const pose of ['paw','other-paw','both','drag'] as const)for(const time of [.04,.48,.71]) {
        cat.animate(pose,time,0,0,1);
        const raised=cat.paws.filter(p=>p.getObjectByName('pads')!.visible);
        expect(raised).toHaveLength(pose==='both'||pose==='drag'?2:1);
        for(const paw of raised)expect(paw.position.z).toBeGreaterThan(1.04);
      }
    } finally {cat.dispose();}
  });
  it.each(kittens)('seats the lower shell of each %s ear inside the skull',id=>{
    const cat=createCat(false,false,id);
    try {
      const pos=new Vector3();
      for(const pose of ['sit','run','sleep','pet'] as const)for(const t of [.21,.82,1.65]) {
        cat.animate(pose,t,.81,0,1);
        for(const side of ['left','right']) {
          const ear=mesh(cat,'pinna-'+side);
          const {position,uv}=ear.geometry.attributes;
          // The bases now reach different depths. The last two sections
          // of the pinna must stay buried, even when the hinge swivels.
          ear.updateMatrix();
          let edge=0,count=0,highest=-Infinity,lowest=Infinity;
          for(let i=0;i<position.count;i++) {
            if(uv.getY(i)<.82)continue;
            pos.fromBufferAttribute(position,i).applyMatrix4(ear.matrix).multiplyScalar(170);
            edge=Math.max(edge,Math.hypot(pos.x/146,pos.z/118));
            highest=Math.max(highest,pos.y);
            lowest=Math.min(lowest,pos.y);
            count++;
          }
          expect(count).toBeGreaterThan(250);
          expect(highest).toBeLessThan(46);
          expect(lowest).toBeGreaterThan(-48);
          expect(edge,side+' ear root, '+pose).toBeGreaterThan(.5);
          expect(edge,side+' ear root, '+pose).toBeLessThan(.9);
        }
      }
    } finally {cat.dispose();}
  });
  it.each(residents)('grounds all four %s feet and flexes the digits with the correct limb',id=>{
    const cat=createCat(false,false,id);
    try {
      cat.animate('sit',1.12,0,0,1);
      cat.root.updateMatrixWorld(true);
      const p=mesh(cat,'sculpt').geometry.getAttribute('position');
      for(const paw of cat.paws) {
        let flat=0;
        for(let i=0;i<cat.vertexCount;i++) {
          if(p.getY(i)>.005)continue;
          if(Math.hypot(p.getX(i)-paw.position.x,p.getZ(i)-paw.position.z)<.26)flat++;
        }
        expect(flat,paw.name).toBeGreaterThan(9);
        if(id==='dachshund') {
          const nails=paw.getObjectByName('nails')!;
          expect(nails.children).toHaveLength(4);
          expect(nails.visible).toBe(true);
        }
      }
      if(id==='dachshund') {
        cat.animate('paw',.33,0,0,1);
        for(const paw of cat.paws)expect(paw.getObjectByName('nails')!.visible).toBe(paw.name!=='front-left');
      }
    } finally {cat.dispose();}
  });
  it('drapes a seated ragdoll ruff from the chest and releases it for a stride',()=>{
    const cat=createCat(false,true,'ragdoll');
    const follower=createCat(true,false,'ragdoll');
    try {
      const ruff=mesh(cat,'ruff');
      expect(ruff).toBeInstanceOf(Mesh);
      expect(follower.root.getObjectByName('ruff')).toBeUndefined();
      cat.animate('sit',1.12,0,0,1);
      expect(ruff.visible).toBe(true);
      const height=ruff.position.y;
      cat.animate('both',1.12,0,0,1);
      expect(ruff.position.y).toBeLessThan(height);
      cat.animate('run',1.12,0,0,1);
      expect(ruff.visible).toBe(false);
      cat.animate('sit',1.12,0,0,1);
      expect(ruff.visible).toBe(true);
    }finally {cat.dispose();follower.dispose();}
  });

  it('keeps the ragdoll plume densely rooted along the outer curl',()=>{
    const cat=createCat(false,true,'ragdoll');
    try {
      cat.animate('sit',.21,0,0,1);
      const tail=mesh(cat,'tail');
      const {index,attributes:{position:p}}=tail.geometry;
      const a=new Vector3(),b=new Vector3();
      let widest=0;
      for(let i=0;i<index!.count;i+=3)for(let j=0;j<3;j++){
        const u=index!.getX(i+j),v=index!.getX(i+(j+1)%3);
        if(u===0||v===0)continue; // The closed base is inside the hips.
        widest=Math.max(widest,a.fromBufferAttribute(p,u).distanceTo(b.fromBufferAttribute(p,v)));
      }
      expect(widest).toBeGreaterThan(0);
      expect(widest).toBeLessThan(.112);
    } finally {cat.dispose();}
  });
  it.each(kittens)('%s has two mobile, cupped, upright ears and blue irises',id=>{
    const buddy=createCat(false,true,id);
    try {
      buddy.animate('sit',.21,0,0,1);
      buddy.root.updateMatrixWorld(true);
      const eyes=mesh(buddy,'eye-left');
      expect(eyes.material).toMatchObject({defines:{BLUE:1}});
      const pixel=new Uint8ClampedArray(4);
      eye(pixel,0,0,-.83,new Vector2(),0,id);
      expect(pixel[2]).toBeGreaterThan(pixel[0]+45);
      const head=extent(buddy,'cheeks');
      for(const side of ['left','right']) {
        const name='pinna-'+side;
        const ear=mesh(buddy,name);
        expect(ear.parent?.name).toBe('head');
        const box=extent(buddy,name);
        expect(box.hi.y).toBeGreaterThan(head.hi.y+.05);
        expect(box.size.z).toBeGreaterThan(.15);
        expect(ear.children.some(item=>item.name==='guard-hairs')).toBe(true);
        const rest=ear.quaternion.clone();
        buddy.animate('pet',.66,0,0,1);
        expect(ear.quaternion.angleTo(rest)).toBeGreaterThan(.035);
        buddy.animate('sit',.21,0,0,1);
      }
      buddy.animate('fish',.71,0,0,1);
      expect(mesh(buddy,'fish').visible).toBe(true);
    } finally {buddy.dispose();}
  });
  it('uses an unmarked white coat, a bicolor mane and dark points on three different silhouettes',()=>{
    const stats=kittens.map(id=>{
      const buddy=createCat(true,false,id);
      try {
        buddy.animate('sit',0,0,0,1);
        buddy.root.updateMatrixWorld(true);
        const c=mesh(buddy,'cheeks').geometry.getAttribute('color');
        const body=mesh(buddy,'sculpt').geometry.attributes;
        let mask=0,white=0,darkFeet=0;
        for(let k=0;k<c.count;k++) {
          if(c.getX(k)-c.getZ(k)>.065)mask++;
          if(c.getZ(k)>.79)white++;
        }
        for(let j=0;j<buddy.vertexCount;j++)
          if(body.position.getY(j)<.23 && body.color.getX(j)<.51)darkFeet++;
        return {mask,white,darkFeet,face:extent(buddy,'cheeks').size.x,
          plume:extent(buddy,'tail').size.y};
      } finally {buddy.dispose();}
    });
    const [snow,rag,siam]=stats;
    expect(snow.mask).toBe(0);
    expect(snow.darkFeet).toBe(0);
    expect(snow.white).toBeGreaterThan(rag.white);
    expect(rag.mask).toBeGreaterThan(150);
    expect(rag.plume).toBeGreaterThan(snow.plume+.09);
    expect(siam.plume).toBeLessThan(snow.plume);
    expect(siam.face).toBeLessThan(snow.face-.11);
    expect(siam.darkFeet).toBeGreaterThan(45);
  });
  it('plants a dachshund on short legs with a long back, a narrow tail and a projecting snout',()=>{
    const dog=createCat(true,false,'dachshund');
    try {
      dog.animate('sit',.24,0,0,1);
      dog.root.updateMatrixWorld(true);
      const fore=mesh(dog,'front-right').position,hind=mesh(dog,'hind-right').position;
      expect(fore.z-hind.z).toBeGreaterThan(1.97);
      expect(dog.haunch.y).toBeLessThan(.98);
      // At a side view the belly should clear the toes, like the design sheet.
      const waist=mesh(dog,'sculpt').geometry.attributes.position;
      let clearance=Infinity;
      for(let i=0;i<dog.vertexCount;i++) {
        if(Math.abs(waist.getZ(i))<.32) clearance=Math.min(clearance,waist.getY(i));
      }
      expect(clearance).toBeGreaterThan(.39);
      expect(clearance).toBeLessThan(.64);
      expect(extent(dog,'sculpt').size.z).toBeGreaterThan(3);
      expect(dog.tail.position.z).toBeLessThan(-1.79);
      expect(dog.tail.position.y).toBeGreaterThan(1.15);
      expect(mesh(dog,'nose').geometry.attributes.position.getZ(0)).toBeGreaterThan(1.12);
      const ear=mesh(dog,'drop-right');
      const q=ear.quaternion.clone();
      dog.animate('run',.47,0,0,1);
      expect(q.angleTo(ear.quaternion)).toBeGreaterThan(.045);
      dog.animate('fish',.57,0,0,1);
      expect(mesh(dog,'fish').visible).toBe(false);
    } finally {dog.dispose();}
  });
  it.each(residents)('%s forms a single connected skin without a spare paw in every pose',id=>{
    const buddy=createCat(true,false,id);
    try {
      for(const pose of Object.keys(actions) as Pose[]) {
        buddy.animate(pose,.32,0,0,1);
        const {index,drawRange}=mesh(buddy,'sculpt').geometry;
        const forest=Int32Array.from({length:buddy.vertexCount},(_,i)=>i);
        function find(x:number):number {
          while(x!==forest[x]) {forest[x]=forest[forest[x]];x=forest[x];}
          return x;
        }
        const edges=new Map<number,number>();
        for(let i=0;i<drawRange.count;i++) {
          const a=index!.getX(i),b=index!.getX(i%3===2?i-2:i+1);
          const k=Math.min(a,b)*forest.length+Math.max(a,b);
          edges.set(k,1+(edges.get(k)??0));
          forest[find(a)]=find(b);
        }
        expect(new Set(forest.map(find)).size,pose).toBe(1);
        expect([...edges.values()].every(n=>n%2===0),pose).toBe(true);
      }
    } finally {buddy.dispose();}
  });
});
