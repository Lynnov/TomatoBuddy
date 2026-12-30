import { Icon } from './Icon';
import { usePet } from '../companions/active';

interface SwitchProps {
  enabled: boolean;
  tucked: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export function CursorSwitch({ enabled, tucked, onToggle, compact }: SwitchProps) {
  const pet=usePet();
  return (
    <button type="button" className="cursor-switch" role="switch" aria-checked={enabled}
      aria-label="鼠标跟随" onClick={onToggle}
      aria-description={tucked ? `专注中，${pet.name}暂时收起` : enabled ? '关闭鼠标跟随' : `让${pet.name}跟着鼠标走`}>
      <Icon name="cursor" />
      {!compact && <><span>{tucked ? '专注中已收起' : '鼠标跟随'}</span><i /></>}
    </button>
  );
}
