import { useEffect, useRef, useState } from 'react';
import * as db from './library';
import { prepareAsset, type Companion } from './assets';
import { builtIns, SUKI, type Draft, type PersonalPet } from './types';
import type { DisplayCompanion } from './active';
import { builtInAvatar } from './guides';

function reason(e: unknown) {
  return e instanceof Error && e.message ? e.message : '伙伴资料暂时不可用，请重试。';
}
export async function loadCompanion(pet:PersonalPet):Promise<Companion> {
  const asset=pet.fit
    ? await import('./studio/package').then(m=>m.loadStudio(pet))
    : await prepareAsset(pet.photos,pet.face);
  return {pet,asset};
}
async function load(id:string):Promise<DisplayCompanion|null> {
  if (id===SUKI.id) return null;
  const pet=builtIns.find(item=>item.id===id);
  if (pet && pet.id!=='suki') return {model:pet.id,pet,asset:{avatar:builtInAvatar(pet.id)}};
  return loadCompanion(await db.readPet(id));
}

// Does not touch the timer or its settings. A slow decode cannot undo a newer selection.
export function useFollower(id?:string,attempt=0,report?:(id:string)=>void) {
  const [active,setActive]=useState<DisplayCompanion|null>(null);
  useEffect(()=>{
    let current=true;
    let retry:number|undefined;
    if (!id || id===SUKI.id) {setActive(null);return;}
    const requested=id;
    async function read(remaining:number) {
      try {
        const next=await load(requested);
        if(current)setActive(next);
      } catch {
        if(!current)return;
        if(remaining) retry=window.setTimeout(()=>void read(remaining-1),remaining===2?140:320);
        else {setActive(null);report?.(requested);}
      }
    }
    void read(2);
    return ()=>{current=false;window.clearTimeout(retry);};
  },[id,attempt,report]);
  return active?.pet.id===id ? active : null;
}

export type PetLibrary=ReturnType<typeof useCompanions>;
export function useCompanions() {
  const [index,setIndex]=useState<db.LibraryIndex>({cards:[...builtIns],activeId:SUKI.id});
  const [active,setActive]=useState<DisplayCompanion|null>(null);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  const [draftBlocked,setDraftBlocked]=useState(false);
  const [invalidDraft,setInvalidDraft]=useState(false);
  const [indexBlocked,setIndexBlocked]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const blocked=draftBlocked || indexBlocked;
  const locked=useRef(false);
  const draftWrites=useRef(Promise.resolve(true));
  const committed=useRef<db.DraftSnapshot>({draft:null,revision:0});
  const generation=useRef(0);

  useEffect(()=>{
    let current=true;
    if (typeof indexedDB==='undefined') {
      setDraftBlocked(true);
      setIndexBlocked(true);
      setReady(true);
      setError('当前环境无法保存本机资料。');
      return;
    }
    async function hydrate() {
      // Never interpret a failed read as a new, empty library or draft.
      const [stored,original]=await Promise.allSettled([db.getLibrary(),db.loadDraft()]);
      if (!current) return;
      const warnings=new Set<string>();
      setDraftBlocked(original.status==='rejected');
      setInvalidDraft(original.status==='rejected' && original.reason?.code==='invalid-draft');
      setIndexBlocked(stored.status==='rejected');
      if (original.status==='fulfilled') {
        committed.current=original.value;
        setDraft(original.value.draft);
      }
      else warnings.add(reason(original.reason));
      if (stored.status==='fulfilled') {
        setIndex(stored.value);
        try {
          const companion=await load(stored.value.activeId);
          if(current) setActive(companion);
        } catch(e) {
          if(!current) return;
          setActive(null);
          warnings.add('上次的伙伴读取失败，已暂用寿喜。'+reason(e));
        }
      } else warnings.add(reason(stored.reason));
      if(current) {
        setError(Array.from(warnings).join(' '));
        setReady(true);
      }
    }
    void hydrate();
    return ()=>{current=false;};
  },[attempt]);

  function retry() {
    if (!blocked || !ready || locked.current) return;
    setReady(false);
    setError('');
    setAttempt(n=>n+1);
  }

  function checkConflict(error:unknown) {
    if((error as {code?:string}|null)?.code!=='draft-conflict')return;
    setDraftBlocked(true);
    // Also invalidate any save that has already queued behind this write.
    committed.current={draft:null,revision:-1};
    setDraft(null);
  }

  function abandonEdits() {
    if(locked.current)return;
    setDraft(committed.current.draft);
    if(!draftBlocked)setError('');
  }

  // Serialize snapshots, coalescing intermediate edits before they start. On a
  // quota failure the in-memory draft remains editable and the old disk copy survives.
  function updateDraft(next:Draft|null) {
    if(!ready || blocked || locked.current) return Promise.resolve(false);
    const revision=++generation.current;
    if (next) setDraft(next);
    draftWrites.current=draftWrites.current.then(async()=>{
      if (revision!==generation.current) return false;
      try {
        const {revision:base}=committed.current;
        await db.writeDraft(next,base);
        // A superseded write may have committed while a newer edit queued.
        committed.current={draft:next,revision:base+1};
        if (revision!==generation.current) return false;
        if (!next) setDraft(null);
        setError('');
        return true;
      } catch(e) {
        if (revision===generation.current) {
          checkConflict(e);
          setError('暂存失败。'+reason(e));
        }
        return false;
      }
    });
    return draftWrites.current;
  }

  async function transaction(work:()=>Promise<void>) {
    if(!ready || indexBlocked || locked.current) return false;
    locked.current=true;
    setBusy(true); setError('');
    try {
      await draftWrites.current;
      await work();
      return true;
    } catch (e) {checkConflict(e);setError(reason(e)); return false;}
    finally {locked.current=false;setBusy(false);}
  }
  function select(id:string) {
    return transaction(async()=>{
      const companion=await load(id);
      const next=await db.activatePet(id);
      setIndex(next);
      setActive(companion);
    });
  }
  function save(companion:Companion,activate:boolean) {
    if(draftBlocked) return Promise.resolve(false);
    return transaction(async()=>{
      const {pet,asset}=companion;
      const keepDraft=!!pet.example || !!pet.fit;
      const {revision}=committed.current;
      const next=await db.savePet(pet,asset.avatar,activate,keepDraft?undefined:revision);
      setIndex(next);
      if (!keepDraft) {
        committed.current={draft:null,revision:revision+1};
        setDraft(null);
      }
      if (activate) setActive(companion);
    });
  }
  function rename(id:string,name:string) {
    return transaction(async()=>{
      const next=await db.renamePet(id,name);
      setIndex(next);
      const saved=next.cards.find(card=>card.id===id);
      if (saved && active?.pet.id===id && !('model' in active)) setActive({...active,pet:{...active.pet,name:saved.name}});
    });
  }
  function remove(id:string) {
    return transaction(async()=>{
      const next=await db.removePet(id);
      setIndex(next);
      if (active?.pet.id===id) setActive(null);
    });
  }
  function discardInvalidDraft() {
    if(!invalidDraft) return Promise.resolve(false);
    return transaction(async()=>{
      const revision=await db.discardInvalidDraft();
      committed.current={draft:null,revision};
      setInvalidDraft(false);
      setDraftBlocked(false);
      setDraft(null);
    });
  }
  return {index:{...index,activeId:active?.pet.id ?? SUKI.id}, active, draft, error, busy, ready, updateDraft, select, save, rename, remove,
    persistedActiveId:index.activeId, draftBlocked, invalidDraft, discardInvalidDraft, indexBlocked, blocked, retry,
    abandonEdits,clearError:()=>setError('')};
}
