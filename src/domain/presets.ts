import type { PresetKey, UserSettings } from './types';

export const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; focusMinutes: number; breakMinutes: number }> = {
  short: { label: '短专注', focusMinutes: 15, breakMinutes: 3 },
  standard: { label: '标准番茄', focusMinutes: 25, breakMinutes: 5 },
  deep: { label: '深度专注', focusMinutes: 50, breakMinutes: 10 },
};

export const miniCursorSize = 56;
export const cursorSizes = [
  { size: miniCursorSize, label: '迷你' },
  { size: 80, label: '小号' },
] as const;

// Keep the 256 × 256 drawing buffer at 2x for both compact window sizes.
export const cursorRenderSide = 128;

export const defaultSettings: UserSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
  preset: 'standard',
  soundEnabled: true,
  alwaysOnTop: true,
  restoreSession: true,
  defaultMiniMode: false,
  cursorEnabled: false,
  cursorSize: 80,
  hideCursorOnFocus: false,
};
