import {
  DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Vector2,
} from 'three';
import { strandCoverage } from './breedLocks';
import { brushFloor } from './breedFur';
import { local, ramp } from './surface';

type Point=[number,number,number];
type Guide={start:Point,bend:Point,sweep:Point,tip:Point,rootColor:Point,endColor:Point};
const {abs,cos,sin}=Math;

// The undercoat follows surface tangents. Longer, coarser fibres lift free
// of the skull, then fall past the jaw and over the chest. Each lock has a
// family of cubic curves in head space, with a broad base and a loose end.
export function cheekLocks(front:(u:number,v:number)=>number,stride=1) {
  const geometry=new InstancedBufferGeometry();
  const vertices=[],indices=[];
  const steps=stride>=12?5:10;
  const {width,opacity}=strandCoverage(stride);
  for(let i=0;i<=steps;i++) {
    vertices.push(-1,i/steps,0,1,i/steps,0);
    const j=i*2;
    if(i!==steps)indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  const fields={anchor:[],bend:[],sweep:[],tip:[],baseTint:[],endTint:[],shaft:[]} as Record<string,number[]>;
  let seed=11057;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const jitter=()=>random()+random()-1;
  const root=(x:number,v:number,rise=0):Point=>[x,v,front(x,v)+rise];
  function fan(groups:number,hairs:number,spread:number,alpha:number,guide:(t:number)=>Guide,gauge=1,wrap=.589) {
    for(const sign of [-1,1]) for(let j=0;j<groups;j++) {
      const f=(j+.5+.49*jitter())/groups;
      const {start:a,bend:b,sweep:c,tip:d,rootColor,endColor}=guide(f);
      // Bend the upper fringe around the temple. A long lock projected
      // straight over the brow would stand up like a horn in profile.
      if(a[1]<163)for(const p of [b,c,d]) {
        const side=ramp(36,135,p[0])*(1-ramp(64,145,p[1]));
        p[1]+=side*9;
        p[2]*=1-side*wrap;
      }
      const drift=spread*jitter(), swish=spread*jitter(), turn=spread*jitter();
      const hue=.087*jitter();
      for(let i=0;i<hairs;i++) {
        const u=spread*jitter(),v=spread*jitter();
        const loose=random()<.107;
        const reach=(loose?.414:.186)*jitter()-.052*(abs(u)+abs(v))/spread;
        const lift=spread*jitter()*.823;
        const fly=loose?2.4:1;
        const noise=fly*spread*jitter();
        // Advance the seed even for omitted hairs, retaining the shape
        // of each subsequent lock and the sparse brow whiskers.
        const width=.229+.352*random(),opacity=alpha*(loose?.614:1)*(.697+.541*random());
        const tint=hue+.179*jitter(),shine=random();
        if(i%stride)continue;
        function knot(field:string,p:Point,t:number,x:number,y:number,z:number) {
          const u=p[0]+x+(p[0]-a[0])*reach*t,v=p[1]+y+(p[1]-a[1])*reach*t;
          // At the high side of the part the coat lies closer to the ear
          // and cheek. Keep the roots, the fringe of the brow and nape fixed.
          const lay=sign<0?ramp(112,174,u)*ramp(61,103,v)*(1-ramp(297,365,v))
            *ramp(-61,17,p[2])*ramp(0,.51,t):0;
          const curl=18-6*ramp(181,215,v)+17*ramp(231,297,v);
          const k=local(sign*(u-lay*curl),v,p[2]+z);
          fields[field].push(k.x,k.y,k.z);
        }
        knot('anchor',a,0,u,v,.34*lift);
        knot('bend',b,.33,.97*u+drift,.89*v+swish,lift+turn);
        knot('sweep',c,.67,.73*u+.54*drift,.79*v+.53*swish,.74*lift+turn);
        knot('tip',d,1,.523*u+.684*noise+drift,.469*v+.83*noise+swish,.747*noise+turn);
        fields.baseTint.push(...rootColor);
        fields.endTint.push(...endColor);
        fields.shaft.push(width*gauge,opacity,tint,shine);
      }
    }
  }
  // Follow the nape in polar sections. The long guard layer crosses
  // the neck seam all the way round, even in a back view.
  for(let layer=0;layer<2;layer++)fan(63,69,17,.202,t=>{
    const angle=1.295+1.873*t, x=sin(angle), z=cos(angle);
    const curl=14*sin(angle*11+layer*2.1);
    const h=144+51*layer-19*sin(8*angle)+12*cos(31*t);
    const f=ramp(.22,.708,t);
    const near=angle+.131*sin(4*t)+.08;
    return {start:[x*161,h,z*127-3],
      bend:[x*(177+5*layer),h+27,z*161-10],
      sweep:[sin(near)*(179+curl+8*layer),h+77,cos(near)*(176+curl)],
      tip:[sin(near)*(152+15*layer+curl),h+132+14*layer+curl,cos(near)*118+9],
      rootColor:[.743,.625,.541],endColor:[.956-.131*f,.866-.159*f,.831-.211*f]};
  });
  seed=108199;
  // Cream mantle underneath the points, with a softer hollow below the chin.
  fan(29,87,16,.208,t=>{
    const x=68+66*t,h=244-13*t;
    return {start:root(x,h),bend:[x+37,268-36*t,142-61*t],
      sweep:[x+49,305-11*t,129-79*t],tip:[x+45,357-19*t,62-65*t],
      rootColor:[.815,.751,.708],endColor:[.983,.925,.918]};
  });
  fan(42,105,14,.271,t=>{
    const x=18+t*128, h=257-44*t+5*sin(11*t);
    return {start:root(x,h,1),bend:[x*1.14+9,277-32*t,128-38*t*t],
      sweep:[x*1.19+21,287-14*t,123-72*t*t],tip:[x*1.086+26,323-25*t,91-53*t*t],
      rootColor:[.767,.672,.633],endColor:[.939,.878,.854]};
  });
  // The lower edge of the mask breaks up into soft, pale tips.
  fan(31,124,15,.22,t=>{
    const x=65+68*t, h=224-11*t;
    return {start:root(x,h,2),bend:[x+30,h+2,154-61*t],
      sweep:[x+56,236+19*t,131-55*t],tip:[x+69,267+21*t,76-56*t],
      rootColor:[.622-.207*t,.458-.17*t,.388-.145*t],endColor:[.96,.842,.782]};
  });
  // Darker horizontal strokes below the eye turn out to the cheek.
  fan(22,87,10,.242,t=>{
    const x=106-36*t, h=165+52*t;
    return {start:root(x,h),bend:[x+40,h-9+12*t,118+43*t],
      sweep:[x+68,h+6,81+48*t],tip:[188-11*t,h+64,37+42*t],
      rootColor:[.228,.124,.102],endColor:[.729,.572,.486]};
  });
  // Pale guard hairs in front of the pinnae fan up from the brow,
  // changing from a parted forehead to a lateral sweep.
  fan(38,63,13,.073,t=>{
    const x=36+70*t, h=104+51*t;
    return {start:root(x,h),bend:[x+11+24*t,h-39+42*t,127-27*t],
      sweep:[x+23+23*t,h-61+61*t,89-27*t],tip:[x+44+36*t,h-61+99*t,38-9*t],
      rootColor:[.361+.207*t,.224+.212*t,.161+.23*t],endColor:[.941,.817,.735]};
  });
  // At the crown, pale guard hairs lift above the skull and follow the
  // parting back to the ear roots. The dark mask is still visible below.
  fan(42,40,10,.217,t=>{
    const x=2+92*t, h=56+49*t*t;
    return {start:root(x,h,1),bend:[x+2+17*t,h-16,79+16*t],
      sweep:[x+6+23*t,h-32+16*t,41+27*t],tip:[x+10+37*t,h-36+31*t,24+8*t],
      rootColor:[.646,.489,.392],endColor:[.987,.862,.809]};
  });
  fan(26,26,12,.089,t=>{
    const x=65+44*t,h=86+29*t;
    return {start:root(x,h),bend:[x+22,h-34+11*t,118-35*t],
      sweep:[x+56,h-44+23*t,75],tip:[x+72,h-19+48*t,21],
      rootColor:[.584,.419,.327],endColor:[.813,.681,.637]};
  });
  // Ear furnishings and isolated long supraorbital whiskers.
  fan(16,4,13,.357,t=>{
    const x=56+51*t,h=89+16*t;
    return {start:root(x,h,1),bend:[x+15,h-26,116-21*t],
      sweep:[x+49,h-63+4*t,93-22*t],tip:[x+108,h-42+51*t,53],
      rootColor:[.831,.736,.709],endColor:[.998,.961,.948]};
  },1.37);
  fan(4,2,10,.637,t=>{
    const x=30+24*t;
    return {start:root(x,133-11*t,3),bend:[x+9+11*t,95+10*t,146],sweep:[x+23+33*t,46+39*t,124],
      tip:[x+18+110*t,-1+76*t,79],rootColor:[.91,.807,.749],endColor:[1,.989,.956]};
  },1.28,.161);
  // The light, flyaway top coat breaks the smooth outline of each mask.
  fan(24,19,12,.174,t=>{
    const x=80+57*t,h=107+77*t;
    return {start:root(x,h,4),bend:[x+44-18*t,h-24+19*t,99-11*t],
      sweep:[173+22*t,h-19+42*t,69-18*t],tip:[187+26*t,h+22+63*t,16+11*t],
      rootColor:[.501,.339,.255],endColor:[1,.887,.793]};
  },1.37);
  fan(24,20,13,.213,t=>{
    const x=120+14*t,h=160+71*t;
    return {start:root(x,h,3),bend:[x+44,h-6,97-18*t],
      sweep:[197+13*t,h+4+11*t,61-18*t],tip:[221-19*t,h+54+50*t,27-14*t],
      rootColor:[.652,.485,.411],endColor:[1,.923,.91]};
  },1.37);
  fan(14,15,13,.282,t=>{
    const x=59+57*t, h=208+14*t;
    return {start:root(x,h,3),bend:[x+31,h-10,146-27*t],
      sweep:[x+62,h+24,124-19*t],tip:[x+123,h+68,86-60*t],
      rootColor:[.624,.46,.396],endColor:[.971,.872,.817]};
  },1.37);
  // Soft, short pile runs sideways over the whisker pads. Its ends
  // intermingle with the darker cheek hairs beyond the smile.
  fan(24,43,10,.087,t=>{
    const x=22+21*t,h=207+41*t;
    return {start:root(x,h,2),bend:[x+16,h-4,168-15*t],
      sweep:[x+38,h+3+8*t,141-14*t],tip:[x+63,h+24+18*t,117-16*t],
      rootColor:[.915,.856,.864],endColor:[.735,.605,.557]};
  });
  // A darker ridge under the ear sits behind a thin, light, uneven
  // frill. It blends across the temple instead of ending at the ear mesh.
  seed=41759;
  fan(23,41,10,.358,t=>{
    const x=73+52*t,h=70+83*t;
    return {start:root(x,h,4),bend:[x+26,h-23+23*t,116+4*t],
      sweep:[139+20*t,h-23+32*t,92+6*t],tip:[146+20*t,h+13+30*t,37+11*t],
      rootColor:[.49,.334,.265],endColor:[.183,.093,.083]};
  });
  fan(22,21,8,.165,t=>{
    const x=72+42*t,h=78+72*t;
    return {start:root(x,h,1),bend:[x+25,h-32+19*t,119-13*t],
      sweep:[126+24*t,h-32+34*t,88-5*t],tip:[143+21*t,h+13+22*t,53+14*t],
      rootColor:[.666,.491,.402],endColor:[.984,.834,.707]};
  });
  fan(10,11,13,.335,t=>{
    const x=52+33*t,h=79+25*t;
    return {start:root(x,h,4),bend:[x+18,h-39,116-8*t],
      sweep:[x+67,h-73+32*t,84],tip:[x+108,h-42+55*t,55],
      rootColor:[.712,.591,.554],endColor:[1,.954,.953]};
  },1.62);
  // Escape hairs break up the contour where the mask meets the ruff.
  fan(33,18,8,.191,t=>{
    const x=112+6*t,h=139+102*t,sg=11*sin(t*43);
    return {start:root(x,h,4),bend:[x+32,h-12+22*t,123-17*t],
      sweep:[160+26*t+sg,h-9+44*t,85-28*t],tip:[181+27*t+sg,h+41+43*t,43-17*t],
      rootColor:[.304+.254*t,.224+.233*t,.193+.246*t],endColor:[1,.936,.892]};
  },1.64);
  fan(27,14,9,.125,t=>{
    const x=65+74*t,h=232-34*t;
    return {start:root(x,h,12),bend:[x+28,h+3,157-49*t],
      sweep:[x+66,260-9*t,133-57*t],tip:[161+49*t,327-46*t,91-45*t],
      rootColor:[.842-.391*t,.71-.422*t,.674-.469*t],endColor:[1,.944,.9]};
  },1.59);
  // Silky light tips cross the lower mask before curling away from the
  // cheek. The long shoulders of the ruff are still attached to the body.
  seed=47577;
  fan(24,34,10,.139,t=>{
    const x=71+58*t,h=236-27*t, hook=13*cos(25*t);
    return {start:root(x,h,3),bend:[x+25,h+7,157-44*t],
      sweep:[x+62,h+25,124-51*t],tip:[x+89+hook,h+103-39*t,75-12*t],
      rootColor:[.847-.315*t,.739-.349*t,.715-.378*t],endColor:[.99,.914,.887]};
  },1.48);
  fan(21,21,12,.272,t=>{
    const x=66+49*t,h=256-23*t;
    return {start:root(x,h,1),bend:[x+21,h+23,123-29*t],
      sweep:[x+55,h+49,113-28*t],tip:[x+97+19*sin(28*t),h+137-57*t,77-13*t],
      rootColor:[.831,.749,.709],endColor:[1,.975,.943]};
  },1.83);
  fan(22,7,12,.401,t=>{
    const x=75+57*t,h=138+75*t;
    return {start:root(x,h,1),bend:[x+39,h-19,132-14*t],
      sweep:[x+71,h-3,97-19*t],tip:[x+96,h+56,58-23*t],
      rootColor:[.539,.39,.309],endColor:[1,.924,.891]};
  },1.79);
  // An arc of warm underfur frames the mask below the darker ear root.
  fan(16,27,9,.19,t=>{
    const x=49+39*t,h=103+27*t;
    return {start:root(x,h,1),bend:[x+22,h-37,149-16*t],
      sweep:[119+26*t,h-35+12*t,121-27*t],tip:[138+23*t,h+21+22*t,74-21*t],
      rootColor:[.414,.251,.205],endColor:[.976,.825,.744]};
  });
  // The outer edge catches the key light, leaving a dark lip visible
  // underneath. A small number of long wisps grow over the ear base.
  fan(9,2,6,.379,t=>{
    const x=72+t*47,h=90+21*t;
    return {start:root(x,h,2),bend:[x+16,h-25,118-21*t],
      sweep:[x+49,h-59,87-23*t],tip:[x+86,h-64+47*t,27],
      rootColor:[.706,.55,.524],endColor:[1,.971,.942]};
  },1.49,.324);
  // Fine broken tufts sweep out over the shoulders, crossing the part
  // between the cheek and the long, body-bound bib when the head tilts.
  fan(32,24,9,.258,t=>{
    const x=135-62*t,h=216+39*t,bend=12*sin(t*23);
    return {start:root(x,h,4),bend:[x+37,h+26,95+61*t],
      sweep:[x+67+bend,h+60,68+59*t],tip:[x+57+2*bend,h+97+31*t,51+38*t],
      rootColor:[.772,.63,.543],endColor:[1,.964,.931]};
  },1.58);
  fan(17,7,6,.33,t=>{
    const x=115-43*t,h=231+26*t;
    return {start:root(x,h,5),bend:[x+39,h+32,128+27*t],
      sweep:[x+84,h+53,96+22*t],tip:[x+78+16*sin(32*t),h+94+24*t,61+22*t],
      rootColor:[.846,.706,.65],endColor:[1,.959,.926]};
  },1.46);
  for(const [name,values] of Object.entries(fields)) {
    geometry.setAttribute(name,new InstancedBufferAttribute(new Float32Array(values),name==='shaft'?4:3));
  }
  geometry.instanceCount=fields.shaft.length/4;
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    uniforms:{coverage:{value:new Vector2(width,opacity)}},
    vertexShader:`
      ${brushFloor}
      attribute vec3 anchor, bend, sweep, tip, baseTint, endTint;
      attribute vec4 shaft;
      uniform vec2 coverage;
      varying vec4 strand;
      void main() {
        float h=position.y;
        float nearGround=1.-smoothstep(1.16,1.79,modelMatrix[3].y);
        float fall=smoothstep(.34,.876,-tip.y);
        float t=h*(1.-.287*nearGround*fall);
        vec3 a=mix(anchor,bend,t), b=mix(bend,sweep,t), c=mix(sweep,tip,t);
        vec3 d=mix(a,b,t), e=mix(b,c,t);
        vec3 p=mix(d,e,t);
        // Gravity keeps the points hanging down when the head tilts.
        // Shorten the outer layers on a crouch and curl up above the floor.
        vec3 up=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
        p.x-=up.x*.271*fall*t*t;
        p=brushFloor(p);
        vec4 view=modelViewMatrix*vec4(p,1.);
        vec3 dir=mat3(modelViewMatrix)*(e-d);
        vec2 across=vec2(dir.y,-dir.x)/max(.00001,length(dir.xy));
        view.xy+=across*position.x*shaft.x*coverage.x*pow(1.-h,.643)/170.;
        gl_Position=projectionMatrix*view;
        vec3 N=normalize(normalMatrix*vec3(anchor.x,anchor.y*.83,anchor.z+.06));
        float diffuse=.011-.026*N.x+.038*N.y;
        float shine=pow(max(.0,1.-abs(dot(normalize(dir),vec3(.36,.894,.265)))),8.);
        float glint=.061*shine*(.41+shaft.w);
        vec3 tint=mix(baseTint,endTint,smoothstep(.12,1.,t));
        tint+=vec3(.964,.947,.943)*(diffuse+glint+shaft.z+.041*sin(t*3.14159));
        float fade=smoothstep(.012,.258,t)*(1.-smoothstep(.827,1.,h));
        strand=vec4(tint,min(.98,coverage.y*fade*shaft.y)*smoothstep(-.425,.278,N.z));
      }`,
    fragmentShader:`
      varying vec4 strand;
      void main(){gl_FragColor=strand;}`,
  });
  const wisps=new Mesh(geometry,material);
  wisps.name='cheek-locks';
  wisps.renderOrder=2.8;
  wisps.frustumCulled=false;
  return wisps;
}
