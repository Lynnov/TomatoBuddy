import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { cursorSizes } from '../domain/presets';
import { CatView } from './CatView';

const view = vi.hoisted(() => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }));
vi.mock('../cat/scene', () => ({ createView: () => view }));
const raster = vi.hoisted(() => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }));
vi.mock('../cat/software', () => ({ createSoftwareView: () => raster }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it.each([true, false])('respects the native 3D software preference (%s)', async software => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('__TOMATO_BUDDY_SOFTWARE_3D__', software);
  const { container, unmount } = render(<CatView small pose="walk" yaw={-.4} fallback={null} />);
  const canvas = container.querySelector('canvas')!;
  await waitFor(() => expect((software ? raster : view).draw).toHaveBeenCalled());
  fireEvent(document, new Event('visibilitychange'));
  await new Promise(resolve => requestAnimationFrame(resolve));
  expect(canvas.dataset.renderer).toBe(software ? 'cpu' : 'webgl2');
  expect((software ? view : raster).draw).not.toHaveBeenCalled();
  unmount();
});

it('paints while occluded and waits for a visible animation frame before enabling WebGL', async () => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { container, unmount } = render(<CatView small pose="paw" yaw={-.2} fallback={null} />);
  await waitFor(() => expect(raster.draw).toHaveBeenCalled());
  expect(view.draw).not.toHaveBeenCalled();
  const first = container.querySelector('canvas')!;
  expect(first.dataset.renderer).toBe('cpu');
  visibility.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  visibility.mockReturnValue('hidden');
  fireEvent(document, new Event('visibilitychange'));
  await new Promise(resolve => requestAnimationFrame(resolve));
  expect(view.draw).not.toHaveBeenCalled();
  visibility.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  await waitFor(() => expect(view.draw).toHaveBeenCalled());
  expect(view.draw.mock.calls[0][0]).toMatchObject({ pose:'paw', yaw:-.2 });
  expect(container.querySelector('canvas')?.dataset.renderer).toBe('webgl2');
  expect(container.querySelector('canvas')).not.toBe(first);
  expect(raster.dispose).toHaveBeenCalledOnce();
  fireEvent(container.querySelector('canvas')!, new Event('webglcontextlost'));
  await waitFor(() => expect(container.querySelector('canvas')?.dataset.renderer).toBe('cpu'));
  fireEvent(document, new Event('visibilitychange'));
  await new Promise(resolve => requestAnimationFrame(resolve));
  expect(container.querySelector('canvas')?.dataset.renderer).toBe('cpu');
  unmount();
});

it('cancels the pending GPU upgrade if an occluded window closes', async () => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { unmount } = render(<CatView small pose="sit" yaw={0} fallback={null} />);
  await waitFor(() => expect(raster.draw).toHaveBeenCalled());
  visibility.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  unmount();
  await new Promise(resolve => requestAnimationFrame(resolve));
  expect(raster.dispose).toHaveBeenCalledOnce();
  expect(view.draw).not.toHaveBeenCalled();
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
