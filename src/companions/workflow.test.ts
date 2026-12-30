import { describe, expect, it } from 'vitest';
import { canBuild, createDraft, replacePhoto, stroke, usableName } from './workflow';
import { MASK_SIZE, six, type Draft, type Photo } from './types';

const photo=(n:number):Photo=>({src:'data:image/png;base64,'+n,width:640,height:520,
  mask:new Uint8Array(MASK_SIZE**2).fill(255),fingerprint:new Uint8Array()});

describe('confirmation and reshoots',()=>{
  it('requires all six independent photographs, checks and identity consent',()=>{
    const draft=createDraft('cat');
    const none=six(()=>null);
    expect(canBuild(draft,none,true)).toBe(false);
    draft.photos=six(photo);
    expect(canBuild(draft,none,true)).toBe(false);
    draft.checked=six(()=>true);
    expect(canBuild(draft,none,false)).toBe(false);
    expect(canBuild(draft,none,true)).toBe(true);
    expect(canBuild(draft,six(i=>i===2?'与左侧重复':null),true)).toBe(false);
  });
  it('only clears the affected slot and any stale face registration',()=>{
    const draft:Draft={...createDraft('dog'),photos:six(photo),checked:six(()=>true),face:{x:0,y:0,width:.5,height:.5}};
    const changed=replacePhoto(draft,2,photo(7));
    expect(changed.checked).toEqual([true,true,false,true,true,true]);
    expect(changed.face).toBe(draft.face);
    expect(changed.photos[3]).toBe(draft.photos[3]);
    expect(replacePhoto(changed,0,null).face).toBeUndefined();
    expect(replacePhoto(changed,5,null).face).toBeUndefined();
    expect(draft.checked[2]).toBe(true);
  });
  it('does not accept an empty or overlong name',()=>{
    expect(usableName('    ')).toBe(false);
    expect(usableName('  白袜子  ')).toBe(true);
    expect(usableName('一二三四五六七八九十猫')).toBe(false);
  });
  it('paints a continuous mask without altering the source array',()=>{
    const data=new Uint8Array(MASK_SIZE**2);
    stroke(data,{x:0,y:.5},{x:1,y:.5},.04,2,255);
    expect(data.slice(MASK_SIZE*128,MASK_SIZE*129).every(x=>x===255)).toBe(true);
    expect(data[0]).toBe(0);
    stroke(data,{x:.5,y:.5},{x:.5,y:.5},.04,2,0);
    expect(data[128*256+128]).toBe(0);
    expect(data[128*256+168]).toBe(255);
  });
});
