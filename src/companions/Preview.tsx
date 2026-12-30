import { useCallback, useEffect, useState } from 'react';
import { ActiveCompanion } from './active';
import { angles, slots, type Slot } from './types';
import type { Companion } from './assets';
import { Mark } from './Art';
import { labels } from './workflow';
import { Turntable } from './Controls';

interface PreviewProps {
  companion:Companion;
  retake?:(slot:Slot)=>void;
  next?:()=>void;
  back?:()=>void;
}

export function Preview({companion,retake,next,back}:PreviewProps) {
  const [compare,setCompare]=useState(false);
  const [slot,setSlot]=useState<Slot|undefined>(0);
  const [nearest,setNearest]=useState<Slot>(0);
  const [seen,setSeen]=useState<Slot[]>([]);
  const [reference,setReference]=useState<Slot|null>(null);
  const [rendered,setRendered]=useState<Slot|null>(null);
  const [failedView,setFailedView]=useState(false);
  const [failedSource,setFailedSource]=useState<Slot|null>(null);
  const [attempt,setAttempt]=useState(0);
  const [accepted,setAccepted]=useState(false);
  const current=slot??nearest;
  const sourceError=compare && failedSource===current;
  const failed=failedView || sourceError;
  const {pet}=companion;
  function view(i:Slot) {
    setSlot(i);
    if(i!==current) {setReference(null);setRendered(null);}
  }
  const presented=useCallback((ok:boolean)=>{
    setFailedView(!ok);
    if(!ok) {
      setAccepted(false);setRendered(null);
      if(compare)setSeen(was=>was.filter(i=>i!==current));
      return;
    }
    if(compare)setRendered(current);
  },[compare,current]);
  useEffect(()=>{
    if(compare && !failed && rendered===current && reference===current) {
      setSeen(was=>was.includes(current)?was:[...was,current]);
    }
  },[compare,failed,rendered,reference,current]);
  const canAccept=!failed && seen.length===6;
  return <ActiveCompanion.Provider value={companion}>
    {compare ? <>
      <div className="pet-subtitle">
        <h2>{pet.fit?labels[current]:angles[current]}</h2>
        <button className="pet-link" onClick={()=>setCompare(false)}><Mark name="spin" size={17}/>返回转身</button>
      </div>
      <div className="pet-compared">
        <figure><img key={attempt+'-'+current} src={pet.photos[current].src} alt={angles[current]+'原照'}
          onLoad={()=>{setReference(current);setFailedSource(null);}}
          onError={()=>{
            setReference(null);setFailedSource(current);setAccepted(false);
            setSeen(was=>was.filter(i=>i!==current));
          }}/>
          <figcaption>{pet.example?'示例照片':pet.fit?'随包照片':'上传原照'}</figcaption></figure>
        <figure><Turntable key={attempt} slot={current} compact onPresented={presented}/><figcaption>三维预览</figcaption></figure>
      </div>
    </> : <Turntable key={attempt} slot={slot} onPresented={presented} onRotate={degrees=>{
      const angle=Math.abs(degrees);
      setNearest(angle<45?0:angle>=135?3:degrees<0?1:2);
      setSlot(undefined);
    }}>
      <button className="pet-compare-toggle" onClick={()=>{
        view(current);setReference(null);setRendered(null);setCompare(true);
      }}><IconCompare/>看对照</button>
    </Turntable>}
    <div className="pet-tabs">
      {slots.map(i=><button type="button" key={i} onClick={()=>view(i)} aria-label={'查看'+angles[i]} aria-pressed={slot===i}>
        <span><img src={pet.photos[i].src} alt=""/>
          {seen.includes(i) && next && <i><Mark name="check" size={11}/></i>}</span>
        {labels[i]}
      </button>)}
    </div>
    {failed && <p role="alert" className="pet-small pet-mismatch">{sourceError?'原照读取失败。':'三维预览暂不可用。'}
      <button className="pet-link" onClick={()=>{setReference(null);setRendered(null);setAttempt(n=>n+1);}}>重试预览</button></p>}
    {next ? <>
      <p className="pet-small pet-center" aria-live="polite">{seen.length<6 ?
        (compare?'还需对照 '+(6-seen.length)+' 个角度，请核对眼睛、四肢和尾巴。':'点「看对照」逐一核对六张照片，还差 '+(6-seen.length)+' 张。') :
        '请左右转动，检查眼睛、四肢和尾巴是否重影或缺失。'}</p>
      <label className="pet-consent">
        <input type="checkbox" disabled={!canAccept} checked={accepted}
          onChange={e=>setAccepted(e.target.checked)}/>
        <span>{pet.fit?'我已核对六张照片，接受这版还原效果':'我已对照六张图，花纹和外形一致'}</span>
      </label>
      <div className="pet-actions pet-bottom">
        {retake && <button className="pet-soft" onClick={()=>retake(current)}><Mark name="camera"/>{compare?'补拍这个角度':'补拍'+labels[current]}</button>}
        <button className="pet-primary" disabled={!accepted || !canAccept} onClick={next}>取名并保存<Mark name="next" size={16}/></button>
      </div>
    </> : <>
      <p className="pet-small pet-center">{pet.example?'示例仅用于体验。':'移除伙伴会删除应用内的照片，保留原文件。'}</p>
      <button className="pet-soft pet-bottom" onClick={back}>返回伙伴列表</button>
    </>}
  </ActiveCompanion.Provider>;
}

function IconCompare() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 2v20"/>
  </svg>;
}
