import {
  type BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4, type Material,
} from 'three';
import { facialGrain, measuredGrain } from './wool';
import type { RigStudy } from './colors';
import { fibers,groomFragment } from '../../cat/groom';

// Display-space colors. Key light and cool bounce stay in the studio as
// the animal turns. The iris and nose retain the original camera highlights.
const baseVertex=`
  varying vec3 base, n;
  #if defined(FIGURE) && defined(LENS)
    varying vec2 lens;
  #endif
  void main() {
    #if defined(FIGURE) && defined(LENS)
      lens=uv;
    #endif
    base=color; n=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const hardSurface=`
  varying vec3 base,n;
  #if defined(FIGURE) && defined(LENS)
    varying vec2 lens;
    // Micro-reflections are fixed to the cornea, never to the viewport.
    float fleck(vec2 p) {
      vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    vec3 amber(vec3 albedo) {
      float a=3.14159265*(lens.x-.5);
      vec2 xy=vec2(sin(a),cos(a)*(1.-2.*lens.y));
      float r=length(xy);
      float arc=atan(xy.y,xy.x+.00001);
      float thread=sin(arc*95.+sin(arc*29.+r*7.)*4.5);
      float mask=smoothstep(.19,.482,albedo.r-albedo.b)*smoothstep(.318,.7,albedo.r);
      float light=smoothstep(.05,.864,-xy.y);
      vec2 p=xy*17.6+vec2(1.12,1.21)*sin(xy*4.29)+.321*vec2(thread,.345*sin(xy.x*10.));
      vec2 cell=floor(p);
      float spark=smoothstep(.527,.946,fleck(cell));
      float lenslet=length(fract(p)-.24-.52*vec2(fleck(cell+41.),fleck(cell+77.)));
      float glitter=(1.-smoothstep(.04,.48,lenslet))*spark;
      vec3 glow=vec3(.051,.132,.221)*(.85*glitter+.171*thread-.145+light*.257);
      glow+=vec3(.089,.157,.181)*glitter*light;
      glow+=vec3(.051,.047,.04)*(fleck(floor(xy*43.))-.5);
      return albedo+mask*glow;
    }
  #endif
  void main() {
    vec3 N=normalize(n);
    float h=pow(max(0.,dot(N,vec3(-.26,.34,.9))),22.);
    #ifdef LENS
      vec3 color=base;
      #ifdef FIGURE
        color=amber(base);
      #endif
      gl_FragColor=vec4(color+vec3(.026,.029,.034)*h,1.);
    #else
      gl_FragColor=vec4(base*(.8+.28*N.y)+vec3(.056,.057,.066)*h,1.);
    #endif
  }`;
const colors=`
  varying vec3 point, axis, brush, normalView, paint;
  varying float lengthOnShaft, opacity;
  #ifdef TOY_EAR
    varying vec2 earCoords;
  #endif
  #ifdef FIGURE
    varying vec3 stagePoint;
  #endif
  #ifdef FACE
    varying vec4 photoCoords;
    varying float detailWeight;
  #endif
`;
const base=`
  attribute vec3 tuft;
  #ifdef FACE
    attribute vec4 photoUV;
    attribute float coverage;
  #endif
  ${colors}
  void main() {
    #ifdef FACE
      photoCoords=photoUV;
      detailWeight=coverage;
    #endif
    #ifdef TOY_EAR
      earCoords=uv;
    #endif
    vec3 tip=position;
    lengthOnShaft=0.;
    #ifdef LAYER
      lengthOnShaft=(float(gl_InstanceID)+.84)/float(LAYERS);
      tip+=tuft*lengthOnShaft;
    #endif
    #ifdef FIGURE
      stagePoint=(modelMatrix*vec4(tip,1.)).xyz;
    #endif
    point=position*189.;
    #ifdef TOY_FACE
      point*=1.14;
    #endif
    paint=color;
    axis=normal;
    normalView=normalMatrix*normal;
    brush=tuft*189.;
    opacity=1.;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(tip,1.);
  }`;

// Render one tapered ribbon per follicle. Roots and color stay on the 3D
// surface, so the soft outline does not stick to the screen as it rotates.
const hairs=`
  attribute vec3 root,tuft;
  attribute float seed;
  ${colors}
  vec3 noise3(float x) {
    vec3 a=fract(vec3(.1123,.1003,.0973)*x);
    a+=dot(a,a.zxy+17.91);
    return fract((a.xyx+a.yzz)*a.zyx);
  }
  void main() {
    vec3 N=normalize(normal);
    vec3 normalEye=normalize(normalMatrix*N);
    #ifdef TOY_EAR
      earCoords=uv;
    #endif
    float id=seed+17.3;
    #ifdef RANDOMIZE
      id=mod(seed,8129.)+float(gl_InstanceID%REPEAT)*931.731;
    #endif
    vec3 d=noise3(id),v=noise3(id*.7+.76);
    vec3 pos=root;
    #ifdef RANDOMIZE
      vec3 spread=d-.5;
      pos+=(spread-dot(spread,N)*N)*.058;
    #endif
    float t=position.y;
    lengthOnShaft=t;
    axis=N;
    normalView=normalEye;
    brush=tuft*189.;
    #ifdef FIGURE
      stagePoint=(modelMatrix*vec4(root,1.)).xyz;
    #endif
    point=root*189.;
    #ifdef TOY_FACE
      point*=1.14;
    #endif
    paint=color;
    opacity=0.;
    if (normalEye.z<-.24 || length(tuft)<.0025) {
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
    float strand=length(tuft);
    vec3 side=cross(N,tuft);
    vec3 dir=tuft*(.575+.82*d.y)+side*.59*(v.x-.5)+.29*(v-.5)*strand;
    #ifdef FIGURE
      float flyaway=smoothstep(.94,1.,v.z);
      dir+=flyaway*(dir*.746+.43*N*strand);
      #ifdef TOY_EAR
        dir+=flyaway*strand*(N*.369+1.15*(d-.5));
      #endif
    #endif
    float curve=t*(1.-t);
    pos+=dir*t+curve*(side*(d.z-.5)+N*.64*strand);
    vec4 screen=modelViewMatrix*vec4(pos,1.);
    vec2 tangent=(mat3(modelViewMatrix)*dir).xy;
    screen.xy+=vec2(-tangent.y,tangent.x)/max(.0021,length(tangent))*
      position.x*(.00129+.00126*d.x);
    #ifdef FIGURE
      // Individual glints separate the short top coat from the soft undercoat.
      paint+=vec3(.259,.272,.281)*(v.y-.521)*(.943-.186*color.r);
      paint+=vec3(.097,.093,.089)*smoothstep(.19,.79,t)*smoothstep(.661,.992,v.y);
    #else
      paint+=vec3(.286,.291,.31)*(v.y-.508)*(.97-.31*color.r);
    #endif
    opacity=(.31+.21*v.z)*(1.-.46*t)*smoothstep(.002,.009,strand);
    gl_Position=projectionMatrix*screen;
  }`;

const fur=`
  ${colors}
  ${groomFragment}
  uniform sampler2D grain;
  #ifdef TOY_FACE
    // Keep the upper-lid shadow on the moving eyelid, never stamped on the fur.
    uniform vec4 socket;
    float lidShadow(vec3 loc) {
      float u=(abs(loc.x)-socket.x)/socket.y;
      float v=(loc.y-.006*u)/socket.z;
      float h=max(.11,1.-socket.w);
      float q=(v-socket.w*(.127-.308*u*u))/h;
      float r=length(vec2(u,q));
      float cut=1.-smoothstep(.173,.978,socket.w);
      float arch=(1.-smoothstep(.008,.329,abs(r-.98)))*smoothstep(-.47,.731,q);
      float brow=(1.-smoothstep(.092,.62,abs(r-.883)))*smoothstep(.12,.986,q);
      return cut*(.435*arch+.192*brow)*smoothstep(.284,.53,loc.z);
    }
  #endif
  #ifdef FACE
    uniform sampler2D exposure;
  #endif
  #if defined(FIGURE) && !defined(LAYER) && !defined(STRAND)
    // Subtract the broader lock from each combed fibre so it stays fine
    // even on the darker parts. Mip levels suppress shimmer at widget size.
    float velvet(vec2 p,vec2 dir){
      vec2 d=dir*inversesqrt(max(.012,dot(dir,dir)));
      vec4 w=abs(vec4(d.y,.7071*(d.x+d.y),d.x,.7071*(d.x-d.y)));
      w*=w; w*=w; w*=w;
      vec4 strands=texture2D(flock,p)-texture2D(flock,p,1.65);
      return dot(strands,w)*inversesqrt(max(.0001,dot(w,w)));
    }
  #endif
  float cameraGrain(vec3 p,vec3 n) {
    vec3 a=abs(n);
    a*=a;
    a*=a;
    a/=max(.001,length(a));
    vec3 q=p+.018*sin(p.zxy*8.6+p*5.49)+.014*sin(p.yzx*18.6+p*7.3);
    vec2 sideUV=vec2(.49*q.z,-.76*q.y-.145*q.z);
    vec4 side=texture2D(grain,sideUV+vec2(.14,.13));
    float flank=mix(side.a,side.r,smoothstep(-.42,.57,n.x));
    float crown=texture2D(grain,vec2(q.x,-q.z)*.858).g;
    float neck=texture2D(grain,vec2(q.x,-q.y)*.713).b;
    return dot(vec3(flank,crown,neck)-.502,a);
  }
  void main() {
    vec3 N=normalize(normalView);
    vec3 hair=normalize(brush+vec3(.00001,0.,0.));
    float t=lengthOnShaft;
    float density=smoothstep(.4,2.,length(brush));
    #ifdef STRAND
      vec2 strand=vec2(0.);
    #else
      vec2 strand=filaments(point,normalize(axis),hair);
    #endif
    float nap=strand.x+.193*strand.y;
    float clump=0.;
    #ifndef STRAND
      vec3 direction=normalize(axis);
      clump=cameraGrain(point*.00761,direction);
      vec2 medium=filaments(point*.439,direction,hair);
      #ifdef FIGURE
        nap+=medium.x*.035;
      #else
        nap+=medium.x*.487;
      #endif
    #endif
    vec3 L=normalize(vec3(-.47,.837,.575));
    float key=smoothstep(-.791,1.,dot(N,L));
    float rim=pow(1.-clamp(N.z,0.,1.),2.52);
    float up=smoothstep(-.54,.985,N.y);
    float shade=1.-smoothstep(.44,.84,paint.r);
    #ifdef FIGURE
    // A broad front bounce, warm light from the left, lavender rim on
    // the right. The silhouettes stay readable on dark and light desktops.
    float grazing=1.-clamp(N.z,0.,1.);
    float left=smoothstep(.09,.85,-N.x);
    float sky=smoothstep(1.23,2.43,stagePoint.y);
    float margin=smoothstep(.742,1.279,abs(stagePoint.x));
    float ambient=mix(.051,1.,max(sky,margin));
    ambient*=smoothstep(-.136,.573,stagePoint.y);
    ambient*=1.-.737*smoothstep(.46,1.548,stagePoint.z)*(1.-sky);
    #ifdef TOY_FACE
      // Avoid a glowing ring where the eyelids meet the curved socket.
      vec3 loc=point/(189.*1.14);
      vec2 eyeZone=vec2(abs(loc.x)-socket.x,loc.y);
      ambient*=1.-.998*(1.-smoothstep(.297,.421,length(eyeZone)))*smoothstep(.18,.458,loc.z);
      ambient*=1.-.929*smoothstep(.269,.603,loc.y)*smoothstep(.095,.42,abs(loc.x));
    #endif
    #ifdef TOY_EAR
      // A fold is lit from behind on the outer lip only. The concha
      // faces the same light on the opposite wall, but is in its shadow.
      float outer=smoothstep(.303,.47,earCoords.y);
      float crest=smoothstep(-.072,.248,point.y/189.);
      float lateral=smoothstep(-.117,.113,earCoords.x);
      float top=smoothstep(.156,.499,point.y/189.);
      ambient*=outer*mix(.076+.914*top,.153+.819*crest,lateral);
    #endif
    ambient*=1.-.704*(1.-smoothstep(.638,1.142,stagePoint.y))*smoothstep(.46,.897,-stagePoint.x);
    float edging=pow(grazing,2.22)*smoothstep(-.985,-.36,N.y)*ambient;
    #ifdef TOY_EAR
      edging*=.589+.487*left;
      edging+=pow(grazing,1.89)*(.083+.125*left)*outer*crest*max(top,lateral);
    #endif
    #if !defined(TOY_FACE) && !defined(TOY_EAR)
      // Bounce light from the left for low curls where the tail meets the ground.
      float bounce=smoothstep(1.16,1.621,-stagePoint.x)*(1.-smoothstep(.63,.854,stagePoint.y));
      edging+=pow(grazing,2.082)*bounce*left*smoothstep(-.006,.449,stagePoint.y)*.53;
    #endif
    float soft=(.832+.156*key+.021*left)*shade+(.936+.075*key)*(1.-shade);
    vec3 result=paint*vec3(1.009,.987,.992)*soft;
    #if !defined(LAYER) && !defined(STRAND)
      vec2 down=filaments(point*.978,direction,hair);
      float footprint=min(length(dFdx(point)),length(dFdy(point)));
      float definition=1.-.846*smoothstep(3.55,8.8,footprint);
      down.x*=definition;
      nap*=definition;
      result+=vec3(.112,.109,.108)*down.x;
      // Fine white fibres break the dark coat into short, light-tipped tufts.
      vec3 wave=.0042*point+.00122*sin(point.zxy*.426)+.00132*sin(point.yzx*.267)+.0032*sin(point*.061);
      vec3 tangent=hair-direction*dot(hair,direction);
      vec3 weight=pow(abs(direction),vec3(5.));
      weight/=max(.0001,length(weight));
      float silkHair=velvet(wave.xy,tangent.xy)*weight.z+
        velvet(wave.xz,tangent.xz)*weight.y+velvet(wave.zy,tangent.zy)*weight.x;
      // Fade the fine layer as a pixel starts covering several fibres.
      // Using both texture levels at widget scale would exaggerate noise.
      float fibreDetail=1.-smoothstep(.76,2.68,footprint);
      result+=vec3(.901,.912,.931)*(.264+.849*shade)*silkHair*fibreDetail;
      result+=vec3(.052,.055,.06)*down.x*shade;
    #endif
    vec3 warm=vec3(1.113,.919,.798);
    vec3 cool=vec3(.595,.679,.969);
    vec3 silk=mix(cool,warm,smoothstep(-.507,.162,-N.x));
    result+=silk*(.05+.086*left)*grazing*shade*ambient;
    result+=silk*edging*(.549+.332*left+.336*up)*(.324+.676*shade);
    result+=warm*smoothstep(.37,.963,N.y)*(.013+.064*grazing)*shade*ambient;
    result+=vec3(.109,.111,.139)*margin*smoothstep(.318,1.24,stagePoint.x)*shade;
    result+=vec3(.069,.03,.004)*(1.-shade)*max(0.,-N.y);
    result+=(nap*(.05+.071*shade)+.014*strand.y+.008*clump)*(.471+.529*density);
    result+=vec3(.046,.04,.037)*t;
    #ifdef TOY_EAR
      float diffuser=smoothstep(.23,1.067,-stagePoint.x);
      float pinna=smoothstep(.089,.184,earCoords.x)*smoothstep(.196,.407,earCoords.y);
      result+=vec3(.268,.196,.137)*pinna*(diffuser-.272);
      result+=silk*outer*pow(grazing,1.25)*.197*left*crest*lateral;
      float diffuse=smoothstep(.51,1.,left)*lateral*(.328+.672*outer)*crest;
      result+=warm*diffuse*(.103+.061*grazing)*smoothstep(-.572,.075,N.y);
      result+=warm*outer*pow(grazing,1.093)*.123*top;
      result+=warm*diffuser*pinna*.032;
      result-=vec3(.065,.056,.039)*lateral*(1.-diffuser)*crest;
    #endif
    #if defined(STRAND) && defined(TOY_EAR)
      result+=silk*(.557+2.447*t)*outer*pow(grazing,1.25)*(.237+.763*max(lateral*crest,top));
    #endif
    #ifdef TOY_FACE
      // Wrap a little of the warm fill round the edge of each cheek.
      result+=warm*left*pow(grazing,1.194)*smoothstep(.636,.884,abs(loc.x))*(.039+.307*smoothstep(.141,.443,-loc.y));
      float temple=smoothstep(.329,.728,abs(loc.x))*smoothstep(.232,.439,loc.y);
      result+=silk*temple*(.074+.159*left)*pow(grazing,1.51);
      float bridge=smoothstep(.119,.394,abs(loc.x))*smoothstep(.36,.689,loc.y);
      result-=vec3(.048,.042,.039)*bridge*(1.-temple)*smoothstep(.065,.33,loc.z);
      result*=1.-lidShadow(loc);
    #endif
    #else
    vec3 result=paint*mix(vec3(.618,.565,.526),vec3(1.151,1.154,1.173),key);
    result+=paint*vec3(.156,.145,.111)*(1.-shade)*(1.-up);
    result+=vec3(.91,.961,1.035)*(.012+.062*shade)*pow(up,2.8);
    result+=vec3(.928,.959,1.)*rim*(.023+.173*up+.018*shade);
    result*=1.-.079*(1.-shade)*key;
    result+=vec3(.019,.018,.017)*t;
    result+=(nap*(.101+.214*shade)+.039*strand.y+clump*(.036+.104*shade))
      *(.394+.606*density)*(.61+.39*key);
    #endif
    #ifdef FACE
      float original=texture2D(exposure,photoCoords.xy).r;
      float close=texture2D(exposure,photoCoords.zw).g;
      float detail=mix(close,original,.512+.325*smoothstep(-.55,.33,point.x/189.))-.502;
      result+=vec3(.953,.993,1.02)*detail*(.243+.103*shade)*detailWeight;
    #endif
    float a=opacity;
    #if defined(STRAND) && defined(FIGURE)
      a*=.721+.084*shade;
    #endif
    #ifdef LAYER
      float coverage=smoothstep(-.33,.206,nap+.145*strand.y+.151-t*.645);
      a=density*coverage*(.348+.17*rim)*(1.-.30*t);
      #ifdef FIGURE
        a*=.657+.309*rim;
      #endif
    #endif
    gl_FragColor=vec4(result,a);
  }`;

function scatter(geo:BufferGeometry,blade:InstancedBufferGeometry,count:number,ear=false) {
  const index=geo.index!.array;
  const position=geo.getAttribute('position');
  const areas=new Float64Array(index.length/3);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  let area=0;
  for(let i=0;i<index.length;i+=3){
    a.fromBufferAttribute(position,index[i]);
    b.fromBufferAttribute(position,index[i+1]).sub(a);
    c.fromBufferAttribute(position,index[i+2]).sub(a);
    area+=b.cross(c).length();
    areas[i/3]=area;
  }
  let seed=2201,tri=0;
  const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const keys=['position','normal','color','tuft'];
  if(ear)keys.push('uv');
  const attrs=keys.map(key=>{
    const {array:src,itemSize:size}=geo.getAttribute(key);
    const out=new Float32Array(count*size);
    blade.setAttribute(key==='position'?'root':key,new InstancedBufferAttribute(out,size));
    return {src,out,size};
  });
  const seeds=new Float32Array(count);
  for(let i=0;i<count;i++) {
    const target=area*(i+random())/count;
    while(tri<areas.length-1 && areas[tri]<target)tri++;
    const u=Math.sqrt(random()),v=u*random();
    const j=index[3*tri],k=index[3*tri+1],l=index[3*tri+2];
    for(const {src,out,size} of attrs) for(let r=0;r<size;r++) {
      out[i*size+r]=src[j*size+r]*(1-u)+src[k*size+r]*(u-v)+src[l*size+r]*v;
    }
    seeds[i]=i*.1741;
  }
  blade.setAttribute('seed',new InstancedBufferAttribute(seeds,1));
  blade.instanceCount=count;
}

export function studioMaterials(study:RigStudy,small:boolean,cpu:boolean) {
  const flock=fibers();
  // Presets use only the directional fibre noise already generated for the coat.
  const grain=cpu||!('sample' in study)?null:measuredGrain(study,small?192:448);
  const toy=!('sample' in study)||study.fit.style==='figurine';
  const exposure=cpu||small||toy?null:facialGrain(study,832);
  const socket=new Vector4();
  const uniforms={socket:{value:socket},flock:{value:flock},grain:{value:grain??flock},exposure:{value:exposure}};
  function material(vertexShader:string,fragmentShader:string,defines:Record<string,number>={},transparent=false) {
    if(toy)defines.FIGURE=1;
    return new ShaderMaterial({vertexShader,fragmentShader,defines,uniforms,vertexColors:true,
      side:DoubleSide,transparent,depthWrite:!transparent,forceSinglePass:true});
  }
  const skin=material(base,fur);
  const face=exposure?material(base,fur,{FACE:1}):toy?material(base,fur,{TOY_FACE:1}):skin;
  const ear=toy?material(base,fur,{TOY_EAR:1}):skin;
  const finish={fur:skin,face,ear,glass:material(baseVertex,hardSurface,{LENS:1}),nose:material(baseVertex,hardSurface)};
  function trim(root:Group,low:boolean,dense=false) {
    const list:Mesh[]=[];
    root.traverse(obj=>{if(obj instanceof Mesh && (obj.material===skin||obj.material===face||obj.material===ear))list.push(obj);});
    const layers=dense?7:low?2:4;
    const layer=material(base,fur,{LAYER:1,LAYERS:layers},true);
    const faceLayer=exposure?material(base,fur,{LAYER:1,LAYERS:layers,FACE:1},true):
      toy?material(base,fur,{LAYER:1,LAYERS:layers,TOY_FACE:1},true):layer;
    const earLayer=toy?material(base,fur,{LAYER:1,LAYERS:layers,TOY_EAR:1},true):layer;
    const update:((count:number)=>void)[]=[];
    const blades=new Map<string,Material>();
    for(const mesh of list) {
      const g=mesh.geometry as BufferGeometry;
      const shell=new InstancedBufferGeometry();
      shell.setIndex(g.index);
      for(const key of ['position','normal','color','tuft'])shell.setAttribute(key,g.getAttribute(key));
      if(toy&&mesh.material===ear)shell.setAttribute('uv',g.getAttribute('uv'));
      shell.instanceCount=layers;
      shell.drawRange=g.drawRange;
      if(g.hasAttribute('photoUV')) {
        shell.setAttribute('photoUV',g.getAttribute('photoUV'));
        shell.setAttribute('coverage',g.getAttribute('coverage'));
      }
      const coat=new Mesh(shell,mesh.material===face?faceLayer:mesh.material===ear?earLayer:layer);
      coat.name='undercoat';
      coat.frustumCulled=false;
      coat.renderOrder=1;
      mesh.add(coat);
      if(low)continue;
      const hair=new InstancedBufferGeometry();
      hair.setAttribute('position',new Float32BufferAttribute([-1,0,0, 1,0,0, -.59,.57,0, .59,.57,0, 0,1,0],3));
      hair.setIndex([0,1,2,2,1,3,2,3,4]);
      let repeat=1;
      if (mesh.name==='cheeks' || mesh.name.startsWith('pinna-')) {
        scatter(g,hair,(mesh.name==='cheeks'?87000:10300)*(dense?(toy?3:2):1),toy&&mesh.material===ear);
      } else {
        repeat=mesh.name==='tail'?(dense?12:7):(dense?5:3);
        const attrs=['position','normal','color','tuft','cell'].map(key=>{
          const source=g.getAttribute(key);
          const instance=new InstancedBufferAttribute(source.array,source.itemSize,false,repeat);
          hair.setAttribute(key==='position'?'root':key==='cell'?'seed':key,instance);
          return instance;
        });
        hair.instanceCount=0;
        const source=g.getAttribute('position') as BufferAttribute;
        let version=-1;
        update.push(count=>{
          if(version===source.version)return;
          version=source.version;
          const n=mesh.name==='tail'?attrs[0].count:count;
          hair.instanceCount=n*repeat;
          for(const attr of attrs) {
            attr.clearUpdateRanges();
            attr.addUpdateRange(0,n*attr.itemSize);
            attr.needsUpdate=true;
          }
        });
      }
      const kind=toy&&mesh.material===face?'TOY_FACE':toy&&mesh.material===ear?'TOY_EAR':'';
      const key=kind+repeat;
      if(!blades.has(key)) {
        const flags:Record<string,number>={STRAND:1};
        if(kind)flags[kind]=1;
        if(repeat>1){flags.RANDOMIZE=1;flags.REPEAT=repeat;}
        blades.set(key,material(hairs,fur,flags,true));
      }
      const guards=new Mesh(hair,blades.get(key)!);
      guards.name='guard hairs';
      guards.frustumCulled=false;
      guards.renderOrder=2;
      mesh.add(guards);
    }
    return (n:number)=>{for(const updateGroup of update)updateGroup(n);};
  }
  return {finish,trim,socket,dispose:()=>{flock.dispose();grain?.dispose();exposure?.dispose();}};
}
