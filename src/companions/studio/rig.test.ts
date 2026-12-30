import { expect, it } from 'vitest';
import { six } from '../types';
import { sampleFit } from './studioFixture.testdata';
import { study } from './colors';
import { makeStudioCat } from './rig';

const photo={width:24,height:24,data:new Uint8ClampedArray(24*24*4).fill(77)} as ImageData;
const texture=study(six(()=>photo),sampleFit());

it('returns both ear bases to their free positions after a photographed swivel',()=>{
  const cat=makeStudioCat(texture,true,false,true);
  const ears=cat.head.children.filter(o=>o.name.startsWith('pinna-'));
  const rest=ears.map(o=>o.position.clone());
  const capture={lens:[],head:[0,0,0,0,2.77,1.44],stride:[0,0,0,0],earBase:[-.119,.038,-.14]};
  cat.pose({pose:'sit',yaw:0,reference:4,capture},.41,1);
  expect(ears).toHaveLength(2);
  expect(ears[0].position.x-rest[0].x).toBeCloseTo(.119);
  expect(ears[1].position.x-rest[1].x).toBeCloseTo(-.119);
  cat.pose({pose:'sit',yaw:0},.41,1);
  expect(ears.map(o=>o.position)).toEqual(rest);
  cat.dispose();
});

it('does not re-upload unchanged torso hair roots while the eyes are moving',()=>{
  const cat=makeStudioCat(texture,false);
  const attr=cat.body.getObjectByName('guard hairs') as typeof cat.body;
  const version=()=>Reflect.get(attr.geometry.getAttribute('root'),'version');
  cat.pose({pose:'sit',yaw:.3},.2,1);
  const n=version();
  cat.pose({pose:'sit',yaw:.51,lookX:.42},.25,1);
  expect(version()).toBe(n);
  cat.pose({pose:'walk',yaw:.3},.25,1);
  expect(version()).toBeGreaterThan(n);
  cat.dispose();
});

it('allows each upper lid to cover the iris independently without moving its lower rim or squashing the other eye',()=>{
  const cat=makeStudioCat(texture,true,false,true);
  const bounds=(name:string)=>{
    const mesh=cat.head.getObjectByName(name) as typeof cat.body;
    const points=mesh.geometry.getAttribute('position');
    const y=Array.from({length:points.count},(_,i)=>points.getY(i));
    return [Math.min(...y),Math.max(...y)];
  };
  const capture={lens:[],head:[0,0,0,0,2.77,1.44],stride:[0,0,0,0],lids:[.37,0]};
  const rest=bounds('iris-r'),other=bounds('iris-l');
  cat.pose({pose:'sit',reference:1,capture,yaw:0},.3,1);
  expect(bounds('iris-r')[1]).toBeLessThan(rest[1]-.05);
  expect(bounds('iris-r')[0]).toBeCloseTo(rest[0],4);
  expect(bounds('iris-l')).toEqual(other);
  cat.pose({pose:'sit',yaw:0},.3,1);
  expect(bounds('iris-r')).toEqual(rest);
  cat.dispose();
});
