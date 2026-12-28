import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { cursorSizes } from '../domain/presets';
import { CatView } from './CatView';

const view = vi.hoisted(() => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }));
vi.mock('../cat/scene', () => ({ createView: () => view }));
const raster = vi.hoisted(() => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }));
vi.mock('../cat/software', () => ({ createSoftwareView: () => raster }));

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

it.each(['frame', 'lost', 'unavailable'])('replaces a failed WebGL canvas and keeps animating in software (%s)', async failure => {
  vi.stubGlobal('WebGL2RenderingContext', failure === 'unavailable' ? undefined : class {});
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  if (failure === 'frame') view.draw.mockImplementationOnce(() => { throw new Error('Empty drawing buffer'); });
  const { container, unmount } = render(<CatView small pose="run" yaw={1.2} fallback={<span>unavailable</span>} />);
  const first = container.querySelector('canvas');
  if (failure === 'lost') {
    await waitFor(() => expect(view.draw).toHaveBeenCalled());
    fireEvent(first!, new Event('webglcontextlost'));
  }
  await waitFor(() => expect(raster.draw).toHaveBeenCalled());
  expect(raster.draw.mock.calls[0][0]).toMatchObject({ pose: 'run', yaw: 1.2 });
  const next = container.querySelector('canvas');
  if (failure !== 'unavailable') {
    expect(next).not.toBe(first);
    expect(view.dispose).toHaveBeenCalledOnce();
  }
  expect(next?.dataset.renderer).toBe('cpu');
  unmount();
  expect(raster.dispose).toHaveBeenCalledOnce();
});
