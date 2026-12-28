import { useEffect, useRef, useState } from 'react';
import { timerPose, type Pose } from '../cat/actions';
import type { Frame } from '../cat/scene';
import type { TimerMode } from '../domain/types';
import { createMotionController, listenToCursor } from '../services/cursor';
import { CatView } from './CatView';
import { SukiyakiCatSvg } from './SukiyakiCatSvg';

function offset(point: number, limit: number, size: number) {
  const gap = 14;
  return point + size + gap <= limit ? point + gap : Math.max(0, point - size - gap);
}

const channelName = 'tomato-buddy:cursor';
const overCat = (target: EventTarget | null) => target instanceof Element && !!target.closest('.mini-widget,.cat-stage,.turntable');
interface BuddyState { mode: TimerMode; hidden: boolean }

// Send only phase and visibility changes. The companion never opens the timer's storage.
export function useDesktopSync(enabled: boolean, mode: TimerMode) {
  useEffect(() => {
    if (!enabled) return;
    const channel = new BroadcastChannel(channelName);
    let hidden = !!document.querySelector('.mini-widget:hover,.cat-stage:hover,.turntable:hover');
    const publish = () => channel.postMessage({ mode, hidden });
    const change = (target: EventTarget | null) => {
      const next = overCat(target);
      if (next === hidden) return;
      hidden = next;
      publish();
    };
    const enter = (e: MouseEvent) => change(e.target);
    const leave = (e: MouseEvent) => change(e.relatedTarget);
    channel.onmessage = event => { if (event.data === 'ready') publish(); };
    publish();
    document.addEventListener('mouseover', enter);
    document.addEventListener('mouseout', leave);
    return () => {
      channel.close();
      document.removeEventListener('mouseover', enter);
      document.removeEventListener('mouseout', leave);
    };
  }, [enabled, mode]);
}

export function DesktopBuddy() {
  const [state, setState] = useState<BuddyState>({ mode: 'idle', hidden: false });
  useEffect(() => {
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = ({ data }: MessageEvent<BuddyState | 'ready'>) => {
      if (data !== 'ready') setState(data);
    };
    channel.postMessage('ready');
    return () => channel.close();
  }, []);
  return <div style={{ visibility: state.hidden ? 'hidden' : 'visible' }}><CursorBuddy mode={state.mode} desktop /></div>;
}

type CursorProps = { mode: TimerMode } & ({ desktop: true; size?: never } | { desktop?: false; size: number });

export function CursorBuddy({ mode, desktop, size }: CursorProps) {
  const element = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined);
  const frame = useRef<Frame>({ pose: timerPose(mode), yaw: -0.15 });
  const resting = useRef(timerPose(mode));

  useEffect(() => {
    const node = element.current!;
    const update = (pose: Pose, yaw: number) => {
      const effective = (pose === 'sit' || pose === 'sleep') && resting.current !== 'sit' ? resting.current : pose;
      frame.current = { pose: effective, yaw: effective === 'stretch' ? -0.96 : yaw };
      node.dataset.pose = effective;
      node.dataset.facing = yaw < 0 ? 'left' : 'right';
    };
    const controller = createMotionController(update);
    if (desktop) {
      void listenToCursor(controller.sample).catch(() => window.close());
      return controller.clear;
    }
    const position = () => {
      if (!pointer.current) return;
      const { x, y } = pointer.current;
      node.style.transform = `translate3d(${offset(x, innerWidth, size)}px, ${offset(y, innerHeight, size)}px, 0)`;
    };
    position();
    const move = (event: MouseEvent) => {
      const { clientX: x, clientY: y, buttons } = event;
      node.hidden = overCat(event.target);
      const last = pointer.current;
      pointer.current = { x, y };
      position();
      controller.sample({ dx: last ? x - last.x : 0, dy: last ? y - last.y : 0, buttons });
    };
    const hide = (event: MouseEvent | Event) => {
      if (event instanceof MouseEvent && event.relatedTarget) return;
      node.hidden = true;
      pointer.current = undefined;
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mousedown', move);
    window.addEventListener('mouseup', move);
    window.addEventListener('mouseout', hide);
    window.addEventListener('blur', hide);
    window.addEventListener('resize', position);
    return () => {
      controller.clear();
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mousedown', move);
      window.removeEventListener('mouseup', move);
      window.removeEventListener('mouseout', hide);
      window.removeEventListener('blur', hide);
      window.removeEventListener('resize', position);
    };
  }, [desktop, size]);

  useEffect(() => {
    resting.current = timerPose(mode);
    frame.current = { pose: resting.current, yaw: mode === 'breakComplete' ? -0.96 : -0.15 };
    element.current!.dataset.pose = resting.current;
  }, [mode]);

  return (
    <div className="cursor-buddy" ref={element} data-mode={mode} hidden={!desktop} aria-hidden="true"
      style={desktop ? undefined : { width: size, height: size }}>
      <CatView pose="sit" yaw={0} motion={frame} small fallback={<SukiyakiCatSvg />} />
    </div>
  );
}
