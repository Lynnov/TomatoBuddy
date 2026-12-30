// Every vertex needs an unobstructed ray to its source photograph. Bin the
// *queries*, not the depth. This keeps thin ears, tails and toes distinct even
// when their image positions differ by less than one texel. A single triangle
// pass tests the two opposed cameras together. There is no underside photo.
export function visibility(body:Float32Array,width:number,depth:number,indices?:Uint32Array) {
  const n=64, count=body.length/3;
  const scale=[width,1,depth];
  const bins=new Int32Array(n*n), next=new Int32Array(count);
  function project(u:number,v:number,w:number) {
    const near=new Float32Array(count);
    const far=new Float32Array(count);
    const x=(i:number)=>body[3*i+u];
    const y=(i:number)=>body[3*i+v];
    const z=(i:number)=>body[3*i+w];
    const cell=(value:number,axis:number)=>Math.max(0,Math.min(n-1,
      Math.floor((value/scale[axis]+(axis===1?0:.5))*n)));
    bins.fill(-1);
    for(let i=0;i<count;i++){
      const bin=cell(x(i),u)+n*cell(y(i),v);
      next[i]=bins[bin];
      bins[bin]=i;
      near[i]=far[i]=z(i);
    }
    for (let j=0;j<count;j++) {
      for(let i=next[j];i>=0;i=next[i]) {
        if (x(i)!==x(j) || y(i)!==y(j)) continue;
        near[i]=near[j]=Math.max(near[i],near[j]);
        far[i]=far[j]=Math.min(far[i],far[j]);
      }
    }
    if(indices) for(let f=0;f<indices.length;f+=3) {
      const a=indices[f], b=indices[f+1], c=indices[f+2];
      const ax=x(a),ay=y(a),az=z(a);
      const bx=x(b),by=y(b),cx=x(c),cy=y(c);
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(Math.abs(area)<1e-11) continue;
      const x0=cell(Math.min(ax,bx,cx),u), x1=cell(Math.max(ax,bx,cx),u);
      const y0=cell(Math.min(ay,by,cy),v), y1=cell(Math.max(ay,by,cy),v);
      const ux=(cy-ay)/area,uy=(ax-cx)/area,vx=(ay-by)/area,vy=(bx-ax)/area;
      for(let t=y0;t<=y1;t++) for(let s=x0;s<=x1;s++) {
        for(let i=bins[t*n+s];i>=0;i=next[i]) {
          if (i===a || i===b || i===c) continue;
          const dx=x(i)-ax,dy=y(i)-ay;
          const l=dx*ux+dy*uy, m=dx*vx+dy*vy;
          if(l<-.00001 || m<-.00001 || l+m>1.00001) continue;
          const hit=az+l*(z(b)-az)+m*(z(c)-az);
          near[i]=Math.max(near[i],hit);
          far[i]=Math.min(far[i],hit);
        }
      }
    }
    // Fade across one surface cell at grazing angles to avoid a jagged seam.
    const coverage=(d:number)=>Math.max(0,Math.min(1,(.019-d/scale[w])/.015));
    for(let i=0;i<count;i++) {
      near[i]=coverage(near[i]-z(i));
      far[i]=coverage(z(i)-far[i]);
    }
    return [near,far];
  }
  const [front,back]=project(0,1,2);
  const [left,right]=project(2,1,0);
  const [top]=project(0,2,1);
  return [front,left,right,back,top];
}

// Narrow the hand-off band over connected triangles so the far paw does not
// pick up a jagged outline from the near paw. Never widen a visibility mask.
export function softenTransitions(seen:Float32Array[],indices:Uint32Array) {
  const counts=new Uint16Array(seen[0].length);
  for(const i of indices)counts[i]++;
  const sum=new Float32Array(counts.length);
  return seen.map(mask=>{
    const result=mask.slice();
    for(let pass=0;pass<5;pass++) {
      sum.fill(0);
      for(let i=0;i<indices.length;i++)sum[indices[i]]+=result[indices[i%3===2?i-2:i+1]];
      for(let i=0;i<result.length;i++) {
        if(counts[i])result[i]=Math.min(mask[i],sum[i]/counts[i]);
      }
    }
    for(let i=0;i<result.length;i++)result[i]=mask[i]*result[i]*result[i];
    return result;
  });
}
