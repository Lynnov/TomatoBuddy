import { Matrix3, Matrix4, Mesh, MeshBasicMaterial, ShaderMaterial, Vector3 } from 'three';
import { createRaster, stride } from '../../cat/raster';
import { ramp } from '../../cat/surface';
import type { StudioFrame } from './body';
import type { RigStudy } from './colors';
import { frameAtSource, makeFraming } from './frame';
import { makeStudioCat } from './rig';

const {abs,max,min,round,sin}=Math;

// A software surface has the same skeleton, calibrated lens, markings and
// gaze as WebGL. Fine guard hairs are resolved as a grain in the raster.
export function createStudioSoftware(canvas:HTMLCanvasElement,small:boolean,study:RigStudy) {
  const context=canvas.getContext('2d',{alpha:true,willReadFrequently:true});
  if(!context)throw new Error('无法创建绘制窗口。');
  const cat=makeStudioCat(study,true,false,true);
  const {frame,camera}=makeFraming(cat);
  const figure=cat.figure;
  let w=0,h=0,ratio=1;
  let raster:ReturnType<typeof createRaster>;
  const normal=new Matrix3(),mv=new Matrix4(),matrix=new Matrix4(),v=new Vector3();

  function prepare(mesh:Mesh) {
    const g=mesh.geometry;
    const points=new Float32Array(g.getAttribute('position').count*stride);
    const stroke=mesh.material instanceof MeshBasicMaterial ? mesh.material:null;
    const ink=stroke?.color.clone().convertLinearToSRGB();
    const eye=mesh.name.startsWith('iris-');
    const ear=mesh.name.startsWith('pinna-');
    const innerEar=ear&&figure?g.getAttribute('uv'):null;
    const cheek=mesh.name==='cheeks';
    const fibers:Uint8Array|null=g.hasAttribute('tuft') && mesh.material instanceof ShaderMaterial
      ? mesh.material.uniforms.flock.value.image.data:null;
    const index=g.index!.array;
    return ()=>{
      if(!mesh.visible)return;
      const p=g.getAttribute('position'),n=g.getAttribute('normal').array,colors=g.getAttribute('color')?.array;
      const count=mesh===cat.body?cat.skin.vertexCount:p.count;
      const m=mv.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements;
      const q=matrix.multiplyMatrices(camera.projectionMatrix,mv).elements;
      const a=normal.getNormalMatrix(mv).elements;
      const world=mesh.matrixWorld.elements;
      // The head and ears have a uniform local scale. Restore unit normals
      // so the fallback keeps their edge lighting without a WebGL context.
      const unit=figure?1/Math.max(.0001,Math.hypot(a[0],a[1],a[2])):1;
      for(let i=0;i<count;i++) {
        const k=3*i,j=i*stride;
        const x=p.array[k],y=p.array[k+1],z=p.array[k+2];
        const d=1/(q[3]*x+q[7]*y+q[11]*z+q[15]);
        points[j]=(1+d*(q[0]*x+q[4]*y+q[8]*z+q[12]))*w*.5;
        points[j+1]=(1-d*(q[1]*x+q[5]*y+q[9]*z+q[13]))*h*.5;
        points[j+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
        if(ink) {
          points[j+3]=255*ink.r;
          points[j+4]=255*ink.g;
          points[j+5]=255*ink.b;
          continue;
        }
        const nx=n[k],ny=n[k+1],nz=n[k+2];
        const u=(a[0]*nx+a[3]*ny+a[6]*nz)*unit;
        const b=(a[1]*nx+a[4]*ny+a[7]*nz)*unit;
        const c=(a[2]*nx+a[5]*ny+a[8]*nz)*unit;
        const light=ramp(-.791,1,-.421*u+.753*b+.517*c);
        const white=ramp(.44,.84,colors[k]);
        const up=ramp(-.54,.985,b);
        const edge=(1-min(1,abs(c)))**2;
        if(figure&&fibers) {
          const X=world[0]*x+world[4]*y+world[8]*z+world[12];
          const Y=world[1]*x+world[5]*y+world[9]*z+world[13];
          const Z=world[2]*x+world[6]*y+world[10]*z+world[14];
          const left=ramp(.09,.85,-u),sky=ramp(1.23,2.43,Y),margin=ramp(.742,1.279,abs(X));
          let ambient=(.045+.955*max(sky,margin))*ramp(-.136,.573,Y)*(1-.737*ramp(.46,1.548,Z)*(1-sky));
          ambient*=1-.704*(1-ramp(.638,1.142,Y))*ramp(.46,.897,-X);
          // Match the sculpted rim. The software view resolves the white
          // down as a soft warm patch instead of individual transparent hairs.
          let down=0;
          if(innerEar) {
            const lip=ramp(.303,.47,innerEar.getY(i));
            ambient*=lip*(.144+.827*ramp(.017,.371,y));
            down=.159*(1-ramp(.102,.284,innerEar.getY(i)))*(1-ramp(.11,.346,y));
          }
          let opening=1;
          if(cheek) {
            const {x:center,y:rx,z:ry,w:closed}=cat.socket;
            const zone=(abs(x)-center)**2+y*y;
            const across=(abs(x)-center)/rx;
            const above=((y-.006*across)/ry-closed*(.127-.308*across*across))/max(.11,1-closed);
            const radius=Math.hypot(across,above);
            const arch=(1-ramp(.008,.329,abs(radius-.98)))*ramp(-.47,.731,above);
            const brow=(1-ramp(.092,.62,abs(radius-.883)))*ramp(.12,.986,above);
            opening-=(1-ramp(.173,.978,closed))*(.411*arch+.22*brow)*ramp(.284,.53,z);
            ambient*=1-(1-ramp(.088,.177,zone))*ramp(.18,.458,z);
          }
          const grazing=1-min(1,abs(c));
          const glow=ambient*(1-white)*(.043+.086*left)*grazing+
            edge*ambient*ramp(-.96,-.24,b)*(.505+.231*left+.146*up)*(1-.66*white);
          const scale=opening*((.826+.173*light+.027*left)*(1-white)+(.941+.068*light)*white);
          const warm=ramp(-.507,.162,-u);
          const plus=ramp(.34,.965,b)*(.055+.086*grazing)*(1-white)*ambient;
          const cool=margin*ramp(.318,1.24,X)*(1-white);
          points[j+3]=255*(colors[k]*scale*1.018+glow*(.595+.525*warm)+plus*1.12+.092*cool+.65*down);
          points[j+4]=255*(colors[k+1]*scale*.982+glow*(.706+.193*warm)+plus*.899+.082*cool+down);
          points[j+5]=255*(colors[k+2]*scale*.981+glow*(1-.256*warm)+plus*.744+.104*cool+1.02*down);
        } else {
          const scale=eye?1:fibers?.59+.569*light+white*(.136*(1-up)-.086*light):.8+.28*b;
          const rim=fibers?(.075-.06*white)*up**3+edge*(.039+.167*up):0;
          for(let r=0;r<3;r++)points[j+3+r]=255*(colors[k+r]*scale+rim);
        }
        if(fibers) {
          points[j+6]=x*254;
          points[j+7]=y*254;
          points[j+8]=z*254;
          points[j+9]=abs(ny)>max(abs(nx),abs(nz))?1:abs(nx)>abs(nz)?0:2;
        }
      }
      if(stroke)raster.stroke(points,count,stroke.opacity);
      else raster.triangles(points,index,min(index.length,g.drawRange.count),fibers,null);
    };
  }
  const solid:Array<()=>void>=[],lines:Array<()=>void>=[];
  cat.root.traverse(obj=>{
    if(!(obj instanceof Mesh)||obj.name==='ear-down')return;
    (obj.material instanceof MeshBasicMaterial?lines:solid).push(prepare(obj));
  });

  function resize(width:number,height:number,dpr:number) {
    ratio=width/height;
    const factor=min(max(1.5,dpr),(small?320:680)/max(width,height));
    w=canvas.width=max(1,round(width*factor));
    h=canvas.height=max(1,round(height*factor));
    raster=createRaster(context!,w,h);
  }
  function draw(input:StudioFrame,t:number,blend:number) {
    const f=frameAtSource(input,study,ratio);
    cat.pose(f,t,blend);
    const view=frame(f,ratio,blend);
    camera.updateMatrixWorld(true);
    raster.clear();
    const unit=h/(2*view.half);
    const base=max(.093,sin(view.pitch));
    function shadow(x:number,z:number,r:number,s:number,opacity:number) {
      v.set(x,0,z).applyMatrix4(cat.root.matrixWorld).project(camera);
      raster.shadow(w*(1+v.x)*.5,h*(1-v.y)*.5,unit*r,unit*s*base,opacity);
    }
    const {legs,chest,hip,seat,low}=cat.state;
    shadow(0,.5*(chest.z+hip.z),1.865,2.84,.19);
    shadow(hip.x,hip.z,1.46,1.31,seat*.34+low*.2);
    shadow(cat.tip.x,cat.tip.z,.445,.676,.46-cat.tip.y);
    for(const {paw} of legs)shadow(paw.x,paw.z,.456,.87,.738-1.574*paw.y);
    if(figure) {
      shadow(0,0,2.21,3.96,.14*seat);
      shadow(cat.tip.x-.351,cat.tip.z-.101,.805,.631,.682-1.63*cat.tip.y);
      for(const {paw} of legs)shadow(paw.x,paw.z+.14,.432,.442,.995-2.7*paw.y);
    }
    for(const paint of solid)paint();
    for(const paint of lines)paint();
    raster.present();
  }
  return {draw,resize,dispose:cat.dispose};
}
