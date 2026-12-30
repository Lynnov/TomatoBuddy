import {it,expect} from 'vitest';
import { verifyCoverage } from './shell';
import { validateProportions } from './assets';

const normals=(y:number)=>new Float32Array(Array.from({length:600},(_,i)=>i%3===1?y:i%3===2?Math.sqrt(1-y*y):0));
const colour=new Float32Array(800).fill(1);

it('returns an unsupported exposed patch to review but ignores a hidden underside',()=>{
  const unsupported=colour.slice();unsupported.fill(0,0,40);
  expect(()=>verifyCoverage(normals(0),colour)).not.toThrow();
  expect(()=>verifyCoverage(normals(0),unsupported)).toThrow(/遮挡|补拍/);
  expect(()=>verifyCoverage(normals(1),unsupported)).toThrow(/遮挡|补拍/);
  const under=normals(0);
  under.set(normals(-1).subarray(0,30));
  expect(()=>verifyCoverage(under,unsupported)).not.toThrow();
});

it('rejects strong profile and overhead contradictions without claiming to recognize identities',()=>{
  expect(()=>validateProportions([.78,1.42,1.52,.74,.53])).not.toThrow();
  expect(()=>validateProportions([1.06,.8,.81,1.05,1.07])).not.toThrow();
  expect(()=>validateProportions([.78,1.42,.62,.74,.53])).toThrow(/左侧.*右侧/);
  expect(()=>validateProportions([.78,1.42,1.52,1.5,.53])).toThrow(/正面.*背面/);
  expect(()=>validateProportions([.78,1.42,1.52,.74,1.84])).toThrow(/俯视/);
});
