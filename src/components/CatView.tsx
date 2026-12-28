import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Frame } from '../cat/scene';
import { cursorSizes } from '../domain/presets';

const cursorSide = Math.max(...cursorSizes.map(({ size }) => size));
type Renderer = 'webgl2' | 'cpu' | 'portrait';
const withoutWebGL = (): Renderer => window.CanvasRenderingContext2D ? 'cpu' : 'portrait';
type Selection = Renderer | 'preview';

function initialRenderer(): Selection {
  // Virtual macOS graphics can expose a working WebGL framebuffer which
  // never gets composited over the transparent desktop window.
  if (!window.WebGL2RenderingContext || Reflect.get(window, '__TOMATO_BUDDY_SOFTWARE_3D__') === true) {
    return withoutWebGL();
  }
  // An occluded WKWebView can draw into the GL buffer without ever
  // presenting it. Keep a 3D software frame until the window can repaint.
  if (document.visibilityState === 'hidden' && window.CanvasRenderingContext2D) return 'preview';
  return 'webgl2';
}

interface CatViewProps extends Frame {
  small?: boolean;
  trackEyes?: boolean;
  motion?: RefObject<Frame>;
  fallback: ReactNode;
}

export function CatView({ pose, yaw, motion, small = false, trackEyes, fallback }: CatViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ownFrame = useRef<Frame>({ pose, yaw });
  const frame = motion ?? ownFrame;
  const [selection, setRenderer] = useState<Selection>(initialRenderer);
  const renderer = selection === 'preview' ? 'cpu' : selection;
  useEffect(() => { Object.assign(ownFrame.current, { pose, yaw }); }, [pose, yaw]);

  useEffect(() => {
    if (selection !== 'preview') return;
    let ticket = 0;
    const onVisibility = () => {
      window.cancelAnimationFrame(ticket);
      if (document.visibilityState !== 'visible') return;
      ticket = window.requestAnimationFrame(() => {
        if (document.visibilityState === 'visible') {
          setRenderer(current => current === 'preview' ? 'webgl2' : current);
        }
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.cancelAnimationFrame(ticket);
    };
  }, [selection]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || renderer === 'portrait') return;
    let cancelled = false;
    let release: (() => void) | undefined;
    const loseContext = () => {
      if (!cancelled) setRenderer(renderer === 'webgl2' ? withoutWebGL() : 'portrait');
    };
    element.addEventListener('webglcontextlost', loseContext);
    const load = renderer === 'webgl2'
      ? import('../cat/scene').then(m => m.createView)
      : import('../cat/software').then(m => m.createSoftwareView);
    void load.then(createView => {
      if (cancelled) return;
      const surface = element;
      const view = createView(surface, small);
      release = view.dispose;
      let last = 0, id = 0;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      let width = 0, height = 0, ratio = 0;
      function resize() {
        const w = surface.clientWidth || 180, h = surface.clientHeight || 180;
        if (w === width && h === height && ratio === window.devicePixelRatio) return;
        width = w;
        height = h;
        ratio = window.devicePixelRatio;
        try {
          view.resize(width, height, ratio);
          last = 0;
        } catch { loseContext(); }
      }
      // The square cursor window can change size while it is visible. Keep the
      // buffer stable so WebKit does not drop its composited layer on resize.
      const observer = small ? undefined : new ResizeObserver(resize);
      if (small) view.resize(cursorSide, cursorSide, 2);
      else {
        observer?.observe(element);
        resize();
      }
      const aim = (event: MouseEvent) => {
        const r = element.getBoundingClientRect();
        const limit = (v: number) => Math.max(-1, Math.min(1, v));
        frame.current.lookX = limit((event.clientX - r.left - r.width / 2) / 115);
        frame.current.lookY = limit((event.clientY - r.top - r.height / 3) / 145);
      };
      const resetAim = () => { frame.current.lookX = frame.current.lookY = 0; };
      if (trackEyes) {
        window.addEventListener('mousemove', aim);
        document.documentElement.addEventListener('mouseleave', resetAim);
      }
      let previous = '';
      function tick(now: number) {
        if (cancelled) return;
        const current = frame.current;
        const still = current.pose === 'sit' || current.pose === 'sleep';
        const interval = 1000 / (renderer === 'cpu' ? (still ? 12 : 24) : (still ? 15 : 30));
        const key = current.pose + (motion && !reduced.matches ? '' : current.yaw);
        if (!last || key !== previous || (!reduced.matches && now - last >= interval - 1)) {
          const blend = !last || reduced.matches ? 1 : 1 - Math.exp(-Math.max(8, now - last) / 72);
          try {
            view.draw(current, reduced.matches ? .24 : now / 1000, blend);
          } catch {
            loseContext();
            return;
          }
          previous = key;
          last = now;
        }
        id = window.requestAnimationFrame(tick);
      }
      release = () => {
        window.cancelAnimationFrame(id);
        window.removeEventListener('mousemove', aim);
        document.documentElement.removeEventListener('mouseleave', resetAim);
        observer?.disconnect();
        view.dispose();
      };
      // A newly opened macOS window may not have received an animation
      // callback yet. Draw the first pose as soon as the surface is sized.
      tick(performance.now());
    }).catch(loseContext);
    return () => {
      cancelled = true;
      element.removeEventListener('webglcontextlost', loseContext);
      release?.();
    };
  }, [renderer, frame, small, trackEyes]);

  // WebGL and 2D contexts are exclusive for the lifetime of a canvas.
  return renderer === 'portrait' ? <>{fallback}</> :
    <canvas key={renderer} className="cat-model" aria-hidden="true" ref={canvas} data-renderer={renderer} data-pose={pose} />;
}
