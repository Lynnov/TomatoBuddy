import { Matrix4, Vector3, type Group, type Mesh, type ShaderMaterial } from 'three';
import { ruffProfile as r } from './breedLocks';
import { fiberStride, type createRaster } from './raster';
import { ramp } from './surface';

type Raster=ReturnType<typeof createRaster>;
const {abs,sin,min,max}=Math;
const mix=(a:number,b:number,f:number)=>a+(b-a)*f;
const maxSteps=6;

// Cache the cubic paths in local space. One wider, translucent fibre
// represents several neighbours; neither the path nor its colour is
// resampled when a joint moves. The tail uses the live skin instead.
function cache(mesh: Mesh, chest: boolean) {
  const steps=maxSteps;
  const {anchor,bend,sweep,tip,baseTint,endTint,shaft,guide,light}=mesh.geometry.attributes;
  const count=chest?guide.count:anchor.count;
  const paths=new Float32Array(count*(steps+1)*fiberStride);
  const normals=new Float32Array(count*3);
  const fall=new Float32Array(count);
  const n=new Vector3();
  for(let i=0,p=0;i<count;i++) {
    const u=chest?guide.getX(i):0, s=abs(u);
    const layer=chest?light.getX(i):0, delta=chest?guide.getY(i):0;
    const spin=sin(r.spinRate*u+layer*r.spinLayer), twist=sin(r.twistRate*u-r.twistLayer*layer);
    if(chest)n.set(u*.84,0,1-.327*s);
    else n.set(anchor.getX(i),anchor.getY(i)*.83,anchor.getZ(i)+.06);
    n.normalize().toArray(normals,i*3);
    if(!chest)fall[i]=ramp(.34,.876,-tip.getY(i));
    for(let j=0;j<=steps;j++,p+=fiberStride) {
      const t=j/steps, q=1-t, wave=sin(Math.PI*t);
      const a=q*q*q,b=3*t*q*q,c=3*t*t*q,d=t*t*t;
      if(chest) {
        // Same root, crest and fall as the seated curtain in breedLocks.
        const x=u+delta*(r.rootSpread-r.tipTaper*d), curl=guide.getW(i);
        paths[p]=a*(r.rootX+r.rootSpan*x)+b*(r.crestX+r.crestSpan*x+r.crestTwist*twist+curl+r.crestLayer*layer*x)
          +c*(r.fallX+r.fallSpan*x+r.fallSpin*spin-curl*r.fallCurl)+d*(r.tipX+r.tipSpan*x+r.tipCurl*curl)
          +wave*(r.waveWidth*sin(r.waveRate*t+spin)+r.waveTwist*delta*twist+r.flare*x)
          +wave*r.rippleWidth*(sin(r.rippleSpeed*t+r.ripplePhase*(u+.319*delta)+5.11*layer)
            +.406*sin(9.81*t+17*light.getW(i)));
        paths[p+1]=a*(r.rootY-r.rootDrop*x*x)+b*(r.crestY-r.crestDrop*s)+c*(r.fallY+r.fallRise*s+r.fallTwist*twist)
          +d*(r.tipY+r.tipRise*s**r.tipPower+guide.getZ(i)+r.tipSpin*spin*s);
        paths[p+2]=a*(r.rootZ-r.rootDepth*x*x)+b*(r.crestZ-r.crestDepth*s*s)+c*(r.fallZ-r.fallDepth*s*s)
          +d*(r.tipZ-r.tipDepth*s*s)+wave*(r.layerDepth*layer+r.loft*light.getY(i)+r.twistDepth*twist)+r.tipLayer*layer*t;
        // Without the dense guard coat the lowest layers must bend
        // closer to the chest. Keep the same roots and free tips.
        paths[p+2]-=wave*max(0,.278-.103*layer);
        paths[p+3]=(.006+.004*light.getW(i))*q**.459;
        paths[p+4]=(.38+.145*light.getW(i))*ramp(.19,.514,t)*(1-ramp(.88,1,t));
        const tone=.57*light.getZ(i)+.046*wave-.053*(1-ramp(.262,.566,t))-.011*layer-.317*abs(delta);
        paths[p+5]=.961+.946*tone;
        paths[p+6]=.889+.963*tone;
        paths[p+7]=.868+.974*tone;
      } else {
        // Keep the colour gradient and pale tips of each cheek and brow fan.
        const hue=.75*shaft.getZ(i)+.041*wave, f=ramp(.12,1,t);
        for(let k=0;k<3;k++) {
          const offset=i*3+k;
          paths[p+k]=a*anchor.array[offset]+b*bend.array[offset]+c*sweep.array[offset]+d*tip.array[offset];
          paths[p+5+k]=mix(baseTint.array[offset],endTint.array[offset],f)+hue;
        }
        const wispy=anchor.getY(i)>.20;
        paths[p+3]=(.282+.84*shaft.getX(i))*(wispy?.006:.013)*q**.64;
        paths[p+4]=min(.59,shaft.getY(i)*(wispy?1.62:2.44))*ramp(.012,.232,t)*(1-ramp(.758,1,t));
      }
    }
  }
  return {mesh,paths,normals,count,chest,fall,steps};
}

// A sparse continuation of the ear's nap. Follow the actual shell around
// the rim and leave the hollow clear for the longer curled furnishings.
function earFringe(mesh:Mesh):ReturnType<typeof cache> {
  const steps=3;
  const {position,normal,color,uv}=mesh.geometry.attributes;
  const point=new Vector3(),n=new Vector3(),brush=new Vector3(),p=new Vector3();
  const paths:number[]=[], normals:number[]=[];
  const apex=new Vector3().fromBufferAttribute(position,0);
  apex.x+=.101*Math.sign(apex.x);apex.y+=.087;
  for(let i=1;i<position.count;i++) {
    // Stagger roughly one in five vertices so neighbouring rings do not
    // form rows, even after the compact canvas skips alternate hairs.
    if((i*109)%563>=119)continue;
    const v=uv.getY(i), margin=abs(sin(2*Math.PI*uv.getX(i)));
    if(v<.053 || v>.49 || (v>.11 && margin<.731))continue;
    point.fromBufferAttribute(position,i);
    n.fromBufferAttribute(normal,i);
    normals.push(n.x,n.y,n.z);
    const wave=sin(i*1.643), tone=.096+.054*wave;
    brush.subVectors(apex,point).normalize();
    brush.x+=.076*Math.sign(apex.x)+.224*sin(i*3.25);
    brush.y+=.15;brush.z+=.19*wave;
    const outer=ramp(.056,.17,v);
    brush.addScaledVector(n,-.81*outer*n.dot(brush)).normalize()
      .multiplyScalar(.064+.038*outer+.019*sin(4.41*i)).addScaledVector(n,.01+.019*outer+.008*wave);
    for(let j=0;j<=steps;j++) {
      const t=j/steps,q=1-t, tint=tone+.173*t;
      p.copy(point).addScaledVector(brush,t).addScaledVector(n,.005*sin(Math.PI*t));
      paths.push(p.x,p.y,p.z,(.0052+.001*wave)*q**.61,.56*(1-ramp(.72,1,t)),
        color.getX(i)+tint,color.getY(i)+tint*.86,color.getZ(i)+tint*.829);
    }
  }
  const count=normals.length/3;
  return {mesh,paths:new Float32Array(paths),normals:new Float32Array(normals),count,chest:false,fall:new Float32Array(count),steps};
}

export function softwareRagdoll(root: Group) {
  const part=(name:string)=>root.getObjectByName(name) as Mesh;
  const ruff=cache(part('ruff'),true), face=cache(part('cheek-locks'),false);
  const ears=['pinna-left','pinna-right'].map(name=>earFringe(part(name)));
  const {seated,left,right}=(ruff.mesh.material as ShaderMaterial).uniforms;
  const plume=part('plume'), shadow=part('plume-contact');
  const floor=(shadow.material as ShaderMaterial).uniforms.contact.value as Vector3[];
  const matrix=new Matrix4(), m=matrix.elements;
  const normal=new Vector3();
  const knots=new Float32Array((maxSteps+1)*fiberStride);
  let cx=0,cy=0,scale=0,skip=1;
  function project(p:number,x:number,y:number,z:number) {
    knots[p]=cx+scale*(m[0]*x+m[4]*y+m[8]*z+m[12]);
    knots[p+1]=cy-scale*(m[1]*x+m[5]*y+m[9]*z+m[13]);
    knots[p+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
  }
  function fur(raster:Raster,camera:Matrix4,{mesh,paths,normals,count,chest,fall,steps}:ReturnType<typeof cache>) {
    matrix.multiplyMatrices(camera,mesh.matrixWorld);
    const size=chest?mix(r.foldedSize,1,seated.value):1;
    const coverage=(chest?ramp(.49,.946,seated.value):1)*(skip===2?1.55:1);
    const up=mesh.matrixWorld.elements;
    const crouch=1-ramp(1.16,1.79,up[13]);
    for(let i=0;i<count;i+=skip) {
      normal.fromArray(normals,i*3).transformDirection(matrix);
      // The hanging ruff is visible on both sides in profile.
      const alpha=coverage*(chest?ramp(-.84,-.39,normal.z):ramp(-.425,.278,normal.z));
      if(alpha<=.02)continue;
      const nx=normal.x;
      const light=chest?-.009-.041*nx-.038*nx*nx:.014-.046*nx+.038*normal.y;
      const wrist=chest?ramp(-r.wristBlend,r.wristBlend,mesh.geometry.attributes.guide.getX(i)):0;
      const lift=chest?ramp(r.liftStart,r.liftEnd,mix(left.value.y,right.value.y,wrist)):0;
      const start=i*(steps+1)*fiberStride;
      for(let j=0,p=0;j<=steps;j++,p+=fiberStride) {
        const h=start+p, t=j/steps, retreat=lift*t;
        let x=paths[h]*(1-r.wristPull*retreat)*size;
        let y=paths[h+1]*size;
        let z=(paths[h+2]-r.wristDepth*retreat)*size;
        if(fall[i]) {
          // The tip follows gravity even when the head tilts. Shorten
          // only long cheek locks on a crouch and curl above the floor.
          const shortening=.287*crouch*fall[i];
          x-=up[1]*.271*fall[i]*t*t;
          y+=(paths[start+1]-y)*shortening;
          const gap=max(0,.27-up[1]*x-up[5]*y-up[9]*z-up[13]);
          if(gap>0) {
            const rise=gap*gap/(gap+.142);
            x+=up[1]*rise;y+=up[5]*rise;z+=up[9]*rise;
          }
        }
        project(p,x,y,z);
        knots[p+3]=scale*paths[h+3];
        knots[p+4]=alpha*paths[h+4];
        for(let k=5;k<8;k++)knots[p+k]=255*(paths[h+k]+light);
      }
      raster.fiber(knots,steps+1);
    }
  }

  const {root:base,shoulder,middle,bend,tip,baseN,midN,tipN,guide,hair}=plume.geometry.attributes;
  const path=[base,shoulder,middle,bend,tip], direction=[baseN,midN,tipN];
  const pos=new Vector3(),end=new Vector3(),side=new Vector3();
  const lift=(plume.material as ShaderMaterial).uniforms.lift;
  function tail(raster:Raster,camera:Matrix4) {
    matrix.multiplyMatrices(camera,plume.matrixWorld);
    const down=1-lift.value;
    // Five moving skin samples per guide, shared with ragdollPlume. As
    // the spine rises the parted tips draw back towards the skin.
    for(let i=0;i<guide.count;i+=skip) {
      const under=guide.getW(i)>1.5, fall=guide.getW(i)<0?down:0;
      const shade=guide.getZ(i)+.36*hair.getZ(i);
      // At the lower sampling density, keep the outer fibres closer
      // to the curl so they still overlap the undercoat in profile.
      const shell=(guide.getX(i)+.077*hair.getY(i))*(1-.49*lift.value-(under?.48:.28)*down);
      for(let j=0,p=0;j<5;j++,p+=fiberStride) {
        const t=j*.25;
        pos.fromBufferAttribute(path[j],i);
        normal.fromBufferAttribute(direction[j>>1],i);
        if(j%2)normal.add(end.fromBufferAttribute(direction[(j+1)>>1],i));
        normal.normalize();
        const wave=sin(8.66*t+guide.getY(i)+hair.getX(i)*.51);
        const arc=sin((fall>0?1.45:2.06)*t);
        side.fromBufferAttribute(path[min(j+1,4)],i).sub(end.fromBufferAttribute(path[max(0,j-1)],i));
        side.crossVectors(normal,side).normalize();
        pos.addScaledVector(side,.031*wave*arc).addScaledVector(normal,shell*arc);
        const outer=(fall || (under?down:0))*max(0,normal.x)**2;
        const high=ramp(.14,.83,normal.y);
        pos.z+=sin(2.31*t)*(.095-.046*fall)*(under?0:down)*ramp(.42,.946,pos.x);
        pos.x+=(.048*fall+(under?.036*down:0))*t;
        pos.y+=(.023*wave+.043*high*fall)*t;
        pos.y-=(.016+.142*hair.getW(i)+.234*fall*(1-.79*high)+.154*outer+(under?.262*down:0))*t*t*(1-.4*lift.value);
        const touch=j?1-ramp(-.038,.31,pos.y):0;
        pos.x-=touch*(.039+.076*hair.getW(i))*ramp(.79,1.31,pos.x);
        pos.z+=touch*(.086+.11*hair.getW(i))*ramp(.59,1.142,pos.x)*(1-.24*fall-.28*outer);
        pos.y=max(.001+.032*hair.getW(i),pos.y);
        project(p,pos.x,pos.y,pos.z);
        normal.transformDirection(matrix);
        const crown=mix(ramp(.32,.866,pos.y),ramp(-.16,.972,normal.y),.51+.49*lift.value);
        const tone=shade+.052*sin(t*Math.PI)-.03*normal.x-.053*(1-ramp(.01,.297,pos.y));
        knots[p+3]=scale*(.0045+.003*hair.getW(i))*(1-t)**.56;
        const fade=under?mix(1,.63*ramp(-.08,.78,normal.z),down):1;
        knots[p+4]=((skip===2?.52:.379)+.128*hair.getW(i))*fade*ramp(-.34,.062,normal.z)*ramp(-.02,.16,t)*(1-ramp(.652,1,t));
        knots[p+5]=255*(.283+.378*crown+tone);
        knots[p+6]=255*(.18+.326*crown+.962*tone);
        knots[p+7]=255*(.147+.296*crown+.924*tone);
      }
      raster.fiber(knots,5);
    }
  }

  function contact(raster:Raster,camera:Matrix4,s:number,x:number,y:number) {
    if(!shadow.visible)return;
    matrix.multiplyMatrices(camera,shadow.matrixWorld);
    for(const joint of floor) {
      normal.set(joint.x+.137,.001,joint.z+.094).applyMatrix4(matrix);
      raster.shadow(x+s*normal.x,y-s*normal.y,.716*s,.066*s,.206*(1-ramp(.46,.66,joint.y)));
    }
  }
  // Use the full model's transparent order. The opaque ear shells have
  // no hair order of their own, so paint their fringe with the brow wisps.
  const layers=[
    {mesh:plume,order:plume.renderOrder,draw:tail},
    ...[ruff,...ears,face].map(layer=>({
      mesh:layer.mesh,order:layer.mesh.renderOrder || face.mesh.renderOrder,
      draw:(raster:Raster,camera:Matrix4)=>fur(raster,camera,layer),
    })),
  ].sort((a,b)=>a.order-b.order);
  function render(raster:Raster,camera:Matrix4,s:number,x:number,y:number) {
    cx=x;cy=y;scale=s;
    // Base sampling on backing height, never on the moving camera zoom.
    skip=2*cy<=360?2:1;
    for(const layer of layers)if(layer.mesh.visible && layer.mesh.parent?.visible)layer.draw(raster,camera);
  }
  return {contact,render};
}
