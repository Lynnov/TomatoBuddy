import { useState, type DragEvent } from 'react';
import { angles, slots, type Draft, type Slot, type Six, type Species } from './types';
import { Mark } from './Art';
import { Guide } from './PhotoEditor';
import { guide } from './guides';
import { canBuild,hints } from './workflow';

interface Props {
  draft:Draft;
  review:boolean;
  example:boolean;
  verified:boolean;
  waiting:Slot[];
  disabled:boolean;
  issues:Six<string|null>;
  setVerified:(value:boolean)=>void;
  selectSpecies:(species:Species)=>void;
  edit:(slot:Slot)=>void;
  upload:(slot:Slot,files:FileList)=>void;
  exampleStart:()=>void;
  proceed:()=>void;
}

export function Capture(props:Props) {
  const {draft,review,example,verified,waiting,issues,disabled,edit}=props;
  const [guideOpen,setGuide]=useState(false);
  const [over,setOver]=useState<Slot|null>(null);
  const count=draft.photos.filter(Boolean).length;
  const checks=draft.checked.filter(Boolean).length;
  const problem=slots.find(i=>!!issues[i]);
  const ready=canBuild(draft,issues,verified);
  const waitingFor=slots.find(i=>!draft.checked[i]);
  function drop(i:Slot,e:DragEvent) {
    e.preventDefault();setOver(null);
    if(!example && !review && !disabled && !waiting.includes(i)) props.upload(i,e.dataTransfer.files);
  }
  return <>
    {review ? <div className="pet-review-head">
      <span><Mark name={checks===6?'check':'picture'} size={22}/></span>
      <div><h2>{checks===6?'六个角度都已核对':'逐张核对 · '+checks+' / 6'}</h2>
        <p>{waitingFor===undefined?'再确认拍摄来源，就可以生成预览。':'点开照片核对角度，必要时修正轮廓。'}</p>
      </div>
    </div> : <>
      <div className="pet-modes pet-species" aria-label="宠物类型" role="group">
        {(['cat','dog'] as const).map(s=>
          <button type="button" key={s} disabled={disabled || !!waiting.length} aria-pressed={s===draft.species} onClick={()=>props.selectSpecies(s)}>
            <Mark name={s} size={17}/>{s==='cat'?'猫咪':'狗狗'}
          </button>)}
      </div>
      <div className="pet-subtitle"><strong>六个角度都要拍 <em>{count} / 6</em></strong>
        <button type="button" className="pet-link" onClick={()=>setGuide(true)}><Mark name="book" size={16}/>拍摄指南</button>
      </div>
    </>}
    <div className={'pet-grid'+(review?' pet-review':'')}>
      {slots.map(i=>{
        const p=draft.photos[i],ok=review && draft.checked[i], alert=!!issues[i] || !!p?.warning && !ok;
        return <button type="button" aria-label={(review?'核对':'选择')+angles[i]} key={i}
          title={issues[i]||p?.warning||hints[i]} onClick={()=>edit(i)}
          disabled={disabled || waiting.includes(i)}
          data-fault={!!issues[i]} data-drop={over===i} data-filled={!!p} data-checked={ok}
          onDragOver={e=>{e.preventDefault();if(!review && !example)setOver(i);}}
          onDragLeave={()=>setOver(null)} onDrop={e=>drop(i,e)}>
          <span>
            <img draggable={false} src={p?.src ?? guide(draft.species,i)} alt=""/>
            {waiting.includes(i) ? <b className="pet-loading">读取中</b> :
              <i className={alert?'warn':ok?'ok':p?'filled':''}>
                <Mark name={alert?'warn':ok?'check':p?'picture':'add'} size={p?13:16}/>
              </i>}
          </span>
          {angles[i]}
        </button>;
      })}
    </div>
    {problem!==undefined ? <button type="button" className="pet-repair" disabled={disabled || waiting.includes(problem)} onClick={()=>edit(problem)}>
      <Mark name="warn"/><span><strong>{angles[problem]}需重选</strong>{issues[problem]}</span><Mark name="right"/>
    </button> : review ?
      <label className="pet-consent pet-consent-box">
        <input type="checkbox" checked={verified} onChange={e=>props.setVerified(e.target.checked)} disabled={checks<6 || disabled}/>
        <span>六张都是同一只宠物，角度正确<small>{example?'正在练习照片拟合。精修版可在「我的伙伴」直接选。':'照片均为独立拍摄，没用镜像、裁剪复用或拼图。'}</small></span>
      </label>
      : <div className="pet-privacy">
        <Mark name="lock" size={15}/><span>照片仅在本机缩小并保存。删除草稿或移除伙伴时，照片会一并删除。左右以宠物自身为准。</span>
      </div>}
    <div className="pet-bottom pet-column">
      <button type="button" className="pet-primary"
        disabled={disabled || !!waiting.length || (review?!ready:count<6||problem!==undefined)}
        onClick={props.proceed}>
        {disabled || waiting.length ? '正在处理…' : review ? <><Mark name="cube"/>生成三维预览</> :
          count<6 ? '还差 '+(6-count)+' 张照片' : problem!==undefined ? '请先重选'+angles[problem] : <>核对资料<Mark name="next"/></>}
      </button>
      {!review ? <button type="button" className="pet-link pet-example" disabled={disabled || !!waiting.length}
        onClick={props.exampleStart}>没有备好照片？试用{draft.species==='cat'?'猫咪':'狗狗'}示例<Mark name="right" size={14}/></button> :
        <p className="pet-small pet-center">按轮廓和照片拟合，不会自动补画缺失的花纹。</p>}
    </div>
    {guideOpen && <Guide species={draft.species} close={()=>setGuide(false)}/>}
  </>;
}
