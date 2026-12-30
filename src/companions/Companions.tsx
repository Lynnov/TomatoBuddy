import { useEffect, useRef, useState } from 'react';
import { builtIns, isBuiltIn, breedNames, type PetCard } from './types';
import { usePet } from './active';
import type { Companion } from './assets';
import { Mark } from './Art';
import { Creator } from './Creator';
import { builtInAvatar } from './guides';
import { readPet } from './library';
import { Preview } from './Preview';
import { Nickname, Notice, PageTitle, Sheet, Turntable } from './Controls';
import { ImportCompanion } from './ImportCompanion';
import { loadCompanion, type PetLibrary } from './useCompanions';
import { usableName } from './workflow';
import './companions.css';

export function CompanionButton({open}:{open:()=>void}) {
  const pet=usePet();
  return <button type="button" className="pet-launcher" onClick={open} aria-label="打开我的伙伴" title={'我的伙伴 · '+pet.name}>
    <Mark name={pet.species} size={16}/><span>{pet.name}</span><Mark name="down" size={14}/>
  </button>;
}

type DialogState = 'discard'|'new'|'edit'|'remove'|'recovery'|null;
export function Companions({library,exit,activated,reminder}:{
  library:PetLibrary;exit:()=>void;activated:()=>void;reminder?:string;
}) {
  const pet=usePet();
  const [manage,setManage]=useState(false);
  const [dialog,setDialog]=useState<DialogState>(null);
  const [selected,setSelected]=useState<PetCard|null>(null);
  const [name,setName]=useState('');
  const [creating,setCreating]=useState<'new'|'resume'|null>(null);
  const [incoming,setIncoming]=useState<File|null>(null);
  const picker=useRef<HTMLInputElement>(null);
  const choose=()=>picker.current?.click();
  const [inspecting,setInspecting]=useState<Companion|null>(null);
  const [opening,setOpening]=useState(false);
  const [feedback,setFeedback]=useState('');
  const {index,draft,ready,error,busy}=library;
  const draftCount=draft?.photos.filter(Boolean).length??0;
  const pending=!!draft && (!!draftCount || !!draft.name);
  const locked=!ready || busy || opening || library.indexBlocked;
  const creationLocked=locked || library.draftBlocked;
  const hasCustom=index.cards.some(card=>!isBuiltIn(card.id));
  const namesake=(card:PetCard)=>!isBuiltIn(card.id)&&!card.example&&builtIns.some(b=>b.name===card.name);
  const role=isBuiltIn(pet.id)?breedNames[pet.id]:
    pet.species==='cat'?'猫咪':'狗狗';
  const cards=useRef<HTMLDivElement>(null);
  const [arrows,setArrows]=useState({before:false,after:false});
  function updateArrows() {
    const row=cards.current;
    if(!row)return;
    const before=row.scrollLeft>1,after=row.scrollLeft+row.clientWidth<row.scrollWidth-1;
    setArrows(old=>old.before===before && old.after===after?old:{before,after});
  }
  function pageBy(direction:number) {
    const row=cards.current;
    if(!row)return;
    // Move by a full row, including the gutter shared with the next group.
    const step=row.children.length>1
      ? (row.children[1] as HTMLElement).offsetLeft-(row.children[0] as HTMLElement).offsetLeft
      : 0;
    const target=row.scrollLeft+direction*(4*step||row.clientWidth);
    row.scrollLeft=Math.max(0,Math.min(row.scrollWidth-row.clientWidth,target));
    updateArrows();
  }
  useEffect(()=>{
    const row=cards.current;
    if(!row||creating||inspecting||incoming)return;
    const picked=row.querySelector<HTMLElement>('[aria-pressed="true"]');
    if(picked) {
      const x=picked.getBoundingClientRect().left-row.getBoundingClientRect().left;
      if(x<0 || x+picked.offsetWidth>row.clientWidth)row.scrollLeft+=x-(row.clientWidth-picked.offsetWidth)/2;
    }
    updateArrows();
    if(typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(updateArrows);
    observer.observe(row);
    return ()=>observer.disconnect();
  },[pet.id,creating,inspecting,incoming,index.cards.length]);
  const closeDialog=()=>{setDialog(null);setFeedback('');library.clearError();};
  const back=()=>{if(!busy && !opening) {if(inspecting)setInspecting(null);else if(manage)setManage(false);else exit();}};
  const start=()=>pending ? setDialog('new') : setCreating('new');

  useEffect(()=>{
    if (!hasCustom) setManage(false);
  },[hasCustom]);
  useEffect(()=>{
    // A stale confirmation must not be reused on a newly loaded draft.
    if (library.draftBlocked && (dialog==='discard'||dialog==='new')) setDialog(null);
  },[library.draftBlocked,dialog]);

  async function select(card:PetCard) {
    if(locked) return;
    if(manage) {
      if(isBuiltIn(card.id))return;
      setSelected(card); setName(card.name);
      setDialog('edit');
      return;
    }
    if(card.id===pet.id && card.id===library.persistedActiveId) {exit();return;}
    if(await library.select(card.id)) activated();
  }
  async function inspect() {
    if(!selected||locked) return;
    setOpening(true);
    try {
      const saved=await readPet(selected.id);
      setInspecting(await loadCompanion(saved)); closeDialog();
    } catch(e) {
      setFeedback(e instanceof Error?e.message:'照片读取失败。');
    } finally {setOpening(false);}
  }
  return <section className="pet-workspace" data-library={!creating && !inspecting && !incoming} aria-label="伙伴中心">
    <input type="file" ref={picker} hidden aria-label="选择伙伴包" accept=".buddy" disabled={creationLocked}
      onChange={e=>{
        const file=e.currentTarget.files?.[0];
        e.currentTarget.value='';
        if(file && !creationLocked) {library.clearError();setIncoming(file);}
      }}/>
    {incoming?<ImportCompanion file={incoming} library={library} close={()=>setIncoming(null)}
      reminder={reminder} choose={choose} exit={exit} activated={activated}/>:creating ? <Creator initial={creating==='resume'?draft??undefined:undefined} library={library}
      close={()=>setCreating(null)} reminder={reminder} exit={exit} activated={activated}/> :
      inspecting ? <>
        <PageTitle title={inspecting.pet.name+'的照片'} back={back} reminder={reminder} resume={exit}/>
        <Preview companion={inspecting} back={back}/>
      </> : <>
        <PageTitle title={manage?'管理伙伴':'我的伙伴'} back={back} locked={busy || opening} reminder={reminder} resume={exit}>
          <button type="button" className="pet-soft petite" disabled={!hasCustom || locked}
            onClick={()=>setManage(!manage)}><Mark name={manage?'check':'edit'} size={15}/>{manage?'完成':'管理'}</button>
        </PageTitle>
        <Notice message={error || (ready && library.draftBlocked?'草稿无法读取，已暂停新建。':'')}
          close={library.blocked?undefined:library.clearError}/>
        <Turntable meadow>
          <span className="pet-live"><i/>{busy?'切换中':ready?'陪伴中':'正在读取'}</span>
        </Turntable>
        <div className="pet-summary">
          <h2>{pet.name}{isBuiltIn(pet.id)?<span className="pet-badge">内置</span>:pet.example?<span className="pet-badge">照片示例</span>:namesake(pet)&&<span className="pet-badge">个人</span>}</h2>
          <p>{role}<i/>计时和鼠标跟随同步切换</p>
        </div>
        <div className="pet-subtitle"><strong>伙伴列表 <em>{index.cards.length}</em></strong>
          <div className="pet-paging">
            <small>{manage?'点头像改名、对照或移除':'点击头像切换'}</small>
            {index.cards.length>4 && <>
              <button type="button" aria-label="上一组伙伴" disabled={!arrows.before} onClick={()=>pageBy(-1)}>
                <Mark name="left" size={15}/>
              </button>
              <button type="button" aria-label="下一组伙伴" disabled={!arrows.after} onClick={()=>pageBy(1)}>
                <Mark name="right" size={15}/>
              </button>
            </>}
          </div>
        </div>
        <div className="pet-cards" ref={cards} onScroll={updateArrows}>
          {index.cards.map(card=>
            <button type="button" key={card.id} aria-label={(manage?'管理':'切换到')+card.name+(card.example?'（照片示例）':namesake(card)?'（个人）':'')} disabled={locked || (manage && isBuiltIn(card.id))}
              aria-pressed={pet.id===card.id} onClick={()=>select(card)} title={card.name}>
              <span>
                <img src={isBuiltIn(card.id)?builtInAvatar(card.id):card.avatar} draggable={false} alt=""/>
                {card.example?<small>示例</small>:namesake(card)&&<small>个人</small>}
                {manage?<i><Mark name={isBuiltIn(card.id)?'lock':'edit'} size={12}/></i>:
                  pet.id===card.id && <i><Mark name="check" size={14}/></i>}
              </span><b>{card.name}</b>
            </button>)}
          {!manage && index.cards.length<4 && <button className="pet-add" disabled={creationLocked} onClick={start} aria-label="新建伙伴">
            <span><Mark name="add" size={24}/></span><b>添加</b>
          </button>}
        </div>
        {pending && <div className="pet-draft">
          <Mark name="save" size={16}/><span>{draft?.species==='dog'?'狗狗':'猫咪'}草稿 · {draftCount}/6</span>
          <button type="button" className="pet-link" disabled={creationLocked} onClick={()=>setCreating('resume')}>继续草稿</button>
          <button type="button" className="icon-button" disabled={creationLocked} onClick={()=>setDialog('discard')} aria-label="删除草稿"><Mark name="trash" size={16}/></button>
        </div>}
        {library.blocked && ready && <div className="pet-actions">
          <button className="pet-link" disabled={opening || busy} onClick={library.retry}>重新读取</button>
          {library.invalidDraft && !library.indexBlocked && <button className="pet-link" disabled={locked}
            onClick={()=>{library.clearError();setDialog('recovery');}}>清除损坏草稿</button>}
        </div>}
        <div className="pet-actions pet-bottom">
          <button type="button" className="pet-soft" onClick={choose} disabled={creationLocked} title="从本机导入 .buddy 文件">
            <Mark name="cube" size={18}/>导入伙伴包
          </button>
          <button type="button" className="pet-primary" onClick={start} disabled={creationLocked}>
            <Mark name="add"/>添加伙伴
          </button>
        </div>
      </>}
    {dialog && <Sheet title={dialog==='recovery'?'清除损坏的草稿？':dialog==='discard'?'删除草稿？':dialog==='new'?'已有一份草稿':dialog==='edit'?'管理伙伴':'移除伙伴？'}
      close={closeDialog} locked={locked}>
      <Notice message={feedback || error}/>
      {dialog==='recovery' ? <>
        <p>这份草稿中的照片和修改将从本机永久删除。已保存的伙伴和计时记录会保留。</p>
        <div className="pet-actions">
          <button className="pet-soft" disabled={locked} onClick={closeDialog}>取消</button>
          <button className="pet-danger" disabled={locked} onClick={async()=>{
            if(await library.discardInvalidDraft())closeDialog();
          }}>确认清除</button>
        </div>
      </> : dialog==='discard'||dialog==='new' ? <>
        <p>{dialog==='discard'?'删除后，':'新建会清空当前草稿，'}本机草稿中的 {draftCount} 张照片将一并删除。已保存的伙伴不会改变。</p>
        <div className="pet-actions">
          <button className="pet-soft" disabled={locked} onClick={closeDialog}>取消</button>
          <button className="pet-danger" disabled={locked} onClick={async()=>{
            setOpening(true);
            try {
              if (await library.updateDraft(null)) {
                if(dialog==='new')setCreating('new');
                closeDialog();
              }
            } finally {setOpening(false);}
          }}>{dialog==='new'?'删除并新建':'确认删除'}</button>
        </div>
      </> : selected && (dialog==='edit' ? <>
        <div className="pet-manage">
          <img src={selected.avatar} alt=""/>
          <div><h3>{selected.name}</h3><button disabled={locked} className="pet-link" onClick={inspect}>
            <Mark name="picture" size={15}/>对照六张照片<Mark name="right" size={14}/>
          </button></div>
        </div>
        <Nickname value={name} change={setName}/>
        <div className="pet-actions">
          <button className="pet-soft danger" disabled={locked} onClick={()=>setDialog('remove')}><Mark name="trash" size={16}/>移除</button>
          <button className="pet-primary" disabled={locked || !usableName(name)} onClick={async()=>{
            if(await library.rename(selected.id,name.trim()))closeDialog();
          }}>保存昵称</button>
        </div>
      </> : <>
        <p>「{selected.name}」和它的六张照片将从本机移除，无法撤销。{selected.id===pet.id?'当前伙伴将切回寿喜。':''}计时进度会保留。</p>
        <div className="pet-actions">
          <button className="pet-soft" disabled={locked} onClick={closeDialog}>取消</button>
          <button className="pet-danger" disabled={locked} onClick={async()=>{
            if (await library.remove(selected.id)) closeDialog();
          }}>确认移除</button>
        </div>
      </>)}
    </Sheet>}
  </section>;
}
