import { formatDuration } from '../domain/time';
import type { TimerMode } from '../domain/types';
import { usePet } from '../companions/active';

const labels: Record<TimerMode, string> = {
  idle: '猫猫已经坐好',
  focus: '专注陪伴中',
  paused: '暂停中',
  focusComplete: '专注完成',
  break: '和猫猫休息中',
  breakComplete: '休息完成',
};

interface TimerDisplayProps {
  mode: TimerMode;
  remainingSeconds: number;
  durationSeconds: number;
}

export function TimerDisplay({ mode, remainingSeconds, durationSeconds }: TimerDisplayProps) {
  const pet=usePet();
  const label=pet.id==='suki' ? labels[mode] :
    mode==='idle' ? pet.name+'在等你' : mode==='break' ? '和'+pet.name+'一起休息' : labels[mode];
  return (
    <section className="timer-display" aria-label="计时状态">
      <p className="timer-mode" role="status">{label}</p>
      <p className="timer-time">{formatDuration(remainingSeconds)}</p>
      <progress aria-label="本轮进度" value={durationSeconds - remainingSeconds} max={durationSeconds} />
    </section>
  );
}
