import type { TimerMode } from '../domain/types';

export const actions = {
  sit: ['坐好', '停下鼠标，寿喜会在旁边等你'],
  walk: ['散步', '慢慢移动鼠标，寿喜会跟着走'],
  run: ['奔跑', '快速移动鼠标，寿喜就会跑起来'],
  paw: ['左爪', '按下鼠标左键，寿喜伸出左爪'],
  'other-paw': ['右爪', '按下鼠标右键，寿喜伸出右爪'],
  both: ['举双爪', '按下鼠标中键，给寿喜击个掌'],
  drag: ['抱住', '按住鼠标拖动，寿喜会抱紧'],
  dizzy: ['晕乎乎', '快速来回晃动鼠标，寿喜会晃晃脑袋'],
  pet: ['撒娇', '在计时页摸摸寿喜的脑袋'],
  sleep: ['打盹', '鼠标静止一会儿，寿喜会趴下休息'],
  stretch: ['伸懒腰', '休息结束时，寿喜会伸个懒腰'],
  fish: ['叼小鱼', '完成一轮专注，寿喜会带来小鱼干'],
} as const;

export type Pose = keyof typeof actions;

export function timerPose(mode: TimerMode): Pose {
  if (mode === 'focusComplete') return 'fish';
  if (mode === 'breakComplete') return 'stretch';
  if (mode === 'break' || mode === 'paused') return 'sleep';
  return 'sit';
}
