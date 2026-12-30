import type { CameraPixels } from './seams';

// A detached patch (for example the tip of a floppy ear) can cover the
// cheek in a profile photograph. A silhouette hull alone cannot tell where
// the ear stops. Require a gap, contrast and support in the other views.
function tone({n,data}:CameraPixels,u:number,v:number) {
  if(u<0 || v<0 || u>=1 || v>=1)return -1;
  const k=4*(Math.floor(v*n)*n+Math.floor(u*n));
  return data[k+3]>144 ? (data[k]+2*data[k+1]+data[k+2])/4 : -1;
}

function windows(layers:CameraPixels[],sign:number) {
  const n=144;
  const regions=[];
  for(let j=0;j<n*.67;j++) {
    const v=j/n;
    const front=(x:number)=>tone(layers[0],x,v);
    if(front(.5)<0)continue;
    let x=.5;
    while(front(x)>=0)x+=sign/n;
    const inner=x;
    while(x>0 && x<1 && front(x)<0)x+=sign/n;
    const start=x;
    while(front(x)>=0)x+=sign/n;
    if(Math.abs(x-start)<.033)continue;
    const centre=.5*(start+x);
    const outer=front(centre),face=front(inner-sign*.045);
    if(Math.min(outer,face)<0 || Math.abs(face-outer)<44)continue;
    let near=1,far=0;
    for(let i=1;i<n-1;i++) {
      const q=i/n;
      if(tone(layers[4],1-centre,q)>=0) {near=Math.min(near,q);far=q;}
    }
    if(far-near<=.085)continue;
    const profile=tone(layers[sign>0?1:2],sign>0?(near+far)/2:1-(near+far)/2,v);
    if(profile<0 || Math.abs(profile-outer)>.76*Math.abs(face-outer))continue;
    regions.push({v,inner,near,far});
  }
  return regions;
}

export function filterOverhangs(base:Float32Array,width:number,depth:number,
                                layers:CameraPixels[],visible:Float32Array[],tips?:Float32Array) {
  const result=visible.slice();
  for(const sign of [1,-1]){
    const regions=windows(layers,sign);
    if(regions.length<3)continue;
    const camera=sign>0?1:2;
    const mask=result[camera]=visible[camera].slice();
    const root=regions[0].v-.21,end=regions[regions.length-1].v;
    const inner=regions[0].inner;
    for(let i=0;i<mask.length;i++){
      if(sign*base[i*3]<.166*width)continue;
      const u=base[i*3]/width+.5,v=1-base[i*3+1],q=.5-base[i*3+2]/depth;
      // A free tip can move slightly. Leave the centre of the head and
      // any surface outside the measured profile stationary.
      if(tips && v>root && v<=end+.025 && q>regions[0].near-.045 && q<regions[0].far+.07){
        const outside=Math.min(1,Math.max(0,(sign*(u-inner)+.025)/.075));
        tips[i]=Math.min(1,(v-root)/(end-root))*outside;
      }
      if(!mask[i] || tone(layers[camera],sign>0?q:1-q,v)<0)continue;
      for(const r of regions) {
        if(Math.abs(v-r.v)>.068 || sign*(u-r.inner)>.01)continue;
        if(q>=r.near-.017 && q<=r.far+.09){mask[i]=0;break;}
      }
    }
  }
  return result;
}
