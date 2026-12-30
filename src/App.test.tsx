import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-05-11T10:00:00+08:00'));
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('App', () => {
  it('keeps the library open when focus ends and shows a way back to the credited reminder',()=>{
    render(<App/>);
    fireEvent.click(screen.getByRole('button',{name:'开始专注'}));
    fireEvent.click(screen.getByRole('button',{name:'打开我的伙伴'}));
    act(()=>{vi.setSystemTime(Date.now()+1500_000);vi.advanceTimersByTime(1000);});
    expect(screen.getByRole('heading',{name:'我的伙伴'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'专注完成，返回计时'}));
    expect(screen.getByText('今日小鱼干：1 条')).toBeInTheDocument();
    expect(screen.getByText('猫猫奖励你一条小鱼干。')).toBeInTheDocument();
  });

  it('lets the user try each 3D action and rotate the scene while the clock keeps running', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));
    fireEvent.click(screen.getByRole('button', { name: '动作' }));
    const viewer = screen.getByRole('slider', { name: '旋转寿喜' });
    const initial = viewer.getAttribute('aria-valuenow');
    fireEvent.keyDown(viewer, { key: 'ArrowRight' });
    expect(viewer.getAttribute('aria-valuenow')).not.toBe(initial);
    for (const name of ['坐好', '散步', '奔跑', '左爪', '右爪', '举双爪', '抱住', '伸懒腰', '打盹', '撒娇', '晕乎乎', '叼小鱼']) {
      const button = screen.getByRole('button', { name });
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    expect(screen.getByText('24:57')).toBeInTheDocument();
  });

  it('applies a preset to the idle display and keeps existing session progress', () => {
    render(<App />);
    const choose = (value: string) => {
      fireEvent.click(screen.getByRole('button', { name: '设置' }));
      fireEvent.change(screen.getByRole('combobox'), { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: '返回' }));
    };
    choose('short');
    expect(screen.getByText('15:00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));
    act(() => { vi.advanceTimersByTime(2000); });
    choose('deep');
    expect(screen.getByText('14:58')).toBeInTheDocument();
  });

  it('leaves the original portrait in the timer and gives visible feedback when petted', () => {
    render(<App />);
    const pet = screen.getByRole('button', { name: '摸摸猫猫' });
    fireEvent.click(pet);
    expect(pet).toHaveAttribute('data-petted', 'true');
    act(() => { vi.advanceTimersByTime(1500); });
    fireEvent.click(pet);
    act(() => { vi.advanceTimersByTime(450); });
    expect(pet).toHaveAttribute('data-petted', 'true');
    act(() => { vi.advanceTimersByTime(1400); });
    expect(pet).toHaveAttribute('data-petted', 'false');
  });

  it('recovers a finished session and only credits its fish once on reload', () => {
    const first = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));
    first.unmount();
    vi.setSystemTime(Date.now() + 1501_000);
    const second = render(<App />);
    expect(screen.getByText('今日小鱼干：1 条')).toBeInTheDocument();
    second.unmount();
    render(<App />);
    expect(screen.getByText('今日小鱼干：1 条')).toBeInTheDocument();
  });

  it('starts, completes focus, and awards a fish', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));
    act(() => {
      vi.setSystemTime(new Date('2026-05-11T10:25:00+08:00'));
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getByText('猫猫奖励你一条小鱼干。')).toBeInTheDocument();
    expect(screen.getByText('今日小鱼干：1 条')).toBeInTheDocument();
  });

  it('dismisses the focus completion reminder when clicking later', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));
    act(() => {
      vi.setSystemTime(new Date('2026-05-11T10:25:00+08:00'));
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getByText('猫猫奖励你一条小鱼干。')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '稍后' }));

    expect(screen.queryByText('猫猫奖励你一条小鱼干。')).not.toBeInTheDocument();
  });

  it('pets the cat without changing the timer', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '摸摸猫猫' }));

    expect(screen.getByText(/喵|坚持|喝水|安静/)).toBeInTheDocument();
    expect(screen.getByText('25:00')).toBeInTheDocument();
  });

  it('switches to transparent mini widget shell', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '切换迷你挂件' }));

    expect(screen.getByRole('main')).toHaveClass('mini-widget');
    expect(document.documentElement).toHaveClass('is-mini-mode');
  });

  it('counts a completed focus session on the current day after midnight', () => {
    vi.setSystemTime(new Date(2026, 4, 11, 23, 59, 30));
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '开始专注' }));

    act(() => {
      vi.setSystemTime(new Date(2026, 4, 12, 0, 24, 30));
      vi.advanceTimersByTime(1000);
    });

    const saved = JSON.parse(localStorage.getItem('tomato-buddy:v1') ?? '{}');

    expect(screen.getByText('今日小鱼干：1 条')).toBeInTheDocument();
    expect(screen.getByText('今日专注：25 分钟')).toBeInTheDocument();
    expect(saved.stats).toEqual({
      date: '2026-05-12',
      completedPomodoros: 1,
      focusSeconds: 1500,
      fishCount: 1,
    });
  }, 10000);
});
