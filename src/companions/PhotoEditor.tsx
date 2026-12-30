import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { angles, slots, type Photo, type Slot, type Species } from './types';
import { guide } from './guides';
import { maskCanvas, originalAlpha } from './assets';
import { Mark } from './Art';
import { hints, stroke, type Point } from './workflow';
import { Notice, Sheet } from './Controls';

export function Guide({species,close}:{species:Species;close:()=>void}) {
  return <Sheet title="六张必拍指南" close={close}>
    <p className="pet-small">同一只{species==='cat'?'猫咪':'狗狗'}，用后置镜头分六次拍。尽量保持相同姿势、柔光和干净的对比背景。</p>
    <div className="pet-guide-list">{slots.map(i=>
      <div key={i}><img src={guide(species,i)} alt=""/><p><strong>{i+1}　{angles[i]}</strong>{hints[i]}</p></div>
    )}</div>
    <p className="pet-small">JPG、PNG 或 WebP，每张不超过 24 MB，短边至少 400 像素。请勿使用拼图、镜像照或复用裁图。</p>
    <button className="pet-primary" onClick={close}>知道了</button>
  </Sheet>;
}

interface Props {
  photo:Photo;
  slot:Slot;
  problem:string|null;
  close:()=>void;
  reselect:()=>void;
  remove:()=>void;
  confirm:(value:Photo)=>void;
  reviewing:boolean;
  example:boolean;
}

export function PhotoEditor({photo,slot,problem,close,reselect,remove,confirm,reviewing,example}:Props) {
  const [mode,setMode]=useState<'compare'|'source'|'keep'|'erase'>('compare');
  const [radius,setRadius]=useState(.049);
  const [mask,setMask]=useState(photo.mask);
  const [history,setHistory]=useState<Uint8Array[]>([]);
  const painting=mode==='keep'||mode==='erase';
  const canvas=useRef<HTMLCanvasElement>(null);
  const image=useRef<HTMLImageElement>(null);
  const alpha=useRef<Uint8Array|null>(null);
  const cursor=useRef<HTMLSpanElement>(null);
  const drag=useRef<{last:Point;pixels:Uint8Array}|null>(null);
  const aspect=photo.width/photo.height;
  const ratio=Math.min(290/photo.width,222/photo.height);
  const [error,setError]=useState('');
  function paint(pixels:Uint8Array) {
    const c=canvas.current;
    const img=image.current;
    if(!c || !img?.naturalWidth || !window.CanvasRenderingContext2D) return;
    const ctx=c.getContext('2d');
    if(!ctx) return;
    ctx.clearRect(0,0,c.width,c.height);
    ctx.drawImage(img,0,0,c.width,c.height);
    if(mode==='source') return;
    ctx.globalCompositeOperation='destination-in';
    ctx.drawImage(maskCanvas(pixels),0,0,c.width,c.height);
    if(painting) {
      ctx.globalCompositeOperation='destination-over';
      ctx.globalAlpha=.27;
      ctx.drawImage(img,0,0,c.width,c.height);
      ctx.globalAlpha=1;
    }
    ctx.globalCompositeOperation='source-over';
  }
  useEffect(()=>{paint(mask);},[mode,mask]);
  function point(e:PointerEvent<HTMLCanvasElement>) {
    const rect=e.currentTarget.getBoundingClientRect();
    const x=e.clientX-rect.left,y=e.clientY-rect.top;
    if(cursor.current) {
      cursor.current.style.left=x+'px';
      cursor.current.style.top=y+'px';
    }
    const limit=(v:number)=>Math.max(0,Math.min(1,v));
    return {x:limit(x/rect.width),y:limit(y/rect.height)};
  }
  function draw(e:PointerEvent<HTMLCanvasElement>) {
    const pos=point(e);
    if(!drag.current || !painting) return;
    stroke(drag.current.pixels,drag.current.last,pos,radius,aspect,mode==='keep'?255:0);
    drag.current.last=pos;
    paint(drag.current.pixels);
  }
  function finish() {
    if(!drag.current) return;
    const pixels=drag.current.pixels,source=alpha.current;
    if(source)for(let i=0;i<pixels.length;i++)pixels[i]=Math.min(pixels[i],source[i]);
    setMask(pixels);
    setError('');
    drag.current=null;
  }
  const duplicate=!!problem?.includes('重复');
  const diameter=2*radius*Math.min(photo.width,photo.height)*ratio;
  return <Sheet title={angles[slot]} close={close}>
    <p className="pet-small">{hints[slot]}</p>
    <div className="pet-editor-img">
      <div style={{width:photo.width*ratio,height:photo.height*ratio}}>
        <img ref={image} alt={angles[slot]+'原照'} src={photo.src} hidden={!!window.CanvasRenderingContext2D} onLoad={e=>{
          if(window.CanvasRenderingContext2D)alpha.current=originalAlpha(e.currentTarget);
          paint(mask);
        }}/>
        <canvas ref={canvas} width={Math.round(photo.width*ratio*2)} height={Math.round(photo.height*ratio*2)}
          aria-label="调整主体轮廓" style={{cursor:painting?'crosshair':'default'}}
          onPointerDown={e=>{
            if(!painting || e.button!==0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setHistory(h=>[...h.slice(-15),mask]);
            drag.current={last:point(e),pixels:mask.slice()};
            draw(e);
          }} onPointerMove={draw} onPointerUp={finish} onLostPointerCapture={finish}/>
        {painting && <span ref={cursor} style={{width:diameter,height:diameter}}/>}
      </div>
    </div>
    <div className="pet-modes" role="group" aria-label="照片与轮廓">
      {(['source','compare','keep','erase'] as const).map((m,i)=>
        (!example || i<2) && <button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>
          {['原照','看轮廓','补回','擦掉'][i]}</button>)}
    </div>
    {painting && <div className="pet-brush">笔刷
      <input type="range" min=".012" max=".12" step=".002" value={radius} aria-label="笔刷大小"
        onChange={e=>setRadius(Number(e.target.value))}/>
      <button disabled={!history.length} onClick={()=>{setMask(history[history.length-1]);setHistory(history.slice(0,-1));}}>撤销</button>
      <button disabled={!history.length} onClick={()=>{setMask(photo.mask);setHistory([]);}}>还原</button>
    </div>}
    {(error || problem || photo.warning)
      ? <Notice message={error || problem || photo.warning || ''}/>
      : <p className="pet-small">{painting?'涂抹只改变选区，原图像素会保留。':slot===5?'核对眼鼻、耳根、毛色和花纹。':'核对取景、朝向和轮廓，尤其是耳尖、四肢和尾巴。'}</p>}
    <div className="pet-actions">
      {!example && <>
        <button className="pet-soft square" aria-label="移除照片" onClick={remove}><Mark name="trash"/></button>
        <button className="pet-soft" onClick={reselect}>重选</button>
      </>}
      <button className="pet-primary" disabled={duplicate} onClick={()=>{
        if (!mask.some(x=>x>127)) {setError('请先补回主体或重新选图。');return;}
        confirm(mask===photo.mask ? photo : {...photo,mask,corrected:true,warning:undefined});
      }}>{reviewing?'确认这个角度':'完成'}</button>
    </div>
  </Sheet>;
}
