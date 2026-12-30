import { Vector3 } from 'three';
import { ramp, spline, surface } from '../../cat/surface';
import { mix, tint, type RigStudy } from './colors';
import { locks, lay } from './head';
import { downMesh } from './earFurnishings';

const {abs, exp} = Math;

// Each spoke goes from the border of the concha to the outside of the helix.
// Start at the tip and go down the medial edge, round the root and back up.
// The narrower outer rim and wider medial fold have different curvature.
const contour = [
  [.669,.889, .649,.974],
  [.615,.869, .549,.953],
  [.562,.811, .429,.887],
  [.524,.735, .322,.797],
  [.481,.667, .182,.7],
  [.436,.585, .149,.549],
  [.463,.506, .28,.446],
  [.557,.433, .403,.328],
  [.653,.363, .563,.245],
  [.74,.33, .713,.218],
  [.768,.355, .806,.214],
  [.797,.462, .854,.336],
  [.809,.614, .857,.541],
  [.793,.738, .857,.711],
  [.76,.824, .818,.856],
  [.725,.865, .745,.954],
];
const loops = [contour[contour.length-1], ...contour, contour[0], contour[1]];

// Centre weight, profile blend, depth. The lip turns over into a convex
// back rather than closing in a point or flattening into a triangular card.
const crossSection = [
  [0,0,-.047], [.28,0,-.044], [.55,0,-.026], [.75,0,.005], [.894,0,.044],
  [1,0,.084], [1,.205,.113], [1,.489,.117], [1,.763,.095], [1,.945,.054],
  [1,1,-.002], [1,.929,-.064], [1,.743,-.115], [1,.432,-.157], [1,0,-.19],
  [.76,0,-.227], [.51,0,-.25], [.26,0,-.265], [0,0,-.268],
];
const bell=(a:number,b:number)=>exp(-a*a-b*b);

export function figurineEar(side:number,study:RigStudy,small:boolean) {
  const pivot=new Vector3(side*.628,.431,.091);
  const {gray,fit}=study;
  const index=side<0?4:6;
  const spread=.133*(fit.skull[index]-.91)-.008*side;
  const lift=.104*(fit.skull[index+1]-1.16)+.013*side;
  const cols=small?48:112,rows=small?36:72;
  const profiles=Array.from({length:cols},(_,i)=>
    spline(loops,1+contour.length*((side*i+cols)%cols)/cols));
  const sections=Array.from({length:rows+1},(_,i)=>spline(crossSection,i*(crossSection.length-1)/rows));
  function pinna(u:number,v:number,h:number) {
    const height=ramp(.386,.943,v);
    const flank=ramp(.542,.811,u);
    const x=u+spread*height-.027*(1-ramp(.29,.524,v))*flank;
    const y=v+lift*height+.004*(1-ramp(.541,.771,u))*height;
    const pad=.099*bell((u-.58)/.202,(v-.576)/.167);
    const base=.18*(1-ramp(.321,.538,v))*(1-ramp(.552,.70,u))+.115*(1-ramp(.322,.441,v));
    const seat=pad-base-.112*(1-ramp(.308,.518,u))-.09+
      .445*(1-ramp(.371,1.013,v))-.133*(1-ramp(.218,.38,v))+.119*(.65-u);
    const wall=.227-.181*(1-ramp(.279,.47,v))-.201*ramp(.489,1.047,v);
    const taper=ramp(.571,.957,v);
    const z=seat+(wall-seat)*flank+.105*taper*(1-flank)+h*(1.06-.358*taper)
      -.122*(1-taper)*ramp(.036,.211,-h);
    return new Vector3(side*x,y,z).sub(pivot);
  }
  const geo=surface(cols,rows,(s,t)=>{
    const [a,b,c,d]=profiles[Math.round(s*cols)];
    const [r,w,h]=sections[Math.round(t*rows)];
    const u=.649+(a-.649)*r+(c-a)*w, v=.614+(b-.614)*r+(d-b)*w;
    const height=ramp(.386,.943,v);
    const section=t*(crossSection.length-1);
    const lining=1-ramp(3.419,6.421+.819*ramp(.608,.839,u),section);
    const shade=bell((u-.612)/.169,(v-.632)/.173);
    const warm=bell((u-.704)/.16,(v-.606)/.31);
    const peach=mix([.522,.328,.275],[.786,.561,.477],.63*shade+.37*warm);
    const edge=1-ramp(.05,.3,abs(t-.286));
    const inner=tint(peach,1.029-.087*side-.074*edge);
    const fleece=tint(gray,1+.043*height-.224*bell((section-5.7)/1.491,(u-.479)/.172)+.042*bell((section-6)/1.3,(u-.79)/.097));
    return {point:pinna(u,v,h),tint:mix(fleece,inner,lining)};
  },true,true);
  const uv=geo.getAttribute('uv');
  locks(geo,(p,n,i)=>{
    // Local width remains stable as either ear turns past the camera.
    uv.setX(i,p.x*side);
    const k=uv.getY(i)*(crossSection.length-1);
    const inside=1-ramp(4.78,7.04,k);
    const y=p.y+pivot.y;
    const across=p.x*side;
    const ray=new Vector3(side*(.741-1.46*inside+.396*across),.817-.718*inside,.416+.138*inside);
    const length=.042-.029*inside;
    return lay(n,ray,length*(1-.331*ramp(.85,.957,y)),.021-.014*inside);
  });
  return {geo,pivot,furnishings:conchaHair(small,side,pinna)};
}


// The soft lining grows in fans along the lateral lip. Each shaft lifts
// away from the cartilage before sweeping towards the centre of the face.
function conchaHair(small:boolean,side:number,pinna:(x:number,y:number,h:number)=>Vector3) {
  const points:number[]=[],tangents:number[]=[],weights:number[]=[],faces:number[]=[];
  let seed=side<0?71:324;
  const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const count=small?182:675,n=small?5:10;
  const dir=new Vector3();
  for(let i=0;i<count;i++) {
    const guard=i%8===0;
    const v=(i%17+random())/17;
    const [x,y]=spline(loops,10.22+v*4.117);
    const start=.804+.264*random();
    const sx=.649+(x-.649)*start,sy=.614+(y-.614)*start;
    const rise=ramp(.492,.856,sy);
    const width=(small?.00276:guard?.00174:.00132)*(.57+.84*random());
    const f=points.length/3;
    const reach=.582+.543*random()+(guard?.15:0);
    const dx=-(sx-.447-.087*rise)*reach;
    const dy=(.599+.157*rise-sy+.121*(random()-.5))*reach;
    const bow=.019+.067*random();
    const lift=.078+.063*random();
    const lum=(guard?1.084:1.005)+.218*(random()-.5);
    const light=(.297+.703*bell((sy-.493)/.184,0))*ramp(.318,.413,sy)*(1-.388*rise);
    const opacity=(guard?.813:.229)*(.62+.66*random())*light;
    const curve=(t:number)=>pinna(sx+dx*t,sy+dy*t+bow*4*t*(1-t),.038+.184*(start-.908)+lift*t*(2.06-t));
    let last=curve(-1/n);
    for(let h=0;h<=n;h++) {
      const t=h/n,q=curve(t);
      dir.copy(q).sub(last).normalize();
      for(const sign of [-1,1]) {
        points.push(q.x,q.y,q.z);
        tangents.push(dir.x,dir.y,dir.z);
        weights.push(sign*width*(1-t)**.641,lum,opacity*(.142+.858*ramp(.0,.324,t))*(1-.19*t));
      }
      if(h<n) {
        const at=f+2*h;
        faces.push(at,at+1,at+2,at+2,at+1,at+3);
      }
      last=q;
    }
  }
  return downMesh(points,tangents,weights,faces,true);
}
