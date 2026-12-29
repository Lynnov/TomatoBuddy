import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const follower = () => document.querySelector('.cursor-buddy');
const toggle = () => screen.getByRole('switch', { name: '鼠标跟随' });
const move = (x: number, buttons = 0) => fireEvent.mouseMove(window, { clientX: x, clientY: 80, buttons });
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('cursor companion', () => {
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
