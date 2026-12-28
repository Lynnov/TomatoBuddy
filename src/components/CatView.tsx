import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Frame } from '../cat/scene';
import { cursorSizes } from '../domain/presets';

const cursorSide = Math.max(...cursorSizes.map(({ size }) => size));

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
  const [failed, setFailed] = useState(!window.WebGL2RenderingContext);
  useEffect(() => { Object.assign(ownFrame.current, { pose, yaw }); }, [pose, yaw]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || failed) return;
    let cancelled = false;
    let release: (() => void) | undefined;
    const loseContext = () => setFailed(true);
    element.addEventListener('webglcontextlost', loseContext);
    void import('../cat/scene').then(({ createView }) => {
      if (cancelled) return;
      const surface = element;
      const view = createView(surface, small);
      let last = 0, id = 0;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      function resize() {
        view.resize(surface.clientWidth || 180, surface.clientHeight || 180, window.devicePixelRatio);
        last = 0;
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
        const current = frame.current;
        const still = current.pose === 'sit' || current.pose === 'sleep';
        const interval = 1000 / (still ? 15 : 30);
        const key = current.pose + (motion && !reduced.matches ? '' : current.yaw);
        if (!last || key !== previous || (!reduced.matches && now - last >= interval - 1)) {
          const blend = !last || reduced.matches ? 1 : 1 - Math.exp(-Math.max(8, now - last) / 72);
          view.draw(current, reduced.matches ? 0.24 : now / 1000, blend);
          previous = key;
          last = now;
        }
        id = window.requestAnimationFrame(tick);
      }
      id = window.requestAnimationFrame(tick);
      release = () => {
        window.cancelAnimationFrame(id);
        window.removeEventListener('mousemove', aim);
        document.documentElement.removeEventListener('mouseleave', resetAim);
        observer?.disconnect();
        view.dispose();
      };
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      element.removeEventListener('webglcontextlost', loseContext);
      release?.();
    };
  }, [failed, frame, small, trackEyes]);

  return failed ? <>{fallback}</> : <canvas className="cat-model" aria-hidden="true" ref={canvas} data-pose={pose} />;
}
