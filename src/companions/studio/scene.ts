import {
  DataTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import type { StudioFrame } from './body';
import type { RigStudy } from './colors';
import { frameAtSource, makeFraming } from './frame';
import { makeStudioCat, type StudioCat } from './rig';

function contacts(cat:StudioCat,figure:boolean) {
  const pixels=new Uint8Array(128*128*4);
  for(let i=0;i<128*128;i++) {
    const x=(i%128-63.5)/64,y=(Math.floor(i/128)-63.5)/64;
    pixels.set([255,255,255,Math.round(Math.max(0,1-x*x-y*y)**2*255)],i*4);
  }
  const map=new DataTexture(pixels,128,128);
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  const group=new Group(),geo=new PlaneGeometry(1,1);
  cat.root.add(group);
  const marks=Array.from({length:figure?14:8},()=>{
    const mark=new Mesh(geo,new MeshBasicMaterial({map,color:0x33211a,transparent:true,depthWrite:false}));
    group.add(mark);
    mark.rotation.x=-Math.PI/2;
    mark.renderOrder=-2;
    return mark;
  });
  function update(pitch:number) {
    const {hip,legs,seat,low,chest}=cat.state;
    function shade(i:number,x:number,z:number,w:number,h:number,alpha:number) {
      const mark=marks[i];
      mark.position.set(x,.001,z);
      if(figure) {
        // These broad and deliberately deep ellipses soften the contact at
        // grazing angles. Keep the long axis in depth as the cat turns.
        mark.rotation.order='YXZ';
        mark.rotation.y=-cat.root.rotation.y;
        w+=Math.abs(Math.sin(cat.root.rotation.y))*(i===0?.754:i===13?.26:0);
      }
      mark.scale.set(w,h,1);
      mark.material.opacity=Math.max(0,alpha);
    }
    const spread=.5/Math.max(.16,Math.sin(pitch));
    shade(0,0,(chest.z+hip.z)*.5,3.59,4.592+spread,.191);
    shade(1,hip.x,hip.z,2.885,2.491+spread*.316,seat*.36+low*.22);
    shade(2,cat.tip.x,cat.tip.z,.96,1.379,.46-cat.tip.y);
    shade(3,chest.x,chest.z,2.363,1.946,low*.26);
    legs.forEach(({paw},i)=>{
      shade(4+i,paw.x,paw.z,.921,1.235+.218*spread,.738-1.574*paw.y);
      if(figure)shade(8+i,paw.x,paw.z+.14,.934,1.616,1.061-2.72*paw.y);
    });
    if(figure) {
      shade(12,cat.tip.x-.351,cat.tip.z-.101,1.59,2.034,.546-1.66*cat.tip.y);
      shade(13,0,0,4.274,6.278+spread,.116*seat);
    }
  }
  return {update,dispose:()=>map.dispose()};
}

export function createStudioView(canvas:HTMLCanvasElement,small:boolean,study:RigStudy,dense=false) {
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const gl=renderer.getContext();
  const extension=gl.getExtension('WEBGL_debug_renderer_info');
  const driver=extension?String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)):'';
  const low=small||/swiftshader|llvmpipe|software rasterizer|basic render driver/i.test(driver);
  const cat=makeStudioCat(study,low,dense&&!low);
  const shadow=contacts(cat,study.fit.style==='figurine');
  const lens=makeFraming(cat);
  const scene=new Scene();
  scene.add(cat.root);
  let ratio=1,failed=false;
  renderer.debug.onShaderError=()=>{failed=true;};
  function resize(w:number,h:number,dpr:number) {
    ratio=w/h;
    renderer.setPixelRatio(Math.min(dense?2.5:2,Math.max(1.5,dpr)));
    renderer.setSize(w,h,false);
  }
  function draw(frame:StudioFrame,t:number,blend:number) {
    frame=frameAtSource(frame,study,ratio);
    cat.pose(frame,t,blend);
    const view=lens.frame(frame,ratio,blend);
    shadow.update(view.pitch);
    renderer.render(scene,lens.camera);
    if(failed||gl.isContextLost())throw new Error('模型没有成功显示。');
  }
  function dispose() {
    cat.dispose();
    shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return {resize,draw,dispose};
}
