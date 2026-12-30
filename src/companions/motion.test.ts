import { describe, expect, it } from 'vitest';
import { actions, type Pose } from '../cat/actions';
import { createMotion, motionState, poseVertices } from './motion';

describe('motion stays on existing vertices',() => {
  const base = new Float32Array([.19,.02,.27, -.19,.02,.27, .13,.9,.24, -.15,.83,.24, .14,.1,-.31, .34,.7,-.17]);
  const animate = (pose: Pose, species: 'dog'|'cat'='cat', t=.42) => {
    const out = new Float32Array(base.length);
    poseVertices(base,out,1,1,.46,motionState({pose,yaw:0},t,species),{x:0,z:0});
    return out;
  };
  it('matches the built-in and fitted rigs, responding on the mouse side in a frontal view',()=>{
    const left = animate('paw');
    expect(left[4]).toBeGreaterThan(left[1]+.04);
    const right = animate('other-paw');
    expect(right[1]).toBeGreaterThan(right[4]+.04);
  });
  it('keeps motion local to the surface for all interaction events',()=>{
    for(const action of Object.keys(actions) as Pose[]) {
      const p=animate(action);
      expect(p.length).toEqual(base.length);
      expect(p.every((v,i)=>Number.isFinite(v) && Math.abs(v-base[i])<.32)).toBe(true);
      expect(p).not.toEqual(animate(action,'cat',.76));
    }
  });
  it('has different rhythms for dogs and cats',()=>{
    expect(animate('run','cat')).not.toEqual(animate('run','dog'));
    expect(animate('pet','cat')).not.toEqual(animate('pet','dog'));
  });
  it('uses head reactions without lifting or peeling apart an undivided resting silhouette',()=>{
    function poseAt(pose:Pose) {
      const out=new Float32Array(base.length);
      poseVertices(base,out,1,1,.46,motionState({pose,yaw:0},.15,'dog'),null);
      return out;
    }
    for (const pose of ['both','paw','other-paw','drag','walk','run'] as Pose[]) {
      const out=poseAt(pose);
      expect(out[1]).toBeCloseTo(out[4],5);
      expect(out[2]).toBeCloseTo(base[2],5);
      expect(out[5]).toBeCloseTo(base[5],5);
    }
    // The same screen-side convention also applies to a nod.
    expect(poseAt('paw')[6]).toBeLessThan(poseAt('other-paw')[6]);
    expect(poseAt('both')[8]).not.toEqual(poseAt('sit')[8]);
  });
  it('moves the tip of a raised tail more than the hind paws',()=>{
    const points=new Float32Array([0,.86,-.49, 0,.02,-.42]),out=points.slice();
    poseVertices(points,out,1,1,.46,motionState({pose:'pet',yaw:0},.26,'cat'),{x:0,z:0});
    expect(Math.abs(out[0])).toBeGreaterThan(.02);
    expect(Math.abs(out[3])).toBeLessThan(.002);
  });
  it('eases pose changes and quick reversals but draws a reduced-motion view in one frame',()=>{
    const move=createMotion('cat');
    const rest={pose:'sit',yaw:0} as const,raised={pose:'paw',yaw:0} as const;
    move(rest,0,true);
    expect(move(raised,.03,false).left).toBeGreaterThan(0);
    const middle=move(raised,.08,false).left;
    expect(middle).toBeGreaterThan(.01);
    expect(middle).toBeLessThan(.065);
    expect(move(rest,.11,false).left).toBeGreaterThan(0);
    expect(move(rest,.4,false).left).toBe(0);
    expect(move(raised,.41,true)).toEqual(motionState(raised,.41,'cat'));
  });
  it('lets a measured hanging ear tip swing, independently of the cheek',()=>{
    const points=new Float32Array([.42,.48,.05, .25,.48,.05]);
    const out=points.slice(),still=points.slice();
    const motion={...motionState({pose:'sit',yaw:0},.03,'dog'),ear:.03};
    poseVertices(points,still,1,1,.37,motion,null);
    poseVertices(points,out,1,1,.37,motion,null,new Float32Array([1,0]));
    expect(Math.abs(still[2]-out[2])).toBeGreaterThan(.02);
    expect(out.slice(3)).toEqual(still.slice(3));
  });
});
