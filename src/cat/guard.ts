import {
  BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3,
} from 'three';
import { groomVertex } from './groom';

// Uniform area sampling avoids a bald cheek and a dense line at the welded
// poles of the scalp. Roots are generated once and move with the ear joints.
function seedRoots(surface: BufferGeometry, count: number, hair: InstancedBufferGeometry) {
  const index = surface.index!.array;
  const pos = surface.getAttribute('position');
  const areas = new Float32Array(index.length/3);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let total = 0;
  for (let i=0; i<index.length; i+=3) {
    a.fromBufferAttribute(pos,index[i]);
    b.fromBufferAttribute(pos,index[i+1]).sub(a);
    c.fromBufferAttribute(pos,index[i+2]).sub(a);
    total += b.cross(c).length();
    areas[i/3] = total;
  }
  let seed = 3109;
  const random = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed/4294967296;
  };
  const attrs = ['position','normal','color','uv'].map(key => {
    const {array, itemSize} = surface.getAttribute(key);
    const dst = new Float32Array(count*itemSize);
    hair.setAttribute(key === 'position' ? 'anchor' : key, new InstancedBufferAttribute(dst,itemSize));
    return {array, itemSize, dst};
  });
  let tri = 0;
  for (let i=0; i<count; i++) {
    const q = total*(i+random())/count;
    while (areas[tri]<q && tri<areas.length-1) tri++;
    const f = Math.sqrt(random()), g = random()*f;
    const first=index[3*tri], second=index[3*tri+1], third=index[3*tri+2];
    for(const {array,itemSize,dst} of attrs) {
      for(let k=0; k<itemSize; k++) {
        dst[i*itemSize+k]=array[first*itemSize+k]*(1-f) +
          array[second*itemSize+k]*(f-g) + array[third*itemSize+k]*g;
      }
    }
  }
  hair.instanceCount = count;
}

export function guardHairs(parent: Mesh, material: ShaderMaterial) {
  const hair = new InstancedBufferGeometry();
  // More points along long fibres keep the arc continuous as the ear
  // turns. Short pile on the original companions keeps its small mesh.
  const silk=!!material.defines.BREED;
  const sections=silk?[0,.245,.488,.73,.884]:[0,.53];
  const v:number[]=[],idx:number[]=[];
  for(const [i,t] of sections.entries()){
    const radius=silk?(1-t)**.61:1-t*.623;
    v.push(-radius,t,0,radius,t,0);
    const k=2*i;
    idx.push(k,k+1,k+2);
    if(i+1<sections.length)idx.push(k+2,k+1,k+3);
  }
  v.push(0,1,0);
  hair.setAttribute('position',new Float32BufferAttribute(v,3));
  hair.setIndex(idx);
  const mesh = new Mesh(hair,material);
  mesh.name = 'guard-hairs';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  parent.add(mesh);
  const surface = parent.geometry;
  if (parent.name === 'cheeks' || parent.name === 'fold' || parent.name.startsWith('pinna-') || parent.name.startsWith('drop-')) {
    const count=parent.name==='cheeks'?(silk?116400:67400):parent.name==='fold'?5900:silk?19700:14300;
    seedRoots(surface,count,hair);
    return;
  }
  // Surface nets change topology as the paws move. Keep the actual position
  // and normal arrays and restrict uploads to the live vertices in the skin.
  const repeat = Number(material.defines.PER_ROOT);
  const attrs = ['position','normal','color',...(parent.name==='tail'?silk?['comb','uv']:['comb']:['cell'])].map(key => {
    const input = surface.getAttribute(key);
    const attr = new InstancedBufferAttribute(input.array,input.itemSize,false,repeat)
      .setUsage(DynamicDrawUsage);
    hair.setAttribute(key==='position'?'anchor':key,attr);
    return attr;
  });
  hair.instanceCount = 0;
  return (bodyCount: number) => {
    const count = parent.name==='tail' ? attrs[0].count : bodyCount;
    hair.instanceCount = count*repeat;
    for (const attr of attrs) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate = true;
    }
  };
}

export const guardVertex = `
  attribute vec3 anchor;
  #ifdef TORSO
    attribute float cell;
  #endif
  varying vec3 coat, point, facing, axis, brush;
  varying float density, height;
  varying vec3 variation;
  ${groomVertex}
  vec3 random3(float id) {
    vec3 q = fract(id*vec3(.1031,.11369,.13787));
    q += dot(q,q.yzx+19.19);
    return fract((q.xxy+q.yxx)*q.zyx);
  }
  void main() {
    coat = color;
    axis = normalize(normal);
    facing = normalize(normalMatrix*axis);
    point = anchor*170.;
    float k = float(gl_InstanceID);
    #if defined(TORSO)
      k = mod(cell,7543.) + 293.17*mod(k,float(PER_ROOT));
    #endif
    vec3 r = random3(k+43.91);
    vec3 s = random3(k*.821+6.73);
    #if defined(TORSO) || defined(TAIL)
      vec3 spread = r-.5;
      point += (spread-dot(spread,axis)*axis)*9.1;
    #endif
    brush = lay(point,axis,density);
    height = position.y;
    variation = s;
    if (facing.z<-.19 || density<.036) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float bend = height*(1.-height);
    vec3 turn = cross(axis,brush);
    #ifdef BREED
      // Lift off the pelt before tapering back into the next lock. Widths
      // vary between near-invisible down and the occasional bright guard.
      float strandLength=.65+.519*s.x+.391*s.x*s.x*s.x*s.x;
      vec3 along=brush*strandLength+(r-.5)*2.06*density;
      along+=turn*(.138*s.y-.069);
      #if defined(RAGDOLL) && defined(EAR)
        // Fine, backlit tufts trace the lip up and out of each pinna.
        float tuft=(1.-smoothstep(.15,.417,uv.y));
        along.x+=clamp(point.x/38.,-1.,1.)*tuft*(3.3+3.7*s.z);
        along.y*=1.-.15*tuft;
        coat+=vec3(.321,.275,.236)*(.206+.753*s.y+.544*smoothstep(.802,.987,s.z))*tuft;
      #endif
      #if defined(RAGDOLL) && defined(TORSO)
        float mantle=ruff(point/170.);
        float curl=point.x*.244+.845*sin(point.y*.049+point.z*.052)+.037*point.z;
        float clump=cos(curl);
        along*=1.+mantle*(.135*clump+.213*sin(.109*point.x-.036*point.y+.707*sin(.117*point.x)));
        along.x-=3.85*sin(curl)*mantle;
        along.z+=6.67*clump*mantle;
        coat*=1.+mantle*(.033*clump-.016);
        // The long hair over the flanks breaks into locks as it settles.
        // Leave paws, the planted ankle and the upper chest alone.
        float flank=seated*smoothstep(69.,107.,abs(point.x))*smoothstep(43.,91.,point.y)*(1.-mantle);
        float ripple=point.x*.133+.119*point.y+.145*point.z+1.86*sin(.043*point.z-.036*point.y);
        float wisp=sin(ripple)+.61*sin(1.937*ripple);
        along*=1.+flank*(.223*wisp+.341*smoothstep(.85,1.,s.x));
        along.y-=6.2*flank;
        coat*=1.+flank*(.063*wisp-.016);
      #endif
      float arch=.149*length(brush)+.47;
      vec3 center=point+axis*(.16+arch*bend)+along*height+turn*bend*(s.z-.46)*.521;
      center.y-=height*height*length(brush)*.098;
      #if defined(RAGDOLL) && defined(TORSO)
        center.x+=mantle*(9.1*sin(curl*.43+1.22)*sin(4.81*height)+3.37*sin(curl)*height*height);
        center.z+=mantle*10.4*sin(3.755*height);
        center.xz+=flank*bend*vec2(14.*sin(ripple),15.3*cos(.511*ripple));
        float shortPile=1.-smoothstep(42.,88.,point.y);
        vec3 velvet=axis*(1.26+1.25*r.z)+vec3(2.96*(s.x-.5),-3.12-1.55*r.x,1.04+r.y);
        center=mix(center,point+velvet*height,.874*shortPile);
      #elif defined(RAGDOLL) && defined(TAIL)
        float phi=atan(uv.x-.154,uv.y-.498);
        float flow=sin(phi*17.+1.211*sin(phi*6.)+.124*point.y);
        center+=turn*bend*(.25*flow-.367);
        center.y+=bend*(16.+8.*s.z)-.236*height*height*length(brush);
        center.z+=bend*11.;
        coat*=.99+.088*cos(phi*42.+.842*sin(33.*phi))+.055*flow;
      #endif
      #if defined(RAGDOLL) && defined(PORTRAIT)
        center=170.*brushFloor(center/170.);
      #endif
      #if defined(TAIL) || defined(TORSO)
        center.y=max(center.y,min(point.y,.43+2.63*r.z));
      #endif
    #else
      vec3 along = brush*(.58+.643*s.x) + (r-.5)*1.58*density;
      along += turn*(.45*s.y-.225);
      vec3 center = point + axis*(.12+1.63*bend) + along*height + turn*bend*(s.z-.5)*.538;
    #endif
    vec4 screen = modelViewMatrix * vec4(center/170.,1.);
    vec3 tangent = mat3(modelViewMatrix)*along;
    vec2 across = vec2(tangent.y,-tangent.x)/max(.78,length(tangent.xy));
    #ifdef BREED
      #if defined(TAIL) && defined(RAGDOLL)
        screen.xy+=across*position.x*(.366+.427*r.y)/170.;
      #else
        screen.xy+=across*position.x*(.312+.328*r.y)/170.;
      #endif
    #else
      screen.xy+=across*position.x*(.354+.351*r.y)/170.;
    #endif
    gl_Position = projectionMatrix*screen;
  }`;
