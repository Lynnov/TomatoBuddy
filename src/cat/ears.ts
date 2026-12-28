import { Group, Mesh, ShaderMaterial } from 'three';
import { mixColor, sable } from './coat';
import { local, ramp, spline, surface } from './surface';

// Section curves of the right pinna. Columns run from the medial attachment
// around the temple to the back of the skull. Rows follow the skin from the
// buried root, up over the crest, down the folded leaf and back into the shell.
const folds = [
  [[52,66,33],[63,54,21],[74,52,9],[88,56,-7],[98,65,-20],[104,76,-35],[106,87,-51],[101,105,-66],[91,125,-75]],
  [[61,56,55],[70,42,35],[85,36,19],[101,39,4],[118,45,-14],[127,58,-33],[130,77,-51],[124,97,-61],[117,119,-68]],
  [[65,58,65],[76,46,54],[93,41,38],[112,44,19],[133,51,-1],[146,61,-22],[149,80,-42],[142,103,-54],[128,126,-60]],
  [[68,62,69],[80,51,67],[101,49,55],[124,53,39],[145,60,16],[157,73,-6],[158,90,-28],[151,110,-46],[133,131,-55]],
  [[71,65,70],[84,58,77],[105,63,75],[128,71,60],[151,78,37],[163,88,16],[163,102,-12],[153,119,-32],[137,134,-47]],
  [[72,68,70],[85,64,80],[104,76,87],[124,93,76],[148,98,51],[164,99,22],[167,111,2],[156,126,-19],[139,138,-36]],
  [[72,70,68],[85,67,79],[103,85,87],[121,106,82],[143,113,61],[161,109,31],[167,116,3],[156,128,-11],[138,139,-32]],
  [[72,71,66],[84,69,76],[102,88,84],[120,110,79],[142,116,58],[158,111,28],[166,120,6],[155,129,-8],[139,139,-31]],
  [[72,73,62],[84,70,72],[101,89,77],[118,108,74],[141,113,51],[154,111,21],[164,124,1],[154,130,-9],[137,137,-31]],
  [[71,75,60],[83,73,66],[99,91,67],[119,107,56],[140,110,36],[153,117,23],[161,127,-5],[152,132,-12],[136,136,-33]],
  [[70,79,55],[82,79,62],[97,97,65],[117,112,55],[139,118,43],[154,129,31],[158,130,0],[148,134,-15],[131,139,-35]],
  [[69,89,53],[82,90,58],[96,102,60],[116,120,52],[138,127,36],[151,132,17],[151,134,0],[143,138,-20],[127,147,-39]],
];

const hinge = local(111, 77, 9);
export function foldedEars(head: Group, material: ShaderMaterial, small: boolean) {
  const geo = surface(small ? 24 : 56, small ? 27 : 55, (s, t) => {
    const u = s * (folds[0].length - 1), v = t * (folds.length - 1);
    const [x, y, z] = spline(folds.map(row => spline(row, u)), v);
    const lining = ramp(5.52,6.51,v) * (1-ramp(10.14,11,v)) * ramp(.96,1.95,u) * (1-ramp(5.31,5.78,u));
    const blush = ramp(4.03,5.02,u) * ramp(8.06,9.88,v);
    const pocket = .48+.505*ramp(7.63,10.53,v)+.426*(1-ramp(6.49,7.92,v));
    const inlet = 1-.547*Math.exp(-(((u-4.94)/.528)**2+((v-9.04)/.83)**2));
    const pink = mixColor([.617,.396,.317], [.767,.476,.396], blush).map(c => c*pocket*inlet*(.685+.315*ramp(1.72,2.56,u)));
    const crest = Math.exp(-(((u-3.9)/2.04)**2+((v-2.72)/1.84)**2));
    const dark = .902 + .292*crest - .22*ramp(4.62,6.69,v) - .49*ramp(0,2.35,2.35-u) +
      .13*ramp(.55,3,v) - .147*ramp(4.6,6,u)*ramp(3.38,7,v) - .37*ramp(5.1,7.7,u);
    // Light catches the soft rounded rim, then fades into the concha.
    const lip = Math.exp(-(((v-5.95)/.58)**2 + ((u-3.1)/1.92)**2));
    const tint = mixColor(sable.map(c => c * (dark+.033+.314*lip)), pink, lining);
    // The outer lip curls towards the back, revealing the rounded concha
    // in profile while leaving the inner attachment firmly inside the head.
    const roll = ramp(1.44,4.32,u)*(1-ramp(5.2,7.76,u))*ramp(1.25,5.99,v);
    const lift = ramp(2.01,4.83,u)*(1-ramp(5.01,6.16,u))*ramp(2.5,6.24,v)*(1-ramp(8.03,10.31,v));
    const cup = ramp(3.88,5.1,u)*(1-ramp(5.26,6.07,u))*ramp(8.36,9.81,v);
    const lobe = Math.exp(-(((u-3.34)/.84)**2+((v-6.37)/2.32)**2));
    const curl = Math.exp(-(((u-5.198)/.82)**2+((v-6.62)/2.19)**2));
    const front = Math.exp(-(((u-2.43)/1.18)**2+((v-6.22)/2.25)**2));
    const bow = Math.exp(-(((u-2.48)/1.56)**2+((v-4.64)/1.69)**2));
    const tuck = ramp(2.29,4.34,u)*(1-ramp(5.6,7.27,u))*ramp(5.13,7.96,v);
    return { point: local(x-1.16*roll+2.49*cup+3.62*crest-3.52*tuck+7.17*bow,
      y-2.96*lift-3.68*cup-1.34*lobe-5.93*curl-2.31*front-3.14*crest-1.89*bow,
      z-14.32*roll-6.07*front-5.47*crest-8.49*tuck-12.63*bow).sub(hinge), tint };
  });
  const ears = [-1,1].map(side => {
    const joint = new Group();
    joint.name = side < 0 ? 'ear-left' : 'ear-right';
    joint.position.copy(hinge);
    joint.position.x *= side;
    joint.scale.x = side;
    const leaf = new Mesh(geo, material);
    leaf.name = 'fold';
    joint.add(leaf);
    head.add(joint);
    return { side, joint };
  });
  return (t: number, calm: boolean) => {
    for (const { side, joint } of ears) {
      const beat = Math.max(0, Math.sin(t * 1.43 + side * .48));
      const flex = calm ? 0 : beat ** 42 * Math.sin(18 * t);
      joint.rotation.x = -.065 * flex;
      joint.rotation.z = side * .083 * flex;
    }
  };
}
