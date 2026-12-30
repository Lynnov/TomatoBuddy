import { useContext, useRef, useState } from 'react';
import { actions, type Pose } from '../cat/actions';
import { CatView } from './CatView';
import { SukiyakiCatSvg } from './SukiyakiCatSvg';
import { portraitAngle } from '../companions/types';
import { ActiveCompanion, usePet } from '../companions/active';

export function ActionGallery() {
  const pet=usePet();
  const personal=pet.id!=='suki';
  const active=useContext(ActiveCompanion);
  const measured=active && ('model' in active || 'study' in active.asset);
  const paws=measured || (active && 'surface' in active.asset && active.asset.surface?.footing);
  const residentDog=active && 'model' in active && pet.species==='dog';
  const labels = personal ? {
    ...actions,
    sit:['等你','停下鼠标，寿喜会在旁边等你'],
    walk:paws?['慢走','慢慢移动鼠标，寿喜会轻轻踏步']:['跟随','慢慢移动鼠标，寿喜会轻轻起伏'],
    run:paws?['快跑','快速移动鼠标，寿喜的步子会加快']:['加速','快速移动鼠标，寿喜会加快节奏'],
    paw:paws?actions.paw:['左歪头','按下鼠标左键，寿喜会向左歪头'],
    'other-paw':paws?actions['other-paw']:['右歪头','按下鼠标右键，寿喜会向右歪头'],
    both:paws?['双爪','按下鼠标中键，寿喜会抬抬前爪']:['抬头','按下鼠标中键，寿喜会抬起头'],
    drag:measured?actions.drag:['靠近','拖动鼠标时，寿喜会轻轻晃动'],
    pet:residentDog?['摇尾巴','在计时页摸摸寿喜，它会眯起眼睛摇尾巴']:
      [pet.species==='dog' ? '摇尾巴' : '蹭蹭','在计时页摸摸寿喜，看看它的回应'],
    sleep:measured?actions.sleep:['小憩','鼠标静止一会儿，寿喜会低头休息'],
    stretch:['伸展','休息结束时，寿喜会伸伸腰'],
    fish:active && 'model' in active && pet.species==='cat'?actions.fish:
      residentDog?['庆祝','完成一轮专注，寿喜会吐吐舌头、摇着尾巴庆祝']:
      measured?['庆祝','完成一轮专注，寿喜会歪头向你打招呼']:['庆祝','完成一轮专注，寿喜会开心地跳一跳'],
  } : actions;
  const [pose, setPose] = useState<Pose>('sit');
  const [angle, setAngle] = useState(portraitAngle(pet.id));
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const rotate = (degrees: number) => setAngle(Math.round(((degrees % 360 + 540) % 360) - 180));

  function select(action: Pose) {
    setPose(action);
    setAngle(action === 'walk' || action === 'run' || action === 'stretch' ? -62 :
      pet.id==='dachshund' && ['both','drag','paw','other-paw'].includes(action) ? -28 : portraitAngle(pet.id,-12));
  }

  return (
    <section className="gallery" aria-label={pet.name+'的动作'}>
      <div className="turntable" role="slider" tabIndex={0} aria-label={'旋转'+pet.name}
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
      <p className="action-hint" aria-live="polite">{labels[pose][1].replace('寿喜',()=>pet.name)}</p>
      <div className="action-grid">
        {(Object.keys(actions) as Pose[]).map(action => (
          <button type="button" key={action} aria-pressed={pose === action} onClick={() => select(action)}>
            {labels[action][0]}
          </button>
        ))}
      </div>
    </section>
  );
}
