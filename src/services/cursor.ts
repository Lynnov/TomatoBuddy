import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import type { Pose } from '../cat/actions';

export const desktopCursor = isTauri() && /Windows|Macintosh/.test(navigator.userAgent);
export interface Motion {
  dx: number;
  dy: number;
  buttons: number;
}

// Finish a window transition before accepting the next one. A rapid second
// click must not leave a second webview running behind an inactive switch.
let transition = Promise.resolve();
export function setCursorBuddy(enabled: boolean, size: number) {
  transition = transition.catch(() => undefined).then(() => invoke<void>('set_cursor_buddy', { enabled, size }));
  return transition;
}

export function listenToCursor(onMotion: (motion: Motion) => void) {
  const motion = new Channel<Motion>();
  motion.onmessage = onMotion;
  return invoke<void>('watch_cursor', { motion });
}

export function createMotionController(update: (pose: Pose, yaw: number) => void) {
  let buttons = 0, travelled = 0, direction = 0, turns = 0;
  let turnTime = 0, dizzyUntil = 0, pawUntil = 0;
  let settle: number, nap: number;
  let sampledAt = -Infinity, speed = 0;
  function clear() {
    window.clearTimeout(settle);
    window.clearTimeout(nap);
  }
  function restAfter(delay: number) {
    clear();
    settle = window.setTimeout(() => update('sit', -0.15), delay);
    nap = window.setTimeout(() => update('sleep', -0.4), 8000);
  }

  function sample({ dx, dy, buttons: next }: Motion) {
    const now = performance.now();
    const distance = Math.hypot(dx, dy);
    const elapsed = now - sampledAt;
    sampledAt = now;
    const changed = next !== buttons;
    buttons = next;
    if (changed && buttons) {
      clear();
      turns = travelled = dizzyUntil = 0;
      pawUntil = now + 500;
      update(buttons === 1 ? 'paw' : buttons === 2 ? 'other-paw' : 'both', 0);
      return;
    }
    if (buttons) {
      travelled += distance;
      if (travelled >= 5) update('drag', -0.24);
      return;
    }
    if (changed) {
      restAfter(Math.max(130, pawUntil - now));
      return;
    }
    if (now < dizzyUntil) return;
    if (absHorizontal(dx, dy)) {
      const sign = Math.sign(dx);
      if (now - turnTime > 280) turns = 0;
      if (sign !== direction) {
        if (direction !== 0) turns++;
        direction = sign;
        turnTime = now;
      }
      if (turns >= 3) {
        turns = 0;
        dizzyUntil = now + 960;
        update('dizzy', 0);
        restAfter(1000);
        return;
      }
    }
    if (distance > 0) {
      // Pixels per millisecond. Use one nominal frame for the first movement
      // after a pause rather than including the idle time in its speed.
      const instant = distance / (elapsed > 100 || elapsed < 1 ? 16 : elapsed);
      speed = elapsed > 45 ? instant : speed * 0.35 + instant * 0.65;
      update(speed >= 1.05 ? 'run' : 'walk', Math.atan2(dx, dy));
    }
    restAfter(190);
  }
  restAfter(190);
  return { sample, clear };
}

function absHorizontal(dx: number, dy: number) {
  return Math.abs(dx) >= 12 && Math.abs(dx) > Math.abs(dy);
}
