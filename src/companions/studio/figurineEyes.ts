import { Float32BufferAttribute, Group, Mesh, type Material, Vector3 } from 'three';
import { ramp, surface } from '../../cat/surface';
import { mix, tint, type RGB } from './colors';

const {abs,sin,cos,PI,hypot,sqrt,exp,max,min,atan2}=Math;
export interface ToyFace {
  center:number;
  rx:number;
  ry:number;
  depth:(x:number,y:number)=>number;
  point:(u:number,v:number)=>Vector3;
}

// The cornea stays convex. The edge of each eyelid travels over the iris.
// The catchlights and the pupil have independent positions and falloffs.
function amber(side:number,u:number,v:number,dx:number,dy:number,closed:number,detail:number) {
  const r=hypot(u,v),angle=atan2(v,u);
  const light=ramp(-.98,.653,-v-.089*u);
  const fleck=sin(angle*147+sin(angle*39)*3.16)*.41+
    .46*cos(angle*234-r*67)*sin(angle*89+r*52)+.61*sin(angle*57+sin(angle*27)*2.48);
  const caustic=exp(-(((r-.824)/.146)**2))*ramp(.074,.832,-v);
  const iris=mix([.204,.098,.046],[.936,.598,.158],light);
  const honey=tint(iris,1+.071*fleck*light+.062*caustic+detail*.084);
  honey[1]+=.082*caustic;
  honey[2]+=.169*caustic;
  const d=hypot((u+.173*side-.127*dx)/.762,(v-.078+.106*dy)/.793);
  const bounce=ramp(-.06,.116,-v+.077*u);
  const black=mix([.104,.067,.046],[.151,.105,.078],bounce);
  const glow=.073*exp(-(((u+.184)**2+(v-.498)**2)*6.19))+.068*ramp(.067,.789,v);
  const pupil:RGB=[black[0]+glow,black[1]+glow,black[2]+glow*1.069];
  const result=mix(pupil,honey,ramp(.95,1.04,d));
  const ring=mix([.072,.035,.024],[.336,.192,.111],ramp(.153,.968,-v));
  const rim=mix(result,ring,ramp(.887-.056*v,1.014-.011*v,r));
  const shade=1-.642*ramp(.276,1,v)-.146*ramp(.86,1,r);
  const col=tint(rim,shade);
  const sx=u+.095+.263*side-.047*dx,sy=v-.515+.028*side;
  const spot=hypot((sx+.218*sy)/.241,(sy-.218*sx)/.192);
  const star=1-ramp(.882,1.079,spot);
  const small=1-ramp(.023,.054,hypot(u+.375+.064*side,v-.487-.136*side));
  const beam=exp(-2*spot*spot);
  const wax:RGB=[col[0]+.078*beam,col[1]+.068*beam,col[2]+.086*beam];
  const finish=mix(wax,[1,.986,.971],max(star,.637*small));
  return mix(finish,[.217,.146,.119],ramp(.679,.962,closed));
}

export function toyEyes(head:Group,face:ToyFace,material:Material,small:boolean) {
  const eyes=[-1,1].map(side=>{
    const {center,rx,ry,depth}=face;
    const geo=surface(small?45:112,small?35:88,(s,t)=>{
      const u=sin((s-.5)*PI),v=cos((s-.5)*PI)*(1-2*t);
      const x=side*center+u*rx,y=ry*v+.006*side*u;
      const point=new Vector3(x,y,depth(x,y)+.014+.066*max(0,1-u*u-v*v));
      return {point,tint:[0,0,0]};
    });
    const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv'),color=geo.getAttribute('color');
    const rest=pos.clone(),lid=new Float32BufferAttribute(new Float32Array(pos.count*3),3);
    const lens=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++) {
      const a=(uv.getX(i)-.5)*PI;
      const u=sin(a),v=cos(a)*(1-2*uv.getY(i)),j=i*3;
      lens[j]=u;lens[j+1]=v;
      lens[j+2]=sin((i+91)*79.187+side);
      const x=pos.getX(i),y=.026*(1-u*u)-.037*u*u+.009*side*u+.012*v;
      lid.setXYZ(i,x,y,depth(x,y)+.021);
    }
    const mesh=new Mesh(geo,material);
    mesh.name=side<0?'iris-r':'iris-l';
    head.add(mesh);
    return {pos,color,side,lens,lid,rest};
  });
  let gx=Infinity,gy=Infinity,blink=-1;
  return (close:number,lookX:number,lookY:number)=>{
    if(abs(lookX-gx)<.022&&abs(lookY-gy)<.022&&abs(blink-close)<.003)return;
    gx=lookX;gy=lookY;blink=close;
    for(const {side,pos,rest,lid,lens,color} of eyes) {
      for(let i=0;i<pos.count;i++){
        const j=i*3,u=lens[j],v=lens[j+1],w=1-u*u;
        const t=v*(1-close)+close*(.127*w-.181*u*u);
        const edge=abs(v)/sqrt(max(.001,w));
        const shadow=1-.493*ramp(.914,1,edge)*(1-.6*close);
        const rgb=amber(side,u,t,gx,gy,close,lens[j+2]*ramp(.56,.862,hypot(u,t)));
        for(let k=0;k<3;k++){
          const l=j+k;
          pos.array[l]=rest.array[l]+close*(lid.array[l]-rest.array[l]);
          color.array[l]=min(1,rgb[k]*shadow);
        }
        pos.array[j+2]+=.016*w*close;
      }
      pos.needsUpdate=true;
      color.needsUpdate=true;
    }
  };
}
