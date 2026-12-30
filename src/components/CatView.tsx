import { useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ActiveCompanion } from '../companions/active';
import type { StudioFrame } from '../companions/studio/body';
import type { Frame } from '../cat/scene';
import { cursorRenderSide } from '../domain/presets';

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

interface CatViewProps extends StudioFrame {
  small?: boolean;
  trackEyes?: boolean;
  motion?: RefObject<Frame>;
  suspended?: RefObject<boolean>;
  fallback: ReactNode;
  onPresented?: (ok:boolean)=>void;
  referenceView?: boolean;
}

export function CatView(props: CatViewProps) {
  const active = useContext(ActiveCompanion);
  return <Surface key={active?.pet.id ?? 'suki'} {...props}/>;
}

function Surface({ pose, yaw, pitch, detail, reference, motion, suspended, small = false, trackEyes, fallback, onPresented, referenceView }: CatViewProps) {
  const active = useContext(ActiveCompanion);
  const asset = active?.asset;
  const species = active?.pet.species;
  const canvas = useRef<HTMLCanvasElement>(null);
  const ownFrame = useRef<StudioFrame>({ pose, yaw, pitch, detail, reference });
  const frame = motion ?? ownFrame;
  const [selection, setRenderer] = useState<Selection>(initialRenderer);
  const renderer = selection === 'preview' ? 'cpu' : selection;
  const presented=useRef(onPresented);
  useEffect(() => {
    Object.assign(ownFrame.current, { pose, yaw, pitch, detail, reference });
    presented.current=onPresented;
    if(renderer==='portrait') onPresented?.(false);
  }, [pose, yaw, pitch, detail, reference, onPresented, renderer]);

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
    const load = active && 'model' in active
      ? renderer === 'webgl2'
        ? import('../cat/scene').then(m => (c:HTMLCanvasElement, small:boolean) => m.createView(c,small,active.model))
        : import('../cat/software').then(m => (c:HTMLCanvasElement, small:boolean) => m.createSoftwareView(c,small,active.model))
      : asset && 'study' in asset
      ? renderer === 'webgl2'
        ? import('../companions/studio/scene').then(m => (c:HTMLCanvasElement, small:boolean) =>
            m.createStudioView(c,small,asset.study))
        : import('../companions/studio/software').then(m => (c:HTMLCanvasElement, small:boolean) =>
            m.createStudioSoftware(c,small,asset.study))
      : active
      ? import('../companions/photoScene').then(m => (c:HTMLCanvasElement, small:boolean) =>
          m.createPhotoView(c, small, active, renderer==='cpu'))
      : renderer === 'webgl2'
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
      if (small) view.resize(cursorRenderSide, cursorRenderSide, 2);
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
        // The follower can be deliberately hidden in an otherwise visible
        // document. Retain its context, but skip animation and rasterization.
        if (suspended?.current) {
          last=0;
          id=window.requestAnimationFrame(tick);
          return;
        }
        const current:StudioFrame = frame.current;
        const still = current.pose === 'sit' || current.pose === 'sleep';
        const interval = 1000 / (renderer === 'cpu' ? (still ? 12 : 24) : (still ? 15 : 30));
        const key = current.pose + (motion && !reduced.matches ? '' : current.yaw) + ':' +
          (current.pitch ?? 0) + ':' + Boolean(current.detail) + ':' + current.reference;
        if (!last || key !== previous || (!referenceView && !reduced.matches && now - last >= interval - 1)) {
          const blend = !last || reduced.matches || referenceView ? 1 : 1 - Math.exp(-Math.max(8, now - last) / 72);
          try {
            view.draw(current, reduced.matches ? .24 : now / 1000, blend);
          } catch {
            loseContext();
            return;
          }
          if(!last || key!==previous) presented.current?.(true);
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
  }, [renderer, frame, suspended, small, trackEyes, asset, species, referenceView]);

  // WebGL and 2D contexts are exclusive for the lifetime of a canvas.
  if (renderer === 'portrait' && referenceView) return null;
  if (renderer === 'portrait') return asset
    ? <img className="cat-model pet-cutout" alt="" src={asset.avatar} /> : <>{fallback}</>;
  return <canvas key={renderer + (active ? ':' + active.pet.id : '')} className="cat-model" aria-hidden="true" ref={canvas}
    data-renderer={renderer} data-pose={pose} data-companion={active?.pet.id ?? 'suki'} />;
}
