import { beforeEach, describe, expect, it } from 'vitest';
import { loadAppStorage, saveAppStorage } from './storage';
import { createInitialTimer } from '../domain/timer';
import { defaultSettings } from '../domain/presets';
import { createDailyStats } from '../domain/stats';

describe('storage service', () => {
  it('upgrades old follower sizes without changing the opt-in or accepting invalid sizes', () => {
    for (const cursorSize of [undefined, 0, 999, '80', null, { size: 80 }]) {
      localStorage.setItem('tomato-buddy:v1', JSON.stringify({ settings: { cursorEnabled: true, cursorSize } }));
      expect(loadAppStorage('2026-05-11').settings).toMatchObject({ cursorEnabled: true, cursorSize: 104 });
    }
  });
  it('does not start a desktop follower for legacy or malformed preferences', () => {
    for (const value of [undefined, 'false', 1, null]) {
      localStorage.setItem('tomato-buddy:v1', JSON.stringify({ settings: { cursorEnabled: value } }));
      expect(loadAppStorage('2026-05-11').settings.cursorEnabled).toBe(false);
    }
  });
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns defaults when localStorage is empty', () => {
    const today = '2026-05-11';
    const data = loadAppStorage(today);

    expect(data.settings).toEqual(defaultSettings);
    expect(data.timer).toEqual(createInitialTimer());
    expect(data.stats).toEqual(createDailyStats(today));
    expect(data.ui.windowMode).toBe('full');
  });

  it('saves and loads app storage', () => {
    const today = '2026-05-11';
    const data = {
      settings: { ...defaultSettings, focusMinutes: 50, breakMinutes: 10, preset: 'deep' as const },
      timer: createInitialTimer(50, 10),
      stats: createDailyStats(today),
      ui: { windowMode: 'mini' as const, windowPosition: { x: 10, y: 20 } },
    };

    saveAppStorage(data);

    expect(loadAppStorage(today)).toEqual(data);
  });
});
