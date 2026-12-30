import { Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createRaster, fiberStride, stride } from './raster';
import { createCat } from './rig';
import { createSoftwareView } from './software';
import { softwareRagdoll } from './softwareRagdoll';
import { createStage } from './stage';
import { local } from './surface';
import { ruffProfile } from './breedLocks';
import { cursorRenderSide } from '../domain/presets';

function output() {
  let pixels: ImageData;
  const context = {
    createImageData: (width: number, height: number) =>
      ({ width, height, data: new Uint8ClampedArray(4 * width * height) }),
    putImageData: (image: ImageData) => { pixels = image; },
  } as unknown as CanvasRenderingContext2D;
  const canvas = {getContext: () => context} as unknown as HTMLCanvasElement;
  return {canvas, context, read: () => pixels};
}

it('samples the same moving locks without loading the dense guard coat', () => {
  const cat = createCat(false, false, 'ragdoll', 24);
  const full = createCat(false, true, 'ragdoll');
  try {
    expect(cat.root.getObjectByName('guard-hairs')).toBeUndefined();
    for (const [name, attribute] of [['cheek-locks','anchor'], ['ruff','guide'], ['plume','hair']]) {
      const lock = cat.root.getObjectByName(name) as Mesh;
      expect(lock, name).toBeInstanceOf(Mesh);
      const sample = lock.geometry.getAttribute(attribute);
      const original = (full.root.getObjectByName(name) as Mesh).geometry.getAttribute(attribute);
      expect(sample.count).toBeGreaterThan(100);
      expect(sample.count).toBeLessThan(original.count / 10);
      expect(sample.array.slice(0,3)).toEqual(original.array.slice(0,3));
    }
    for (const side of ['left','right']) {
      const ear = cat.root.getObjectByName('pinna-'+side)!;
      expect(ear.children.some(o => o instanceof Mesh && o.material instanceof MeshBasicMaterial)).toBe(true);
    }
    const tail = cat.root.getObjectByName('plume') as Mesh;
    const shoulder = tail.geometry.getAttribute('shoulder');
    cat.animate('sit',1.12,0,0,1);
    const rest = new Vector3().fromBufferAttribute(shoulder,13);
    expect(cat.root.getObjectByName('ruff')!.visible).toBe(true);
    cat.animate('run',.5,0,0,1);
    expect(cat.root.getObjectByName('ruff')!.visible).toBe(false);
    expect(rest.distanceTo(new Vector3().fromBufferAttribute(shoulder,13))).toBeGreaterThan(.5);
  } finally {
    cat.dispose();
    full.dispose();
  }
});

it('tapers individual fibres and hides the part passing behind opaque skin', () => {
  const {context, read} = output();
  const raster = createRaster(context,32,32);
  expect(raster.fiber).toBeTypeOf('function');
  raster.clear();
  const points = new Float32Array(stride * 3);
  points.set([0,0,0,15,30,50]);
  points.set([31,0,0,15,30,50],stride);
  points.set([16,31,0,15,30,50],stride*2);
  raster.triangles(points,[0,1,2],3,null,null);
  // Screen x, y, camera z, radius, opacity and RGB at each knot.
  raster.fiber(new Float32Array([16,1,-1,2,.8,245,146,80, 16,29,1,0,.8,245,146,80]),2);
  raster.present();
  const red = (y:number) => read().data[(32*y+16)*4];
  expect(red(9)).toBe(15);
  expect(red(19)).toBeGreaterThan(120);
  expect(red(27)).toBeLessThan(red(19)*.6);
});

it('anchors the short ear fringe to the moving outer shell',()=>{
  const cat=createCat(false,false,'ragdoll',36);
  const locks=softwareRagdoll(cat.root);
  const raster=createRaster(output().context,576,576);
  try {
    const ear=cat.root.getObjectByName('pinna-left') as Mesh;
    const vertices=ear.geometry.getAttribute('position');
    const p=new Vector3();
    const inverse=new Matrix4();
    for(const pose of ['sit','sleep'] as const) {
      cat.animate(pose,1.12,0,0,1);
      cat.root.updateMatrixWorld(true);
      for(const name of ['cheek-locks','ruff','plume','pinna-right'])
        cat.root.getObjectByName(name)!.visible=false;
      inverse.copy(ear.matrixWorld).invert();
      const roots: Vector3[]=[];
      let maxKnots=0;
      raster.fiber=(points,count)=>{
        maxKnots=Math.max(maxKnots,count);
        roots.push(new Vector3(points[0]-288,288-points[1],points[2]).applyMatrix4(inverse));
      };
      locks.render(raster,new Matrix4(),1,288,288);
      expect(roots.length).toBeGreaterThan(40);
      expect(roots.length).toBeLessThan(450);
      expect(maxKnots).toBeLessThanOrEqual(4);
      for(let i=0;i<roots.length;i+=23) {
        let distance=Infinity;
        for(let j=0;j<vertices.count;j++)
          distance=Math.min(distance,p.fromBufferAttribute(vertices,j).distanceToSquared(roots[i]));
        expect(distance).toBeLessThan(1e-8);
      }
    }
  } finally {cat.dispose();}
});

it('tucks the long cheek and tail ends above the floor when sleeping',()=>{
  const cat=createCat(false,false,'ragdoll',24);
  const locks=softwareRagdoll(cat.root);
  try {
    const raster=createRaster(output().context,32,32);
    let lowest=Infinity;
    // With an identity view and unit scale, screen Y is negative world Y.
    raster.fiber=(points,count)=>{
      for(let i=0;i<count*fiberStride;i+=fiberStride)
        lowest=Math.min(lowest,-points[i+1]);
    };
    for(const turn of [-1.36,.23,2.81]) {
      cat.root.rotation.y=turn;
      cat.animate('sleep',1.12,0,0,1);
      cat.root.updateMatrixWorld(true);
      locks.render(raster,new Matrix4(),1,0,0);
    }
    expect(lowest).toBeGreaterThanOrEqual(0);
    expect(lowest).toBeLessThan(.08);
  } finally {cat.dispose();}
});

it('reduces the number of strokes on a compact canvas, independent of zoom changes',()=>{
  const cat=createCat(false,false,'ragdoll',36);
  const locks=softwareRagdoll(cat.root);
  try {
    cat.animate('sit',1.12,0,0,1);
    cat.root.updateMatrixWorld(true);
    const strokes=(side:number,scale:number)=>{
      const raster=createRaster(output().context,side,side);
      let calls=0;
      raster.fiber=()=>{calls++;};
      locks.render(raster,new Matrix4(),scale,side/2,side/2);
      return calls;
    };
    const small=strokes(312,70),large=strokes(576,130);
    expect(small).toBeGreaterThan(400);
    expect(small).toBeLessThan(.6*large);
    expect(strokes(312,45)).toBe(small);
  } finally {cat.dispose();}
});

it('places the software ruff tips on the same cubic profile as the full coat',()=>{
  const cat=createCat(false,false,'ragdoll',36);
  const locks=softwareRagdoll(cat.root);
  try {
    cat.animate('sit',1.12,0,0,1);
    cat.root.updateMatrixWorld(true);
    const ruff=cat.root.getObjectByName('ruff') as Mesh;
    cat.root.getObjectByName('plume')!.visible=false;
    cat.root.getObjectByName('cheek-locks')!.visible=false;
    const {guide}=ruff.geometry.attributes;
    const raster=createRaster(output().context,576,576);
    const tips:number[]=[];
    raster.fiber=(points,count)=>{
      if(tips.length<guide.count)tips.push(points[(count-1)*fiberStride]-288);
    };
    locks.render(raster,new Matrix4(),1,288,288);
    expect(ruffProfile).toBeDefined();
    for(let i=0;i<guide.count;i+=17) {
      const width=ruffProfile.rootSpread-ruffProfile.tipTaper;
      const x=guide.getX(i)+guide.getY(i)*width;
      const tip=ruffProfile.tipX+ruffProfile.tipSpan*x+ruffProfile.tipCurl*guide.getW(i);
      expect(tips[i]).toBeCloseTo(ruff.position.x+tip,4);
    }
  } finally {cat.dispose();}
});

it('renders the moving plume beneath the white fringe when the surfaces overlap',()=>{
  const cat=createCat(false,false,'ragdoll',36);
  const locks=softwareRagdoll(cat.root);
  try {
    cat.animate('sit',1.12,0,0,1);
    cat.root.updateMatrixWorld(true);
    const plume=cat.root.getObjectByName('plume') as Mesh;
    const first=plume.geometry.getAttribute('root').getX(0);
    const raster=createRaster(output().context,576,576);
    let firstRoot:number|undefined;
    raster.fiber=points=>{firstRoot??=points[0]-288;};
    locks.render(raster,new Matrix4(),1,288,288);
    expect(firstRoot).toBeCloseTo(first,4);
  } finally {cat.dispose();}
});

it('keeps the cursor coat while leaving the lifted paws visible at both follower sizes',()=>{
  const {canvas,read}=output();
  const view=createSoftwareView(canvas,true,'ragdoll');
  // CatView uses a single, stable 2x buffer at both 56 and 80 CSS pixels.
  view.resize(cursorRenderSide,cursorRenderSide,2);
  try {
    for(const pose of ['paw','other-paw','both'] as const) {
      view.draw({pose,yaw:0},1.12,1);
      const {width,height,data}=read();
      let face=0,tail=0;
      const pads=[0,0];
      for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4) {
        const a=data[i+3],r=data[i],g=data[i+1],b=data[i+2];
        if(a>8 && a<238) {
          if(y>.26*height && y<.49*height)face++;
          if(y>.65*height && y<.81*height && x>.59*width)tail++;
        }
        if(a>179 && y>.5*height && r>175 && r-g>46 && b>90 && b>=g-13)
          pads[x<.5*width?0:1]++;
      }
      expect.soft(face,pose).toBeGreaterThan(850);
      expect.soft(tail,pose).toBeGreaterThan(140);
      expect(pads.map(n=>n>90),pose).toEqual([pose!=='other-paw',pose!=='paw']);
    }
  } finally {view.dispose();}
});

it('softens both the jaw and the curled tail silhouette in the software portrait', () => {
  const {canvas, read} = output();
  const view = createSoftwareView(canvas,false,'ragdoll');
  view.resize(288,288,2);
  try {
    const fringe = (top:number,bottom:number,left=0) => {
      const {width,height,data} = read();
      let n=0;
      for(let y=Math.ceil(height*top);y<height*bottom;y++)
        for(let x=Math.ceil(width*left);x<width;x++) {
          const a=data[4*(width*y+x)+3];
          if(a>8 && a<238)n++;
        }
      return n;
    };
    const blueEyes=()=>{
      const {width,height,data}=read();
      let n=0;
      for(let i=0;i<4*width*Math.floor(height*.5);i+=4)
        if(data[i+3]>220 && data[i+2]-data[i]>55)n++;
      return n;
    };
    view.draw({pose:'sit',yaw:-26*Math.PI/180},1.12,1);
    expect(blueEyes()).toBeGreaterThan(100);
    expect.soft(fringe(.26,.49)).toBeGreaterThan(1250);
    expect.soft(fringe(.65,.81,.59)).toBeGreaterThan(270);
    view.draw({pose:'sit',yaw:154*Math.PI/180},1.12,1);
    // Nape locks are also visible from behind. The eyes must be hidden.
    expect(fringe(.26,.49)).toBeGreaterThan(1250);
    expect(blueEyes()).toBe(0);
  } finally {view.dispose();}
});

it('keeps the inner ruff against the chest in profile',()=>{
  const {canvas,read}=output();
  const view=createSoftwareView(canvas,false,'ragdoll');
  view.resize(288,288,2);
  try {
    view.draw({pose:'sit',yaw:-104*Math.PI/180},1.12,1);
    // Just above the lifted ends, an empty band between the chest and
    // the outside locks makes the ruff appear detached in profile.
    const {width,height,data}=read();
    let alpha=0,count=0;
    for(let y=Math.ceil(.58*height);y<.64*height;y++)
      for(let x=Math.ceil(.226*width);x<.25*width;x++) {
        alpha+=data[4*(y*width+x)+3];
        count++;
      }
    expect(alpha/count).toBeGreaterThan(125);
  } finally {view.dispose();}
});

it.each([
  ['chin', -26,0,103,250,286],
  ['nape',154,80,-85,211,248],
] as const)('softens the edge where the %s meets the neck',(_part,angle,u,z,first,last)=>{
  const {canvas,read}=output();
  const view=createSoftwareView(canvas,false,'ragdoll');
  const cat=createCat(false,false,'ragdoll');
  const stage=createStage(cat);
  const frame={pose:'sit' as const,yaw:angle*Math.PI/180};
  try {
    view.resize(288,288,2);
    view.draw(frame,1.12,1);
    stage.resize(288,288);
    stage.draw(frame,1.12,1);
    cat.root.updateMatrixWorld(true);
    stage.camera.updateMatrixWorld(true);
    const head=cat.root.getObjectByName('head')!;
    const {width,height,data}=read();
    let prev=0,edge=0;
    for(let level=first;level<=last;level+=2) {
      const v=local(u,level,z).applyMatrix4(head.matrixWorld).project(stage.camera);
      const x=Math.round(width*(1+v.x)/2), y=Math.round(height*(1-v.y)/2);
      let green=0;
      for(let i=-4;i<=4;i++)green+=data[4*(y*width+x+i)+1]/9;
      if(prev)edge=Math.max(edge,Math.abs(green-prev));
      prev=green;
    }
    expect(edge).toBeLessThan(14);
  } finally {
    cat.dispose();
    view.dispose();
  }
});
