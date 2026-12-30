import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as cursorService from './services/cursor';
import { CursorBuddy } from './components/CursorBuddy';
import { ActiveCompanion } from './companions/active';
import { builtIns } from './companions/types';

const follower = () => document.querySelector('.cursor-buddy');
const toggle = () => screen.getByRole('switch', { name: '鼠标跟随' });
const move = (x: number, buttons = 0) => fireEvent.mouseMove(window, { clientX: x, clientY: 80, buttons });
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('cursor companion', () => {
  it('uses one native pointer listener while the same follower switches between all resident models', () => {
    const listen = vi.spyOn(cursorService,'listenToCursor').mockResolvedValue(undefined);
    const show = (card:typeof builtIns[number]) =>
      <ActiveCompanion.Provider value={card.id==='suki' ? null : {model:card.id,pet:card,asset:{avatar:card.id+'.webp'}}}>
        <CursorBuddy desktop mode="idle" />
      </ActiveCompanion.Provider>;
    const view = render(show(builtIns[0]));
    for (const card of builtIns.slice(1)) view.rerender(show(card));
    expect(listen).toHaveBeenCalledTimes(1);
    const sample = listen.mock.calls[0][0];
    act(()=>sample({dx:1,dy:0,buttons:1}));
    expect(follower()).toHaveAttribute('data-pose','paw');
    act(()=>sample({dx:0,dy:0,buttons:0}));
    advance(550);
    expect(follower()).toHaveAttribute('data-pose','sit');
    act(()=>sample({dx:-62,dy:1,buttons:0}));
    expect(follower()).toHaveAttribute('data-facing','left');
    expect(follower()).toHaveAttribute('data-pose','run');
  });
  it('offers only mini and small, resizes in place and remembers mini near screen edges', () => {
    const page = render(<App />);
    fireEvent.click(toggle());
    const cat = follower();
    const edge = window.innerWidth - 2;
    move(edge);
    expect(cat).toHaveStyle({ width: '80px', height: '80px', transform: `translate3d(${edge - 94}px, 94px, 0)` });
    fireEvent.click(screen.getByRole('button', { name: '设置' }));
    const sizes = within(screen.getByRole('group', { name: '跟随猫大小' }));
    expect(sizes.getAllByRole('button').map(button => button.textContent)).toEqual(['迷你', '小号']);
    expect(sizes.getByRole('button', { pressed: true })).toHaveTextContent('小号');
    for (const [name, size] of [['迷你', 56], ['小号', 80], ['迷你', 56]] as const) {
      fireEvent.click(sizes.getByRole('button', { name }));
      expect(sizes.getByRole('button', { pressed: true })).toHaveTextContent(name);
      expect(follower()).toBe(cat);
      expect(cat).toHaveStyle({ width: `${size}px`, height: `${size}px`, transform: `translate3d(${edge - size - 14}px, 94px, 0)` });
    }
    page.unmount();
    render(<App />);
    expect(toggle()).toBeChecked();
    expect(follower()).toHaveStyle({ width: '56px', height: '56px' });
  });
  it('holds a quick tap long enough to see the raised paw', () => {
    render(<App />);
    fireEvent.click(toggle());
    fireEvent.mouseDown(window, { buttons: 1 });
    advance(45);
    fireEvent.mouseUp(window, { buttons: 0 });
    advance(400);
    expect(follower()).toHaveAttribute('data-pose', 'paw');
    advance(100);
    expect(follower()).toHaveAttribute('data-pose', 'sit');
  });
  it('recognizes sustained speed even with small high-frequency mouse samples', () => {
    render(<App />);
    fireEvent.click(toggle());
    move(4);
    for (let x = 16; x < 125; x += 12) {
      advance(8);
      move(x);
    }
    expect(follower()).toHaveAttribute('data-pose', 'run');
    advance(60);
    move(125);
    expect(follower()).toHaveAttribute('data-pose', 'walk');
  });
  it('steps out of the way while the pointer is over the portrait or mini widget', () => {
    render(<App />);
    fireEvent.click(toggle());
    move(46);
    fireEvent.mouseMove(screen.getByRole('button', { name: '摸摸猫猫' }));
    expect(follower()).not.toBeVisible();
    move(54);
    expect(follower()).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '切换迷你挂件' }));
    fireEvent.mouseMove(screen.getByRole('main'));
    expect(follower()).not.toBeVisible();
  });
  it('opts in, remembers the choice across reloads and can be disabled directly in mini mode', () => {
    const view = render(<App />);
    expect(follower()).toBeNull();
    expect(toggle()).not.toBeChecked();
    fireEvent.click(toggle());
    move(40);
    expect(follower()).toHaveAttribute('aria-hidden', 'true');
    view.unmount();
    render(<App />);
    expect(toggle()).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: '切换迷你挂件' }));
    fireEvent.click(toggle());
    move(60);
    expect(follower()).toBeNull();
    expect(JSON.parse(localStorage.getItem('tomato-buddy:v1')!).settings.cursorEnabled).toBe(false);
  });

  it('responds to movement, swats, dragging, release and idleness without touching the timer', () => {
    render(<App />);
    fireEvent.click(toggle());
    move(80);
    move(70);
    expect(follower()).toHaveAttribute('data-pose', 'walk');
    expect(follower()).toHaveAttribute('data-facing', 'left');
    fireEvent.mouseDown(window, { button: 0, buttons: 1, clientX: 70, clientY: 80 });
    expect(follower()).toHaveAttribute('data-pose', 'paw');
    move(95, 1);
    expect(follower()).toHaveAttribute('data-pose', 'drag');
    fireEvent.mouseUp(window, { buttons: 0, clientX: 95, clientY: 80 });
    advance(800);
    expect(follower()).toHaveAttribute('data-pose', 'sit');
    advance(8500);
    expect(follower()).toHaveAttribute('data-pose', 'sleep');
    move(180);
    expect(follower()).toHaveAttribute('data-pose', 'run');
    expect(screen.getByText('25:00')).toBeInTheDocument();
    expect(screen.getByText('今日小鱼干：0 条')).toBeInTheDocument();
    fireEvent.mouseOut(window, { relatedTarget: null });
    expect(follower()).not.toBeVisible();
  });

  it('reacts to quick reversals, settles, and stays usable for the next click', () => {
    render(<App />);
    fireEvent.click(toggle());
    for (const x of [35, 145, 35, 145, 35, 145]) {
      move(x);
      advance(60);
    }
    expect(follower()).toHaveAttribute('data-pose', 'dizzy');
    advance(1500);
    expect(follower()).toHaveAttribute('data-pose', 'sit');
    fireEvent.mouseDown(window, { button: 2, buttons: 2, clientX: 145, clientY: 80 });
    expect(follower()).toHaveAttribute('data-pose', 'other-paw');
  });

  it('temporarily shrinks the same follower during focus, even after restoring a session', () => {
    const view = render(<App />);
    fireEvent.click(toggle());
    const cat = follower();
    move(window.innerWidth - 2);
    click('开始专注');
    expect(follower()).toBe(cat);
    expect(cat).toHaveStyle({ width: '56px', height: '56px' });
    expect(JSON.parse(localStorage.getItem('tomato-buddy:v1')!).settings.cursorSize).toBe(80);
    view.unmount();
    render(<App />);
    expect(follower()).toHaveStyle({ width: '56px' });
    click('暂停');
    expect(follower()).toHaveStyle({ width: '80px' });
    click('继续');
    expect(follower()).toHaveStyle({ width: '56px' });
    vi.setSystemTime(Date.now() + 1500_000);
    advance(1000);
    expect(follower()).toHaveStyle({ width: '80px' });
    click('开始休息');
    expect(follower()).toHaveStyle({ width: '80px' });
  });

  it('gives focus hiding priority and restores the latest preferred size on reset', () => {
    render(<App />);
    click('开始专注');
    expect(follower()).toBeNull();
    fireEvent.click(toggle());
    expect(follower()).toHaveStyle({ width: '56px' });
    click('设置');
    const hide = screen.getByLabelText('专注时隐藏跟随猫');
    const sizes = screen.getByRole('group', { name: '跟随猫大小' });
    expect(sizes).toHaveAccessibleDescription(/专注时.*迷你/);
    expect(within(sizes).getByRole('button', { pressed: true })).toHaveTextContent('小号');
    fireEvent.click(hide);
    expect(follower()).toBeNull();
    expect(sizes).toHaveAccessibleDescription(/专注时.*隐藏/);
    fireEvent.click(hide);
    expect(follower()).toHaveStyle({ width: '56px' });
    click('迷你');
    click('返回');
    click('重置');
    expect(follower()).toHaveStyle({ width: '56px' });
    expect(toggle()).toBeChecked();
  });

  it('sends only size transitions to the desktop follower, including resume and reset', () => {
    vi.spyOn(cursorService, 'desktopCursor', 'get').mockReturnValue(true);
    const sync = vi.spyOn(cursorService, 'setCursorBuddy').mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(toggle());
    sync.mockClear();
    click('开始专注');
    advance(3000);
    click('暂停');
    click('继续');
    click('重置');
    expect(sync.mock.calls).toEqual([[true, 56], [true, 80], [true, 56], [true, 80]]);
  });

  it('can tuck away for focus and bring a fish back exactly once when the timer ends', () => {
    render(<StrictMode><App /></StrictMode>);
    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole('button', { name: '设置' }));
    fireEvent.click(screen.getByLabelText('专注时隐藏跟随猫'));
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));
    expect(follower()).toBeNull();
    vi.setSystemTime(Date.now() + 1500_000);
    advance(1000);
    move(100);
    expect(follower()).toHaveAttribute('data-mode', 'focusComplete');
    expect(screen.getByText('今日小鱼干：1 条')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '开始休息' }));
    expect(follower()).toHaveAttribute('data-mode', 'break');
    expect(screen.getByText('05:00')).toBeInTheDocument();
  });
});
