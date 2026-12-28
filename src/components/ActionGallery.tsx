import { useRef, useState } from 'react';
import { actions, type Pose } from '../cat/actions';
import { CatView } from './CatView';
import { SukiyakiCatSvg } from './SukiyakiCatSvg';

export function ActionGallery() {
  const [pose, setPose] = useState<Pose>('sit');
  const [angle, setAngle] = useState(-16);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const rotate = (degrees: number) => setAngle(Math.round(((degrees % 360 + 540) % 360) - 180));

  function select(action: Pose) {
    setPose(action);
    setAngle(action === 'walk' || action === 'run' || action === 'stretch' ? -62 : -12);
  }

  return (
    <section className="gallery" aria-label="寿喜的动作">
      <div className="turntable" role="slider" tabIndex={0} aria-label="旋转寿喜"
        aria-valuemin={-180} aria-valuemax={180} aria-valuenow={angle} aria-valuetext={angle + ' 度'}
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, angle };
        }}
        onPointerMove={event => {
          if (drag.current) rotate(drag.current.angle + (event.clientX - drag.current.x) * 1.3);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={event => {
          if (event.key === 'ArrowRight') rotate(angle + 15);
          else if (event.key === 'ArrowLeft') rotate(angle - 15);
          else if (event.key === 'Home') rotate(0);
          else return;
          event.preventDefault();
        }}>
        <CatView pose={pose} yaw={angle * Math.PI / 180} fallback={<><SukiyakiCatSvg /><span className="no-webgl">当前设备无法显示 3D 动作</span></>} />
        <span className="rotate-hint" aria-hidden="true">↔  拖动旋转</span>
      </div>
      <p className="action-hint" aria-live="polite">{actions[pose][1]}</p>
      <div className="action-grid">
        {(Object.keys(actions) as Pose[]).map(action => (
          <button type="button" key={action} aria-pressed={pose === action} onClick={() => select(action)}>
            {actions[action][0]}
          </button>
        ))}
      </div>
    </section>
  );
}
