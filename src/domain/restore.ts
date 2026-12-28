import type { TimerState } from './types';
import { tickTimer } from './timer';

export function restoreTimer(state: TimerState, now: number): TimerState {
  return tickTimer(state, now);
}
