import { expect,it } from 'vitest';
import { softenTransitions, visibility } from './visibility';

it('fades sharp ray transitions without widening the visible region or contaminating other limbs',()=>{
  const raw=[new Float32Array([1,1,0,1,1,1])];
  const faces=new Uint32Array([0,1,2, 1,0,2, 3,4,5]);
  const [filtered]=softenTransitions(raw,faces);
  expect(filtered[0]).toBeLessThan(1);
  expect(filtered[0]).toBeGreaterThan(0);
  expect(filtered[2]).toBe(0);
  expect([...filtered.slice(3)]).toEqual([1,1,1]);
  expect([...raw[0]]).toEqual([1,1,0,1,1,1]);
});

it('prevents the head being stamped onto a tail or a second pair of feet',()=>{
  // Two points on exactly one front camera ray. The head is near, tail is far.
  const support=visibility(new Float32Array([0,.68,.42, 0,.68,-.43, .17,.02,.32, .17,.02,-.32]),1,1);
  expect(support[0][0]).toBe(1);
  expect(support[0][1]).toBe(0);
  expect(support[3][0]).toBe(0);
  expect(support[3][1]).toBe(1);
  expect(support[3][2]).toBe(0);
  expect(support[0][3]).toBe(0);
});

it('checks depth in both side cameras and the overhead camera',()=>{
  const weights=visibility(new Float32Array([.29,.87,.27,-.31,.87,.27,.29,.08,.27]),1,1);
  expect(weights[1][1]).toBe(0);
  expect(weights[2][0]).toBe(0);
  expect(weights[4][2]).toBe(0);
  expect(weights[4][0]).toBe(1);
});

it('checks the whole intervening triangle, including a paw hidden just behind it',()=>{
  const pos=new Float32Array([
    -.18,.2,.32, .21,.2,.32, 0,.6,.32,
    0,.38,.255, .245,.31,.25, .06,.38,.46,
  ]);
  const support=visibility(pos,1,1,new Uint32Array([0,1,2]));
  expect(support[0][3]).toBe(0);
  expect(support[0][4]).toBe(1);
  expect(support[0][5]).toBe(1);
  expect(support[3][5]).toBe(0);
  expect(support[3][3]).toBe(1);
});

it('keeps a neighbouring feature outside the occluder even at a steep edge',()=>{
  const pos=new Float32Array([
    -.25,.2,.34, 0,.2,.34, 0,.6,.34,
    .002,.38,-.12, -.002,.38,-.12
  ]);
  const support=visibility(pos,1,1,new Uint32Array([0,1,2]));
  expect(support[0][3]).toBe(1);
  expect(support[0][4]).toBe(0);
});
