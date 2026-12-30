import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActiveCompanion } from './active';
import { Mark } from './Art';
import { type Companion, type PhotoAsset, prepareAsset } from './assets';
import { NameStep } from './NameStep';
import { Capture } from './Capture';
import { FaceAlignment } from './FaceAlignment';
import { PhotoEditor } from './PhotoEditor';
import { Preview } from './Preview';
import { Notice, PageTitle, Sheet } from './Controls';
import { examplePhotos } from './guides';
import { photoProblems, readPhoto } from './photos';
import {newPetId, angles, six, type Box, type Draft, type Photo, type Slot, type Six, type Species } from './types';
import type { PetLibrary } from './useCompanions';
import { createDraft, canBuild, replacePhoto, usableName } from './workflow';

type Step='upload'|'review'|'align'|'preview'|'name';
const titles={upload:'添加伙伴',review:'核对资料',align:'核对资料',preview:'预览伙伴',name:'保存伙伴'};
const previous:Record<Step,Step>={upload:'upload',review:'upload',align:'review',preview:'align',name:'preview'};

interface Props { library:PetLibrary; initial?:Draft; close:()=>void; activated:()=>void;reminder?:string;exit:()=>void }

export function Creator({library,initial,close,activated,reminder,exit}:Props) {
  const [draft,setDraft]=useState(()=>initial??createDraft('cat'));
  const current=useRef(draft);
  const touched=useRef(!!initial);
  const reading=useRef(new Set<Slot>());
  const changingSource=useRef(false);
  const placement=useRef<Box|null>(null);
  const recordPlacement=useCallback((box:Box|null)=>{placement.current=box;},[]);
  const [step,setStep]=useState<Step>('upload');
  const [example,setExample]=useState(false);
  const [verified,setVerified]=useState(false);
  const [edit,setEdit]=useState<Slot|null>(null);
  const [alert,setAlert]=useState('');
  const [failedExit,setFailedExit]=useState(false);
  const [abandon,setAbandon]=useState(false);
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState<Slot[]>([]);
  const [asset,setAsset]=useState<PhotoAsset|null>(null);
  const [switchTo,setSwitch]=useState<Species|null>(null);
  const [id]=useState(newPetId);
  const file=useRef<HTMLInputElement>(null);
  const selected=useRef<Slot>(0);
  const abort=useRef(new AbortController());
  useEffect(()=>{
    const controller=new AbortController();
    abort.current=controller;
    return ()=>controller.abort();
  },[]);
  const issues=useMemo(()=>photoProblems(draft.photos),[draft.photos]);
  const locked=busy || library.busy;
  const complete=canBuild(draft,issues,verified);
  const companion=useMemo<Companion|null>(()=>asset && complete ? {
    pet:{id,photos:draft.photos as Six<Photo>,face:asset.face,name:draft.name.trim(),species:draft.species,example},
    asset,
  } : null,[asset,draft,id,example,complete]);
  const phase=step==='upload'?0:step==='review'||step==='align'?1:2;

  function update(next:Draft) {
    setFailedExit(false);
    current.current=next;
    setDraft(next);
    if(!example) {
      touched.current=true;
      void library.updateDraft(next.photos.some(Boolean) || next.name ? next : null);
    }
  }
  function changePhoto(i:Slot,p:Photo|null,checked=false) {
    const before=current.current;
    const next=p===before.photos[i] ? {...before,checked:six(j=>before.checked[j])} : replacePhoto(before,i,p);
    next.checked[i]=checked;
    update(next);
    setVerified(false);
    setAsset(null);
    setAlert('');
  }
  function choose(i:Slot) {
    selected.current=i;
    file.current?.click();
  }
  function fail(e:unknown) {setAlert(e instanceof Error ? e.message : '处理失败，请重试。');}
  async function upload(i:Slot,files:FileList) {
    if (!files.length || example || locked || changingSource.current || reading.current.has(i)) return;
    if (files.length!==1) {setAlert('请给每个角度单独选择一张照片。');return;}
    const signal=abort.current.signal;
    reading.current.add(i);
    setEdit(null);
    setAlert('');
    setPending(old=>[...old,i]);
    try {
      const photo=await readPhoto(files[0],i,signal);
      if(!signal.aborted && !changingSource.current) changePhoto(i,photo);
    } catch(e) {
      if(!signal.aborted) fail(e);
    } finally {
      reading.current.delete(i);
      if(!signal.aborted) setPending(old=>old.filter(s=>s!==i));
    }
  }
  async function startExample() {
    if(locked || example || changingSource.current || reading.current.size)return;
    changingSource.current=true;
    const signal=abort.current.signal;
    setBusy(true); setAlert('');
    try {
      const saved=current.current;
      if(touched.current && !(await library.updateDraft(saved.photos.some(Boolean)||saved.name?saved:null))) return;
      if(signal.aborted)return;
      const photos=await examplePhotos(draft.species,signal);
      if(signal.aborted) return;
      const sample={...createDraft(draft.species),photos,name:draft.species==='cat'?'云朵':'布丁'};
      current.current=sample; setDraft(sample);setExample(true);
      setVerified(false);setAsset(null);setStep('review');
    } catch(e) {if(!signal.aborted)fail(e);}
    finally {if(!signal.aborted){changingSource.current=false;setBusy(false);}}
  }
  async function build() {
    if (!complete || locked) return;
    const signal=abort.current.signal;
    try {
      setBusy(true); setAlert('');
      const materials=await prepareAsset(draft.photos as Six<Photo>,draft.face);
      if (!signal.aborted) {setAsset(materials);setStep('align');}
    } catch(e) {if(!signal.aborted)fail(e);}
    finally {if(!signal.aborted)setBusy(false);}
  }
  async function leave(destination=close) {
    if (pending.length || locked) return;
    if(example || !touched.current) {destination();return;}
    if(step==='align' && !placement.current) {
      setAlert('特写偏离了脸部，请调整位置或返回核对后再暂存。');return;
    }
    setBusy(true);setAlert('');
    const snapshot=step==='align' && placement.current ? {...draft,face:placement.current} : draft;
    if(await library.updateDraft(snapshot.photos.some(Boolean)||snapshot.name?snapshot:null)) destination();
    else {setFailedExit(true);setBusy(false);}
  }
  function back() {
    setAlert('');
    if(step==='upload' || (step==='review' && example)) void leave();
    else setStep(previous[step]);
  }
  function selectSpecies(species:Species) {
    if (species===draft.species) return;
    if(draft.photos.some(Boolean)) setSwitch(species);
    else {current.current=createDraft(species);setDraft(current.current);}
  }
  const editing=edit===null?null:draft.photos[edit];
  return <>
    <PageTitle title={titles[step]} back={back} locked={locked || !!pending.length}
      reminder={reminder} resume={()=>void leave(exit)}>
      {example ? <span className="pet-badge">示例</span> :
        <button className="pet-soft petite" disabled={locked || !!pending.length} onClick={()=>void leave()}>暂存</button>}
    </PageTitle>
    {step!=='name' && <ol className="pet-steps" aria-label="创建进度">
      {['上传照片','核对资料','预览伙伴'].map((title,i)=>
        <li key={title} aria-current={i===phase?'step':undefined} data-done={i<phase}>
          <span>{i<phase ? <Mark name="check" size={13}/> : i+1}</span>{title}
        </li>)}
    </ol>}
    <Notice message={alert || library.error} close={library.draftBlocked?undefined:()=>{setAlert('');library.clearError();}}/>
    {(failedExit || library.draftBlocked) && !example &&
      <button className="pet-link" type="button" disabled={locked || !!pending.length}
        onClick={()=>setAbandon(true)}>不保存并返回计时页</button>}
    {(step==='upload'||step==='review') && <Capture draft={draft} example={example} review={step==='review'}
      disabled={locked || library.draftBlocked} verified={verified} waiting={pending} issues={issues}
      setVerified={setVerified} selectSpecies={selectSpecies}
      edit={i=>draft.photos[i] ? setEdit(i) : choose(i)}
      upload={upload} exampleStart={startExample}
      proceed={()=>{
        setAlert('');
        if(step==='upload') {
          if(draft.photos.every(Boolean) && !issues.some(Boolean)) setStep('review');
        } else void build();
      }}/>}
    {step==='align' && asset && <FaceAlignment asset={asset} retake={back} record={recordPlacement} accept={face=>{
      try {
        const aligned=face===asset.face ? asset : asset.realign(face);
        update({...draft,face});
        setAsset(aligned);setAlert('');
        setStep('preview');
      } catch(e) {fail(e);}
    }}/>}
    {step==='preview' && companion && <Preview companion={companion} next={()=>setStep('name')}
      retake={example ? undefined : i=>{
        changePhoto(i,null);
        setStep('upload');
        setAlert('请补拍'+angles[i]+'。其余五张照片已保留。');
      }}/>}
    {step==='name' && companion && <ActiveCompanion.Provider value={companion}>
      <NameStep value={draft.name} change={name=>update({...draft,name})} locked={locked}
        save={async activate=>{
          if (!usableName(draft.name) || !complete) return;
          if (await library.save(companion,activate)) {if(activate) activated();else close();}
        }}/>
    </ActiveCompanion.Provider>}
    <input type="file" aria-label="选择一张宠物照片" hidden ref={file} accept="image/jpeg,image/png,image/webp"
      onChange={e=>{
        if (e.target.files) void upload(selected.current,e.target.files);
        e.target.value='';
      }}/>
    {edit!==null && editing && <PhotoEditor key={edit} photo={editing} problem={issues[edit]} slot={edit} close={()=>setEdit(null)}
      reviewing={step==='review'} example={example}
      reselect={()=>choose(edit)}
      remove={()=>{changePhoto(edit,null);setEdit(null);setStep('upload');}}
      confirm={photo=>{
        changePhoto(edit,photo,step==='review');
        setEdit(null);
      }}/>}
    {abandon && <Sheet title="放弃未存的修改？" close={()=>setAbandon(false)} locked={locked}>
      <p>本次未能保存的照片和修改会丢失。已存入本机的草稿和伙伴不会改变。</p>
      <div className="pet-actions">
        <button type="button" className="pet-soft" onClick={()=>setAbandon(false)}>继续编辑</button>
        <button type="button" className="pet-soft danger" disabled={locked} onClick={()=>{
          library.abandonEdits();
          exit();
        }}>放弃未存修改</button>
      </div>
    </Sheet>}
    {switchTo && <Sheet title="切换宠物类型" close={()=>setSwitch(null)}>
      <p>已选照片会保留。请重新核对六个角度，确认它们都属于这只{switchTo==='cat'?'猫咪':'狗狗'}。</p>
      <div className="pet-actions">
        <button className="pet-soft" onClick={()=>setSwitch(null)}>取消</button>
        <button className="pet-primary" onClick={()=>{
          update({...draft,species:switchTo,checked:six(()=>false),face:undefined});
          setSwitch(null); setAsset(null); setVerified(false);
        }}>切换类型</button>
      </div>
    </Sheet>}
  </>;
}
