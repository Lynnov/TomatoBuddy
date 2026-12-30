import { describe, expect, it } from 'vitest';
import { createSculpt } from '../../cat/sculpt';
import { sampleFit } from './studioFixture.testdata';
import { bodyPose, buildSkin, studioBounds } from './body';
import { actions, type Pose } from '../../cat/actions';

const fit=sampleFit();
describe('measured cat articulation',()=>{
  it('retains exactly two front and two rear paws through every pose, with alternating contacts',()=>{
    for (const pose of Object.keys(actions) as Pose[]) {
      for(const time of [0,.193,.395,.621,.956]) {
        const state=bodyPose(fit,{pose,yaw:0},time);
        expect(state.legs.length).toBe(4);
        const points=state.legs.map(l=>l.paw);
        for(let i=0;i<4;i++) {
          for(let j=0;j<i;j++)expect(points[i].distanceTo(points[j])).toBeGreaterThan(.395);
          expect(points[i].y).toBeGreaterThan(.128);
        }
        expect(points.some(p=>p.y<.225)).toBe(true);
      }
    }
  });
  it('uses a longer stride, bent wrists and alternating grounded paws as speed increases',()=>{
    const reach=(pose:'walk'|'run')=>{
      const z:number[]=[];
      let bend=0;
      for(let i=0;i<128;i++){
        const {legs}=bodyPose(fit,{pose,yaw:0},i/108);
        const {paw,elbow,root}=legs[0];
        z.push(paw.z);
        bend=Math.max(bend,.5*(root.z+paw.z)-elbow.z);
        expect(legs.some(l=>l.paw.y<.22)).toBe(true);
      }
      expect(bend).toBeGreaterThan(.17);
      return Math.max(...z)-Math.min(...z);
    };
    const walk=reach('walk');
    expect(walk).toBeGreaterThan(.89);
    expect(reach('run')).toBeGreaterThan(walk*1.33);
  });
  it('keeps a single unbroken skin with four separate standing foot contacts',()=>{
    const skin=createSculpt(.073,studioBounds);
    const state=bodyPose(fit,{pose:'sit',yaw:0,standing:true},0);
    buildSkin(skin,fit,state,true);
    const mesh=skin.geometry, positions=mesh.getAttribute('position');
    const tri=mesh.index!.array;
    const seen=new Set<number>();
    const edges=new Map<number,number>();
    for(let i=0;i<mesh.drawRange.count;i+=3)for(let j=0;j<3;j++) {
      const a=tri[i+j],b=tri[i+((j+1)%3)];
      const id=Math.min(a,b)*skin.vertexCount+Math.max(a,b);
      edges.set(id,(edges.get(id)??0)+1);
    }
    expect(new Set(edges.values())).toEqual(new Set([2]));
    let orphan=0;
    for(let i=0;i<skin.vertexCount;i++) {
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      if(y>.24)continue;
      const foot=state.legs.findIndex(l=>Math.hypot(x-l.paw.x,z-l.paw.z)<.544);
      if(foot<0) orphan++;else seen.add(foot);
    }
    expect(orphan).toBe(0);
    expect(seen.size).toBe(4);
  });
});
