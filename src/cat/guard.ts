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
  // Each blade is a tapered, camera-facing strip with a bent midpoint.
  hair.setAttribute('position',new Float32BufferAttribute([
    -1,0,0, 1,0,0, -.67,.53,0, .67,.53,0, 0,1,0,
  ],3));
  hair.setIndex([0,1,2,2,1,3,2,3,4]);
  const mesh = new Mesh(hair,material);
  mesh.name = 'guard-hairs';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  parent.add(mesh);
  const surface = parent.geometry;
  if (parent.name === 'cheeks' || parent.name === 'fold') {
    seedRoots(surface,parent.name === 'cheeks' ? 67400 : 5900,hair);
    return;
  }
  // Surface nets change topology as the paws move. Keep the actual position
  // and normal arrays and restrict uploads to the live vertices in the skin.
  const repeat = Number(material.defines.PER_ROOT);
  const attrs = ['position','normal','color',...(parent.name==='tail'?['comb']:['cell'])].map(key => {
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
    vec3 along = brush*(.58+.643*s.x) + (r-.5)*1.58*density;
    vec3 turn = cross(axis,brush);
    along += turn*(.45*s.y-.225);
    float bend = height*(1.-height);
    vec3 center = point + axis*(.12+1.63*bend) + along*height + turn*bend*(s.z-.5)*.538;
    vec4 screen = modelViewMatrix * vec4(center/170.,1.);
    vec3 tangent = mat3(modelViewMatrix)*along;
    vec2 across = vec2(tangent.y,-tangent.x)/max(.78,length(tangent.xy));
    screen.xy += across*position.x*(.354+.351*r.y)/170.;
    gl_Position = projectionMatrix*screen;
  }`;
