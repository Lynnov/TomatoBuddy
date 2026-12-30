import { Vector3 } from 'three';
import { mixColor } from './coat';
import { ramp, spline } from './surface';
import type { Breed } from './breed';

const {sin,cos,PI}=Math;

// Position and cross-section along each tail at rest. All paths begin
// inside the pelvis. The top of the coat is separate from the bent spine.
const rest={
  snow:[[0,.59,-.915,.165],[.38,.445,-1.162,.182],[.766,.391,-.894,.221],
    [.941,.365,-.578,.237],[1.022,.279,-.067,.234],[1.006,.217,.327,.21],
    [.848,.202,.547,.184],[.738,.194,.571,.125]],
  ragdoll:[[0,.61,-.938,.185],[.415,.452,-1.213,.254],[.893,.381,-1.033,.317],
    [1.145,.431,-.632,.371],[1.214,.453,-.099,.401],[1.053,.424,.281,.381],
    [.904,.315,.561,.279],[.749,.192,.618,.144]],
  siamese:[[0,.533,-.89,.108],[.48,.42,-1.14,.106],[.899,.329,-.99,.101],
    [1.154,.231,-.522,.101],[1.187,.144,.003,.091],[.999,.105,.371,.106],
    [.897,.103,.616,.104],[.806,.09,.765,.081]],
  dachshund:[[0,0,0,.09],[-.127,.197,-.074,.094],[-.198,.428,-.311,.084],
    [-.226,.713,-.488,.076],[-.346,.936,-.515,.054],[-.531,1.039,-.5,.008]],
};
export function breedTail(id:Breed,rings:number) {
  const dog=id==='dachshund';
  const path=rest[id];
  const coords=Array.from({length:rings+1},(_,k)=>spline(path,k*(path.length-1)/rings));
  const tint=(u:number)=>{
    if(dog)return mixColor([.196,.142,.132],[.327,.18,.102],ramp(.63,.91,u)*.372);
    if(id==='snow')return [.993,.981,.978];
    if(id==='siamese')return mixColor([.425,.268,.192],[.242,.136,.115],ramp(.03,.65,u));
    return mixColor([.646,.509,.439],[.445,.338,.297],ramp(.063,.82,u));
  };
  const radius=(index:number,lifted:number)=>coords[index][3]*(1-(dog?0:.223)*lifted);
  function bend(out:Vector3,i:number,t:number,high:boolean,run:boolean,sleep:boolean,
    excited:boolean,hip:Vector3) {
    const [x,y,z]=coords[i],u=i/rings;
    if(dog) {
      const phase=(sleep?1.66:excited?12.98:run?11.41:6.08)*t-1.82*u;
      const wag=sin(phase)*(sleep?.063:excited?.87:.373);
      const rest=sleep?.06:run?.492:high?.82:1;
      const extension=(1-rest)*u*.784;
      const reach=-(z-extension)+(1-rest)*u*u*.164;
      out.set(hip.x+sin(wag)*u*.78+(sleep?.32*u*u:x*rest),hip.y+.184+rest*y-.161*wag*u-(sleep?.571*u:0),
        hip.z-.256-reach*cos(wag));
    } else if(high) {
      const wave=sin((run?5.9:2.53)*t-3.12*u)*u;
      const fall=id==='ragdoll'?.83:id==='siamese'?1.154:1;
      out.set(hip.x+wave*.27,hip.y+.116+fall*(1.336*u+.138*sin(PI*u)+.105*wave),
        hip.z-.307-.982*sin(u*1.921)-(run?.116*u:0));
    } else {
      const wag=(excited?.131:sleep?.017:.067)*sin(t*(excited?5.27:2.33)-2.57*u);
      out.set(x+wag*u*(1-.58*u),y+.024*u*(.48+.51*sin(3*t))+(sleep?0:hip.y-.601)*(1-u),
        z+wag*u+(sleep?.165*u:0));
    }
    return out;
  }
  // The end of the seated plume points forwards and down. In a stride it
  // points up and back. Blending those positions directly can fold several
  // rings onto one another. Turn each tangent around the haunch instead,
  // using a quadratic curve for direction and blending its length separately.
  function plumeMotion() {
    const ringsAt=coords.map((_,i)=>{
      const u=i/rings;
      const sweep=new Vector3(
        .502+.317*sin(PI*u)-.352*ramp(.52,.96,u),
        -.167+1.19*ramp(.096,.602,u),
        -.741+1.459*ramp(.045,.629,u),
      ).normalize();
      return {curled:new Vector3(),raised:new Vector3(),sweep};
    });
    const goal=new Vector3(),low=new Vector3(),high=new Vector3();
    return (spine:Vector3[],t:number,blend:number,lift:number,run:boolean,
      sleep:boolean,excited:boolean,hip:Vector3)=>{
      const down=1-lift;
      for(let i=0;i<=rings;i++) {
        const {curled,raised,sweep}=ringsAt[i];
        curled.lerp(bend(goal,i,t,false,false,sleep,excited,hip),blend);
        raised.lerp(bend(goal,i,t,true,run,false,false,hip),blend);
        if(!i||!lift||!down) {
          spine[i].lerpVectors(curled,raised,lift);
          continue;
        }
        low.subVectors(curled,ringsAt[i-1].curled);
        high.subVectors(raised,ringsAt[i-1].raised);
        const length=down*low.length()+lift*high.length();
        goal.copy(low).normalize().multiplyScalar(down*down)
          .addScaledVector(sweep,2*down*lift).addScaledVector(high.normalize(),lift*lift);
        spine[i].copy(spine[i-1]).addScaledVector(goal.normalize(),length);
      }
    };
  }
  return {tint,radius,bend,unfurl:id==='ragdoll'?plumeMotion():undefined};
}
