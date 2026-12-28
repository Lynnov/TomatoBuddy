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
    const lining = ramp(5.51,6.06,v) * (1-ramp(9.93,11,v)) * ramp(.78,1.51,u) * (1-ramp(5.14,5.61,u));
    const blush = ramp(4.09,5.13,u) * ramp(8.06,9.88,v);
    const pocket = .425+.56*ramp(7.67,10.62,v)+.384*(1-ramp(6.21,7.78,v));
    const pink = mixColor([.627,.408,.339], [.679,.41,.314], blush).map(c => c*pocket);
    const dark = .965 - .24*ramp(4.82,6,v) - .50*ramp(0,2.46,2.46-u) +
      .113*ramp(.5,2.9,v) - .264*ramp(4.6,6,u)*ramp(3.38,7,v) - .18*ramp(5.7,7.6,u);
    const tint = mixColor(sable.map(c => c * dark), pink, lining);
    return { point: local(x,y,z).sub(hinge), tint };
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
