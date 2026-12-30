import { Vector3, type Group } from 'three';
import type { Pose } from './actions';
import type { createSculpt } from './sculpt';
import { bell, type Breed } from './breed';
import { lipAt } from './breedMuzzle';
import { ramp } from './surface';

type Skin=ReturnType<typeof createSculpt>;
type Limb={
  front:boolean; paw:Group; pads:Group; nails?:Group; shoulder:Vector3; elbow:Vector3;
};
type Side={side:number;limbs:Limb[]};
type Skeleton={
  skin:Skin; sides:Side[]; head:Group; fish:Group; chest:Vector3; belly:Vector3; haunch:Vector3;
  seat:{value:number}; small:boolean;
};
const {sin,cos,abs,max,min,PI,sqrt}=Math;

// A planted longhair paw bears weight across one broad pad. The toe tips
// only scallop its leading edge, leaving an unbroken arch under the wrist.
function ragdollPaw(skin:Skin,p:Vector3,a:number,front:boolean,small:boolean) {
  const c=cos(a),s=sin(a);
  const size=front?1:.856;
  function pad(x:number,y:number,z:number,rx:number,ry:number,rz:number,blend:number) {
    skin.volume(p.x+size*(x*c+z*s),p.y+y,p.z+size*(z*c-x*s),
      rx*size,ry*size,rz*size,blend);
  }
  pad(0,0,.007,.193,.19,.212,.05);
  pad(0,.006,.131,.209,.229,.217,.042);
  const load=1-ramp(.108,.225,p.y);
  for(const side of [-1,1])pad(side*.088,-.102*load,.145,.117+.016*load,.13+.066*load,.193,.031);
  if(!small)for(const toe of [-1,0,1]) {
    pad(toe*.116,-.024,.222-.018*abs(toe),.092,.195,.149,.034);
  }
}

// The four feet carry their own point colours. A raised paw must keep its sock,
// even when it is much higher than the shoulder or close to the other paw.
function paintSkin(id:Breed,rig:Skeleton) {
  const {skin,belly,sides,head,seat}=rig;
  const {position:p,color:c}=skin.geometry.attributes;
  const white=id==='snow',rag=id==='ragdoll',dog=id==='dachshund';
  const seated=seat.value;
  const chin=head.position;
  for(let i=0;i<skin.vertexCount;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const [fore,hind]=sides[x<0?0:1].limbs;
    const a=fore.paw.position,b=hind.paw.position;
    const ax=x-a.x,az=z-a.z,bx=x-b.x,bz=z-b.z;
    const front=ax*ax+az*az+(y-a.y)**2;
    const rear=bx*bx+bz*bz+(y-b.y)**2;
    const forward=front<rear;
    const limb=forward?a:b,dx=x-limb.x,dz=z-limb.z;
    const d=sqrt(min(front,rear));
    const chest=z-belly.z;
    const offset=abs(x);
    const lower=1-ramp(.013,.132,y);
    const sleeveY=fore.shoulder.y-a.y;
    const up=min(1,max(0,(y-a.y)/max(.034,sleeveY)));
    const foreX=a.x+(fore.shoulder.x-a.x)*up;
    const foreZ=a.z+(fore.shoulder.z-a.z)*up;
    // Shadow cast by the nearer forearm on the thigh, and by one
    // planted foot on the other. The creases follow the joints.
    const radius=.153+.113*up;
    const forearm=Math.hypot(x-foreX,z-foreZ);
    const crease=bell((forearm-radius-.089)/.156,(y-.592)/.577)
      *ramp(-.157,.237,foreZ-z)*ramp(.236,.394,offset)*seated;
    const split=(1-ramp(0,.135,offset))*(1-ramp(.598,1.376,y))*ramp(.115,.598,z)*seated
      *(1-.68*ramp(.018,.229,dz));
    const angle=(forward?fore:hind).paw.rotation.y;
    const lateral=dx*cos(angle)-dz*sin(angle),ahead=dz*cos(angle)+dx*sin(angle);
    const toes=dog?min(abs(lateral),abs(abs(lateral)-.116)):abs(abs(lateral)-(rag?.06:.064));
    const groove=bell(toes/(dog?.016:.023),(ahead-.287)/.137)*ramp(.091,.214,ahead)*(1-ramp(.173,.304,y));
    const neckDist=(x-chin.x)**2+(y-chin.y)**2+(z-chin.z)**2;
    const shade=1-.076*lower-(rag? .092:dog?.226:!white?.124:.138)*(1-ramp(.504,1.626,neckDist))
      -.373*split-(dog?.391:.201)*groove-.272*crease;
    const bounce=1-ramp(.14,.774,d);
    if(white) {
      const tuck=bell((y-.261)/.338,(z-.367)/.201)*ramp(.215,.405,offset);
      const ivory=shade*(.964+.047*bounce-.123*tuck*seated);
      c.setXYZ(i,.997*ivory,.965*ivory,.966*ivory);
    } else if(rag) {
      const flank=1-ramp(-.018,.292,chest-.733*offset+.021*sin(11*x+7*y)+.138*(y-belly.y));
      const mantle=ramp(.84,1.9,y)*ramp(-.897,.374,chest-.22*offset)*seated;
      const cream=flank*(forward?ramp(.213,.578,d):ramp(.326,.587,d))*(1-.872*mantle);
      const chestTip=bell(offset/.501,(y-1.145)/.38)*ramp(.518,.823,z);
      const brushed=ramp(.02,.611,x);
      const collar=.867+.715*abs(x-.135)+.038*sin(21*x+4*z)+.061*brushed;
      const parting=.5+.5*cos(29*x+4.1*y+2.6*z+.8*sin(x*17));
      const shadow=seated*bell((y-collar+.036)/.243,(z-.745)/.469)*ramp(.534,.894,y+offset)
        *(1-ramp(.981,1.23,z));
      const milk=(shade+.172*split+.146*groove)*(.991-(.192+.065*brushed+.039*parting)*shadow+.014*chestTip);
      c.setXYZ(i,(.985-.104*cream)*milk,(.94-.192*cream-.061*shadow)*milk,(.927-.262*cream-.114*shadow)*milk);
    } else if(dog) {
      const length=forward?.411:.384;
      const ankle=1-ramp(length-.08,length+.083,d-.289*max(0,dz)+.024*cos(12*x)+.019*sin(9*z-4*y));
      const patch=bell((offset-.271)/.204,(y-rig.chest.y+.166-.281*offset)/.168)
        *ramp(.289,.555,z-rig.chest.z);
      const jaw=ramp(1.399,1.81,y-.524*offset)*ramp(.332,.535,z-rig.chest.z)*(1-ramp(.043,.443,offset));
      const flank=bell((y-.516)/.18,(z+1.049)/.53)*(1-ramp(.189,.34,offset));
      const tawny=max(ankle,min(1,patch*1.387),jaw,.846*flank);
      const underEar=.596*bell((y-1.477)/.467,(z-.906)/.416);
      const underBelly=.236*bell((y-.489)/.292,(z-.898)/.272);
      const insideLeg=.232*(1-ramp(.093,.431,offset))*(1-ramp(.413,.881,y));
      const cuff=(1-ramp(.096,.191,abs(z-foreZ+.258)))*ramp(.27,.561,offset)*bell((y-.911)/.339,0);
      const occluded=min(.77,underEar+underBelly+insideLeg+.255*cuff);
      const brown=shade*(1-occluded)*(1-.195*(1-ramp(-.775,.472,z))*(1-ramp(-.261,.21,x)));
      c.setXYZ(i,(.213+.692*tawny)*brown,(.167+.42*tawny)*brown,(.163+.137*tawny)*brown);
    } else {
      // Band the lower *legs*. The round thigh above the back paw keeps
      // its cream coat, including when sitting in a three-quarter view.
      const nearArm=1-ramp(.232,.331,forearm);
      const distance=!forward?d:nearArm>.134?d-.137*max(0,dz):d+.30;
      const sock=1-ramp(forward?.422:.306,forward?1.012:.456,distance+.023*sin(15*x+7*z)+.115*offset);
      const gradient=ramp(-.33,1.192,chest+.546*y);
      const thigh=bell((y-.856)/.551,(z-.178)/.482)*ramp(.383,.565,offset);
      const chestShade=bell((y-1.006)/.492,(z-.641)/.522);
      const cream=shade*(.997-.113*crease+.142*thigh-.091*chestShade);
      c.setXYZ(i,(.942+.066*gradient-.671*sock)*cream,(.788+.112*gradient-.698*sock)*cream,
        (.666+.117*gradient-.631*sock)*cream);
    }
  }
  c.needsUpdate=true;
}

// Pose targets are joint positions; blends happen before meshing so a jump,
// a raised paw and a change of posture keep a single continuous coat.
export function breedMotion(id:Breed,rig:Skeleton) {
  const {head,fish,skin,seat,sides,chest,belly,haunch,small}=rig;
  const dog=id==='dachshund',rag=id==='ragdoll',siam=id==='siamese';
  const target=new Vector3();
  const fromSeat=(horizontal:number,seated:number)=>horizontal+(seated-horizontal)*seat.value;
  const bulk=siam?.86:rag?1.064:1;
  // Anchor the upper edge at the lips in each head's local coordinates.
  fish.scale.setScalar(.83);
  fish.position.set(0,-(lipAt(id,0)-166+17)/170,siam?1.024:.951);
  let previous:Pose|undefined,still=0;
  return (pose:Pose,t:number,x:number,y:number,blend:number)=>{
    const resting=pose==='sit',run=pose==='run',walking=pose==='walk'||run;
    const sleep=pose==='sleep',stretch=pose==='stretch',low=stretch||sleep;
    const pet=pose==='pet',dizzy=pose==='dizzy',fishTime=pose==='fish';
    const reach=pose==='drag',both=pose==='both',one=pose==='paw'||pose==='other-paw';
    const sit=!(low||walking)&&(!dog||both||reach);
    const step=t*(run?16.3:8.6)*(dog?1.184:siam?1.091:rag?.898:1);
    const wave=sin(t*(dog?3.79:siam?2.67:rag?2.02:2.47));
    const breath=.024*wave;
    const bounce=walking?(run?.14:.054)*abs(sin(step)):fishTime?.097*abs(sin(t*4.95)):0;
    const dip=stretch?.075*cos(3.5*t):0;
    const neck=dog?(sit?2.356:walking?2.096:2.795):siam?2.834:rag?2.582:2.476;
    const up=low?(dog?.994:1.014)+dip:!dog&&walking?1.877:neck;
    const z=low?(dog?1.473:.896):dog?(sit?.463:walking?1.142:1.391):
      walking?.923:siam?.306:rag?.262:.235;
    // Shoulders face three quarters left. Sit slightly over the near
    // shoulder so the face looks up and back towards the viewer.
    const ox=pet?.104*sin(t*5):dizzy?.193*sin(t*8.341):
      sit?(siam?.002:rag?.073:dog?0:.089):0;
    const bob=both?.162:reach?-.161:pet?-.092+.041*sin(t*4.38):0;
    head.position.lerp(target.set(ox,up+bob+bounce+breath,z),blend);
    const smooth=(v:number,w:number)=>v+(w-v)*blend;
    const attention=walking?.45:dog?.487:.82;
    const glance=dog&&one?.18:dog&&!walking&&!low&&!sit?.54:
      resting?(siam?.214:rag?.35:.254):0;
    const tilt=dog?-.155:rag?-.225:siam?-.19:-.189;
    const roll=dizzy?.271*cos(8*t):pet?.201*sin(4.78*t):sleep?.102:
      walking?.045*sin(step):fishTime?.11*cos(4.11*t):tilt+.024*wave-.043*x;
    const basePitch=dog&&low?.064:walking?.027:low?-.01:dog?-.109:-.139;
    const pitch=sleep?.111:pet?-.165:basePitch+attention*y*.157+dip+(walking?.046*sin(step*2):0);
    const yaw=sleep?-.207:dizzy?.359*sin(9*t):glance+attention*x*.351+.031*sin(t*1.592);
    head.rotation.set(smooth(head.rotation.x,pitch),smooth(head.rotation.y,yaw),smooth(head.rotation.z,roll),'YXZ');
    fish.visible=fishTime&&!dog;
    fish.rotation.z=.151*sin(t*5.545);
    still=pose===previous?still+blend:0;previous=pose;
    const rebuild=still<5||walking||one||both||fishTime||stretch;
    if(!rebuild)return {rebuild,bounce,high:walking||stretch};
    seat.value=smooth(seat.value,Number(sit));
    const chestY=low?.537:dog&&!sit?1.105:walking?1.038:both?1.436:siam?1.629:rag?1.482:1.374;
    const chestZ=sit?(siam?.421:rag?.307:.239):dog?1.093:.397;
    const hipY=sleep?.526:stretch?(dog?.906:1.239):sit?.601:dog?.957:1.082;
    const hipZ=sit?(dog?-.616:rag?-.54:siam?-.415:-.353):dog?-1.143:-.688;
    chest.lerp(target.set(0,chestY+bounce,chestZ),blend);
    haunch.lerp(target.set(0,hipY+bounce,hipZ),blend);
    belly.lerpVectors(chest,haunch,.51);
    skin.begin();
    if(dog) {
      // Long thorax, upward tuck behind the ribs, then a small rounded
      // pelvis. Separate the neck from the shoulder and bury it in the jaw.
      skin.volume(0,haunch.y,haunch.z,.459,.557,.554,.117);
      skin.volume(0,belly.y+.076,belly.z-.312,.462,fromSeat(.418,.804),fromSeat(1.226,.765),.149);
      skin.volume(0,belly.y-.032,belly.z+.354,.511,fromSeat(.522,.839),fromSeat(1.059,.748),.181);
      skin.volume(0,chest.y,chest.z,.555,fromSeat(low?.601:.633,.721),.664,.186);
      const front=fromSeat(low?.136:.255,.082);
      skin.limb(target.set(0,chest.y+.132,chest.z+front),
        new Vector3(0,head.position.y-.259,head.position.z+.043),.461,.388,.113);
      skin.volume(0,chest.y+.104,chest.z+front,.503,.504,.497,.133);
    } else {
      const rib=siam?.607:rag?1.057:.632;
      const rump=siam?.698:rag?1.147:.789;
      skin.volume(0,haunch.y+.061,haunch.z,fromSeat(.623,rump),fromSeat(.589,.679),fromSeat(.682,rag?.929:.796),.153);
      // The longhair's ribs follow the seated lean above the pelvis.
      skin.volume(rag?.083*seat.value:0,belly.y+.024,belly.z-(rag?.241:.089)*seat.value,
        fromSeat(.594,rib),fromSeat(.573,.884),fromSeat(.778,rag?1.051:.746),.238);
      skin.volume(0,chest.y,chest.z,bulk*fromSeat(.641,rag?.82:siam?.439:.632),fromSeat(.591,siam?.586:.676),.631,.197);
      skin.volume(0,chest.y+fromSeat(.263,.446),chest.z+fromSeat(.137,.018),
        bulk*fromSeat(.488,rag?.731:siam?.295:.411),fromSeat(.463,siam?.712:.596),fromSeat(.502,rag?.722:siam?.342:.519),.179);
      if(rag) {
        // The bib folds over the tops of the forelegs. Its central tuft
        // falls below the side locks, leaving a visible taper down the chest.
        for(const side of [-1,1])
          skin.volume(side*fromSeat(.266,.517),chest.y+fromSeat(.161,.241),chest.z+.113,
            fromSeat(.291,.401),.441,.426,.162);
        skin.volume(0,chest.y-.127,chest.z+.366,.415,.498,.432,.156);
      }
    }

    for(const {side,limbs} of sides)for(const {front,paw,pads,nails,shoulder,elbow} of limbs) {
      const lifted=front&&(both||reach||(side<0?pose==='paw':pose==='other-paw'));
      const beat=step+(side<0?0:run?.834:PI)+(front?0:PI+.462);
      // Stagger the hound's standing paws slightly so that a three-quarter view
      // reveals the two far feet without adding a second set of limbs.
      const stagger=dog&&!low&&!sit&&!lifted?-side*(front?.087:.119):0;
      const stride=walking?-(run?.506:.348)*cos(beat)*(dog?.686:1):stagger;
      const lift=walking?(run?.354:.211)*max(0,sin(beat))*(dog?.754:1):0;
      const swing=.5+.5*sin(8.14*t+.125);
      const atRest=front?(dog?.294:siam?.188:rag?.231:.201):
        dog?.684:siam?.414:rag?.684:.512;
      const splay=front?(dog?.356:.324):(dog?.402:.362);
      const px=lifted?(reach?.208:both?(rag?.804:.724):rag?.902:.815):sit?atRest:splay;
      const py=lifted?(reach?1.046:(both?1.469:dog?1.047:1.209)+.24*swing):.108+lift;
      const pz=lifted?(reach?(rag?1.45:1.231):dog&&!sit?1.964:(rag?1.284:.971)+.226*swing):front?
        (stretch?(dog?2.027:1.671):sleep?(dog?1.712:1.361):sit?(rag?.71:siam?.55:.55):dog?1.267:.552):
        sit?(siam?.094:rag?.026:-.014):dog?-1.35:-.804;
      const planted=rag&&front&&sit&&!lifted;
      // The seated pelvis settles opposite the lean of the chest.
      const lean=planted?.029:rag&&sit&&!front?-.021:0;
      paw.position.lerp(target.set(side*px+lean,py,pz+stride),blend);
      paw.rotation.x=smooth(paw.rotation.x,lifted?(reach?-.784:-1.639):.714*lift);
      paw.rotation.y=smooth(paw.rotation.y,lifted?0:dog?(side>0?.341:-.121):side*.061);
      paw.rotation.z=smooth(paw.rotation.z,lifted?-side*(.246+.202*sin(8*t)):0);
      const sx=planted?.464:front?(sit?(siam?.236:rag?.388:.337):dog?.478:.344):sit?bulk*(siam?.536:.563):dog?.311:.316;
      const sy=front?(low?.548:dog&&!sit?.927:sit?(siam?1.404:1.302):1.091):hipY+(sit?.168:0);
      const sz=planted?.667:front?(sit?(siam?.529:rag?.74:.543):dog?1.156:.437):hipZ+(sit?.249:.013);
      shoulder.lerp(target.set(side*sx+(planted?.066:0),sy+bounce+breath,sz),blend);
      elbow.lerpVectors(shoulder,paw.position,.553);
      elbow.z+=front?(lifted?.113:dog?-.018:.016):sit?(rag?.057:.009):dog?.165:.172;
      elbow.x+=side*(front?(lifted?-.024:dog?.021:.019):sit?-.016:.039);
      if(sit&&front&&!lifted)elbow.x+=rag?.018-.052*side:.051;
      const weight=siam?.903:dog?.952:rag?1.031:.969;
      // At full gallop the hock rolls back as the front wrist bears
      // weight on its toes. Keep the ankle tracks and timing unchanged.
      const rollFoot=rag&&run?ramp(.22,.457,front?-stride:stride):0;
      const end=rollFoot?target.copy(paw.position):paw.position;
      if(rollFoot)end.z+=rollFoot*(front?.075:-.133);
      const clasp=rag&&front&&reach;
      skin.limb(shoulder,elbow,weight*(front?.249:.268+.078*seat.value),planted?.218:weight*(front?.189:.196),.099);
      if(planted) {
        const wrist=target.lerpVectors(elbow,paw.position,.584);
        wrist.x-=.038*side;
        skin.limb(elbow,wrist,.211,.189,.054);
        skin.limb(wrist,paw.position,.18,.144,.027);
      } else skin.limb(elbow,end,weight*(front?.197:.188),clasp?.143:weight*(front?.17:.149),.069);
      if(!front) {
        const stifle=seat.value*(siam?.032:rag?.188:.028);
        const kneeX=elbow.x+side*stifle-(rag?.045*seat.value:0);
        skin.volume(kneeX,elbow.y+(rag?.388:.273)*seat.value,elbow.z-.097,
          fromSeat(.143,siam?.307:rag?.349:.287),fromSeat(.15,siam?.537:rag?.518:.527),
          fromSeat(.17,siam?.416:rag?.421:.467),.068);
        if(rag&&seat.value>0) {
          // The bent knee sits high against the ribs. The narrower hock
          // folds down over the rear paw and retracts as the cat stands.
          skin.volume(kneeX-.065*side*seat.value,elbow.y+.021*seat.value,elbow.z+.038*seat.value,
            fromSeat(.098,.252),fromSeat(.098,.334),fromSeat(.098,.311),.103);
        }
      }
      const p=paw.position;
      if(!front&&dog) {
        skin.volume(shoulder.x,shoulder.y-.096,shoulder.z+.161,.283,.31,.288,.076);
      }
      if(nails) {
        nails.visible=!lifted&&abs(paw.rotation.x)<.32;
        // The toes remain under the limb as it swings through a stride.
        nails.quaternion.copy(paw.quaternion).invert();
        nails.rotateY(paw.rotation.y);
      }
      pads.visible=lifted;
      pads.scale.setScalar(weight);
      if(clasp) {
        // The pads turn inward with the two wrists during a reach.
        pads.scale.x=.833;
        skin.volume(p.x,p.y,p.z,.168,.244,.195,.034);
        continue;
      }
      if(rag&&!lifted) {
        ragdollPaw(skin,end,paw.rotation.y,front,small);
        continue;
      }
      skin.volume(p.x,p.y,p.z,weight*(lifted?.231:dog?.201:.21),lifted?.244:.196,lifted?.195:.224,.061);
      if(!small&&!lifted)for(const toe of dog?[-1.5,-.5,.5,1.5]:[-1,0,1]) {
        const dx=(dog?.109:.134)*toe*weight,dz=.207-.021*abs(toe),a=paw.rotation.y;
        skin.volume(p.x+dx*cos(a)+dz*sin(a),p.y+.003,p.z+dz*cos(a)-dx*sin(a),
          (dog?.077:.093)*weight,dog?.168:.187,.136,.019);
      }
    }
    skin.finish();
    paintSkin(id,rig);
    return {rebuild,bounce,high:walking||stretch};
  };
}

