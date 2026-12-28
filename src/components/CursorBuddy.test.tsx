import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDesktopSync } from './CursorBuddy';

class TestChannel {
  static last: TestChannel;
  constructor() { TestChannel.last = this; }
  onmessage!: (event: { data: unknown }) => void;
  postMessage = vi.fn();
  close = vi.fn();
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('desktop companion visibility', () => {
  it('sends the latest phase on readiness and never echoes another timer’s update', () => {
    vi.stubGlobal('BroadcastChannel', TestChannel);
    const hook = renderHook(() => useDesktopSync(true, 'break'));
    const channel = TestChannel.last;
    channel.postMessage.mockClear();
    act(() => channel.onmessage({ data: { mode: 'idle', hidden: false } }));
    expect(channel.postMessage).not.toHaveBeenCalled();
    act(() => channel.onmessage({ data: 'ready' }));
    expect(channel.postMessage).toHaveBeenCalledWith({ mode: 'break', hidden: false });
    const mini = render(<main className="mini-widget" />).getByRole('main');
    fireEvent.mouseOver(mini);
    expect(channel.postMessage).toHaveBeenLastCalledWith({ mode: 'break', hidden: true });
    fireEvent.mouseOut(mini, { relatedTarget: null });
    expect(channel.postMessage).toHaveBeenLastCalledWith({ mode: 'break', hidden: false });
    hook.unmount();
    expect(channel.close).toHaveBeenCalledOnce();
  });
});
