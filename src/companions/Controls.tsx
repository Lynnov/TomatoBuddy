import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { portraitAngle } from './types';
import { CatView } from '../components/CatView';
import { SukiyakiCatSvg } from '../components/SukiyakiCatSvg';
import { Mark, Meadow } from './Art';
import { usePet } from './active';
import type { Slot } from './types';

export function PageTitle({title,back,children,locked,reminder,resume}:{
  title:string;back:()=>void;children?:ReactNode;locked?:boolean;
  reminder?:string;resume?:()=>void;
}) {
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{
      if(e.key==='Escape' && !e.isComposing && !locked && !document.querySelector('dialog[open]')) {
        e.preventDefault();back();
      }
    };
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[back,locked]);
  return <header className="pet-title">
    <button type="button" className="icon-button" aria-label="返回" onClick={back} disabled={locked}><Icon name="back" size={21}/></button>
    <h1>{title}</h1>
    {reminder && <span role="status"><button type="button" className="pet-reminder" disabled={locked}
      aria-label={reminder+'，返回计时'} onClick={resume}>{reminder}<Mark name="right" size={13}/></button></span>}
    {children}
  </header>;
}

export function Sheet({title,close,children,locked}:{
  title:string;close:()=>void;children:ReactNode;locked?:boolean;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const label=useId();
  useEffect(()=>{
    const dialog=ref.current!;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open','');
    return ()=>dialog.close?.();
  },[]);
  return <dialog ref={ref} className="pet-sheet" aria-labelledby={label}
    onCancel={e=>{e.preventDefault();if(!locked) close();}}
    onClick={e=>{if(e.target===ref.current && !locked)close();}}>
    <div className="pet-sheet-inner">
      <header><h2 id={label}>{title}</h2>
        <button type="button" aria-label="关闭" className="icon-button" disabled={locked} onClick={close}><Mark name="x"/></button>
      </header>
      {children}
    </div>
  </dialog>;
}

export function Nickname({value,change}:{value:string;change:(s:string)=>void}) {
  return <label className="pet-nickname">伙伴昵称
    <span><input value={value} type="text" placeholder="给新伙伴取个名字" autoComplete="off"
      onChange={e=>change(Array.from(e.currentTarget.value).slice(0,10).join(''))}/>
      <small>{Array.from(value).length} / 10</small></span>
  </label>;
}

export function Notice({message,close}:{message:string;close?:()=>void}) {
  if(!message) return null;
  return <div role="alert" className="pet-notice">
    <Mark name="warn" size={16}/><span>{message}</span>
    {close && <button type="button" onClick={close} aria-label="关闭提示"><Mark name="x" size={15}/></button>}
  </div>;
}

export const viewAngles=[0,-90,90,180,180,0];
export function Turntable({children,meadow=false,slot,onRotate,compact=false,onPresented}:{
  children?:ReactNode; meadow?:boolean; slot?:Slot; onRotate?:(degrees:number)=>void;compact?:boolean;
  onPresented?:(ok:boolean)=>void;
}) {
  const pet=usePet();
  const [angle,setAngle]=useState(portraitAngle(pet.id));
  const drag=useRef<{x:number;angle:number}|null>(null);
  const yaw=slot===undefined ? angle : viewAngles[slot];
  const rotate=(to:number)=>{
    const degrees=Math.round((to%360+540)%360-180);
    setAngle(degrees);
    onRotate?.(degrees);
  };
  if(compact) return <div className="pet-scene pet-scene-small">
    <div className="pet-orbit">
      <CatView pose="sit" yaw={yaw*Math.PI/180} pitch={slot===4?Math.PI/2:0}
        detail={slot===5} reference={slot} fallback={null} onPresented={onPresented} referenceView/>
    </div>
  </div>;
  return <div className={'pet-scene'+(compact?' pet-scene-small':'')+(meadow?' pet-meadow':'')}>
    {meadow && <Meadow/>}
    <div className="pet-orbit" role="slider" tabIndex={0} aria-label={'旋转'+(pet.name||'新伙伴')}
      aria-valuenow={yaw} aria-valuemin={-180} aria-valuemax={180}
      aria-valuetext={slot===4?'俯视':slot===5?'正脸特写':yaw+' 度'}
      onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={x:e.clientX,angle:yaw};
      }}
      onPointerMove={e=>{
        if(drag.current && Math.abs(e.clientX-drag.current.x)>2) rotate(drag.current.angle+1.35*(e.clientX-drag.current.x));
      }}
      onLostPointerCapture={()=>{drag.current=null;}}
      onKeyDown={e=>{
        if (e.key==='ArrowLeft') rotate(yaw-15);
        else if(e.key==='ArrowRight') rotate(yaw+15);
        else if(e.key==='Home') rotate(0);
        else return;
        e.preventDefault();
      }}>
      <CatView pose="sit" yaw={yaw*Math.PI/180} pitch={slot===4?Math.PI/2:slot===undefined?.035:0}
        detail={slot===5} fallback={<SukiyakiCatSvg/>} onPresented={onPresented}/>
    </div>
    {!compact && <>
      <button type="button" className="pet-turn pet-prev" aria-label="向左转" onClick={()=>rotate(yaw-45)}><Mark name="left"/></button>
      <button type="button" className="pet-turn pet-next" aria-label="向右转" onClick={()=>rotate(yaw+45)}><Mark name="right"/></button>
      <span className="pet-hint"><Mark name="spin" size={16}/>左右拖动</span>
    </>}
    {children}
  </div>;
}
