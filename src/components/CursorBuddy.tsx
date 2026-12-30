import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { timerPose, type Pose } from '../cat/actions';
import type { Frame } from '../cat/scene';
import type { TimerMode } from '../domain/types';
import { createMotionController, listenToCursor } from '../services/cursor';
import { CatView } from './CatView';
import { SukiyakiCatSvg } from './SukiyakiCatSvg';
import { portraitYaw, SUKI } from '../companions/types';
import { ActiveCompanion, usePet } from '../companions/active';
import { useFollower } from '../companions/useCompanions';

function offset(point: number, limit: number, size: number) {
  const gap = 14;
  return point + size + gap <= limit ? point + gap : Math.max(0, point - size - gap);
}

const channelName = 'tomato-buddy:cursor';
const surfaces='.mini-widget,.cat-stage,.turntable,.pet-workspace';
const overCat = (target: EventTarget | null) => target instanceof Element && !!target.closest(surfaces);
interface BuddyState { mode: TimerMode; hidden: boolean; companionId?: string; attempt?:number }

// The desktop WebView can read the selected package locally. Never broadcast
// photos and never open the timer's storage from the follower.
export function useDesktopSync(enabled: boolean, mode: TimerMode, companionId?:string) {
  const [failedId,setFailedId]=useState<string>();
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{setFailedId(undefined);},[enabled,companionId,attempt]);
  useEffect(() => {
    if (!enabled) return;
    const channel = new BroadcastChannel(channelName);
    let hidden = !!document.querySelector(':is('+surfaces+'):hover');
    const publish = () => channel.postMessage(companionId ?
      {mode,hidden,companionId,...(attempt?{attempt}:{})} : {mode,hidden});
    const change = (target: EventTarget | null) => {
      const next = overCat(target);
      if (next === hidden) return;
      hidden = next;
      publish();
    };
    const enter = (e: MouseEvent) => change(e.target);
    const leave = (e: MouseEvent) => change(e.relatedTarget);
    channel.onmessage = event => {
      if(event.data==='ready')publish();
      else if(companionId && event.data?.unavailable===companionId)setFailedId(companionId);
    };
    publish();
    document.addEventListener('mouseover', enter);
    document.addEventListener('mouseout', leave);
    return () => {
      channel.close();
      document.removeEventListener('mouseover', enter);
      document.removeEventListener('mouseout', leave);
    };
  }, [enabled, mode, companionId, attempt]);
  return {failed:enabled && !!companionId && failedId===companionId,retry:()=>setAttempt(n=>n+1)};
}

export function DesktopBuddy() {
  const [state, setState] = useState<BuddyState>({ mode: 'idle', hidden: true });
  const bridge=useRef<BroadcastChannel|null>(null);
  const report=useCallback((id:string)=>bridge.current?.postMessage({unavailable:id}),[]);
  const active=useFollower(state.companionId,state.attempt,report);
  useEffect(() => {
    const channel = new BroadcastChannel(channelName);
    bridge.current=channel;
    channel.onmessage = ({ data }: MessageEvent<BuddyState | 'ready'>) => {
      if (data !== 'ready') setState(data);
    };
    channel.postMessage('ready');
    return () => {bridge.current=null;channel.close();};
  }, []);
  const waiting=!!state.companionId && state.companionId!==SUKI.id && !active;
  return <ActiveCompanion.Provider value={active}>
    <div style={{visibility:state.hidden || waiting?'hidden':'visible'}}>
      <CursorBuddy mode={state.mode} desktop suppressed={state.hidden || waiting} waiting={waiting}/>
    </div>
  </ActiveCompanion.Provider>;
}

type CursorProps = { mode: TimerMode } & (
  { desktop: true; size?: never; suppressed?:boolean; waiting?:boolean } |
  { desktop?: false; size: number; suppressed?:never; waiting?:never }
);

export function CursorBuddy({ mode, desktop, size, suppressed, waiting }: CursorProps) {
  const element = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined);
  const pet=usePet();
  const home=portraitYaw(pet.id,-.15);
  const frame = useRef<Frame>({ pose: timerPose(mode), yaw: home });
  const resting = useRef(timerPose(mode));
  const suspended=useRef(!desktop || !!suppressed);
  useLayoutEffect(()=>{
    if(desktop)suspended.current=!!suppressed;
  },[desktop,suppressed]);

  // watch_cursor lives until the native window is destroyed. Read the current
  // model at event time so changing animals never spawns an extra tracker.
  const update = useEffectEvent((pose: Pose, yaw: number) => {
    const node = element.current;
    if (!node) return;
    const effective = (pose === 'sit' || pose === 'sleep') && resting.current !== 'sit' ? resting.current : pose;
    const atRest = pet.id === 'dachshund' && ['sit','pet','sleep','fish'].includes(effective);
    const face = atRest ? (yaw > 0 ? -home : home) : effective === 'sit' ? home : yaw;
    frame.current = { pose: effective, yaw: effective === 'stretch' ? -0.96 : face };
    node.dataset.pose = effective;
    node.dataset.facing = yaw < 0 ? 'left' : 'right';
  });
  useEffect(() => {
    const node = element.current!;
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
      suspended.current=node.hidden=overCat(event.target);
      const last = pointer.current;
      pointer.current = { x, y };
      position();
      controller.sample({ dx: last ? x - last.x : 0, dy: last ? y - last.y : 0, buttons });
    };
    const hide = (event: MouseEvent | Event) => {
      if (event instanceof MouseEvent && event.relatedTarget) return;
      suspended.current=node.hidden=true;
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
    frame.current = { pose: resting.current, yaw: mode === 'breakComplete' ? -0.96 : home };
    element.current!.dataset.pose = resting.current;
  }, [mode, home]);

  return (
    <div className="cursor-buddy" ref={element} data-mode={mode} hidden={!desktop} aria-hidden="true"
      style={desktop ? undefined : { width: size, height: size }}>
      {/* Keep the native tracker mounted while the selected pet loads, without creating a temporary Suki canvas. */}
      {!waiting && <CatView pose="sit" yaw={0} motion={frame} suspended={suspended} small fallback={<SukiyakiCatSvg />} />}
    </div>
  );
}
