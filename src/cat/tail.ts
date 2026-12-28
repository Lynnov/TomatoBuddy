import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { apricot, mixColor, sable } from './coat';
import { ramp, spline, surface } from './surface';

// Spine at rest. It starts inside the haunch, wraps around the left side
// and rests next to the forepaw. The last rings form a rounded, seamless tip.
const curl = [
  [.238,.681,-.916],[.047,.371,-1.137],[-.362,.307,-1.164],[-.746,.308,-.904],
  [-.869,.319,-.576],[-.862,.32,-.069],[-.829,.323,.239],[-.807,.322,.537],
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
    // Follow the cap's meridians so the apricot blaze wraps diagonally
    // over the tail tip without a visible seam at the pole.
    const bend = Math.max(0,t*(rings+cap)-rings)*PI/(2*cap);
    const stripe = (.52*cos(a)+.825*sin(a))*cos(bend)+.126*sin(bend);
    const amber = Math.max(
      ramp(.809,.916,along)*ramp(.407,.569,stripe)*(1-ramp(.762,.957,stripe)),
      ramp(.302,.329,along+.026*cos(a))*(1-ramp(.38,.406,along+.02*cos(a))),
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
  const comb = norm.clone();
  geo.setAttribute('comb',comb);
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
      const radius = (.294+.026*u)*(1-.288*lifted);
      const count = (i===0 || i===rings+cap) ? 1 : sides;
      for (let j=0; j<count; ++j) {
        const [a,b] = coords[j];
        axis.copy(normal).multiplyScalar(a*cos(round)).addScaledVector(across,b*cos(round)).addScaledVector(tangent,sin(round));
        if (i===0) axis.copy(tangent).negate();
        norm.setXYZ(k,axis.x,axis.y,axis.z);
        comb.setXYZ(k,tangent.x,tangent.y,tangent.z);
        axis.multiplyScalar(radius);
        axis.x *= 1+.093*(1-lifted);
        axis.add(spine[index]);
        if (axis.y<.179) axis.y -= (1-lifted)*.039*Math.sin(Math.max(0,axis.y)*Math.PI/.179);
        pos.setXYZ(k++,axis.x,axis.y,axis.z);
      }
    }
    pos.needsUpdate = norm.needsUpdate = comb.needsUpdate = true;
    tip.position.copy(spine[rings]);
  }
  return { animate, tip };
}
