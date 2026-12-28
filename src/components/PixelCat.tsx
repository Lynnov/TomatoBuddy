import { memo } from 'react';
import type { TimerMode } from '../domain/types';
import { SukiyakiCatSvg } from './SukiyakiCatSvg';
import { CatView } from './CatView';
import { timerPose } from '../cat/actions';

interface PixelCatProps {
  mode: TimerMode;
  message: string | null;
  onPet: () => void;
}

// The resting portrait stays mounted while the clock updates.
const Portrait = memo(function Portrait() {
  return (
    <SukiyakiCatSvg>
      {[34, 64].map((x) => (
        <g key={x} transform={`translate(${x} 35)`}>
          <g className="buddy-eyelid">
            <path fill="#dcb68f" d="M-5-9H6v2h3v3h1v7H8v3H5v2H-5V6H-8V4h-2v-9h2v-2h3Z" />
            <path fill="#382826" d="M-7-1h2v2H5v-2h2v3H5v1H-5V2h-2Z" />
          </g>
        </g>
      ))}
    </SukiyakiCatSvg>
  );
});

export function PixelCat({ mode, message, onPet }: PixelCatProps) {
  return (
    <button
      type="button"
      className={`pixel-cat pixel-cat-${mode}`}
      data-petted={Boolean(message)}
      onClick={onPet}
      aria-label="摸摸猫猫"
    >
      <CatView pose={message ? 'pet' : timerPose(mode)} yaw={mode === 'breakComplete' ? -0.95 : -0.19}
        trackEyes fallback={<Portrait />} />
      {message && <span role="status" className="cat-bubble">{message}</span>}
      {(message || mode === 'focusComplete') && <span className="pet-heart" aria-hidden="true" />}
      {!message && (mode === 'break' || mode === 'paused') && <span className="snooze" aria-hidden="true">z Z</span>}
    </button>
  );
}
