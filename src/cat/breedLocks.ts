import {
  DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Vector2, type Vector3,
} from 'three';

// Sparse rigs keep the same guides, but each visible shaft carries a
// little of its missing neighbours' colour. Cap both before they turn opaque.
export function strandCoverage(stride:number) {
  const n=Math.max(1,stride);
  return {width:Math.min(3.6,n**.401),opacity:Math.min(1.45,n**.118)};
}

// The GPU evaluates the curve continuously and the fallback caches a
// handful of its knots. Keep their shape and wrist response together.
export const ruffProfile={
  rootSpread:1.059,tipTaper:.857,
  spinRate:7.64,spinLayer:1.861,twistRate:13.24,twistLayer:1.745,
  rootX:.246,rootSpan:.621,rootY:.931,rootDrop:.075,rootZ:.497,rootDepth:.331,
  crestX:.352,crestSpan:.424,crestY:.57,crestDrop:.141,crestZ:.759,crestDepth:.537,
  crestTwist:.164,crestLayer:.018,
  fallX:.233,fallSpan:1.177,fallY:-.041,fallRise:.352,fallZ:.951,fallDepth:.569,
  fallSpin:.137,fallCurl:1.336,fallTwist:.134,
  tipX:.169,tipSpan:1.246,tipY:-.853,tipRise:.864,tipPower:.974,tipZ:.692,tipDepth:.492,
  tipCurl:-.819,tipSpin:.077,
  waveWidth:.048,waveRate:6.73,waveTwist:.268,flare:.038,
  rippleWidth:.027,rippleSpeed:12.38,ripplePhase:38.2,
  layerDepth:.026,loft:.371,twistDepth:.042,tipLayer:.023,
  liftStart:.33,liftEnd:1.14,wristBlend:.13,wristPull:.34,wristDepth:.13,foldedSize:.19,
} as const;

// Expand to the same floating point literals as the original shader.
const profileGLSL=Object.entries(ruffProfile)
  .map(([name,value])=>`#define ${name} ${Number.isInteger(value)?value+'.0':value}`).join('\n');

// The last few centimetres of a long ruff hang clear of the chest and pass
// in front of the upper arms. A tangent field on the body alone would make
// them stick to each foreleg and would split the central lock in two.
export function chestLocks(chest:Vector3,seated:{value:number},left:Vector3,right:Vector3,stride=1) {
  const geometry=new InstancedBufferGeometry();
  const strands=[],colours=[],verts=[],indices=[];
  const steps=stride>=12?6:14;
  const {width,opacity}=strandCoverage(stride);
  for(let i=0;i<=steps;i++) {
    const t=i/steps;
    verts.push(-1,t,0,1,t,0);
    if(i<steps) {
      const k=2*i;
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  // Use the same guides at every frame. The soft undercoat fills the gaps
  // between locks. On the upper layers only the finer, longer hairs escape.
  let seed=7239;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let layer=0;layer<4;layer++) {
    const count=13+layer*2;
    for(let i=0;i<count;i++) {
      const u=(2*i/(count-1)-1)*(.986-.025*layer)+.027*(random()-.5);
      const shoulder=Math.max(0,Math.min(1,u*2.58));
      const height=.077*layer+.145*(random()-.493)-.136*Math.abs(u)
        +.086+.128*shoulder;
      const curl=.196*(random()-.5);
      const tone=.156*(random()-.444);
      for(let j=0;j<235;j++) {
        const delta=(random()+random()-1)*.193;
        const y=height+.188*(random()-.451)+.869*Math.abs(delta),bend=curl+.053*(random()-.5);
        const rise=.071*random(),tint=tone+.254*(random()-.5),shine=random();
        if(j%stride)continue;
        strands.push(u,delta,y,bend);
        colours.push(layer,rise,tint,shine);
      }
    }
  }
  // Below the jaw the long outer coat breaks into locks. Each entry gives
  // the root on the arc, the hanging tip height, the turn and the local
  // shadow. The two sides part at different heights as the head tilts.
  const parting=[
    [-.991,.133,-.052,.054],[-.891,-.039,-.014,-.03],[-.787,-.072,-.147,.059],
    [-.725,-.236,-.019,-.03],[-.669,-.224,.109,.056],[-.586,-.314,-.086,.021],
    [-.488,-.402,-.108,.072],[-.365,-.373,.051,-.016],[-.296,-.483,-.093,.072],
    [-.206,-.546,-.052,.041],[-.159,-.463,.018,-.036],[-.085,-.713,-.104,.038],
    [.043,-.839,.042,-.014],[.142,-.621,.071,.027],[.263,-.464,.111,.034],
    [.354,-.352,.058,-.045],[.461,-.313,.065,.057],[.527,-.341,-.101,.043],
    [.584,-.141,.047,-.018],[.663,-.155,-.06,.052],[.762,-.079,-.018,-.046],
    [.814,.071,.138,.076],[.927,.158,.092,.031],[.98,.17,.057,.024],
  ];
  const r=ruffProfile;
  for(const [u,drop,turn,tone] of parting) {
    const s=Math.abs(u), layer=4+random();
    const spin=Math.sin(r.spinRate*u+layer*r.spinLayer);
    const height=drop-r.tipY-r.tipRise*s**r.tipPower-r.tipSpin*spin*s;
    for(let j=0;j<152;j++) {
      // The centre line stays coherent, with a few longer fibres breaking free.
      const loose=random()<.186;
      const delta=(random()+random()-1)*(loose?.219:.157);
      const y=height+.146*(random()-.474)+Math.abs(delta)*1.151-(loose?.099:0);
      const curl=turn+(random()+random()-1)*(loose?.191:.049);
      const rise=.028+.148*random(), shine=random();
      const tint=.83*tone+.337*(random()-.532);
      if(j%stride)continue;
      strands.push(u,delta,y,curl);
      colours.push(layer,rise,tint,shine);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(verts,3));
  geometry.setAttribute('guide',new InstancedBufferAttribute(new Float32Array(strands),4));
  geometry.setAttribute('light',new InstancedBufferAttribute(new Float32Array(colours),4));
  geometry.instanceCount=strands.length/4;
  const material=new ShaderMaterial({
    depthWrite:false,transparent:true,side:DoubleSide,forceSinglePass:true,
    uniforms:{seated,left:{value:left},right:{value:right},coverage:{value:new Vector2(width,opacity)}},
    vertexShader:`
      ${profileGLSL}
      uniform float seated;
      uniform vec2 coverage;
      uniform vec3 left,right;
      attribute vec4 guide, light;
      varying vec4 strand;
      vec3 curve(float h) {
        float u=guide.x, s=abs(u), layer=light.x;
        float width=rootSpread-tipTaper*h*h*h;
        float x=u+guide.y*width;
        float crown=sin(h*3.14159);
        float spin=sin(spinRate*u+layer*spinLayer);
        float twist=sin(twistRate*u-twistLayer*layer);
        // The long underlayer curves outwards, while the shorter
        // outer locks lift in an arc and fall back over its tips.
        vec3 root=vec3(rootX+rootSpan*x,rootY-rootDrop*x*x,rootZ-rootDepth*x*x);
        vec3 crest=vec3(crestX+crestSpan*x+crestTwist*twist,crestY-crestDrop*s,crestZ-crestDepth*s*s);
        vec3 fall=vec3(fallX+fallSpan*x+fallSpin*spin,fallY+fallRise*s,fallZ-fallDepth*s*s);
        vec3 tip=vec3(tipX+tipSpan*x+tipCurl*guide.w,tipY+tipRise*pow(s,tipPower)+guide.z,tipZ-tipDepth*s*s);
        crest.x+=guide.w+crestLayer*layer*x;
        fall.x-=fallCurl*guide.w;
        fall.y+=fallTwist*twist;
        tip.y+=tipSpin*spin*s;
        float k=1.-h;
        vec3 p=root*k*k*k+3.*h*k*(crest*k+fall*h)+tip*h*h*h;
        p.x+=crown*(waveWidth*sin(waveRate*h+spin)+waveTwist*guide.y*twist+flare*x);
        // Neighbouring locks bend in different directions under the jaw.
        // Zero at both ends so neither the roots nor the hem slide.
        float ripple=sin(rippleSpeed*h+ripplePhase*(u+.319*guide.y)+5.11*layer);
        p.x+=crown*rippleWidth*(ripple+.406*sin(9.81*h+17.*light.w));
        p.z+=crown*(layerDepth*layer+loft*light.y+twistDepth*twist);
        p.z+=tipLayer*layer*h;
        // A raised wrist brushes the curtain of hair back towards the chest.
        float lift=smoothstep(liftStart,liftEnd,mix(left.y,right.y,smoothstep(-wristBlend,wristBlend,u)));
        p.x*=1.-wristPull*lift*h;
        p.z-=wristDepth*h*lift;
        return p*mix(foldedSize,1.,seated);
      }
      void main() {
        float h=position.y;
        vec3 center=curve(h);
        vec4 view=modelViewMatrix*vec4(center,1.);
        vec3 dir=mat3(modelViewMatrix)*(curve(h+.017)-center);
        vec2 across=vec2(dir.y,-dir.x)/max(.0001,length(dir.xy));
        float loose=step(4.,light.x);
        float width=(.00151+.00233*light.w)*coverage.x*(1.+.449*loose);
        view.xy+=across*position.x*width*pow(1.-h,.459);
        gl_Position=projectionMatrix*view;
        vec3 n=normalMatrix*vec3(guide.x*.84,.313-h*.561,1.-.327*abs(guide.x));
        float nx=normalize(n).x;
        float diffuse=-.009-.041*nx-.038*nx*nx;
        float high=.701+.148*sin(guide.x*28.37+light.x*2.407);
        float gleam=exp(-46.*(h-high)*(h-high));
        float shadow=.039*(1.-smoothstep(.262,.566,h));
        float valley=(.086+.023*loose)*abs(guide.y)/.18;
        float lightness=diffuse+.93*light.z+.056*gleam-shadow-.006*light.x-valley;
        lightness+=.027*sin(16.5*h+guide.x*31.03+6.47*light.x);
        lightness+=loose*(.014-.019*(1.-smoothstep(.524,.88,h)));
        vec3 color=vec3(.959,.887,.867)+vec3(.946,.963,.974)*lightness;
        float fade=smoothstep(.219,.512,h)*(1.-smoothstep(.862+.103*loose,1.,h));
        strand=vec4(color,(.142+.118*light.w+.079*loose)*coverage.y*fade*smoothstep(.49,.946,seated));
      }`,
    fragmentShader:`
      varying vec4 strand;
      void main(){gl_FragColor=strand;}`,
  });
  const ruff=new Mesh(geometry,material);
  ruff.name='ruff';
  ruff.renderOrder=2.44;
  ruff.frustumCulled=false;
  return {ruff,update(){
    ruff.position.copy(chest);
    ruff.visible=seated.value>.49;
  }};
}
