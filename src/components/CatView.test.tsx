import { render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { cursorSizes } from '../domain/presets';
import { CatView } from './CatView';

const view = vi.hoisted(() => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }));
vi.mock('../cat/scene', () => ({ createView: () => view }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('keeps one drawing buffer for the square companion while its display size changes', async () => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const observe = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    observe = observe;
    disconnect() {}
  });
  const cat = (size: number) => (
    <div style={{ width: size, height: size }}>
      <CatView small pose="sit" yaw={0} fallback={null} />
    </div>
  );
  const { rerender, unmount } = render(cat(104));
  const maxSide = Math.max(...cursorSizes.map(item => item.size));
  await waitFor(() => expect(view.resize).toHaveBeenCalled());
  for (const { size } of cursorSizes) rerender(cat(size));
  expect(view.resize).toHaveBeenCalledExactlyOnceWith(maxSide, maxSide, 2);
  expect(observe).not.toHaveBeenCalled();
  unmount();
  expect(view.dispose).toHaveBeenCalledOnce();
});
