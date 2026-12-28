import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { apricot, mixColor, sable } from './coat';
import { ramp, spline, surface } from './surface';

// Spine at rest. It starts inside the haunch, wraps around the left side
// and rests next to the forepaw. The last rings form a rounded, seamless tip.
const curl = [
  [.19,.59,-.93],[.085,.372,-1.235],[-.365,.307,-1.157],[-.745,.308,-.916],
  [-.872,.319,-.576],[-.891,.32,-.069],[-.86,.323,.258],[-.816,.322,.471],
];
const { PI, sin, cos } = Math;

export function createTail(root: Group, material: ShaderMaterial, small: boolean) {
  const rings = small ? 25 : 44, cap = small ? 5 : 9, sides = small ? 14 : 28;
  const spine = Array.from({ length:rings+1 },() => new Vector3());
  const rest = spine.map((_,i) => new Vector3().fromArray(spline(curl,(curl.length-1)*i/rings)));
  const tip = new Group();
  tip.name = 'tail-tip';
  root.add(tip);
  const geo = surface(sides,rings+cap,(s,t) => {
    const a = 2*PI*s;
    const along = t*(rings+cap)/rings;
    const stripe = along - .13*cos(a-.58)*cos(Math.max(0,t*(rings+cap)-rings)*PI/(2*cap)) - .011*sin(5*a);
    const amber = Math.max(
      ramp(.78,.814,stripe) * (1-ramp(.959,1.022,stripe)),
      ramp(.556,.581,along+.024*cos(a))*(1-ramp(.615,.656,along+.024*cos(a))),
    );
    const tint = mixColor(sable,apricot,amber);
    return { point: new Vector3(s,t,0), tint };
  },true,true);
  const mesh = new Mesh(geo,material);
  mesh.name = 'tail';
  mesh.frustumCulled = false;
  root.add(mesh);
  const pos = geo.getAttribute('position'), norm = geo.getAttribute('normal');
  const tangent = new Vector3(), across = new Vector3(), normal = new Vector3();
  const axis = new Vector3(), target = new Vector3();
  const coords = Array.from({ length:sides },(_,j) => [cos(j*PI*2/sides),sin(j*PI*2/sides)]);
  let lifted = 0;

  function animate(t: number, blend: number, high: boolean, run: boolean, sleep: boolean, spring: number) {
    lifted += (Number(high)-lifted)*blend;
    for (let i=0; i<=rings; ++i) {
      const u = i/rings;
      const wag = sin(t*2.6-u*3.2)*u;
      if (high) {
        target.set(.256*wag,1.17+spring+1.41*u+.136*wag,-.88-.951*sin(u*2.25)-(run ? .146*u : 0));
      } else {
        target.copy(rest[i]);
        target.x += .054*wag + (sleep ? .151*u : 0);
        target.z += .082*wag + (sleep ? .264*u : 0);
        target.y += .016*(wag+u);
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
      const radius = (.294+.026*u)*(1-.288*lifted);
      const count = (i===0 || i===rings+cap) ? 1 : sides;
      for (let j=0; j<count; ++j) {
        const [a,b] = coords[j];
        axis.copy(normal).multiplyScalar(a*cos(round)).addScaledVector(across,b*cos(round)).addScaledVector(tangent,sin(round));
        if (i===0) axis.copy(tangent).negate();
        norm.setXYZ(k,axis.x,axis.y,axis.z);
        axis.multiplyScalar(radius).add(spine[index]);
        pos.setXYZ(k++,axis.x,axis.y,axis.z);
      }
    }
    pos.needsUpdate = norm.needsUpdate = true;
    tip.position.copy(spine[rings]);
  }
  return { animate, tip };
}
