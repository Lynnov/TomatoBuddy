import { describe, expect, it } from 'vitest';
import { angles, MASK_SIZE as N, six, type Photo, type Six } from './types';
import { bounds, constructSurface, projection, type Surface } from './model';

function photo(inside: (u: number, v: number) => boolean): Photo {
  const mask = Uint8Array.from({length: N * N}, (_, i) => inside((i % N) / N, Math.floor(i / N) / N) ? 255 : 0);
  return { src: '', width: 500, height: 500, fingerprint: new Uint8Array(0), mask };
}

const ellipse = (w: number, h: number) => photo((u,v) => ((u-.5)/w)**2 + ((v-.5)/h)**2 < 1);
const sample = (): Six<Photo> => [ellipse(.26,.44),ellipse(.39,.44),ellipse(.39,.44),ellipse(.26,.44),ellipse(.26,.39),ellipse(.38,.38)];

describe('measured photo geometry', () => {
  it('keeps left and right cameras independent and the top view facing the head', () => {
    // 3D coordinates are normalized. The pet looks toward +Z, +Y is up.
    expect(projection(0, .25, .75, .625)).toEqual([.25, .25]);
    expect(projection(1, .25, .75, .625)).toEqual([.375, .25]);
    expect(projection(2, .25, .75, .625)).toEqual([.625, .25]);
    expect(projection(3, .25, .75, .625)).toEqual([.75, .25]);
    expect(projection(4, .25, .75, .625)).toEqual([.75, .375]);
    expect(projection(5, .25, .75, .625, { x: .125, y: 0, width: .5, height: .5 })).toEqual([.25, .5]);
  });

  it('uses a tightly bounded silhouette instead of the source image frame', () => {
    const box = bounds(ellipse(.28,.42).mask);
    expect(box.x).toBeCloseTo(.22,2);
    expect(box.y).toBeCloseTo(.08,2);
    expect(box.width).toBeCloseTo(.56,2);
    expect(box.height).toBeCloseTo(.84,2);
  });

  it('requires all evidence and reports the exact view with unusable foreground', () => {
    for (const i of [0,1,2,3,4,5]) {
      const photos = sample();
      photos[i] = photo(() => false);
      expect(() => constructSurface(photos)).toThrow(angles[i]);
    }
  });

  it('builds a rounded, closed, outward-wound indexed surface with real depth', () => {
    const {positions, indices, width, depth,footing} = constructSurface(sample(), 36);
    expect(footing).toBeNull();
    expect(width).toBeCloseTo(.59,1);
    expect(depth).toBeCloseTo(.89,1);
    expect(indices.length).toBeGreaterThan(4000);
    expect(positions.every(Number.isFinite)).toBe(true);
    const edges = new Map<string,number>();
    let volume = 0;
    for (let i=0; i<indices.length; i+=3) {
      const [a,b,c] = indices.slice(i,i+3);
      for (const [u,v] of [[a,b],[b,c],[c,a]]) {
        const key = [Math.min(u,v), Math.max(u,v)].join('-');
        edges.set(key, (edges.get(key) ?? 0) + (u<v?1:-1));
      }
      const [x,y,z] = positions.slice(a*3,a*3+3);
      const [X,Y,Z] = positions.slice(b*3,b*3+3);
      const [r,s,t] = positions.slice(c*3,c*3+3);
      volume += (x*(Y*t-Z*s) + y*(Z*r-X*t) + z*(X*s-Y*r))/6;
    }
    expect([...edges.values()].every(count => count === 0)).toBe(true);
    expect(volume).toBeGreaterThan(.18);
    expect(volume).toBeLessThan(width*depth*.76);
  });

  it('lets each silhouette carve a different part of the surface', () => {
    const surfaceSize = (mesh: Surface) => mesh.positions.length;
    const reference = surfaceSize(constructSurface(sample(),36));
    for (const i of [0,1,2,3,4]) {
      const photos = sample();
      photos[i] = photo((u,v) => ((u-.5)/.4)**2 + ((v-.5)/.4)**2<1 && (u < .48 || v<.4 || v>.7));
      expect(surfaceSize(constructSurface(photos,36))).not.toEqual(reference);
    }
  });

  it('asks for a retake if views cannot describe a common silhouette', () => {
    const inputs = six(i => photo((x,y) => x>.04 && x<.96 && y>.04 && y<.96 &&
      Math.abs((i===1 || i===2 ? y : x)-.5)<.06 || (x>.49 && x<.51) || (y>.49&&y<.51)));
    expect(() => constructSurface(inputs,32)).toThrow(/补拍|轮廓/);
  });

  it('blocks a three by two intersection before extra legs can reach the preview',()=>{
    const base=(u:number,v:number)=>u>.15 && u<.85 && v>.06 && v<.76;
    const front=photo((u,v)=>base(u,v) || (v>.65 && v<.95 && [.24,.50,.76].some(x=>Math.abs(x-u)<.065)));
    const profile=photo((u,v)=>base(u,v) || (v>.65 && v<.95 && [.3,.70].some(x=>Math.abs(x-u)<.085)));
    const photos=sample();
    photos[0]=photos[3]=front;
    photos[1]=photos[2]=profile;
    expect(()=>constructSurface(photos,48)).toThrow(/爪|腿/);
  });

  it('keeps four separate support patches and rejects six on the same torso at preview resolution',()=>{
    function stance(xs:number[],zs=[.27,.73]) {
      const profile=(centres:number[])=>photo((u,v)=>((u-.5)/.445)**2+((v-.412)/.36)**2<1 ||
        (v>.5 && v<.94 && centres.some(x=>Math.abs(u-x)<.069)));
      const front=profile(xs), side=profile(zs);
      side.width=750;
      const top=photo((u,v)=>u>.06 && v>.06 && u<.94 && v<.94);
      return constructSurface([front,side,side,front,top,ellipse(.37,.37)]);
    }
    const {positions,indices,footing}=stance([.31,.69]);
    expect(footing).toMatchObject({x:expect.any(Number),z:expect.any(Number)});
    expect(footing!.x).toBeCloseTo(0,1);
    expect(footing!.z).toBeCloseTo(0,1);
    // Count connected pieces of the finished indexed mesh below each height.
    for(const height of [.08,.11,.14,.17]) {
      const parents=Int32Array.from({length:positions.length/3},(_,i)=>i);
      const low=(i:number)=>positions[3*i+1]<height;
      const root=(i:number):number=>parents[i]===i ? i : (parents[i]=root(parents[i]));
      for(let j=0;j<indices.length;j++) {
        const a=indices[j], b=indices[j%3===2?j-2:j+1];
        if(low(a)&&low(b)) parents[root(a)]=root(b);
      }
      expect(parents.filter((p,i)=>p===i && low(i))).toHaveLength(4);
    }
    expect(()=>stance([.28,.50,.72])).toThrow(/四爪/);
    expect(()=>stance([.5])).toThrow(/四爪/);
    expect(()=>stance([.5],[.27,.50,.73])).toThrow(/四爪/);
  });
});
