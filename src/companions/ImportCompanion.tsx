import { useEffect, useState } from 'react';
import { ActiveCompanion } from './active';
import type { Companion } from './assets';
import { Mark } from './Art';
import { Notice, PageTitle } from './Controls';
import { NameStep } from './NameStep';
import { Preview } from './Preview';
import type { PetLibrary } from './useCompanions';

interface ImportProps {
  file:File; library:PetLibrary; reminder?:string;
  choose:()=>void; close:()=>void; exit:()=>void; activated:()=>void;
}

export function ImportCompanion({file,library,reminder,choose,close,exit,activated}:ImportProps) {
  const [companion,setCompanion]=useState<Companion|null>(null);
  const [failure,setFailure]=useState('');
  const [naming,setNaming]=useState(false);
  const [name,setName]=useState('');
  useEffect(()=>{
    const read=new AbortController();
    setFailure('');
    setCompanion(null);
    setNaming(false);
    void import('./studio/package').then(m=>m.readBundle(file,read.signal)).then(result=>{
      if(read.signal.aborted)return;
      setName(result.pet.name);
      setCompanion(result);
    }).catch(reason=>{
      if(!read.signal.aborted)setFailure(reason instanceof Error?reason.message:'读取失败，请重新选择伙伴包。');
    });
    return ()=>read.abort();
  },[file]);
  const back=()=>{
    library.clearError();
    if(naming)setNaming(false);
    else close();
  };
  async function save(activate:boolean) {
    if(!companion || library.busy)return;
    const changed={...companion,pet:{...companion.pet,name:name.trim()}};
    if(await library.save(changed,activate)) {
      if(activate)activated();
      else close();
    }
  }
  return <>
    <PageTitle title={naming?'保存伙伴':companion?'核对'+companion.pet.name:'导入伙伴包'}
      locked={library.busy} back={back} reminder={reminder} resume={exit}/>
    <Notice message={failure||library.error}/>
    {failure?<button type="button" className="pet-soft" onClick={choose}>重新选择</button>:
      !companion?<div className="pet-explain" role="status"><Mark name="cube" size={22}/>
        <p>正在本机读取六张照片和模型数据…</p></div>:
      naming?<ActiveCompanion.Provider value={companion}>
        <NameStep value={name} change={setName} save={save} locked={library.busy}/>
      </ActiveCompanion.Provider>:
      <Preview companion={companion} next={()=>setNaming(true)}/>}
  </>;
}
