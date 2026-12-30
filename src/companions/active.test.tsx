import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { it,expect,afterEach } from 'vitest';
import { builtIns } from './types';
import { ActiveCompanion } from './active';
import type { Companion } from './assets';
import { PixelCat } from '../components/PixelCat';
import { CursorSwitch } from '../components/CursorSwitch';
import { ActionGallery } from '../components/ActionGallery';
import { ReminderCard } from '../components/ReminderCard';
import { TimerDisplay } from '../components/TimerDisplay';
import { SettingsPanel } from '../components/SettingsPanel';
import { loadAppStorage } from '../services/storage';

it.each(['tutu','snow','ragdoll','siamese','dachshund'])('presents all twelve actions and an accurate focus reward for %s',id=>{
  const pet=builtIns.find(card=>card.id===id);
  if(!pet||pet.id==='suki')throw new Error('Missing new built-in '+id);
  render(<ActiveCompanion.Provider value={{pet,model:pet.id,asset:{avatar:id+'.webp'}}}>
    <ActionGallery/>
  </ActiveCompanion.Provider>);
  expect(screen.getAllByRole('button')).toHaveLength(12);
  const dog=id==='dachshund';
  fireEvent.click(screen.getByRole('button',{name:dog?'庆祝':'叼小鱼'}));
  expect(document.querySelector('.action-hint')).toHaveTextContent(pet.name);
  expect(document.querySelector('.action-hint')).toHaveTextContent(dog?/摇.*尾巴/:/小鱼/);
});

const puppy={pet:{id:'cookie',species:'dog',name:'曲奇'},asset:{avatar:'data:image/png;base64,QQ=='}} as Companion;
afterEach(cleanup);

it('uses the saved cutout and name in unsupported browsers, including focus feedback',()=>{
  render(<ActiveCompanion.Provider value={puppy}>
    <TimerDisplay mode="idle" remainingSeconds={360} durationSeconds={360}/>
    <TimerDisplay mode="break" remainingSeconds={60} durationSeconds={60}/>
    <PixelCat onPet={()=>{}} mode="idle" message={null}/>
    <CursorSwitch enabled={false} tucked={false} onToggle={()=>{}}/>
    <ReminderCard mode="focusComplete" onPrimary={()=>{}} onDismiss={()=>{}}/>
    <SettingsPanel settings={loadAppStorage('2026-12-29').settings} onChange={()=>{}}/>
  </ActiveCompanion.Provider>);
  expect(screen.getByRole('button',{name:'摸摸曲奇'}).querySelector('img')?.src).toEqual(puppy.asset.avatar);
  expect(screen.getByRole('switch')).toHaveAccessibleDescription(/曲奇/);
  expect(screen.getByRole('dialog')).toHaveTextContent('曲奇');
  expect(screen.getByText('曲奇在等你')).toBeInTheDocument();
  expect(screen.getByText('和曲奇一起休息')).toBeInTheDocument();
  expect(screen.getByRole('group',{name:'跟随伙伴大小'})).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/寿喜|猫猫|跟随猫/);
});

it('exposes the active animal’s own action descriptions in the gallery',()=>{
  render(<ActiveCompanion.Provider value={puppy}><ActionGallery/></ActiveCompanion.Provider>);
  expect(screen.getByRole('slider',{name:'旋转曲奇'})).toBeInTheDocument();
  expect(document.body.textContent).toContain('曲奇');
  expect(document.body.textContent).not.toMatch(/寿喜|叼小鱼/);
  expect(screen.getByRole('button',{name:'抬头'})).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/双爪|左爪|右爪/);
});

it('offers paw gestures only when four contacts can be separated',()=>{
  const standing={...puppy,asset:{...puppy.asset,surface:{footing:{x:0,z:0}}}} as Companion;
  render(<ActiveCompanion.Provider value={standing}><ActionGallery/></ActiveCompanion.Provider>);
  expect(screen.getByRole('button',{name:'双爪'})).toBeInTheDocument();
});
