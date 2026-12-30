import { loadStudio } from './studio/package';
import { sampleFit } from './studio/studioFixture.testdata';
vi.mock('./studio/package',()=>({loadStudio:vi.fn()}));
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { it,expect,afterEach,vi,beforeEach } from 'vitest';
import { builtIns, SUKI, six, type PersonalPet, type Draft } from './types';
import { useCompanions, useFollower } from './useCompanions';
import * as library from './library';
import { prepareAsset } from './assets';

vi.mock('./library',()=>({
  readPet:vi.fn(), loadDraft:vi.fn(), getLibrary:vi.fn(), writeDraft:vi.fn(),
  savePet:vi.fn(), activatePet:vi.fn(), renamePet:vi.fn(), removePet:vi.fn()
}));
vi.mock('./assets',()=>({prepareAsset:vi.fn()}));
const puppy={id:'cookie',name:'曲奇',species:'dog'} as PersonalPet;
const index = {activeId:'suki',cards:[SUKI,puppy]};
const draft:Draft={species:'cat',checked:six(()=>false),photos:six(()=>null),name:'草稿'};
beforeEach(()=>{
  vi.stubGlobal('indexedDB',{});
  vi.mocked(library.getLibrary).mockResolvedValue(index);
  vi.mocked(library.loadDraft).mockResolvedValue({draft,revision:7});
  vi.mocked(library.readPet).mockResolvedValue(puppy);
  vi.mocked(library.writeDraft).mockResolvedValue();
  vi.mocked(library.activatePet).mockResolvedValue({...index,activeId:'cookie'});
  vi.mocked(prepareAsset).mockResolvedValue({avatar:'test'} as any);
});
afterEach(()=>{cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals();});

it('opens and follows every additional built-in without looking up a personal photo package',async()=>{
  const cards=[...builtIns,{...puppy,name:'布丁',example:true}];
  vi.mocked(library.getLibrary).mockResolvedValue({cards,activeId:'cloud'});
  vi.mocked(library.activatePet).mockImplementation(async activeId=>({cards,activeId}));
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  expect(result.current.active).toMatchObject({model:'cloud',pet:{id:'cloud',name:'云朵'}});
  const follower=renderHook(({id})=>useFollower(id),{initialProps:{id:'cloud'}});
  await waitFor(()=>expect(follower.result.current).toMatchObject({model:'cloud'}));
  await act(async()=>{expect(await result.current.select('pudding')).toBe(true);});
  expect(result.current.active).toMatchObject({model:'pudding',pet:{name:'布丁'}});
  expect(result.current.index.activeId).toBe('pudding');
  follower.rerender({id:'pudding'});
  await waitFor(()=>expect(follower.result.current).toMatchObject({model:'pudding'}));
  for(const id of ['snow','ragdoll','siamese','dachshund']) {
    await act(async()=>{expect(await result.current.select(id)).toBe(true);});
    expect(result.current.active).toMatchObject({model:id,asset:{avatar:expect.stringContaining(id+'.webp')}});
    follower.rerender({id});
    await waitFor(()=>expect(follower.result.current).toMatchObject({model:id}));
  }
  expect(library.readPet).not.toHaveBeenCalled();
  expect(prepareAsset).not.toHaveBeenCalled();
  expect(loadStudio).not.toHaveBeenCalled();
  await act(async()=>{expect(await result.current.select('cookie')).toBe(true);});
  expect(library.readPet).toHaveBeenCalledWith('cookie');
  expect(result.current.active).not.toHaveProperty('model');
});

it('does not flip the active selection when a pet cannot be decoded',async()=>{
  vi.mocked(prepareAsset).mockRejectedValueOnce(new Error('侧面损坏'));
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  await act(async()=>{expect(await result.current.select('cookie')).toBe(false);});
  expect(library.activatePet).not.toHaveBeenCalled();
  expect(result.current.active).toBeNull();
  expect(result.current.error).toContain('侧面损坏');
});

it('continues to highlight Suki after a broken startup package and a save-only action',async()=>{
  const broken={...index,activeId:'cookie'};
  vi.mocked(library.getLibrary).mockResolvedValueOnce(broken);
  vi.mocked(prepareAsset).mockRejectedValueOnce(new Error('损坏'));
  vi.mocked(library.savePet).mockResolvedValueOnce(broken);
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  await act(async()=>{await result.current.save({pet:{...puppy,id:'extra'},asset:{avatar:'test'} as any},false);});
  expect(result.current.active).toBeNull();
  expect(result.current.index.activeId).toBe('suki');
});

it('commits only after assets load and storage succeeds, and falls back on removal',async()=>{
  const {result}=renderHook(useCompanions);
  vi.mocked(library.removePet).mockResolvedValue({activeId:'suki',cards:[SUKI]});
  await waitFor(()=>expect(result.current.ready).toBe(true));
  await act(async()=>{expect(await result.current.select('cookie')).toBe(true);});
  expect(result.current.active?.pet.name).toBe('曲奇');
  vi.mocked(library.activatePet).mockRejectedValueOnce(new Error('空间不足'));
  await act(async()=>{expect(await result.current.select('suki')).toBe(false);});
  expect(result.current.active?.pet.name).toBe('曲奇');
  await act(async()=>{expect(await result.current.remove('cookie')).toBe(true);});
  expect(result.current.active).toBeNull();
});

it('retains the previous draft when saving an example and surfaces failed local writes',async()=>{
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  vi.mocked(library.savePet).mockResolvedValue(index);
  await act(async()=>{await result.current.save({pet:{...puppy,example:true},asset:{avatar:'test'} as any},false);});
  expect(library.savePet).toHaveBeenCalledWith(expect.objectContaining({example:true}),'test',false,undefined);
  expect(result.current.draft).toEqual(draft);
  vi.mocked(library.writeDraft).mockRejectedValueOnce(new Error('空间不足'));
  await act(async()=>{await result.current.updateDraft({...draft,name:'新名字'});});
  expect(result.current.draft?.name).toBe('新名字');
  expect(result.current.error).toMatch(/空间不足/);
});

it('ignores an obsolete cursor read even if it completes after switching back to Suki', async()=>{
  let finish:(value:PersonalPet)=>void=()=>{};
  vi.mocked(library.readPet).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
  const follower=renderHook(({id})=>useFollower(id),{initialProps:{id:'cookie'}});
  follower.rerender({id:'suki'});
  await act(async()=>{finish(puppy);});
  expect(follower.result.current).toBeNull();
});

it('recovers a transient follower read failure without changing the selected pet',async()=>{
  vi.mocked(library.readPet).mockRejectedValueOnce(new Error('读取超时'));
  const {result}=renderHook(()=>useFollower('cookie'));
  await waitFor(()=>expect(result.current?.pet.id).toBe('cookie'));
  expect(library.readPet).toHaveBeenCalledTimes(2);
  expect(library.activatePet).not.toHaveBeenCalled();
});

it('reports a persistent follower read failure and tries the same selection on request',async()=>{
  vi.mocked(library.readPet).mockRejectedValue(new Error('不可读取'));
  const report=vi.fn();
  const {result,rerender}=renderHook(({attempt})=>useFollower('cookie',attempt,report),{initialProps:{attempt:0}});
  await waitFor(()=>expect(report).toHaveBeenCalledWith('cookie'),{timeout:2000});
  expect(result.current).toBeNull();
  vi.mocked(library.readPet).mockResolvedValue(puppy);
  rerender({attempt:1});
  await waitFor(()=>expect(result.current?.pet.id).toBe('cookie'));
});

it('can still retrieve the draft if reading the role index fails',async()=>{
  vi.mocked(library.getLibrary).mockRejectedValueOnce(new Error('列表损坏'));
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  expect(result.current.draft).toEqual(draft);
  expect(result.current.error).toMatch(/列表损坏/);
});

it('never overwrites an unreadable draft without a successful retry',async()=>{
  vi.mocked(library.loadDraft).mockRejectedValueOnce(new Error('正在使用'));
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  expect(result.current.draftBlocked).toBe(true);
  await act(async()=>{expect(await result.current.updateDraft(draft)).toBe(false);});
  expect(library.writeDraft).not.toHaveBeenCalled();
  act(()=>result.current.retry());
  await waitFor(()=>expect(result.current.draftBlocked).toBe(false));
  expect(result.current.draft).toEqual(draft);
});

it('a pending explicit save cannot report success after a newer draft fails',async()=>{
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  let finish:()=>void=()=>{};
  vi.mocked(library.writeDraft).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}))
    .mockRejectedValueOnce(new Error('空间不足'));
  await act(async()=>{
    const first=result.current.updateDraft(draft);
    await Promise.resolve();
    const last=result.current.updateDraft({...draft,name:'第二份'});
    finish();
    expect(await first).toBe(false);
    expect(await last).toBe(false);
  });
  expect(result.current.draft?.name).toBe('第二份');
  expect(result.current.error).toMatch(/空间不足/);
});

it('restores a calibrated cat in both windows and leaves the draft available',async()=>{
  const {result}=renderHook(useCompanions);
  await waitFor(()=>expect(result.current.ready).toBe(true));
  const pet:PersonalPet={...puppy,species:'cat',fit:sampleFit()};
  const asset={avatar:'calibrated',study:{}} as any;
  vi.mocked(library.savePet).mockResolvedValue(index);
  vi.mocked(library.readPet).mockResolvedValue(pet);
  vi.mocked(loadStudio).mockResolvedValue(asset);
  await act(async()=>{expect(await result.current.save({pet,asset},false)).toBe(true);});
  expect(library.savePet).toHaveBeenCalledWith(pet,'calibrated',false,undefined);
  expect(result.current.draft).toEqual(draft);
  await act(async()=>{expect(await result.current.select('cookie')).toBe(true);});
  expect(result.current.active?.asset).toBe(asset);
  const follower=renderHook(()=>useFollower('cookie'));
  await waitFor(()=>expect(follower.result.current?.asset).toBe(asset));
  expect(prepareAsset).not.toHaveBeenCalled();
});
