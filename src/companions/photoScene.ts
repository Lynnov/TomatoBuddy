import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import type { Frame } from '../cat/stage';
import type { Companion } from './assets';
import { createMotion, poseVertices } from './motion';
import { fitBody } from './framing';
import { photoMaterial } from './projection';
import { photoSoftware } from './photoSoftware';
import { pixels } from './seams';
import { createBlend } from './cameraBlend';

export type ViewFrame = Frame & {pitch?:number; detail?:boolean};
export function createPhotoView(canvas:HTMLCanvasElement, small:boolean, active:Companion, software=false) {
  const {pet}=active;
  if ('study' in active.asset) throw new Error('请使用对应的伙伴模型。');
  const asset=active.asset;
  const move=createMotion(pet.species);
  const {width,depth,indices}=asset.surface;
  const {base,normals,seams,seen,visible}=asset.shell;
  const animated=base.slice();
  const geometry=new BufferGeometry();
  const current=new BufferAttribute(animated,3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position',current);
  geometry.setAttribute('bindPoint',new BufferAttribute(base,3));
  geometry.setIndex(new BufferAttribute(indices,1));
  geometry.setAttribute('edgeTint',new BufferAttribute(seams,4));
  const cameras=createBlend(base,normals,width,1,seen,asset.face,visible,!!asset.surface.footing);
  const views=new BufferAttribute(cameras.sides,4).setUsage(DynamicDrawUsage);
  const overhead=new BufferAttribute(cameras.top,1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('visibleFrom',views);
  geometry.setAttribute('fromAbove',overhead);
  const projection=photoMaterial(asset);
  const subject=new Mesh(geometry,projection.material);
  subject.frustumCulled=false;
  const camera=new OrthographicCamera(-1,1,1,-1,.1,20);
  const scene=new Scene();
  scene.add(subject);
  const raster=software ? photoSoftware(canvas,asset,base,cameras,seams,asset.textures.map(pixels)) : null;
  const renderer=software ? null : new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  let broken=false;
  if(renderer) renderer.debug.onShaderError=()=>{broken=true;};
  let ratio=1, yaw=0, pitch=0;
  const direction=new Vector3();
  const chin=Math.max(.2, Math.min(.8,1-asset.face.y-asset.face.height*.8));
  function resize(w:number,h:number,dpr:number) {
    ratio=w/h;
    raster?.resize(w,h,dpr);
    renderer?.setPixelRatio(Math.min(2,Math.max(1.5,dpr)));
    renderer?.setSize(w,h,false);
  }
  function draw(frame:ViewFrame,t:number,blend:number) {
    yaw += Math.atan2(Math.sin(frame.yaw-yaw),Math.cos(frame.yaw-yaw))*blend;
    pitch += (Math.max(0,Math.min(1.5707,frame.pitch??.033))-pitch)*blend;
    const sy=Math.sin(yaw), cy=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    direction.set(-sy*cp,sp,cy*cp);
    if(cameras.update(direction)) {views.needsUpdate=true;overhead.needsUpdate=true;}
    const motion=move(frame,t,blend>=1);
    poseVertices(base,animated,width,depth,chin,motion,asset.surface.footing,asset.shell.tips);
    current.needsUpdate=true;
    const f=asset.face;
    const {x,y,half}=frame.detail ? {
      x:(f.x+f.width/2-.5)*width, y:1-f.y-f.height/2, half:.535*Math.max(f.height,f.width*width/ratio),
    } : fitBody(base,animated,sy,cy,sp,cp,ratio,small);
    if (!renderer) {
      raster!.draw(animated,yaw,pitch,x,y,half);
      return;
    }
    camera.left=-ratio*half;
    camera.right=ratio*half;
    camera.top=half; camera.bottom=-half;
    camera.position.set(x,y+sp*5,cp*5);
    camera.lookAt(x,y,0);
    camera.updateProjectionMatrix();
    subject.rotation.y=yaw;
    renderer.render(scene,camera);
    if (broken || renderer.getContext().isContextLost()) throw new Error('3D 预览不可用。');
  }
  function dispose() {
    geometry.dispose();
    projection.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
  return { resize,draw,dispose };
}
