import { it,expect } from 'vitest';
import { Euler, Vector3 } from 'three';
import { sourceLens, sourceFace } from './camera';
import { createProfile } from './portrait';
import { sampleFit } from './studioFixture.testdata';
const capture={
  lens:[-.13,.23,.11,10,.178,.55,.43],
  head:[.195,.045,.21,-.11,3.124,2.09],
  stride:[0,0,0,0],
};
it('reprojects tracking points with the same head order, roll, pitch and vertical aspect as the rendered view',()=>{
  const a=.75,r=sourceLens(capture,a);
  const {lens:[yaw,pitch,roll,d,scale,x,y],head:[z,w,v,X,Y,Z]}=capture;
  const p=new Vector3(.24,-.14,.781);
  const t=p.clone().applyEuler(new Euler(v,z,w,'ZXY')).add(new Vector3(X,Y-2,Z));
  const b=t.applyEuler(new Euler(pitch,yaw,roll,'ZXY'));
  const uv=r.face(p);
  expect(uv[0]).toBeCloseTo(x+scale*d*b.x/(d-b.z),6);
  expect(uv[1]).toBeCloseTo(y-a*scale*d*b.y/(d-b.z),6);
});
it('preserves independent measured landmarks when camera calibration has a residual error',()=>{
  const f=sampleFit(),p=createProfile(f.skull);
  const project=sourceFace(p,f.front,.75,capture);
  for(const [i,x,y,z] of [[0,-p.center,0,p.eyeDepth],[2,p.center,0,p.eyeDepth],[4,0,-p.drop,p.noseDepth]]) {
    const uv=project.uv(new Vector3(x,y,z));
    expect(uv[0]).toBeCloseTo(f.front[i],6);
    expect(uv[1]).toBeCloseTo(f.front[i+1],6);
  }
});
