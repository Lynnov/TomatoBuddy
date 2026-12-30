import { useEffect, useRef, useState } from 'react';
import type { PhotoAsset } from './assets';
import type { Box } from './types';
import { matchBox, portraitOverlap } from './portrait';
import { Mark } from './Art';

interface Props { asset:PhotoAsset; accept:(box:Box)=>void; retake:()=>void; record:(box:Box|null)=>void }

export function FaceAlignment({asset,accept,retake,record}:Props) {
  const [box,setBox]=useState(asset.face);
  const [opacity,setOpacity]=useState(.62);
  const canvas=useRef<HTMLCanvasElement>(null);
  const drag=useRef<{x:number;y:number;box:Box}|null>(null);
  const aspect=asset.surface?.width??1;
  const covered=portraitOverlap(asset.registration,box);
  useEffect(()=>{record(covered?box:null);},[record,covered,box]);
  const w=Math.min(312,234*aspect),h=w/aspect;
  const adjust=(start:Box,x:number,y:number,width=start.width)=>{
    setBox(matchBox(start.x+start.width/2+x,start.y+start.height/2+y,width,asset.portraitAspect));
  };
  useEffect(()=>{
    if (!window.CanvasRenderingContext2D || !canvas.current) return;
    const c=canvas.current, ctx=c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0,0,c.width,c.height);
    ctx.drawImage(asset.textures[0],0,0,c.width,c.height);
    ctx.save();
    ctx.globalAlpha=opacity;
    ctx.drawImage(asset.textures[5],box.x*c.width,box.y*c.height,box.width*c.width,box.height*c.height);
    ctx.restore();
  },[asset,box,opacity]);
  return <>
    <div className="pet-subtitle"><h2>对齐正脸</h2><button className="pet-link" onClick={()=>setBox(asset.face)}>恢复初始位置</button></div>
    {covered ? <p className="pet-small">拖动特写，调整大小，让双眼和鼻尖重合。拉动「叠图」对照两张照片。</p> :
      <p role="alert" className="pet-small pet-mismatch">特写偏离了脸部。请调整位置和大小，让双眼和鼻尖重合，或返回核对照片。</p>}
    <div className="pet-register">
      <div style={{width:w,height:h}}>
        <canvas width={Math.round(w*2)} height={Math.round(h*2)} ref={canvas}
          tabIndex={0} role="group" aria-label="拖动特写或按方向键对齐"
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,box};}}
          onPointerMove={e=>{
            const d=drag.current;
            if(d) adjust(d.box,(e.clientX-d.x)/e.currentTarget.clientWidth,(e.clientY-d.y)/e.currentTarget.clientHeight);
          }}
          onLostPointerCapture={()=>{drag.current=null;}}
          onKeyDown={e=>{
            const step=e.shiftKey?.03:.006;
            if(e.key==='ArrowLeft') adjust(box,-step,0);
            else if(e.key==='ArrowRight') adjust(box,step,0);
            else if(e.key==='ArrowUp') adjust(box,0,-step);
            else if(e.key==='ArrowDown') adjust(box,0,step);
            else return;
            e.preventDefault();
          }}/>
        <span style={{left:box.x*100+'%',top:box.y*100+'%',width:box.width*100+'%',height:box.height*100+'%'}}/>
      </div>
    </div>
    <label className="pet-range">大小<input type="range" min=".14" max="1.45" step=".002"
      value={box.width} onChange={e=>adjust(box,0,0,Number(e.target.value))}/><small>{Math.round(100*box.width)}%</small></label>
    <label className="pet-range">叠图<input type="range" min="0" max="1" step=".01"
      value={opacity} onChange={e=>setOpacity(Number(e.target.value))}/><small>{Math.round(100*opacity)}%</small></label>
    <div className="pet-actions pet-bottom">
      <button className="pet-soft" onClick={retake}>返回核对</button>
      <button className="pet-primary" disabled={!covered} onClick={()=>accept(box)}><Mark name="check"/>确认对齐</button>
    </div>
  </>;
}
