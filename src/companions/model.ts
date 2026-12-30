import { angles, MASK_SIZE, six, type Box, type Photo, type Six, type Slot } from './types';

// Dividing planes between four observed contacts, in normalized body space.
export interface Footing { x:number; z:number }

export interface Surface {
  positions: Float32Array;
  indices: Uint32Array;
  width: number;
  depth: number;
  boxes: Six<Box>;
  footing: Footing|null;
}

// Normalized world coordinates: +Z faces the front camera, +X is the animal's own
// left. For the overhead photo the nose is at the top and the tail at the bottom.
export function projection(slot: Slot, x: number, y: number, z: number, face?: Box): [number, number] {
  switch (slot) {
    case 0: return [x, 1-y];
    case 1: return [1-z, 1-y];
    case 2: return [z, 1-y];
    case 3: return [1-x, 1-y];
    case 4: return [1-x, 1-z];
    case 5: return [(x-face!.x)/face!.width, (1-y-face!.y)/face!.height];
  }
}

export function bounds(mask: Uint8Array): Box {
  const n = MASK_SIZE;
  let l = n, t = n, r = -1, b = -1;
  for (let i=0; i<mask.length; i++) {
    if (mask[i] < 128) continue;
    const x = i%n, y = Math.floor(i/n);
    l = Math.min(l, x); t = Math.min(t, y);
    r = Math.max(r, x); b = Math.max(b, y);
  }
  return {x:l/n, y:t/n, width:(r-l+1)/n, height:(b-t+1)/n};
}

// Chamfer distance to the nearest contour. The pass uses the same sampling grid
// as the volume. This avoids stepping and permits rounded joins of the five views.
function silhouette(photo: Photo, box: Box, n: number) {
  const f = new Float32Array(n*n);
  const sample = (a:number) => Math.min(MASK_SIZE-1, Math.max(0,Math.floor(a*MASK_SIZE)));
  for (let v=0; v<n; v++) for (let u=0; u<n; u++) {
    const x = sample(box.x + box.width*(u-1)/(n-3));
    const y = sample(box.y + box.height*(v-1)/(n-3));
    const border = !u || !v || u===n-1 || v===n-1;
    f[v*n+u] = !border && photo.mask[x+MASK_SIZE*y]>=128 ? n : -n;
  }
  for (const direction of [1,-1]) {
    const step = direction*n;
    for (let i=direction>0?0:f.length-1; i>=0 && i<f.length; i+=direction) {
      const sign = Math.sign(f[i]);
      let dist = Math.abs(f[i]);
      for (const offset of [direction,step,step-direction,step+direction]) {
        const j = i-offset;
        if (j<0 || j>=f.length || Math.abs((i%n)-(j%n))>1) continue;
        const cost = offset===step || offset===direction ? 1 : Math.SQRT2;
        dist = Math.min(dist, sign*f[j]<0 ? cost*.5 : Math.abs(f[j])+cost);
      }
      f[i] = dist*sign;
    }
  }
  return f;
}

const limit = (x:number, lo:number, hi:number) => Math.min(hi, Math.max(lo,x));
function roundedJoin(a:number, b:number, k:number) {
  const h = Math.max(0, k-Math.abs(a-b));
  return Math.min(a,b) - h*h/(4*k);
}

// Find detached foreground runs in a scan line. In particular a rounded trunk
// must not clip off the portions of a tail or an ear separated by background.
function lobes(size:number, sample:(i:number)=>number) {
  const runs:{start:number;end:number}[]=[];
  let start=-1, longest=0;
  for (let i=0;i<size;i++) {
    if (sample(i)>0) { if (start<0) start=i; continue; }
    if (start<0) continue;
    if (i-start>longest) {
      longest=i-start;
      runs.unshift({start, end:i-1});
    } else runs.push({start,end:i-1});
    start=-1;
  }
  const result = new Uint8Array(size);
  for (const run of runs.slice(1)) result.fill(1,run.start,run.end+1);
  return result;
}

function spans(n:number, inside:(i:number)=>boolean) {
  const line=new Float32Array(n).fill(-1);
  let count=0, start=-1;
  for(let j=0;j<n;j++) {
    if(inside(j)) { if(start<0) start=j; continue; }
    if(start<0) continue;
    const radius=(j-start)*.5;
    if(radius>=1) {
      for(let i=start;i<j;i++) line[i]=Math.abs(i-start+.5-radius)/radius;
      count++;
    }
    start=-1;
  }
  return {line,count};
}

// Average the main profile over adjacent elevations. A raised tail can be
// the furthest silhouette pixel, but it should not set the radius of a chest.
function trunkAt(profile:Float32Array,n:number,y:number) {
  const sigma=(n-3)/24;
  let middle=0,radius=0,total=0;
  for(let i=Math.max(1,y-Math.ceil(2*sigma));i<=Math.min(n-2,y+Math.ceil(2*sigma));i++){
    const a=profile[2*i],b=profile[2*i+1];
    if(b-a<.32*n)continue;
    const weight=Math.exp(-.5*((i-y)/sigma)**2);
    middle+=weight*(a+b)*.5;
    radius+=weight*(b-a)*.5;
    total+=weight;
  }
  return total ? {middle:middle/total,radius:radius/total+1.25} : null;
}

export function constructSurface(photos: Six<Photo>, resolution = 72): Surface {
  const boxes = six(i => {
    const mask = photos[i]?.mask;
    const b = mask && bounds(mask);
    if (!b || mask.length!==MASK_SIZE**2 || b.width<.05 || b.height<.05) {
      throw new Error(angles[i] + '轮廓不完整，请调整选区或补拍。');
    }
    return b;
  });
  const ratio = (i:number) => boxes[i].width*photos[i].width/(boxes[i].height*photos[i].height);
  const width = limit((ratio(0)+ratio(3))/2, .25, 2.4);
  const depth = limit((ratio(1)+ratio(2))/2, .25, 3);
  const n = resolution+3;
  const [front,left,right,rear,over] = [0,1,2,3,4].map(i => silhouette(photos[i],boxes[i],n));
  const density = new Float32Array(n**3);
  // Opposite cameras often see a raised tail at different heights. The overlap
  // band still needs support from either image, plus profile and overhead views.
  const pair = (a:number,b:number) => Math.min(Math.max(a,b), (a+b)*.5+resolution*.016, Math.min(a,b)+resolution*.082);
  const rows = new Float32Array(n*4);
  const branches:Uint8Array[]=[];
  const profile=new Float32Array(n*2);
  const sections = new Float32Array(n*4);
  let legGaps=0;
  for(let z=1;z<n-1;z++){
    let l=n,r=0,b=n,t=0;
    for(let j=1;j<n-1;j++) {
      if(over[(n-1-z)*n+n-1-j]>0) {l=Math.min(l,j);r=j;}
      const row=(n-1-j)*n;
      if(pair(left[row+n-1-z],right[row+z])>0) {b=Math.min(b,j);t=j;}
    }
    if (l<=r && b<=t) sections.set([(l+r)/2,(r-l+1)/2,(b+t)/2,(t-b+1)/2],4*z);
  }
  for (let y=1; y<n-1; y++) {
    const row = (n-1-y)*n;
    branches[y]=lobes(n,j=>pair(left[row+n-1-j],right[row+j]));
    if(y<n*.23 && branches[y].some(Boolean)) legGaps++;
    // Each horizontal slice has its own width and depth. A rounded support
    // inside these two spans avoids a box where the two silhouettes meet.
    let x0=n,x1=0,z0=n,z1=0,start=n,finish=0;
    for (let j=1;j<n-1;j++) {
      if (pair(front[row+j],rear[row+n-1-j])>0) {x0=Math.min(x0,j);x1=j;}
      if (pair(left[row+n-1-j],right[row+j])>0) {
        z0=Math.min(z0,j);z1=j;
        if(!branches[y][j]) {start=Math.min(start,j);finish=j;}
      }
    }
    if (x1<x0 || z1<z0) continue;
    rows.set([x0,x1,z0,z1],y*4);
    profile.set([start,finish],y*2);
  }
  let filled=0;
  const elongated = legGaps>n*.045 && depth>1.08;
  for (let y=1; y<n-1; y++) {
    if (!rows[y*4+1]) continue;
    const row = (n-1-y)*n;
    const average=[0,0,0,0];
    let sum=0;
    for (let j=1;j<n-1;j++) {
      if (!rows[j*4+1]) continue;
      const w=Math.exp(-.5*((j-y)/(.085*resolution))**2);
      sum+=w;
      for (let c=0;c<4;c++) average[c]+=rows[j*4+c]*w;
    }
    const [x0,x1,z0,z1]=average.map((s,c)=>s/sum*.925+.075*rows[y*4+c]);
    const cx=(x0+x1)/2, cz=(z0+z1)/2, broad=(x1-x0)>.44*n && (z1-z0)>.4*n;
    const tipsX=lobes(n, j=>pair(front[row+j],rear[row+n-1-j]));
    const tipsZ=new Uint8Array(n);
    const band=Math.max(1,Math.ceil(resolution*.073));
    for(let j=Math.max(1,y-band);j<=Math.min(n-2,y+band);j++) {
      for(let z=1;z<n-1;z++) tipsZ[z]+=branches[j][z];
    }
    const hasBranch=tipsZ.some(s=>s>band*.67);
    const paws=elongated && y<.29*n;
    const chest=elongated && y<n*.54 ? trunkAt(profile,n,y) : null;
    const chestBlend=.69*limit((y/n-.126)/.128,0,1)*limit((.54-y/n)/.166,0,1);
    const halfWidth=Math.max(1,(rows[y*4+1]-rows[y*4])*.5+.8);
    const across=paws && spans(n,j=>pair(front[row+j],rear[row+n-1-j])>0);
    const along=paws && spans(n,j=>pair(left[row+n-1-j],right[row+j])>0);
    const xSpread=new Float32Array(n);
    const profileBlend=new Float32Array(n);
    for(let x=1;x<n-1;x++) {
      const outside=rows[y*4+(x>cx?1:0)];
      const radius=.5+Math.abs((x>cx?x1:x0)-cx);
      const rx=Math.min(radius*1.04,Math.abs(outside-cx)+.5);
      xSpread[x]=Math.sqrt(Math.max(0,1-(Math.abs(x-cx)/rx)**1.76));
      profileBlend[x]=Math.exp(-(((x-cx)/(.088*resolution))**2));
    }
    for (let z=1; z<n-1; z++) {
      const bound=Math.abs(rows[y*4+(z>cz?3:2)]-cz)+.5;
      const target=Math.abs((z>cz?z1:z0)-cz)+.5;
      const shoulder=roundedJoin(bound, target*.958, resolution*.067);
      const side = pair(left[row+n-1-z],right[row+z]);
      const curved=chest && chestBlend>0 && !branches[y][z];
      const alongBody=curved ? Math.abs((z-chest.middle)/chest.radius)**2.55 : 0;
      for (let x=1; x<n-1; x++) {
        const end = pair(front[row+x],rear[row+n-1-x]);
        const roof = over[(n-1-z)*n+n-1-x];
        const rz=shoulder+(bound-shoulder)*profileBlend[x];
        const radial=xSpread[x]*rz-Math.abs(z-cz);
        const round = limit(Math.max(end,side)*.45, 1, resolution*.13);
        const body = roundedJoin(end,side,round);
        let support=radial;
        if (tipsZ[z]>band*.67) support=body;
        else if (tipsX[x] && !hasBranch && broad) {
          support=Math.max(support,1.7*end-Math.abs(cz-z));
        }
        if (elongated) {
          const dx=(x-sections[z*4])/Math.max(.5,sections[z*4+1]);
          const dy=(y-sections[z*4+2])/Math.max(.5,sections[z*4+3]);
          const radial=(1.035-Math.sqrt(dx*dx+dy*dy))*Math.min(sections[z*4+1],sections[z*4+3]);
          support=radial;
          if(across && along && across.count>=2 && along.count>=2) {
            const a=across.line[x], b=along.line[z];
            if(a<0 || b<0) support=-1;
            else support=(1.04-Math.sqrt(a*a+b*b))*n*.085;
          } else if(y<.26*n) {
            const f=limit((y/n-.12)/.16,0,1);
            support=body+(radial-body)*f;
          }
          // Round the shoulder between the measured horizontal and vertical
          // sections. A flat corner would print the same marking twice.
          if(curved) {
            const acrossBody=(x-cx)/halfWidth;
            const contour=(1.013-Math.sqrt(acrossBody*acrossBody+alongBody))*n*.21;
            support+=chestBlend*(roundedJoin(contour,support,n*.06)-support);
          }
        }
        const d = Math.min(support, roundedJoin(body,roof+resolution*.012,round*.42));
        density[x+n*(y+n*z)] = d;
        if (d>0) filled++;
      }
    }
  }
  if (filled<resolution**3*.048 || filled>resolution**3*.77) {
    throw new Error('五个角度的轮廓无法对齐。请检查选区，保持同一姿势补拍。');
  }
  retainSubject(density,n,filled);
  const footing=checkPawContacts(density,n);
  if(elongated && !footing) {
    throw new Error('侧面能看到前后腿，但四爪无法分别定位。请检查正面和背面脚爪的选区，必要时分开四爪补拍。');
  }
  return { ...surfaceNets(density,n,width,depth), width, depth, boxes, footing };
}

interface Contact { x0:number;x1:number;z0:number;z1:number }

function separate(patches:Contact[],n:number):Footing|null {
  if(patches.length!==4)return null;
  function split(start:'x0'|'z0',end:'x1'|'z1'){
    const [a,b,c,d]=patches.slice().sort((a,b)=>a[start]-b[start]);
    const lower=Math.max(a[end],b[end]), upper=Math.min(c[start],d[start]);
    return upper-lower>=2 ? (upper+lower)*.5 : NaN;
  }
  const x=split('x0','x1'),z=split('z0','z1');
  if(!Number.isFinite(x+z))return null;
  const quadrants=new Set(patches.map(p=>Number(p.x0>x)+2*Number(p.z0>z)));
  if(quadrants.size!==4)return null;
  return {x:(x-1)/(n-3)-.5,z:(z-1)/(n-3)-.5};
}

// Multiview silhouettes can intersect into phantom legs. Count substantial
// connected patches in successive low slices, without assuming that a sitting
// pet exposes four separate feet. Never silently remove a questionable limb.
function checkPawContacts(density:Float32Array,n:number) {
  const cells=new Uint8Array(n*n);
  const queue=new Int32Array(n*n);
  const steps=[1,-1,n,-n,n-1,n+1,-n-1,1-n];
  let suspect=0,streak=0;
  let feet:Footing|null=null,last:Footing|null=null;
  for(let y=1;y<=n*.23;y++) {
    for(let z=0;z<n;z++) for(let x=0;x<n;x++) {
      cells[z*n+x]=density[x+n*(y+n*z)]>0 ? 1 : 0;
    }
    const patches:Contact[]=[];
    for(let i=0;i<cells.length;i++) {
      if(!cells[i]) continue;
      cells[i]=0; queue[0]=i;
      let size=1;
      for(let j=0;j<size;j++) for(const step of steps) {
        const k=queue[j]+step;
        if(cells[k]) {cells[k]=0; queue[size++]=k;}
      }
      if(size<Math.max(3,n*n*.0012))continue;
      const p={x0:n,x1:0,z0:n,z1:0};
      for(let j=0;j<size;j++){
        const x=queue[j]%n,z=Math.floor(queue[j]/n);
        p.x0=Math.min(x,p.x0); p.x1=Math.max(x,p.x1);
        p.z0=Math.min(z,p.z0); p.z1=Math.max(z,p.z1);
      }
      patches.push(p);
    }
    suspect=patches.length>4 ? suspect+1 : 0;
    if(suspect>=Math.max(2,Math.floor(n*.04))) {
      throw new Error('脚边出现多余轮廓。请检查四爪、尾巴与地面是否分开，修正选区或补拍全身照。');
    }
    const split=separate(patches,n);
    streak=split && last && Math.abs(split.x-last.x)+Math.abs(split.z-last.z)<.06 ? streak+1 : 0;
    if(streak>=Math.max(2,Math.floor(n*.04)))feet=split;
    last=split;
  }
  return feet;
}

// Drop disconnected specks. A large split means that the views do not support
// one continuous subject and should be corrected rather than joined by a guess.
function retainSubject(density: Float32Array,n:number,filled:number) {
  const q=new Int32Array(filled), labels=new Int32Array(density.length);
  const delta=[-1,1,-n,n,-n*n,n*n];
  let largest=0,chosen=0;
  for (let i=0;i<density.length;i++) {
    if (density[i]===0) density[i]=-.5;
    if (density[i]<0 || labels[i]) continue;
    labels[i]=i;
    q[0]=i;
    let size=1;
    for (let j=0;j<size;j++) for (const d of delta) {
      const k=q[j]+d;
      if (density[k]>0 && !labels[k]) {labels[k]=i; q[size++]=k;}
    }
    if (size>largest) {largest=size; chosen=i;}
  }
  if (largest<filled*.88) throw new Error('轮廓断开了，请检查头部和身体是否完整，或补拍相同姿势。');
  for (let i=0;i<density.length;i++) if (labels[i] && labels[i]!==chosen) density[i]=-.5;
}

// One vertex per cell at the centroid of the contour crossings. A quad connects
// the four cells around each crossing. Reversing winding at entry keeps normals outward.
function surfaceNets(field: Float32Array, n:number, width:number, depth:number) {
  const ids = new Int32Array(field.length);
  const steps = [1,n,n*n];
  const corners = [0,1,n,n+1,n*n,n*n+1,n*n+n,n*n+n+1];
  const coords:number[] = [], triangles:number[] = [];
  const size = n-3;
  for (let z=0; z<n-1; z++) for (let y=0; y<n-1; y++) for (let x=0; x<n-1; x++) {
    const i = x+n*(y+n*z);
    let bits = 0;
    for (let c=0; c<8; c++) if (field[i+corners[c]]>0) bits |= 1<<c;
    if (bits===0 || bits===255) continue;
    let dx=0, dy=0, dz=0, hits=0;
    for (let c=0; c<7; c++) for (let axis=0; axis<3; axis++) {
      const bit = 1<<axis;
      if ((c&bit) || ((bits>>c)&1)===((bits>>(c+bit))&1)) continue;
      const a = field[i+corners[c]], b = field[i+corners[c+bit]];
      const t = a/(a-b);
      dx += (c&1) + (axis===0?t:0);
      dy += ((c>>1)&1) + (axis===1?t:0);
      dz += ((c>>2)&1) + (axis===2?t:0);
      hits++;
    }
    const v = ids[i] = coords.length/3;
    coords.push(((x-1+dx/hits)/size-.5)*width, (y-1+dy/hits)/size, ((z-1+dz/hits)/size-.5)*depth);
    for (let axis=0; axis<3; axis++) {
      if ((bits&1)===((bits>>(1<<axis))&1)) continue;
      const u = steps[(axis+1)%3], w = steps[(axis+2)%3];
      const a = ids[i-u], b = ids[i-u-w], c = ids[i-w];
      if (bits&1) triangles.push(v,a,b, v,b,c);
      else triangles.push(v,c,b, v,b,a);
    }
  }
  return {positions:new Float32Array(coords), indices:new Uint32Array(triangles)};
}
