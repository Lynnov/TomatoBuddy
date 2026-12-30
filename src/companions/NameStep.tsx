import { Mark } from './Art';
import { Nickname,Turntable } from './Controls';
import { usableName } from './workflow';

export function NameStep({value,change,save,locked}:{
  value:string;change:(name:string)=>void;save:(activate:boolean)=>void;locked:boolean;
}) {
  const disabled=locked || !usableName(value);
  return <>
    <Turntable meadow/>
    <Nickname value={value} change={change}/>
    <div className="pet-explain"><Mark name="swap" size={21}/><p>切换后，计时器和鼠标跟随会一起换。<br/>原来的伙伴会保留，随时可以换回来。</p></div>
    <div className="pet-actions pet-bottom">
      <button className="pet-soft" onClick={()=>save(false)} disabled={disabled}>仅保存</button>
      <button className="pet-primary" onClick={()=>save(true)} disabled={disabled}><Mark name="check"/>保存并切换</button>
    </div>
  </>;
}
