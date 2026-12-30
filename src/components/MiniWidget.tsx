import { useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import { formatDuration } from '../domain/time';
import type { TimerMode } from '../domain/types';
import { startWindowDrag } from '../services/windowControl';
import { PixelCat } from './PixelCat';
import { CursorSwitch } from './CursorSwitch';
import { Icon } from './Icon';

interface MiniWidgetProps {
  mode: TimerMode;
  remainingSeconds: number;
  message: string | null;
  onPet: () => void;
  onExpand: () => void;
  cursor?: { enabled: boolean; tucked: boolean; onToggle: () => void };
}

const PET_CLICK_CONFIRM_DELAY_MS = 300;

export function MiniWidget({ mode, remainingSeconds, message, onPet, onExpand, cursor }: MiniWidgetProps) {
  const petTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (petTimerRef.current) {
        clearTimeout(petTimerRef.current);
      }
    };
  }, []);

  function handleDragStart(event: MouseEvent<HTMLElement>) {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;

    void startWindowDrag();
  }

  function handlePet() {
    if (petTimerRef.current) {
      clearTimeout(petTimerRef.current);
    }

    petTimerRef.current = setTimeout(() => {
      petTimerRef.current = null;
      onPet();
    }, PET_CLICK_CONFIRM_DELAY_MS);
  }

  function handleExpand() {
    if (petTimerRef.current) {
      clearTimeout(petTimerRef.current);
      petTimerRef.current = null;
    }

    onExpand();
  }

  return (
    <main className="mini-widget" onMouseDown={handleDragStart} onDoubleClick={handleExpand}>
      <div className="mini-tools" onDoubleClick={event => event.stopPropagation()}>
        {cursor && <CursorSwitch {...cursor} compact />}
        <button type="button" aria-label="展开主界面" onClick={handleExpand}><Icon name="expand" size={15} /></button>
      </div>
      <PixelCat mode={mode} message={message} onPet={handlePet} />
      <strong className="mini-time">{formatDuration(remainingSeconds)}</strong>
    </main>
  );
}
