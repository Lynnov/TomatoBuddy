// Project the actual moving silhouette into the orthographic camera. Keep
// its resting scale whenever possible. Only reframe the overflowing edge,
// so a nod or normal breathing does not make the entire animal pulse.
export function fitBody(base:Float32Array,posed:Float32Array,
                        sy:number,cy:number,sp:number,cp:number,ratio:number,small:boolean) {
  let extentX=0,extentY=0,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0;i<base.length;i+=3) {
    extentX=Math.max(extentX,Math.abs(cy*base[i]+sy*base[i+2]));
    extentY=Math.max(extentY,Math.abs(cp*(base[i+1]-.5)-sp*(cy*base[i+2]-sy*base[i])));
    const u=cy*posed[i]+sy*posed[i+2];
    const v=cp*(posed[i+1]-.5)-sp*(cy*posed[i+2]-sy*posed[i]);
    x0=Math.min(x0,u);x1=Math.max(x1,u);
    y0=Math.min(y0,v);y1=Math.max(y1,v);
  }
  const still=Math.max(extentY,extentX/ratio)*(small?1.065:1.145);
  const overhead=cp<.4;
  const margin=1.031;
  const vertical=overhead?Math.max(y1,-y0):(y1-y0)*.5;
  const half=Math.max(still,vertical*margin,(x1-x0)*margin/(2*ratio));
  const within=(lo:number,hi:number,r:number)=>Math.max(hi-r,Math.min(0,lo+r));
  const x=within(x0,x1,ratio*half/margin);
  const y=overhead?.5:.5+within(y0,y1,half/margin)/cp;
  return {x,y,half};
}
