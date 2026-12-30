import { deepStrictEqual } from 'node:assert/strict';
import { sampleFit } from './studio/studioFixture.testdata';
import { IDBFactory, IDBObjectStore, IDBOpenDBRequest } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activatePet, discardInvalidDraft, getLibrary, loadDraft, readPet, removePet, renamePet, savePet, writeDraft } from './library';
import { MASK_SIZE, six, SUKI, type Draft, type PersonalPet, type Photo } from './types';

const avatar = 'data:image/webp;base64,QQ==';
const face = { x: 0.2, y: -0.1, width: 0.6, height: 0.7 };
const residents=[
  SUKI,{id:'tutu',species:'cat',name:'图图'},{id:'cloud',species:'cat',name:'云朵'},{id:'pudding',species:'dog',name:'布丁'},
  {id:'snow',species:'cat',name:'雪团'},{id:'ragdoll',species:'cat',name:'绵绵'},
  {id:'siamese',species:'cat',name:'摩卡'},{id:'dachshund',species:'dog',name:'可可'},
];
const initial = { cards: residents, activeId: SUKI.id };

function photo(i: number): Photo {
  return {
    src: 'data:image/png;base64,' + btoa(String(i)),
    width: 650, height: 800,
    mask: new Uint8Array(MASK_SIZE ** 2).fill(255),
    fingerprint: new Uint8Array(MASK_SIZE ** 2).fill(i),
  };
}

function pet(id = 'cookie'): PersonalPet {
  return { id, name: '曲奇', species: 'dog', photos: six(photo), face: { ...face } };
}

function draft(): Draft {
  return {
    name: '', species: 'cat', face,
    photos: six(i => i === 0 ? { ...photo(i), corrected: true } : null),
    checked: six(i => i === 0),
  };
}

// Write a damaged record directly into this test's isolated in-memory database.
async function overwrite(store: 'state' | 'pets', key: string, value?: unknown) {
  const [info] = await indexedDB.databases();
  return new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(info.name!);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(store, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      const target = tx.objectStore(store);
      if (value === undefined) target.delete(key);
      else target.put(value, key);
      db.close();
    };
  });
}

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('private companion library', () => {
  it('loads the new built-ins in an older library without copying or losing private cards',async()=>{
    const saved={...pet('private-tutu'),name:'图图',species:'cat' as const};
    await savePet(saved,avatar,true);
    const before=await readPet(saved.id);
    const old={id:saved.id,name:saved.name,species:saved.species,avatar};
    await overwrite('state','index',{activeId:saved.id,cards:[old]});
    expect((await getLibrary()).cards).toEqual([...residents,old]);
    for(const {id} of residents.slice(1)) {
      await activatePet(id);
      expect(await getLibrary()).toEqual({activeId:id,cards:[...residents,old]});
      await expect(readPet(id)).rejects.toThrow(/内置/);
      await expect(savePet(pet(id),avatar,true)).rejects.toThrow(/内置/);
      await expect(renamePet(id,'新名字')).rejects.toThrow(/内置/);
      await expect(removePet(id)).rejects.toThrow(/内置/);
    }
    expect((await activatePet(saved.id)).activeId).toBe(saved.id);
    // Compare all 12 mask/fingerprint buffers natively instead of walking 786k keys.
    deepStrictEqual(await readPet(saved.id),before);
  });
  it('checks the draft revision at commit, even after a deletion followed by a replacement',async()=>{
    await writeDraft(draft(),0);
    const first=await loadDraft();
    await writeDraft(null,first.revision);
    const empty=await loadDraft();
    const replacement={...draft(),name:'新草稿'};
    await writeDraft(replacement,empty.revision);
    for(const stale of [first,empty]){
      await expect(writeDraft(draft(),stale.revision)).rejects.toMatchObject({code:'draft-conflict'});
      await expect(writeDraft(null,stale.revision)).rejects.toMatchObject({code:'draft-conflict'});
      await expect(savePet(pet(),avatar,true,stale.revision)).rejects.toMatchObject({code:'draft-conflict'});
    }
    const saved=await loadDraft();
    expect(saved.revision).toBe(empty.revision+1);
    expect(saved.draft?.name).toBe('新草稿');
    expect(saved.draft?.photos[0]?.src).toBe(replacement.photos[0]!.src);
    expect(saved.draft?.photos[0]?.mask[0]).toBe(255);
    expect(saved.draft?.checked).toEqual(replacement.checked);
    expect(await getLibrary()).toEqual(initial);
    await expect(readPet('cookie')).rejects.toThrow();
  });
  it('lets only one editor replace a shared revision and preserves the winning write',async()=>{
    const a=await loadDraft(),b=await loadDraft();
    const race=await Promise.allSettled([writeDraft({...draft(),name:'甲'},a.revision),
      writeDraft({...draft(),name:'乙'},b.revision)]);
    expect(race.filter(v=>v.status==='fulfilled')).toHaveLength(1);
    const fresh=await loadDraft();
    expect(fresh.draft?.name).toBe(race[0].status==='fulfilled'?'甲':'乙');
    await savePet(pet(),avatar,true,fresh.revision);
    await expect(writeDraft(draft(),fresh.revision)).rejects.toMatchObject({code:'draft-conflict'});
    expect((await loadDraft()).draft).toBeNull();
  });
  it('removes corrupt draft data only after rechecking the same record inside the write transaction',async()=>{
    const original=await savePet(pet(),avatar,true);
    await overwrite('state','draft',{photos:[]});
    await expect(loadDraft()).rejects.toMatchObject({code:'invalid-draft'});
    expect(await discardInvalidDraft()).toBe(1);
    expect((await loadDraft()).draft).toBeNull();
    expect(await getLibrary()).toEqual(original);
    await writeDraft(draft(),1);
    await expect(discardInvalidDraft()).rejects.toThrow(/恢复|重新读取/);
    expect((await loadDraft()).draft).not.toBeNull();
  });
  it('starts with 寿喜, protects the built-in and never writes timer storage', async () => {
    const set = vi.spyOn(Storage.prototype, 'setItem');
    expect(await getLibrary()).toEqual(initial);
    expect((await loadDraft()).draft).toBeNull();
    await expect(readPet(SUKI.id)).rejects.toThrow(/内置/);
    await expect(savePet(pet(SUKI.id), avatar, true)).rejects.toThrow(/内置/);
    await expect(renamePet(SUKI.id, '替代')).rejects.toThrow(/内置/);
    await expect(removePet(SUKI.id)).rejects.toThrow(/内置/);
    await savePet(pet(), avatar, true);
    expect((await activatePet(SUKI.id)).activeId).toBe(SUKI.id);
    expect(set).not.toHaveBeenCalled();
  });

  it('resumes the last partial draft after reload, including corrections, and discards it on request', async () => {
    const edit = draft();
    await writeDraft(edit,0);
    edit.photos[0]!.mask[0] = 0;
    vi.resetModules();
    const reopened = await import('./library');
    const {draft:copy,revision} = await reopened.loadDraft();
    expect(copy?.photos[0]?.mask[0]).toBe(255);
    expect(copy?.photos[0]?.corrected).toBe(true);
    expect(copy?.photos.slice(1)).toEqual([null, null, null, null, null]);
    expect(copy?.face).toEqual(face);
    expect(copy?.checked).toEqual(edit.checked);
    await reopened.writeDraft({ ...edit, name: '豆豆' },revision);
    expect((await loadDraft()).draft?.name).toBe('豆豆');
    await writeDraft(null,revision+1);
    expect((await loadDraft()).draft).toBeNull();
  });

  it('preserves personal work when adding an example and clears it only on regular save', async () => {
    await writeDraft(draft(),0);
    const sample = { ...pet('sample'), name: '  例子 ', example: true };
    const result = await savePet(sample, avatar, false);
    expect(result).toEqual({ activeId: SUKI.id, cards: [
      ...residents, { id: 'sample', name: '例子', species: 'dog', example: true, avatar },
    ] });
    expect((await readPet('sample')).example).toBe(true);
    expect((await loadDraft()).draft).not.toBeNull();
    const next = await savePet(pet(), avatar, true,1);
    expect(next.activeId).toBe('cookie');
    expect(await getLibrary()).toEqual(next);
    expect((await loadDraft()).draft).toBeNull();
  });

  it('keeps index reads lightweight and updates both copies of the name', async () => {
    await savePet(pet(), avatar, true);
    await savePet(pet('second'), avatar, false);
    const get = vi.spyOn(IDBObjectStore.prototype, 'get');
    expect((await getLibrary()).activeId).toBe('cookie');
    expect(get.mock.calls).toEqual([['index']]);
    const entry = await readPet('second');
    expect(get.mock.calls.flat()).not.toContain('cookie');
    expect(entry.photos[5].fingerprint[0]).toBe(5);
    const name = '🐶'.repeat(10);
    const renamed = await renamePet('second', ' ' + name + ' ');
    expect(renamed.cards.find(c => c.id === 'second')?.name).toBe(name);
    expect((await readPet('second')).name).toBe(name);
    expect((await activatePet('second')).activeId).toBe('second');
    expect((await removePet('cookie')).activeId).toBe('second');
    expect(await removePet('second')).toEqual(initial);
    await expect(readPet('second')).rejects.toThrow(/不存在/);
    await savePet(pet('second'), avatar, false);
  });

  it('serializes concurrent writes across connections and never replaces an existing id', async () => {
    await Promise.all([savePet(pet('a'), avatar, true), savePet(pet('b'), avatar, false)]);
    const index = await getLibrary();
    expect(index.activeId).toBe('a');
    expect(index.cards.map(c => c.id).sort()).toEqual(['a', 'b', ...residents.map(c=>c.id)].sort());
    await expect(savePet({ ...pet('b'), name: '另一个' }, avatar, true)).rejects.toThrow(/已存在/);
    expect((await readPet('b')).name).toBe('曲奇');
    expect(await getLibrary()).toEqual(index);
  });

  it('rejects empty and overlong names for both save and rename', async () => {
    const first = await savePet(pet(), avatar, true);
    for (const name of ['   ', '字'.repeat(11)]) {
      await expect(savePet({ ...pet('new'), name }, avatar, true)).rejects.toThrow(/名字/);
      await expect(renamePet('cookie', name)).rejects.toThrow(/名字/);
    }
    expect(await getLibrary()).toEqual(first);
  });

  it('rejects missing or invalid local resources before save', async () => {
    for (const src of ['https://example.test', 'data:image/svg+xml;base64,QQ==',
      'data:image/webp;base64,', 'data:image/jpeg;base64,%%%=', avatar + 'A'.repeat(9_000_000)]) {
      const entry = pet();
      await expect(savePet(entry, src, true)).rejects.toThrow(/头像/);
      entry.photos[3].src = src;
      await expect(savePet(entry, avatar, true)).rejects.toThrow(/照片/);
    }
    expect(await getLibrary()).toEqual(initial);
  });

  it('never reads or activates a damaged package, and permits removing it', async () => {
    const original = await savePet(pet('active'), avatar, true);
    await savePet(pet(), avatar, false);
    const damage: ((entry: PersonalPet) => void)[] = [
      p => { p.id = 'other'; },
      p => { p.photos[0].src = 'file:///private.jpg'; },
      p => { p.photos.pop(); },
      p => { Reflect.deleteProperty(p.photos, 1); },
      p => { p.photos[2].mask = new Uint8Array(0); },
      p => { p.photos[4].mask.fill(0); },
      p => { p.photos[5].fingerprint = new Uint8Array(12); },
      p => { p.photos[4].width = Infinity; },
      p => { p.face.x = NaN; },
      p => { p.face.width = 0; },
    ];
    for (const corrupt of damage) {
      const entry = pet();
      corrupt(entry);
      await overwrite('pets', 'cookie', entry);
      await expect(readPet('cookie')).rejects.toThrow(/损坏|无效/);
      await expect(activatePet('cookie')).rejects.toThrow(/损坏|无效/);
      expect((await getLibrary()).activeId).toBe('active');
    }
    await overwrite('pets', 'cookie');
    await expect(activatePet('cookie')).rejects.toThrow(/不存在|缺失/);
    expect(await removePet('cookie')).toEqual(original);
  });

  it('lets the user repair an empty mask in a draft but cannot save it as a finished pet', async () => {
    const edit = draft();
    edit.photos[0]!.mask.fill(0);
    await writeDraft(edit,0);
    expect((await loadDraft()).draft?.photos[0]?.mask[0]).toBe(0);
    const entry = pet();
    entry.photos[0] = edit.photos[0]!;
    await expect(savePet(entry, avatar, true)).rejects.toThrow(/照片/);
    expect((await loadDraft()).draft).not.toBeNull();
  });

  it('does not expose an external thumbnail from a damaged index', async () => {
    const result = await savePet(pet(), avatar, false);
    const card = { ...result.cards.find(c=>c.id==='cookie')!, avatar: 'https://example.test/private.jpg' };
    await overwrite('state', 'index', { activeId: SUKI.id, cards: [card] });
    await expect(getLibrary()).rejects.toThrow(/头像/);
    await expect(activatePet('cookie')).rejects.toThrow(/头像/);
  });

  it('rejects untrusted draft images and preserves the last valid snapshot', async () => {
    await writeDraft(draft(),0);
    const edit = draft();
    edit.photos[0]!.src = 'https://example.test/private.jpg';
    await expect(writeDraft(edit,1)).rejects.toThrow(/草稿/);
    expect((await loadDraft()).draft?.photos[0]?.src).toBe(photo(0).src);
    await overwrite('state', 'draft', edit);
    await expect(loadDraft()).rejects.toThrow(/草稿/);
    await writeDraft(null,1);
    expect((await loadDraft()).draft).toBeNull();
  });

  it('rolls back package, selection and draft together if writing the index fails', async () => {
    const previous = await savePet(pet('active'), avatar, true);
    await writeDraft({ ...draft(), name: '继续做' },0);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await expect(savePet(pet(), avatar, true,1)).rejects.toThrow(/空间不足/);
    expect(await getLibrary()).toEqual(previous);
    expect((await loadDraft()).draft?.name).toBe('继续做');
    expect((await savePet(pet(), avatar, true,1)).activeId).toBe('cookie');
  });

  it('waits for commit and preserves the draft when an asynchronous insert fails', async () => {
    const previous = await savePet(pet('active'), avatar, true);
    await writeDraft({ ...draft(), name: '保留' },0);
    // An orphaned package collides with add() after the index write is queued.
    await overwrite('pets', 'cookie', pet());
    await expect(savePet(pet(), avatar, true,1)).rejects.toThrow(/已存在/);
    expect(await getLibrary()).toEqual(previous);
    expect((await loadDraft()).draft?.name).toBe('保留');
  });

  it('reports a blocked open without making the UI wait for another window to close', async () => {
    const request = new IDBOpenDBRequest();
    vi.spyOn(indexedDB, 'open').mockReturnValueOnce(request);
    const pending = getLibrary();
    request.onblocked?.call(request, new Event('blocked') as IDBVersionChangeEvent);
    await expect(pending).rejects.toThrow(/其他窗口/);
  });

  it('reports an unavailable database without falling back to localStorage', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(getLibrary()).rejects.toThrow(/本机|本地/);
    await expect(writeDraft(draft(),0)).rejects.toThrow(/本机|本地/);
  });
});

it('round-trips a calibrated cat without overwriting a draft or expanding generic photo limits',async()=>{
  const custom:PersonalPet={...pet(),species:'cat',fit:sampleFit()};
  custom.photos[0].height=2450;
  custom.photos[4].width=1200;
  await writeDraft(draft(),0);
  const before=await loadDraft();
  await expect(savePet({...custom,fit:undefined},avatar,true)).rejects.toThrow();
  await expect(savePet({...custom,species:'dog'},avatar,true)).rejects.toThrow();
  await savePet(custom,avatar,true);
  expect(await loadDraft()).toEqual(before);
  expect((await readPet(custom.id)).fit).toEqual(custom.fit);
  await renamePet(custom.id,'星星');
  expect((await readPet(custom.id)).fit).toEqual(custom.fit);
  custom.name='星星';
  custom.fit!.skull[2]=26;
  await overwrite('pets',custom.id,custom);
  await expect(readPet(custom.id)).rejects.toThrow();
  expect((await removePet(custom.id)).activeId).toBe('suki');
});
