import { cursorSizes, PRESETS } from '../domain/presets';
import { clampMinutes } from '../domain/time';
import type { PresetKey, UserSettings } from '../domain/types';
import { desktopCursor } from '../services/cursor';
import { usePet } from '../companions/active';

interface SettingsPanelProps {
  settings: UserSettings;
  onChange: (settings: UserSettings) => void;
}

const toggles = [
  ['soundEnabled', '声音提醒'],
  ['alwaysOnTop', '窗口置顶'],
  ['restoreSession', '启动时恢复上次计时'],
  ['defaultMiniMode', '启动时使用迷你挂件'],
  ['hideCursorOnFocus', '专注时隐藏跟随猫'],
] as const;

export function SettingsPanel({ settings, onChange }: SettingsPanelProps) {
  const follower=usePet().id==='suki' ? '跟随猫' : '跟随伙伴';
  function applyPreset(preset: PresetKey) {
    if (preset === 'custom') {
      onChange({ ...settings, preset });
      return;
    }
    const next = PRESETS[preset];
    onChange({ ...settings, preset, focusMinutes: next.focusMinutes, breakMinutes: next.breakMinutes });
  }

  return (
    <section className="settings-panel" aria-label="设置">
      <label>
        专注模式
        <select value={settings.preset} onChange={(event) => applyPreset(event.target.value as PresetKey)}>
          <option value="short">短专注：15 / 3</option>
          <option value="standard">标准番茄：25 / 5</option>
          <option value="deep">深度专注：50 / 10</option>
          <option value="custom">自定义</option>
        </select>
      </label>
      <div className="duration-fields">
        {(['focus', 'break'] as const).map(kind => {
          const field = kind === 'focus' ? 'focusMinutes' : 'breakMinutes';
          const minutes = settings[field];
          return (
            <label key={kind}>
              {kind === 'focus' ? '专注分钟' : '休息分钟'}
              <input
                key={minutes}
                type="number"
                min="1"
                max={kind === 'focus' ? 180 : 60}
                defaultValue={minutes}
                onBlur={event => {
                  const value = clampMinutes(Number(event.target.value || minutes), kind);
                  event.target.value = String(value);
                  if (value !== minutes) onChange({ ...settings, preset: 'custom', [field]: value });
                }}
                onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
              />
            </label>
          );
        })}
      </div>
      {toggles.map(([key, label]) => (
        <label className="toggle-row" key={key}>
          <input type="checkbox" checked={settings[key]}
            onChange={event => onChange({ ...settings, [key]: event.target.checked })} />
          {key==='hideCursorOnFocus' ? '专注时隐藏'+follower : label}
        </label>
      ))}
      <div className="size-row">
        <span id="cursor-size-label">{follower}大小</span>
        <div role="group" aria-labelledby="cursor-size-label" aria-describedby="cursor-size-note">
          {cursorSizes.map(({ size, label }) => (
            <button key={size} type="button" aria-pressed={settings.cursorSize === size}
              onClick={() => onChange({ ...settings, cursorSize: size })}>{label}</button>
          ))}
        </div>
      </div>
      <p className="settings-note" id="cursor-size-note">
        {settings.hideCursorOnFocus ? '专注时隐藏'+follower : '专注时自动切到迷你'}，暂停或结束后恢复所选大小。<br />
        {desktopCursor ? '鼠标位置和按键状态仅在本机即时使用。' : '网页仅在本页跟随，桌面版支持跨应用跟随。'}
      </p>
    </section>
  );
}
