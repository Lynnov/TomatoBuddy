import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('desktop cursor bridge', () => {
  it.each([
    ['Macintosh; Intel Mac OS X 10_15_7', true, true],
    ['Windows NT 10.0; Win64; x64', true, true],
    ['Macintosh; Intel Mac OS X 10_15_7', false, false],
    ['Windows NT 10.0; Win64; x64', false, false],
    ['X11; Linux x86_64', true, false],
  ])('uses the native cursor on %s only in a supported desktop app (%s)', async (platform, native, expected) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(`Mozilla/5.0 (${platform}) AppleWebKit/605.1.15`);
    vi.stubGlobal('isTauri', native);
    const { desktopCursor } = await import('./cursor');
    expect(desktopCursor).toBe(expected);
  });

  it('serializes creating, resizing and closing the same desktop window', async () => {
    let created!: () => void;
    const opening = new Promise<void>(resolve => { created = resolve; });
    const invoke = vi.fn().mockReturnValueOnce(opening).mockResolvedValue(undefined);
    vi.stubGlobal('__TAURI_INTERNALS__', { invoke });
    const { setCursorBuddy } = await import('./cursor');
    const operations = [setCursorBuddy(true, 104), setCursorBuddy(true, 128), setCursorBuddy(false, 128)];
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    created();
    await Promise.all(operations);
    expect(invoke.mock.calls.map(([command, args]) => [command, args])).toEqual([
      ['set_cursor_buddy', { enabled: true, size: 104 }],
      ['set_cursor_buddy', { enabled: true, size: 128 }],
      ['set_cursor_buddy', { enabled: false, size: 128 }],
    ]);
  });
});
