import { readBundle } from './studio/package';
import { sampleFit } from './studio/studioFixture.testdata';
vi.mock('./studio/package',()=>({readBundle:vi.fn()}));
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App';
import { angles, builtIns, slots, SUKI, type Draft, type PersonalPet, type Photo, type Slot } from './types';
import * as database from './library';
import { readPhoto } from './photos';
import { prepareAsset } from './assets';
import { Preview } from './Preview';
import {examplePhotos} from './guides';
vi.mock('./guides',()=>({builtInAvatar:(id:string)=>id+'.webp',guide:()=> 'sample.webp',examplePhotos:vi.fn()}));

let frameAvailable=true;
vi.mock('../components/CatView',async()=>{
  const {useEffect}=await import('react');
  return {CatView:({onPresented,yaw,pitch,detail}:{onPresented?:(ok:boolean)=>void;yaw:number;pitch?:number;detail?:boolean})=>{
    useEffect(()=>{onPresented?.(frameAvailable);},[onPresented,yaw,pitch,detail]);
    return <canvas/>;
  }};
});

vi.mock('./library',()=>({
  readPet:vi.fn(),loadDraft:vi.fn(),getLibrary:vi.fn(),writeDraft:vi.fn(),
  discardInvalidDraft:vi.fn(),
  savePet:vi.fn(),activatePet:vi.fn(),renamePet:vi.fn(),removePet:vi.fn(),
}));
vi.mock('./photos',()=>({
  readPhoto:vi.fn(),
  photoProblems:(photos:Array<Photo|null>)=>photos.map((p,i)=>p&&photos.slice(0,i).some(x=>x?.src===p.src)?'照片重复，请重新拍摄':null)
}));
vi.mock('./assets',async importOriginal=>{
  const m=await importOriginal<typeof import('./assets')>();
  return {...m,prepareAsset:vi.fn()};
});

const button=(name:string)=>screen.getByRole('button',{name});
const click=(name:string)=>fireEvent.click(button(name));
const mockPhoto=(id:string):Photo=>({width:480,height:480,src:'data:image/webp;base64,'+id,mask:new Uint8Array(65536).fill(255),fingerprint:new Uint8Array()});
beforeEach(()=>{
  frameAvailable=true;
  vi.stubGlobal('indexedDB',{});
  localStorage.clear();
  vi.mocked(database.getLibrary).mockResolvedValue({activeId:SUKI.id,cards:[SUKI]});
  vi.mocked(database.loadDraft).mockResolvedValue({draft:null,revision:0});
  vi.mocked(database.writeDraft).mockResolvedValue();
  vi.mocked(readPhoto).mockImplementation(async file=>mockPhoto(file.name));
  vi.mocked(prepareAsset).mockResolvedValue({face:{x:0,y:0,width:.8,height:.6},portraitAspect:1.333,
    registration:{n:8,front:new Uint8ClampedArray(256).fill(255),detail:new Uint8ClampedArray(256).fill(255)},
    textures:[],avatar:'data:image/webp;base64,YQ=='} as any);
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.resetAllMocks();});
async function enter() {
  click('打开我的伙伴');
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  click('添加伙伴');
}
async function upload(i:Slot,id:string=String(i)) {
  const file=new File(['view'],id,{type:'image/png'});
  await act(async()=>fireEvent.drop(button('选择'+angles[i]),{dataTransfer:{files:[file]}}));
}
it('opens the library from the timer and protects the built-in role',async()=>{
  render(<App/>);
  click('打开我的伙伴');
  expect(screen.getByRole('heading',{name:'我的伙伴'})).toBeInTheDocument();
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  expect(button('管理')).toBeDisabled();
  expect(screen.getByText('内置')).toBeInTheDocument();
  click('返回');
  expect(button('开始专注')).toBeInTheDocument();
});

it.each([
  ['tutu','图图','蓝白猫'],['snow','雪团','蓝眼白猫'],['ragdoll','绵绵','布偶猫'],
  ['siamese','摩卡','暹罗猫'],['dachshund','可可','腊肠狗'],
])('shows the resident portrait, species and name for %s',async(id,name,breed)=>{
  vi.mocked(database.getLibrary).mockResolvedValueOnce({activeId:id,cards:[...builtIns]});
  render(<App/>);
  click('打开我的伙伴');
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  const card=button('切换到'+name);
  expect(card).toHaveAttribute('aria-pressed','true');
  expect(card.querySelector('img')).toHaveAttribute('src',id+'.webp');
  expect(screen.getByText(new RegExp(breed))).toBeInTheDocument();
  expect(button('管理')).toBeDisabled();
  expect(database.readPet).not.toHaveBeenCalled();
});

it('keeps a private namesake separate from the built-in Tutu',async()=>{
  vi.mocked(database.getLibrary).mockResolvedValueOnce({activeId:'tutu',cards:[
    ...builtIns,{id:'private',name:'图图',species:'cat',avatar:'private-avatar.webp'},
  ]});
  render(<App/>);
  click('打开我的伙伴');
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  expect(button('切换到图图')).toHaveAttribute('aria-pressed','true');
  const photo=button('切换到图图（个人）');
  expect(photo).toHaveTextContent('个人');
  expect(photo.querySelector('img')).toHaveAttribute('src','private-avatar.webp');
  click('管理');
  expect(button('管理图图')).toBeDisabled();
  expect(button('管理图图（个人）')).toBeEnabled();
});

it('pages through saved companions and keeps older examples distinct from the residents',async()=>{
  vi.mocked(database.getLibrary).mockResolvedValueOnce({activeId:'cloud',cards:[
    ...builtIns,{id:'sample1',name:'云朵',species:'cat',example:true},
    {id:'sample2',name:'布丁',species:'dog',example:true},
  ]});
  render(<App/>);
  click('打开我的伙伴');
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  expect(button('切换到云朵')).toHaveAttribute('aria-pressed','true');
  expect(button('切换到云朵（照片示例）')).toHaveAttribute('aria-pressed','false');
  const strip=button('切换到云朵').parentElement!;
  Object.defineProperties(strip,{clientWidth:{value:340},scrollWidth:{value:427}});
  fireEvent.scroll(strip);
  expect(button('上一组伙伴')).toBeDisabled();
  click('下一组伙伴');
  expect(strip.scrollLeft).toBe(87);
  fireEvent.scroll(strip);
  expect(button('下一组伙伴')).toBeDisabled();
  click('上一组伙伴');
  expect(strip.scrollLeft).toBe(0);
  click('管理');
  expect(button('管理布丁')).toBeDisabled();
  expect(button('管理布丁（照片示例）')).toBeEnabled();
});

it('offers a retry before creating a role after a failed draft read',async()=>{
  vi.mocked(database.loadDraft).mockRejectedValueOnce(new Error('资料正在读取'));
  render(<App/>);
  click('打开我的伙伴');
  await screen.findByRole('button',{name:'重新读取'});
  expect(button('添加伙伴')).toBeDisabled();
  expect(database.writeDraft).not.toHaveBeenCalled();
  click('重新读取');
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  expect(screen.queryByRole('alert')).toBeNull();
});

it('does not lose the editor when Escape cannot save the draft',async()=>{
  render(<App/>);
  await enter();
  await upload(0);
  vi.mocked(database.writeDraft).mockRejectedValueOnce(new Error('空间不足'));
  fireEvent.keyDown(window,{key:'Escape'});
  expect(await screen.findByText(/暂存失败/)).toBeInTheDocument();
  expect(button('选择正面全身')).toHaveAttribute('data-filled','true');
  fireEvent.keyDown(window,{key:'Escape'});
  expect(await screen.findByRole('button',{name:'继续草稿'})).toBeInTheDocument();
});

it('keeps role selection available while protecting a corrupt draft until explicit confirmation',async()=>{
  const dog={id:'puppy',name:'米米',species:'dog' as const};
  vi.mocked(database.getLibrary).mockResolvedValue({activeId:SUKI.id,cards:[SUKI,dog]});
  vi.mocked(database.loadDraft).mockRejectedValueOnce(Object.assign(new Error('草稿损坏'),{code:'invalid-draft'}));
  render(<App/>);
  click('打开我的伙伴');
  await screen.findByText(/草稿损坏/);
  expect(button('切换到米米')).toBeEnabled();
  expect(button('管理')).toBeEnabled();
  expect(button('添加伙伴')).toBeDisabled();
  click('清除损坏草稿');
  expect(database.discardInvalidDraft).not.toHaveBeenCalled();
  click('确认清除');
  await waitFor(()=>expect(button('添加伙伴')).toBeEnabled());
  expect(database.discardInvalidDraft).toHaveBeenCalledOnce();
  expect(database.writeDraft).not.toHaveBeenCalled();
});

it('does not leave the editor with the last photo still on disk after clearing fails',async()=>{
  render(<App/>);
  await enter();
  await upload(0);
  vi.mocked(database.writeDraft).mockRejectedValue(new Error('写入失败'));
  click('选择正面全身');
  click('移除照片');
  click('暂存');
  await screen.findByText(/写入失败/);
  expect(button('选择正面全身')).toBeInTheDocument();
  vi.mocked(database.writeDraft).mockResolvedValue();
  click('返回');
  await screen.findByRole('button',{name:'添加伙伴'});
  expect(database.writeDraft).toHaveBeenLastCalledWith(null,1);
});

it('offers an explicit way back to the clock after persistent write failure without losing the last good draft',async()=>{
  render(<App/>);
  await enter();
  await upload(0);
  vi.mocked(database.writeDraft).mockRejectedValue(new Error('空间不足'));
  await upload(1);
  click('暂存');
  const leave=await screen.findByRole('button',{name:'不保存并返回计时页'});
  fireEvent.click(leave);
  click('继续编辑');
  expect(button('选择左侧全身')).toHaveAttribute('data-filled','true');
  click('不保存并返回计时页');
  const count=vi.mocked(database.writeDraft).mock.calls.length;
  click('放弃未存修改');
  expect(await screen.findByRole('button',{name:'打开我的伙伴'})).toBeInTheDocument();
  click('打开我的伙伴');
  click('继续草稿');
  expect(button('选择正面全身')).toHaveAttribute('data-filled','true');
  expect(button('选择左侧全身')).not.toHaveAttribute('data-filled','true');
  expect(database.writeDraft).toHaveBeenCalledTimes(count);
});

it('recovers the latest draft after a conflict and does not use the stale revision again',async()=>{
  render(<App/>);
  await enter();
  const conflict=Object.assign(new Error('其他窗口已更新或删除草稿'),{code:'draft-conflict'});
  vi.mocked(database.writeDraft).mockRejectedValueOnce(conflict);
  await upload(0);
  await screen.findByText(/其他窗口已更新/);
  click('不保存并返回计时页');
  click('放弃未存修改');
  click('打开我的伙伴');
  expect(button('添加伙伴')).toBeDisabled();
  const draft:Draft={species:'cat',name:'新版',checked:[false,false,false,false,false,false],
    photos:[null,mockPhoto('new'),null,null,null,null]};
  vi.mocked(database.loadDraft).mockResolvedValue({draft,revision:9});
  click('重新读取');
  await waitFor(()=>expect(button('继续草稿')).toBeEnabled());
  click('继续草稿');
  expect(button('选择正面全身')).not.toHaveAttribute('data-filled','true');
  expect(button('选择左侧全身')).toHaveAttribute('data-filled','true');
  click('暂存');
  await screen.findByRole('button',{name:'继续草稿'});
  expect(database.writeDraft).toHaveBeenCalledTimes(2);
  expect(database.writeDraft).toHaveBeenLastCalledWith(draft,9);
});

it('returns to the library with a reload option if the draft changes during delete',async()=>{
  const draft:Draft={species:'dog',name:'另一只',checked:[false,false,false,false,false,false],
    photos:[mockPhoto('old'),null,null,null,null,null]};
  vi.mocked(database.loadDraft).mockResolvedValue({draft,revision:5});
  render(<App/>);
  click('打开我的伙伴');
  await screen.findByRole('button',{name:'删除草稿'});
  click('删除草稿');
  vi.mocked(database.writeDraft).mockRejectedValueOnce(Object.assign(new Error('其他窗口已更新'),{code:'draft-conflict'}));
  click('确认删除');
  await waitFor(()=>expect(screen.queryByRole('button',{name:'确认删除'})).toBeNull());
  expect(button('重新读取')).toBeEnabled();
  expect(button('添加伙伴')).toBeDisabled();
  expect(screen.getByText(/其他窗口已更新/)).toBeInTheDocument();
});

it('locks duplicate repair and stale file pickers while switching to a separate example',async()=>{
  render(<App/>);
  await enter();
  await upload(0,'same');
  await upload(1,'same');
  let finish!:()=>void;
  vi.mocked(examplePhotos).mockImplementation(()=>new Promise(resolve=>{finish=()=>resolve(slots.map(i=>mockPhoto('sample'+i)) as PersonalPet['photos']);}));
  click('没有备好照片？试用猫咪示例');
  await waitFor(()=>expect(examplePhotos).toHaveBeenCalledOnce());
  expect(screen.getByRole('button',{name:/需重选/})).toBeDisabled();
  const old=vi.mocked(database.writeDraft).mock.calls.length;
  fireEvent.change(screen.getByLabelText('选择一张宠物照片'),{target:{files:[new File(['x'],'wrong')]}});
  await act(async()=>finish());
  expect(database.writeDraft).toHaveBeenCalledTimes(old);
  expect(vi.mocked(database.writeDraft).mock.calls.at(-1)?.[0]?.photos.filter(Boolean)).toHaveLength(2);
});

it('keeps the discard confirmation locked until its transaction finishes',async()=>{
  const draft:Draft={species:'cat',name:'阿布',checked:[true,true,true,true,true,true],photos:slots.map(i=>mockPhoto(String(i))) as Draft['photos']};
  vi.mocked(database.loadDraft).mockResolvedValue({draft,revision:7});
  let finish!:()=>void;
  vi.mocked(database.writeDraft).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  render(<App/>);
  click('打开我的伙伴');await screen.findByRole('button',{name:'删除草稿'});
  click('删除草稿');click('确认删除');
  await waitFor(()=>expect(database.writeDraft).toHaveBeenCalled());
  expect(button('取消')).toBeDisabled();
  expect(button('确认删除')).toBeDisabled();
  await act(async()=>finish());
  expect(screen.queryByRole('button',{name:'继续草稿'})).toBeNull();
});

it('writes an explicit selection of Suki after a broken previous choice fell back to it',async()=>{
  vi.mocked(database.getLibrary).mockResolvedValue({activeId:'lost',cards:[SUKI,{id:'lost',name:'点点',species:'cat'}]});
  vi.mocked(database.readPet).mockRejectedValueOnce(new Error('损坏'));
  vi.mocked(database.activatePet).mockResolvedValue({activeId:SUKI.id,cards:[SUKI]});
  render(<App/>);
  click('打开我的伙伴');
  await screen.findByText(/已暂用寿喜/);
  click('切换到寿喜');
  await waitFor(()=>expect(database.activatePet).toHaveBeenCalledWith(SUKI.id));
});

it('retains a manual alignment when the owner saves at the alignment step',async()=>{
  const draft:Draft={species:'cat',name:'阿布',checked:[true,true,true,true,true,true],photos:slots.map(i=>mockPhoto(String(i))) as Draft['photos']};
  vi.mocked(database.loadDraft).mockResolvedValue({draft,revision:7});
  render(<App/>);
  click('打开我的伙伴');
  await screen.findByRole('button',{name:'继续草稿'});
  click('继续草稿');click('核对资料');
  fireEvent.click(screen.getByRole('checkbox',{name:/同一只宠物/}));
  click('生成三维预览');
  const box=await screen.findByRole('group',{name:/拖动特写/});
  fireEvent.keyDown(box,{key:'ArrowRight',shiftKey:true});
  click('暂存');
  await screen.findByRole('button',{name:'继续草稿'});
  expect(vi.mocked(database.writeDraft).mock.calls.at(-1)?.[0]?.face?.x).toBeCloseTo(.03);
});

it('rejects a duplicate, keeps five sources, and requires each approval before generation',async()=>{
  render(<App/>);
  await enter();
  click('狗狗');
  expect(button('还差 6 张照片')).toBeDisabled();
  for(const i of slots) await upload(i,i===2?'1':String(i));
  expect(screen.getByText(/照片重复/)).toBeInTheDocument();
  expect(prepareAsset).not.toHaveBeenCalled();
  await upload(2,'right');
  click('核对资料');
  expect(button('生成三维预览')).toBeDisabled();
  for(const i of slots) {
    click('核对'+angles[i]);
    click('确认这个角度');
  }
  expect(button('生成三维预览')).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:/同一只宠物/}));
  expect(button('生成三维预览')).toBeEnabled();
  click('生成三维预览');
  await screen.findByText('对齐正脸');
  click('确认对齐');
  expect(button('取名并保存')).toBeDisabled();
  click('看对照');
  click('查看右侧全身');
  click('补拍这个角度');
  expect(button('还差 1 张照片')).toBeDisabled();
  await waitFor(()=>expect(vi.mocked(database.writeDraft).mock.calls.at(-1)?.[0]?.photos.filter(Boolean)).toHaveLength(5));
  const last=vi.mocked(database.writeDraft).mock.calls.at(-1)?.[0] as Draft;
  expect(last.checked).toEqual([true,true,false,true,true,true]);
  expect(last.species).toBe('dog');
});

it('keeps a running timer and its settings while switching from a restored draft',async()=>{
  const draft:Draft={species:'cat',name:'雪球',checked:[true,true,true,true,true,true],photos:slots.map(i=>mockPhoto(String(i))) as Draft['photos']};
  vi.mocked(database.loadDraft).mockResolvedValue({draft,revision:7});
  vi.mocked(database.savePet).mockImplementation(async pet=>({activeId:pet.id,cards:[SUKI,pet]}));
  render(<App/>);
  click('开始专注');
  click('打开我的伙伴');
  await screen.findByRole('button',{name:'继续草稿'});
  click('继续草稿');
  click('核对资料');
  fireEvent.click(screen.getByRole('checkbox',{name:/同一只宠物/}));
  click('生成三维预览');
  await screen.findByText('对齐正脸');
  click('确认对齐');
  click('看对照');
  for(const i of slots) {
    click('查看'+angles[i]);
    fireEvent.load(screen.getByAltText(angles[i]+'原照'));
  }
  fireEvent.click(screen.getByRole('checkbox',{name:/花纹和外形/}));
  click('取名并保存');
  click('保存并切换');
  await screen.findByRole('button',{name:'摸摸雪球'});
  expect(button('暂停')).toBeInTheDocument();
  expect((vi.mocked(database.savePet).mock.calls[0][0] as PersonalPet).photos).toEqual(draft.photos);
  click('切换迷你挂件');
  expect(button('摸摸雪球')).toBeInTheDocument();
});

function preview() {
  const retake=vi.fn();
  const pet={name:'小雪',species:'cat',id:'snow',photos:slots.map(i=>mockPhoto(String(i)))} as PersonalPet;
  render(<Preview companion={{pet,asset:{} as any}} retake={retake} next={vi.fn()}/>);
  return retake;
}

it('counts only actual side-by-side source and live render pairs',()=>{
  preview();
  for(const i of slots) click('查看'+angles[i]);
  expect(screen.getByRole('checkbox')).toBeDisabled();
  click('看对照');
  for(const i of slots) {
    click('查看'+angles[i]);
    if(i!==5)fireEvent.load(screen.getByAltText(angles[i]+'原照'));
  }
  expect(screen.getByRole('checkbox')).toBeDisabled();
  fireEvent.load(screen.getByAltText(angles[5]+'原照'));
  expect(screen.getByRole('checkbox')).toBeEnabled();
});

it('blocks confirmation on a portrait fallback and lets the user retry a live render',()=>{
  frameAvailable=false;
  preview();
  click('看对照');
  for(const i of slots) {
    click('查看'+angles[i]);
    fireEvent.load(screen.getByAltText(angles[i]+'原照'));
  }
  expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByText(/三维预览暂不可用/)).toBeInTheDocument();
  frameAvailable=true;
  click('重试预览');
  expect(screen.queryByText(/三维预览暂不可用/)).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox')).toBeDisabled();
});

it('retries the original as well as the 3D view and cannot reuse a failed comparison',()=>{
  preview();
  click('看对照');
  for(const i of slots) {
    click('查看'+angles[i]);
    fireEvent.load(screen.getByAltText(angles[i]+'原照'));
  }
  const check=screen.getByRole('checkbox');
  expect(check).toBeEnabled();
  fireEvent.click(check);
  const source=screen.getByAltText(angles[5]+'原照');
  fireEvent.error(source);
  expect(screen.getByText(/原照读取失败/)).toBeInTheDocument();
  expect(check).not.toBeChecked();
  expect(check).toBeDisabled();
  click('重试预览');
  const retry=screen.getByAltText(angles[5]+'原照');
  expect(retry).not.toBe(source);
  expect(check).toBeDisabled();
  fireEvent.load(retry);
  expect(check).toBeEnabled();
});


it('tracks the nearest photo when the model was rotated before comparison or retake',()=>{
  const retake=preview();
  for(let i=0;i<4;i++) click('向左转');
  expect(button('补拍背面')).toBeInTheDocument();
  click('看对照');
  expect(screen.getByRole('heading',{name:'背面全身'})).toBeInTheDocument();
  click('补拍这个角度');
  expect(retake).toHaveBeenCalledWith(3);
});

it('does not save a local package before six comparisons or replace a pending draft on import',async()=>{
  const draft:Draft={species:'dog',name:'豆豆',photos:[null,null,null,null,null,null],checked:[false,false,false,false,false,false]};
  vi.mocked(database.loadDraft).mockResolvedValue({draft,revision:7});
  const pet:PersonalPet={species:'cat',id:'local',name:'小星',fit:sampleFit(),
    face:{x:.2,y:.1,width:.45,height:.4},photos:slots.map(i=>mockPhoto(String(i))) as PersonalPet['photos']};
  vi.mocked(readBundle).mockResolvedValue({pet,asset:{avatar:'custom',study:{}} as any});
  vi.mocked(database.savePet).mockImplementation(async value=>({activeId:value.id,cards:[SUKI,value]}));
  render(<App/>);
  click('开始专注');
  click('打开我的伙伴');
  await screen.findByRole('button',{name:'继续草稿'});
  click('导入伙伴包');
  fireEvent.change(screen.getByLabelText('选择伙伴包'),{target:{files:[new File(['x'],'file.buddy')]}});
  await screen.findByRole('button',{name:'看对照'});
  expect(button('取名并保存')).toBeDisabled();
  click('看对照');
  for(const i of slots){
    click('查看'+angles[i]);
    fireEvent.load(screen.getByAltText(angles[i]+'原照'));
  }
  expect(database.savePet).not.toHaveBeenCalled();
  expect(prepareAsset).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox',{name:/核对六张/}));
  click('取名并保存');
  expect(screen.getByDisplayValue('小星')).toBeInTheDocument();
  click('保存并切换');
  await screen.findByRole('button',{name:'摸摸小星'});
  expect(database.savePet).toHaveBeenCalledWith(pet,'custom',true,undefined);
  expect(button('暂停')).toBeInTheDocument();
  click('打开我的伙伴');
  expect(button('继续草稿')).toBeEnabled();
  expect(database.writeDraft).not.toHaveBeenCalled();
});

it('allows retry after a bad package without storing or activating anything',async()=>{
  vi.mocked(readBundle).mockRejectedValueOnce(new Error('包内容错误'));
  render(<App/>);
  click('打开我的伙伴');
  await waitFor(()=>expect(button('导入伙伴包')).toBeEnabled());
  fireEvent.change(screen.getByLabelText('选择伙伴包'),{target:{files:[new File(['bad'],'f.buddy')]}});
  await screen.findByText('包内容错误');
  expect(button('重新选择')).toBeEnabled();
  click('返回');
  expect(button('导入伙伴包')).toBeEnabled();
  expect(database.savePet).not.toHaveBeenCalled();
  expect(database.activatePet).not.toHaveBeenCalled();
});
