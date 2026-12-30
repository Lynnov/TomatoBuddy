import { decodeFit } from './studio/fit';
import { validPhotoSource } from './assets';
import { hasSubject } from './matte';
import { builtIns, isBuiltIn, MASK_SIZE, slots, SUKI, type Box, type Draft, type PersonalPet, type PetCard, type Photo } from './types';
import { usableName } from './workflow';

export interface LibraryIndex {
  cards: PetCard[];
  activeId: string;
}

class LibraryError extends Error {}
class InvalidDraft extends LibraryError {
  readonly code='invalid-draft';
}

class DraftConflict extends LibraryError {
  readonly code='draft-conflict';
}

export interface DraftSnapshot {
  draft: Draft | null;
  revision: number;
}

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('tomato-buddy:companions', 1);
    let blocked = false;
    open.onblocked = () => {
      blocked = true;
      reject(new LibraryError('伙伴库正在被其他窗口使用，请关闭其他窗口后重试。'));
    };
    open.onupgradeneeded = () => {
      if (blocked) return open.transaction!.abort();
      open.result.createObjectStore('state');
      open.result.createObjectStore('pets');
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (blocked) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

interface Stores {
  state: IDBObjectStore;
  pets: IDBObjectStore;
}

// Only await reads from this transaction inside work. Never yield to image
// decoding here: IndexedDB can auto-commit when its request queue empties.
async function transaction<T>(mode: 'readonly' | 'readwrite', work: (stores: Stores) => Promise<T>): Promise<T> {
  let db: IDBDatabase | undefined;
  try {
    db = await openLibrary();
    const tx = db.transaction(['state', 'pets'], mode);
    return await new Promise<T>((resolve, reject) => {
      let result: T;
      let failure: unknown;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error);
      work({ state: tx.objectStore('state'), pets: tx.objectStore('pets') }).then(value => {
        result = value;
      }, error => {
        failure = error;
        try { tx.abort(); } catch { reject(error); }
      });
    });
  } catch (error) {
    if (error instanceof LibraryError) throw error;
    const reason = (error as DOMException | null)?.name;
    if (reason === 'QuotaExceededError') throw new LibraryError('本机存储空间不足，请释放空间后重试。');
    if (reason === 'ConstraintError') throw new LibraryError('伙伴已存在，请重新创建。');
    throw new LibraryError('本机伙伴库暂时不可用，请稍后重试。');
  } finally {
    db?.close();
  }
}

function get<T>(store: IDBObjectStore, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const read = store.get(key);
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  });
}

function validImage(src: unknown) {
  if (!validPhotoSource(src)) return false;
  const data = src.slice(src.indexOf(',') + 1);
  return data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
}

function validPhoto(photo: Photo, max=1100) {
  const dimension = (n: number) => Number.isInteger(n) && n > 0 && n <= max;
  // A structured clone may carry a typed array from a different JS realm.
  const bytes = (data: Uint8Array) => ArrayBuffer.isView(data)
    && Object.prototype.toString.call(data) === '[object Uint8Array]' && data.length === MASK_SIZE ** 2;
  return photo && validImage(photo.src) && dimension(photo.width) && dimension(photo.height)
    && bytes(photo.mask) && bytes(photo.fingerprint)
    && (photo.warning === undefined || typeof photo.warning === 'string')
    && (photo.corrected === undefined || typeof photo.corrected === 'boolean');
}

function validFace(face: Box) {
  return face && [face.x, face.y, face.width, face.height].every(Number.isFinite)
    && face.width > 0 && face.height > 0;
}

function checkDraft(draft: Draft) {
  if (!draft || (draft.species !== 'cat' && draft.species !== 'dog') || typeof draft.name !== 'string'
    || !Array.isArray(draft.photos) || draft.photos.length !== slots.length
    || !Array.isArray(draft.checked) || draft.checked.length !== slots.length
    || !slots.every(i => (draft.photos[i] === null || validPhoto(draft.photos[i])) && typeof draft.checked[i] === 'boolean')
    || (draft.face !== undefined && !validFace(draft.face))) {
    throw new InvalidDraft('草稿资料损坏，已暂停新建。已保存的伙伴仍可使用。');
  }
}

function checkCustomId(id: string) {
  if (isBuiltIn(id)) throw new LibraryError('内置伙伴无法修改或移除。');
  if (typeof id !== 'string' || !id.trim()) throw new LibraryError('伙伴编号无效。');
}

function cleanName(name: string) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!usableName(clean)) throw new LibraryError('名字需要 1 到 10 个字。');
  return clean;
}

function checkCard(card: PetCard) {
  checkCustomId(card?.id);
  if (cleanName(card.name) !== card.name || (card.species !== 'cat' && card.species !== 'dog')
    || (card.example !== undefined && typeof card.example !== 'boolean')) {
    throw new LibraryError('伙伴资料无效。');
  }
  if (!card.avatar || card.avatar.length > 200_000 || !validImage(card.avatar)) {
    throw new LibraryError('伙伴头像无效，请重新生成。');
  }
}

function checkPet(pet: PersonalPet, card: PetCard) {
  if (pet?.id !== card.id || pet.name !== card.name || pet.species !== card.species || pet.example !== card.example
    || !Array.isArray(pet.photos) || pet.photos.length !== slots.length
    || !slots.every(i => validPhoto(pet.photos[i],pet.fit ? (i===0?2450:1200) : 1100) && hasSubject(pet.photos[i].mask))
    || !validFace(pet.face)) {
    throw new LibraryError('伙伴照片或资料损坏，请重新创建。');
  }
  if(pet.fit!==undefined) {
    if(pet.species!=='cat'||pet.example)throw new LibraryError('伙伴类型不匹配。');
    try {pet.fit=decodeFit(pet.fit);}
    catch {throw new LibraryError('测量资料已损坏，请重新导入伙伴包。');}
  }
}

// The built-ins live in code. The stored index contains only custom cards.
async function indexOf({ state }: Stores): Promise<LibraryIndex> {
  const saved = await get<LibraryIndex>(state, 'index');
  const cards:PetCard[] = builtIns.map(card=>({...card}));
  if (saved === undefined) return { cards, activeId: SUKI.id };
  const ids = new Set(cards.map(card=>card.id));
  if (!Array.isArray(saved?.cards)) throw new LibraryError('伙伴列表损坏。');
  for (const card of saved.cards) {
    checkCard(card);
    if (ids.has(card.id)) throw new LibraryError('伙伴列表损坏。');
    ids.add(card.id);
    cards.push(card);
  }
  if (!ids.has(saved.activeId)) throw new LibraryError('上次选择的伙伴不存在。');
  return { cards, activeId: saved.activeId };
}

function customCard(index: LibraryIndex, id: string) {
  checkCustomId(id);
  const card = index.cards.find(item => item.id === id);
  if (!card) throw new LibraryError('伙伴不存在，请重新打开伙伴库。');
  return card;
}

async function packageFor({ pets }: Stores, card: PetCard) {
  const pet = await get<PersonalPet>(pets, card.id);
  if (pet === undefined) throw new LibraryError('伙伴照片缺失，请重新创建。');
  checkPet(pet, card);
  return pet;
}

function edit(change: (index: LibraryIndex, stores: Stores) => Promise<void>): Promise<LibraryIndex> {
  return transaction('readwrite', async stores => {
    const index = await indexOf(stores);
    await change(index, stores);
    stores.state.put({ cards: index.cards.filter(card=>!isBuiltIn(card.id)), activeId: index.activeId }, 'index');
    return index;
  });
}

export async function getLibrary(): Promise<LibraryIndex> {
  return transaction('readonly', indexOf);
}

export async function readPet(id: string): Promise<PersonalPet> {
  return transaction('readonly', async stores => packageFor(stores, customCard(await indexOf(stores), id)));
}

// Keep the counter even when the draft is deleted. A delayed save in another
// tab must not restore deleted photos or consume a newer draft. Old libraries
// that predate this counter start at revision zero.
async function draftVersion(state: IDBObjectStore) {
  const n=await get<number>(state,'draftRevision');
  if(n===undefined)return 0;
  if(!Number.isSafeInteger(n)||n<0||n>=Number.MAX_SAFE_INTEGER)
    throw new LibraryError('草稿版本无法读取。');
  return n;
}

async function advanceDraft(state: IDBObjectStore, expected: number) {
  if(await draftVersion(state)!==expected) {
    throw new DraftConflict('其他窗口已更新或删除草稿。请返回伙伴列表，点「重新读取」。');
  }
  state.put(expected+1,'draftRevision');
}

export async function loadDraft(): Promise<DraftSnapshot> {
  return transaction('readonly', async ({ state }) => {
    const revision=await draftVersion(state);
    const draft = await get<Draft>(state, 'draft');
    if (draft !== undefined) checkDraft(draft);
    return {draft:draft??null,revision};
  });
}

export async function writeDraft(draft: Draft | null, revision: number): Promise<void> {
  return transaction('readwrite', async ({ state }) => {
    await advanceDraft(state,revision);
    if (draft === null) state.delete('draft');
    else {
      checkDraft(draft);
      state.put(draft, 'draft');
    }
  });
}

// Only used by the explicit recovery dialog. Re-read under the write lock in
// case another window repaired a draft while that dialog was open.
export async function discardInvalidDraft():Promise<number> {
  return transaction('readwrite',async({state})=>{
    const revision=await draftVersion(state);
    const saved=await get<Draft>(state,'draft');
    if(saved===undefined)return revision;
    try {checkDraft(saved);}
    catch(error) {
      if(!(error instanceof InvalidDraft))throw error;
      state.put(revision+1,'draftRevision');
      state.delete('draft');
      return revision+1;
    }
    throw new LibraryError('草稿已经恢复，请重新读取。');
  });
}

export async function savePet(pet: PersonalPet, avatar: string, activate: boolean, consumeRevision?: number): Promise<LibraryIndex> {
  return edit(async (index, { state, pets }) => {
    const { id, species, example } = pet;
    const name = cleanName(pet.name);
    const card = { id, species, name, avatar, ...(example === undefined ? {} : { example }) };
    checkCard(card);
    const entry = { ...pet, name };
    checkPet(entry, card);
    if (index.cards.some(other => other.id === id)) throw new LibraryError('伙伴已存在，请重新创建。');
    if (consumeRevision!==undefined && !entry.fit && !entry.example) {
      await advanceDraft(state,consumeRevision);
      state.delete('draft');
    }
    pets.add(entry, id);
    index.cards.push(card);
    if (activate) index.activeId = id;
  });
}

export async function activatePet(id: string): Promise<LibraryIndex> {
  return edit(async (index, stores) => {
    if (!isBuiltIn(id)) await packageFor(stores, customCard(index, id));
    index.activeId = id;
  });
}

export async function renamePet(id: string, name: string): Promise<LibraryIndex> {
  return edit(async (index, stores) => {
    const card = customCard(index, id);
    const clean = cleanName(name);
    const pet = await packageFor(stores, card);
    card.name = clean;
    stores.pets.put({ ...pet, name: clean }, id);
  });
}

export async function removePet(id: string): Promise<LibraryIndex> {
  return edit(async (index, { pets }) => {
    customCard(index, id);
    pets.delete(id);
    index.cards = index.cards.filter(card => card.id !== id);
    if (index.activeId === id) index.activeId = SUKI.id;
  });
}
