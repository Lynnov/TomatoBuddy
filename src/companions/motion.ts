import type { Frame } from '../cat/stage';
import type { Species } from './types';
import type { Footing } from './model';

const ramp = (a:number,b:number,x:number) => {
  const v=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return v*v*(3-2*v);
};

// Keep the animal in its photographed stance. Only articulate existing surface
// regions. No unseen paw pads, open mouth, closed eyelids or new coat patches.
export function motionState({pose,lookX=0,lookY=0}:Frame, t:number, species:Species) {
  const dog = species==='dog', running=pose==='run', walking=running || pose==='walk';
  const pace = (dog ? 9.4 : 8.1)*(running?1.64:1)*t;
  const beat = Math.sin(t*(dog?3.5:2.85));
  const sleepy = pose==='sleep', stroke=pose==='pet', reward=pose==='fish';
  const raise = .078 + beat*.014;
  const two = pose==='both' || pose==='drag';
  const lift = walking ? (running?.058:.032) : 0;
  const reach = pose==='stretch' ? .076+.012*beat : 0;
  const rest = sleepy ? .085+.007*beat : 0;
  return {
    breath:(sleepy?.009:.004)*beat,
    bob: lift*(.16+.5*Math.sin(pace*2)) + (reward ? .028*(1+Math.sin(5*t)) : 0),
    roll:stroke ? Math.sin((dog?6:4.2)*t)*.17 : pose==='dizzy' ? .23*Math.sin(t*8) : pose==='drag' ? .065*beat : 0,
    tilt: .08*lookY + rest*1.45 + reach*1.3 + (reward ? -.13 : 0) + (pose==='both'?-.08:0),
    turn:lookX*.12 + (pose==='dizzy'?Math.cos(t*9)*.18:stroke?.1*beat:0),
    ear:(dog?.034:.018)*(stroke || walking ? Math.sin(pace*1.4):Math.sin(t*3.7)*.22),
    wag:(dog?.052:.031)*Math.sin(t*(dog?8.7:3.9))*(walking || stroke || reward ? 1 : .32),
    left:two || pose==='paw' ? raise : 0,
    right:two || pose==='other-paw' ? raise : 0,
    stride:Math.sin(pace)*lift*1.6, lift:Math.cos(pace)*lift,
    reach, rest,
  };
}

// Blend only when the event changes. Low-pass filtering every frame would
// dampen the measured paw stride and turn a quick ear flick into a drift.
export function createMotion(species:Species) {
  type Motion=ReturnType<typeof motionState>;
  let last:Motion|undefined,previous:Frame['pose']|undefined,from:Motion|undefined;
  let at=0,start=0;
  return (frame:Frame,t:number,instant:boolean)=>{
    const next=motionState(frame,t,species);
    if(instant || t-at>.35 || t<at)from=undefined;
    else if(frame.pose!==previous){start=at;from=last;}
    if(from) {
      const alpha=ramp(0,.16,t-start);
      if(alpha===1)from=undefined;
      else for(const key of Object.keys(next) as (keyof Motion)[])next[key]=from[key]+(next[key]-from[key])*alpha;
    }
    previous=frame.pose;last=next;at=t;
    return next;
  };
}

export function poseVertices(base:Float32Array, out:Float32Array, width:number, depth:number,
                             chin:number, m: ReturnType<typeof motionState>,feet:Footing|null,tips?:Float32Array) {
  // Lifting a merged sitting silhouette reveals its unphotographed underside.
  // When contacts cannot be separated, respond with a tilt or nod instead.
  // The pointer cue refers to the left or right button as seen by the
  // viewer. Photo slots still use the animal's own left and right.
  const roll=m.roll+(feet?0:1.45*(m.left-m.right));
  const tilt=m.tilt-(feet?0:.84*(m.left+m.right));
  for (let i=0;i<base.length;i+=3) {
    const x=base[i], y=base[i+1], z=base[i+2];
    const side=x/width, forward=z/depth;
    const head=ramp(chin-.16,chin+.12,y)*ramp(-.37,-.02,forward);
    const ear=head*ramp(.72,.95,y)*ramp(.21,.42,Math.abs(side));
    const swing=(tips?.[i/3]??0)*m.ear;
    const lower=feet ? 1-ramp(.082,.357,y) : 0;
    const fore=feet ? ramp(-.045,.045,forward-feet.z) : ramp(-.15,.14,forward);
    const screenRight=feet ? ramp(-.025,.025,side-feet.x) : 0;
    const paw=lower*fore*(m.left*(1-screenRight)+m.right*screenRight);
    const step=(2*screenRight-1)*(2*fore-1);
    const tail=(1-ramp(-.48,-.315,forward))*ramp(.03,.18,y)*(feet ? 1 : 1-ramp(.27,.45,y));
    const neck=y-chin, front=z-depth*.15;
    out[i]=x + head*((m.turn*front)-(roll*neck)) + tail*m.wag + m.breath*x + side*swing;
    out[i+1]=y + (m.breath-m.rest)*y + m.bob + paw + lower*Math.max(0,step*m.lift)
      + head*(roll*x-tilt*front-m.reach) + ear*m.ear;
    out[i+2]=z + head*(tilt*neck-m.turn*x) + lower*m.stride*step + paw*.57 + fore*m.reach + ear*m.ear - swing;
  }
}
