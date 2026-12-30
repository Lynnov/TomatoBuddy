import type { TimerMode } from '../domain/types';
import { usePet } from '../companions/active';

interface ReminderCardProps {
  mode: TimerMode;
  onPrimary: () => void;
  onDismiss: () => void;
}

export function ReminderCard({ mode, onPrimary, onDismiss }: ReminderCardProps) {
  const pet=usePet();
  if (mode !== 'focusComplete' && mode !== 'breakComplete') return null;

  const focusComplete = mode === 'focusComplete';

  return (
    <aside className="reminder-card" role="dialog" aria-live="polite">
      <p>{focusComplete ? (pet.id==='suki' ? '猫猫' : pet.name)+'奖励你一条小鱼干。' : '要开始下一轮了吗？'}</p>
      <div className="reminder-actions">
        <button type="button" className="primary" onClick={onPrimary}>{focusComplete ? '开始休息' : '开始下一轮'}</button>
        <button type="button" className="secondary" onClick={onDismiss}>稍后</button>
      </div>
    </aside>
  );
}
