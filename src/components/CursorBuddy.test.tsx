import { act, cleanup, fireEvent, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as cursorService from '../services/cursor';
import { DesktopBuddy, useDesktopSync } from './CursorBuddy';

vi.mock('../cat/scene', () => ({ createView: () => ({ resize() {}, draw() {}, dispose() {} }) }));

class TestChannel {
  static last: TestChannel;
  constructor() { TestChannel.last = this; }
  onmessage!: (event: { data: unknown }) => void;
  postMessage = vi.fn();
  close = vi.fn();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('desktop companion visibility', () => {
  function mountFollower() {
    vi.stubGlobal('BroadcastChannel', TestChannel);
    vi.stubGlobal('WebGL2RenderingContext', class {});
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const listen = vi.spyOn(cursorService, 'listenToCursor').mockResolvedValue(undefined);
    const { container } = render(<DesktopBuddy />);
    const show = (companionId?: string, hidden = false) => act(() => {
      TestChannel.last.onmessage({ data: { mode: 'idle', hidden, companionId } });
    });
    const canvas = () => container.querySelector('canvas');
    return { show, canvas, listen, buddy: container.querySelector('.cursor-buddy') };
  }

  it('keeps one cursor listener without mounting a temporary default canvas between companions', async () => {
    const { show, canvas, listen, buddy } = mountFollower();
    show('ragdoll');
    await waitFor(() => expect(canvas()).toHaveAttribute('data-companion', 'ragdoll'));
    show('snow');
    expect(canvas()).toBeNull();
    await waitFor(() => expect(canvas()).toHaveAttribute('data-companion', 'snow'));
    const snow = canvas();
    show('snow', true);
    expect(canvas()).toBe(snow);
    expect(snow).not.toBeVisible();
    show('snow');
    expect(snow).toBeVisible();
    expect(listen).toHaveBeenCalledOnce();
    act(() => listen.mock.calls[0][0]({ dx: 0, dy: 0, buttons: 1 }));
    expect(buddy).toHaveAttribute('data-pose', 'paw');
  });

  it.each([undefined, 'suki'])('shows the default companion for ID %s', async id => {
    const { show, canvas } = mountFollower();
    show('ragdoll');
    await waitFor(() => expect(canvas()).toHaveAttribute('data-companion', 'ragdoll'));
    show(id);
    expect(canvas()).toHaveAttribute('data-companion', 'suki');
    expect(canvas()).toBeVisible();
  });

  it('ignores stale follower errors and resends the current ID for a retry',()=>{
    vi.stubGlobal('BroadcastChannel',TestChannel);
    const {result}=renderHook(()=>useDesktopSync(true,'focus','cat-2'));
    act(()=>TestChannel.last.onmessage({data:{unavailable:'dog-1'}}));
    expect(result.current.failed).toBe(false);
    act(()=>TestChannel.last.onmessage({data:{unavailable:'cat-2'}}));
    expect(result.current.failed).toBe(true);
    act(()=>result.current.retry());
    expect(result.current.failed).toBe(false);
    expect(TestChannel.last.postMessage).toHaveBeenLastCalledWith({mode:'focus',hidden:false,companionId:'cat-2',attempt:1});
  });
  it('sends the selected ID without any private image data and refreshes it on readiness', () => {
    vi.stubGlobal('BroadcastChannel', TestChannel);
    const hook = renderHook(({ id }) => useDesktopSync(true, 'focus', id), {initialProps:{id:'cat-1'}});
    const first = TestChannel.last;
    expect(first.postMessage).toHaveBeenLastCalledWith({mode:'focus',hidden:false,companionId:'cat-1'});
    hook.rerender({id:'dog-2'});
    const changed = TestChannel.last;
    act(() => changed.onmessage({ data: 'ready' }));
    expect(changed.postMessage).toHaveBeenLastCalledWith({mode:'focus',hidden:false,companionId:'dog-2'});
    hook.unmount();
  });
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
