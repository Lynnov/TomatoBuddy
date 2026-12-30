import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { breedTail } from './breedTail';
import { ragdollPlume } from './ragdollPlume';
import { isBreed } from './breed';
import { apricot, mixColor, sable } from './coat';
import { ramp, spline, surface } from './surface';
import type { HouseModel } from '../companions/types';

// Spine at rest. It starts inside the haunch, wraps around the left side
// and rests next to the forepaw. The last rings form a rounded, seamless tip.
const curl = [
  [.238,.681,-.916],[.047,.371,-1.137],[-.362,.307,-1.164],[-.746,.308,-.904],
  [-.869,.319,-.576],[-.862,.32,-.069],[-.829,.323,.239],[-.807,.322,.537],
];
const { PI, sin, cos } = Math;

export function createTail(root: Group, material: ShaderMaterial, small: boolean, model:HouseModel='suki', individualHairs=false, lockStride=0) {
  const puppy=model==='pudding';
  // A long plume needs closer roots on the inside and outside of the curl.
  const plume = !small && model === 'ragdoll';
  const locks=(plume && individualHairs)||(model==='ragdoll' && lockStride>0);
  if(locks)material.defines.RAGDOLL_PLUME=1;
  const rings = small ? 25 : plume ? 72 : 44, cap = small ? 5 : 9, sides = small ? 14 : plume ? 48 : 28;
  const design=isBreed(model)?breedTail(model,rings):undefined;
  const spine = Array.from({ length:rings+1 },() => new Vector3());
  const rest = spine.map((_,i) => new Vector3().fromArray(spline(curl,(curl.length-1)*i/rings)));
  const tip = new Group();
  tip.name = 'tail-tip';
  root.add(tip);
  const geo = surface(sides,rings+cap,(s,t) => {
    const a = 2*PI*s;
    const along = t*(rings+cap)/rings;
    // Follow the cap's meridians so the apricot blaze wraps diagonally
    // over the tail tip without a visible seam at the pole.
    const bend = Math.max(0,t*(rings+cap)-rings)*PI/(2*cap);
    const stripe = (.52*cos(a)+.825*sin(a))*cos(bend)+.126*sin(bend);
    const amber = Math.max(
      ramp(.809,.916,along)*ramp(.407,.569,stripe)*(1-ramp(.762,.957,stripe)),
      ramp(.302,.329,along+.026*cos(a))*(1-ramp(.38,.406,along+.02*cos(a))),
      ramp(.556,.581,along+.024*cos(a))*(1-ramp(.615,.656,along+.024*cos(a))),
    );
    const tint = design?design.tint(along):puppy?mixColor([.846,.586,.361],[.987,.91,.808],ramp(.544,.655,along)):mixColor(sable,apricot,amber);
    return { point: new Vector3(s,t,0), tint };
  },true,true);
  const mesh = new Mesh(geo,material);
  mesh.name = 'tail';
  mesh.frustumCulled = false;
  root.add(mesh);
  const updatePlume=locks?ragdollPlume(mesh,spine,sides,lockStride||1):undefined;
  const pos = geo.getAttribute('position'), norm = geo.getAttribute('normal');
  const comb = norm.clone();
  geo.setAttribute('comb',comb);
  const tangent = new Vector3(), across = new Vector3(), normal = new Vector3();
  const axis = new Vector3(), target = new Vector3(), guide = new Vector3();
  const coords = Array.from({ length:sides },(_,j) => [cos(j*PI*2/sides),sin(j*PI*2/sides)]);
  let lifted = 0, requestedLift = 0;

  function animate(t: number, blend: number, high: boolean, run: boolean, sleep: boolean, spring: number, excited=false, hip?:Vector3) {
    requestedLift += (Number(high)-requestedLift)*blend;
    // The long plume trails the hip through the turn. The skin and all
    // the outer locks share this delayed lift, including a quick reversal.
    lifted=design?.unfurl ? lifted+(requestedLift-lifted)*blend : requestedLift;
    if(design?.unfurl && hip) {
      design.unfurl(spine,t,blend,lifted,run,sleep,excited,hip);
    } else for (let i=0; i<=rings; ++i) {
      const u = i/rings;
      const wag = sin(t*2.6-u*3.2)*u;
      if(design && hip) {
        design.bend(target,i,t,high,run,sleep,excited,hip);
      } else if(puppy) {
        // One short plume, flexing from a planted root. The tip trails
        // the base; the sweep widens when petted and relaxes during sleep.
        const beat=t*(excited?10.12:run?9.11:4.73)-1.42*u;
        const sway=sin(beat)*(sleep?.037:excited?.756:high?.455:.354);
        const angle=(high?.08:excited?1.071:.469)+sway;
        const base=high?1.151:sleep?.58:.545;
        const rise=high?.581:sleep?-.451:excited?.31:.079;
        const length=high?.891:sleep?.869:excited?1.235:.855;
        target.set(Math.sin(angle)*u*length,base+spring+rise*u+.198*u*u+.14*u*sway,
          -.92-length*u*Math.cos(angle));
      } else if(high && model==='cloud') {
        target.set(-.071*u-.245*u*u+.277*wag,1.11+spring+1.095*u+.131*wag,-.92-1.06*sin(u*1.76));
      } else if (high) {
        target.set(.256*wag,1.17+spring+1.41*u+.136*wag,-.88-.951*sin(u*2.25)-(run ? .146*u : 0));
      } else {
        target.copy(rest[i]);
        target.x += .054*wag + (sleep ? .151*u : 0);
        target.z += .082*wag + (sleep ? .264*u : 0);
        target.y += .008*(wag+u);
      }
      spine[i].lerp(target,blend);
    }

    // Parallel transport of the cross-section keeps the stripe from twisting.
    normal.set(0,1,0);
    let k = 0;
    for (let i=0; i<=rings+cap; ++i) {
      const index = Math.min(i,rings);
      const u = index/rings;
      tangent.subVectors(spine[Math.min(index+1,rings)],spine[Math.max(index-1,0)]).normalize();
      across.crossVectors(normal,tangent).normalize();
      normal.crossVectors(tangent,across).normalize();
      const round = Math.max(0,i-rings)*PI/(2*cap);
      const radius = design?design.radius(index,lifted):puppy ? .152-.091*u+.036*sin(PI*u) : (.294+.026*u)*(1-.288*lifted);
      const count = (i===0 || i===rings+cap) ? 1 : sides;
      for (let j=0; j<count; ++j) {
        const [a,b] = coords[j];
        axis.copy(normal).multiplyScalar(a*cos(round)).addScaledVector(across,b*cos(round)).addScaledVector(tangent,sin(round));
        if (i===0) axis.copy(tangent).negate();
        norm.setXYZ(k,axis.x,axis.y,axis.z);
        if(model==='ragdoll') {
          // At the outside of the curl the long coat parts in a whorl. Use
          // the transported frame, so the part stays put as the tail wags.
          const arc=sin(j*2*PI/sides-1.081);
          const part=(1-lifted)*(1-ramp(.693,.914,u))*ramp(.258,.471,u);
          guide.copy(tangent).multiplyScalar(1-part+part*Math.max(-1,Math.min(1,6.32*(u-.606))));
          guide.addScaledVector(across,.614*part*arc*a).addScaledVector(normal,-.614*part*arc*b);
          guide.normalize();
          comb.setXYZ(k,guide.x,guide.y,guide.z);
        } else comb.setXYZ(k,tangent.x,tangent.y,tangent.z);
        axis.multiplyScalar(radius);
        axis.x *= 1+.093*(1-lifted);
        axis.add(spine[index]);
        if(model==='ragdoll') {
          // The long underside spreads on the floor and rounds out on lift.
          axis.y=Math.max(.001,axis.y-(1-lifted)*.078*(1-ramp(.078,.297,axis.y)));
        } else if (axis.y<.179) axis.y -= (1-lifted)*.039*Math.sin(Math.max(0,axis.y)*Math.PI/.179);
        pos.setXYZ(k++,axis.x,axis.y,axis.z);
      }
    }
    pos.needsUpdate = norm.needsUpdate = comb.needsUpdate = true;
    updatePlume?.(lifted);
    tip.position.copy(spine[rings]);
  }
  return { animate, tip };
}
