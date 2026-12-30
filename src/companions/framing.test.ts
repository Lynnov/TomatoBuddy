import { expect, it } from 'vitest';
import { fitBody } from './framing';

const base=new Float32Array([-.2,0,0, .2,1,0, 0,.7,.2]);
it('preserves resting scale when the pose fits and shifts the crop gently before zooming out',()=>{
  const rest=fitBody(base,base,0,1,0,1,1,true);
  expect(rest).toEqual({x:0,y:.5,half:.5325});
  const pose=base.slice();
  pose[1]+=.12;
  pose[4]+=.12;
  const lifted=fitBody(base,pose,0,1,0,1,1,true);
  expect(lifted.half).toBeCloseTo(rest.half,5);
  expect(lifted.y).toBeGreaterThan(.57);
  expect(lifted.y).toBeLessThan(.62);
});

it('keeps fast turns, stretching ears and paws in frame on both canvas sizes',()=>{
  const pose=new Float32Array([-.24,-.07,.04, .25,1.12,0, .1,.6,.74]);
  for(const yaw of [-2,-.4,0,1.25,Math.PI])for(const pitch of [0,.033,.52,Math.PI/2]) {
    const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    for(const small of [true,false]) {
      const ratio=small?1:1.32;
      const {x,y,half}=fitBody(base,pose,sy,cy,sp,cp,ratio,small);
      for(let i=0;i<pose.length;i+=3){
        expect(Math.abs(cy*pose[i]+sy*pose[i+2]-x)).toBeLessThan(half*ratio*.98);
        expect(Math.abs(cp*(pose[i+1]-y)-sp*(cy*pose[i+2]-sy*pose[i]))).toBeLessThan(half*.98);
      }
    }
  }
});
