import { ragdollMouth } from './breed';

// Bend the ends of whisker-adjacent fur away from the ground. Applied
// to every layer of the ragdoll jaw, including the moving surface nap.
export const brushFloor = `
  vec3 brushFloor(vec3 p) {
    vec3 up=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
    float gap=max(0.,.23-dot(up,p)-modelMatrix[3].y);
    return p+up*gap*gap/(gap+.161);
  }
`;

// Flow fields in the moving surface's own coordinates. Both the down and
// the guard strands sample these directions. Lengths use the sculpt grid.
export const companionGroom = `
  #if defined(RAGDOLL) && defined(PORTRAIT)
    ${brushFloor}
  #endif
  float pulse(float x) {return exp(-x*x);}
  float interval(float a,float b,float x){return 1.-smoothstep(a,b,x);}
  #if defined(TORSO) && defined(RAGDOLL)
    // The ruff starts at the chest, in front of both forearms. Locks
    // follow the shoulder height and shorten as the cat drops into a crouch.
    float ruff(vec3 q) {
      float reach=smoothstep(.224,.622,q.z-spine.z);
      float hem=1.159+.848*abs(q.x-.116);
      vec3 paw=q.x<0.?footL:footR;
      float clear=1.-smoothstep(.32,.87,paw.y)*interval(.29,.56,distance(q,paw));
      return seated*clear*reach*smoothstep(hem-.061,hem+.283,q.y)*
        (1.-smoothstep(1.78,2.31,q.y));
    }
  #endif
  vec3 style(vec3 p,vec3 n,out float density) {
    float u=abs(p.x),side=sign(p.x);
    vec3 grain=sin(p.zxy*.079+p.yzx*.052)+.63*sin(p.yzx*.138+p*.113);
    vec3 combed;
    float span,loft;
    float wave=.068;
    density=1.;
    #ifdef PORTRAIT
      float v=166.-p.y;
      vec2 d=(vec2(u,v)-orbit.xy)/orbit.zw;
      d.y+=tilt*d.x/orbit.w;
      float front=smoothstep(-42.,93.,p.z);
      float eye=length(d);
      float cheek=smoothstep(26.,123.,u)*pulse((v-195.)/72.);
      float jaw=smoothstep(200.,277.,v);
      float brow=interval(82.,175.,v);
      // Hair radiates around the eye rather than crossing the lid.
      vec3 orbitFlow=vec3(side*(d.x+.43),-1.12*d.y,-.33);
      vec3 face=vec3(p.x*.0138,1.03*brow-.033*(v-176.),-.73);
      face.y+=cheek*.394;
      face=mix(face,orbitFlow,.787*interval(1.1,1.92,eye));
      combed=mix(vec3(.007*p.x,-1.,-.33),face,front);
      combed=mix(combed,vec3(.004*p.x,-1.6,-.42),.792*jaw);
      float whiskerPad=interval(27.,76.,u)*front;
      #ifdef DACHSHUND
        float wet=length(vec2(.72*u,v-242.));
        float lip=v-(282.+.713*u-.01194*u*u);
        float mouth=max(max(-lip-3.,v-337.+83.*pow(min(1.,u/86.),1.81)),u-88.);
        density=mix(1.,smoothstep(25.,38.,wet)*smoothstep(.2,9.1,mouth),front);
        span=11.7+4.1*cheek+2.9*brow;
        loft=3.95;
        combed=mix(combed,vec3(.94*p.x,-11.,-30.),front*pulse((v-244.)/44.));
        combed=mix(combed,vec3(side*.61,1.,-.581),front*pulse((v-106.)/25.)*pulse((u-56.)/24.));
      #else
        #if defined(SIAMESE)
          float muzzle=216.;
          span=15.+3.7*cheek+8.*brow;
          loft=4.1+3.6*brow;
        #elif defined(RAGDOLL)
          float muzzle=float(${ragdollMouth.nose});
          whiskerPad=interval(45.,81.,u)*front;
          density*=1.-.545*whiskerPad*pulse((v-227.)/33.);
          float fringe=cheek*smoothstep(49.,138.,u);
          float mane=smoothstep(183.,253.,v);
          float temple=pulse((v-103.)/51.)*smoothstep(25.,103.,u);
          float forehead=smoothstep(12.,48.,u)*interval(47.,143.,v);
          combed=mix(combed,vec3(side*1.361,-.365,-.436),.744*fringe);
          combed=mix(combed,vec3(side*.998,1.262,-.317),.61*temple);
          combed=mix(combed,vec3(.0056*p.x,-1.25,.27),mane);
          combed=mix(combed,vec3(.042*p.x,-.37,-.286),whiskerPad*pulse((v-218.)/39.));
          span=11.3+11.*fringe+25.*mane+5.7*temple+5.1*forehead;
          loft=4.3+6.5*fringe+7.1*mane+3.*temple+3.1*forehead;
          wave=.072;
        #else
          float muzzle=199.;
          span=12.9+7.7*cheek+9.*brow+11.*jaw;
          loft=3.9+2.1*cheek+2.7*brow+6.1*jaw;
        #endif
        float wet=length(vec2(.71*u,v-muzzle));
        #ifdef RAGDOLL
          // Keep short hairs off the upturned tips as the head moves.
          float w=float(${ragdollMouth.width});
          float t=min(1.,u/w);
          float arc=float(${4*ragdollMouth.arch})*t*(1.-t)-float(${ragdollMouth.lift})*t*t;
          float lip=abs(v-(float(${ragdollMouth.join})+arc));
          float mouth=max(lip,u-w);
        #else
          float lip=abs(v-(muzzle+23.+.75*u-.0178*u*u));
          float mouth=max(lip,u-40.);
        #endif
        density*=mix(1.,smoothstep(9.,17.,wet)*smoothstep(1.12,8.4,mouth),front);
      #endif
      float detail=smoothstep(1.103,1.532,eye);
      density*=mix(1.,smoothstep(1.137,1.386,eye),front);
      float shortCoat=1.-.664*whiskerPad*pulse((v-217.)/47.);
      density*=1.-.684*whiskerPad*pulse((v-222.)/47.);
      #ifdef SIAMESE
        density*=1.-.947*whiskerPad*pulse((v-237.)/35.);
      #endif
      span*=mix(1.,.192+.808*detail,front)*shortCoat;
      loft*=mix(1.,.281+.719*detail,front)*shortCoat;
    #elif defined(EAR)
      #ifdef DACHSHUND
        combed=vec3(.003*p.x,-1.91,.002*p.z);
        span=28.9;
        loft=3.8;
        wave=.073;
      #else
        float cup=smoothstep(.16,.52,n.z)*interval(.43,.663,uv.y);
        combed=mix(vec3(.006*p.x,1.,-.5),vec3(-.014*p.x,.52,.31),cup);
        float trim=1.-.737*cup;
        span=10.6*trim;
        loft=4.81*trim;
        density=.942-.719*cup;
        #ifdef RAGDOLL
          float tips=interval(.139,.38,uv.y);
          span+=(7.4+tips*8.49)*(1.-.771*cup);
          loft+=(2.31+tips*2.73)*(1.-.892*cup);
          wave=.138;
          combed+=vec3(.384*sign(n.x)+.593*clamp(p.x/28.,-1.,1.),.014,.073)*tips;
        #endif
        #ifdef SIAMESE
          span*=.826;
          loft*=.693;
        #endif
      #endif
    #elif defined(TORSO)
      vec3 q=p/170.;
      vec3 foot=q.x<0.?footL:footR;
      vec3 shoulder=q.x<0.?shoulderL:shoulderR;
      vec3 limb=foot-shoulder;
      float a=clamp(dot(q-shoulder,limb)/max(.001,dot(limb,limb)),0.,1.);
      float sleeve=interval(.18,.369,distance(q,shoulder+limb*a));
      float toes=smoothstep(.104,.345,q.y)*smoothstep(.143,.334,distance(q,foot));
      float bib=smoothstep(.06,.729,q.z-spine.z);
      float thigh=interval(.11,.69,abs(q.z+.25))*interval(1.,1.37,q.y);
      combed=vec3(1.034*q.x,-1.132,-.617);
      combed=mix(combed,vec3(-.33*q.x,-1.81,-.47),thigh*.53);
      #ifdef DACHSHUND
        float saddle=interval(.457,1.305,q.z);
        combed=mix(combed,vec3(.174*q.x,-.724,-2.17),saddle*smoothstep(.382,.819,q.y));
        float forearm=sleeve*interval(.26,.71,abs(q.z-1.12));
        combed=mix(combed,vec3(q.x*.689,-1.151,-.474),forearm);
        span=17.3+3.3*bib;
        wave=.039;
        loft=4.029;
      #elif defined(RAGDOLL)
        float chest=ruff(q);
        float plume=sin(19.*q.x-.81*sin(8.*q.y+3.*q.z)+1.19*q.y);
        vec3 locks=vec3(1.142*q.x-.329*plume,-1.339,.344-.649*abs(q.x));
        combed=mix(combed,locks,chest);
        span=24.3+34.*chest+11.1*thigh;
        loft=9.3+13.81*chest+3.8*thigh;
        wave=.091;
      #elif defined(SIAMESE)
        span=17.4+8.6*bib;
        loft=4.86;
      #else
        span=21.9+7.1*bib;
        loft=6.1;
      #endif
      sleeve*=1.-.937*smoothstep(.89,1.364,q.y);
      #ifdef RAGDOLL
        sleeve*=1.-chest;
      #endif
      combed=mix(combed,limb+vec3(.16*q.x,-.163,.021),sleeve);
      combed=mix(vec3(.085*side,-.93,.261),combed,toes);
      span=mix(5.2,span*(1.-.263*sleeve),toes);
      loft=mix(1.87,loft*(1.-.28*sleeve),toes);
      #ifdef RAGDOLL
        float mitt=interval(.282,.524,q.y)*smoothstep(-.227,.021,q.z-foot.z);
        span=mix(span,4.28,mitt);
        loft=mix(loft,1.83,mitt);
        combed=mix(combed,vec3(.033*side,-1.,.438),mitt);
      #endif
      density=smoothstep(.007,.065,q.y);
    #else
      combed=comb+vec3(0.,-.289,.0);
      span=16.6;
      loft=5.5;
      #ifdef RAGDOLL
        float free=interval(-.72,.41,-comb.y);
        combed=comb+vec3(-.028,-.131-.119*free,.024);
        float crown=smoothstep(.126,.721,comb.y);
        combed.y*=1.-.612*crown;
        #ifdef RAGDOLL_PLUME
          span=23.-8.*crown;
          loft=5.2-1.6*crown;
          wave=.02;
        #else
          span=56.-23.*crown;
          loft=11.4-3.78*crown;
          wave=.041;
        #endif
      #elif defined(SNOW)
        span=25.7;
        loft=7.089;
      #elif defined(DACHSHUND)
        span=mix(11.6,3.87,smoothstep(.613,.837,uv.y));
        loft=1.784;
      #endif
      density=smoothstep(.001,.055,p.y/170.);
    #endif
    // Correlated waves give neighbouring strands a common bend. Individual
    // shaft widths and flyaways are added in the guard vertex shader.
    combed+=grain*wave;
    vec3 tangent=combed-n*dot(n,combed);
    tangent/=max(.363,length(tangent));
    float lock=sin(.233*p.x+.091*p.y+.172*p.z+1.285*grain.x);
    vec3 fur=(tangent*span+n*loft)*(1.+.116*lock+.054*grain.y);
    #if defined(RAGDOLL) && defined(TORSO)
      // The longer hairs can cross a crease without following the skin
      // of the arm into it. Keep their tips in front of the chest.
      vec3 fall=normalize(combed)*span;
      fall.z=max(fall.z,.34*loft)+.5*loft;
      fall.x+=n.x*.59*loft;
      fall.y-=.325*loft;
      fur=mix(fur,fall,chest*.874);
    #endif
    #if defined(RAGDOLL) && defined(PORTRAIT)
      float points=smoothstep(237.,276.,v)*smoothstep(-48.,63.,p.z);
      float ruffEdge=smoothstep(99.,147.,u)*smoothstep(168.,205.,v);
      fur=mix(fur,vec3(14.*side+3.*grain.x,-29.-6.*grain.z,4.),ruffEdge*.947);
      vec3 drape=vec3(p.x*.158+3.4*grain.x,-33.-6.2*grain.y,11.8+2.1*grain.z);
      fur=mix(fur,drape,points*.921);
    #endif
    #ifdef TAIL
      // Carry the flow around the rounded end. Projecting it entirely
      // onto the tangent plane would produce a pinched rosette at the cap.
      float cap=smoothstep(-.01,.93,dot(n,comb));
      fur=mix(fur,(comb+vec3(0.,-.207,0.))*span*.498+n*loft*.49,cap);
    #endif
    return density*fur;
  }
`;

// Colours here are display swatches. Broad warm bounce light keeps the
// cream chests readable, while each individual fibre catches a narrow glint.
export const companionLight = `
    vec3 warm=vec3(1.,.945,.897);
    vec3 sky=vec3(.881,.934,1.);
    float dark=1.-smoothstep(.437,.857,paint.r);
    float key=dot(N,normalize(vec3(-.298,.831,.562)));
    float diffuse=smoothstep(-.856,.941,key);
    float edge=pow(1.-clamp(N.z,0.,1.),2.28);
    float sun=dot(N,normalize(vec3(-.53,.527,.664)));
    vec3 bounce=mix(vec3(.759,.681,.63),vec3(.988,.984,.997),diffuse);
    bounce=mix(bounce,vec3(.774+.21*diffuse),.45*dark);
    vec3 col=paint*bounce;
    float gloss=pow(max(0.,sun),6.);
    vec3 trim=mix(vec3(.842,.913,1.),vec3(1.,.923,.854),smoothstep(-.53,.64,-N.x));
    float horizon=smoothstep(-.73,.13,N.y);
    float back=pow(max(0.,dot(N,normalize(vec3(.51,.736,-.487)))),2.1);
    #ifdef PORTRAIT
      float v=166.-point.y;
      float frontal=smoothstep(23.,116.,point.z);
      float pads=exp(-.00093*pow(abs(abs(point.x)-22.),2.)-.0011*pow(abs(v-216.),2.))*frontal;
      #ifndef DACHSHUND
        // Warm scattered light up from the muzzle and under the chin.
        float jaw=smoothstep(203.,271.,v);
        float beneath=.41+.53*smoothstep(.14,.844,N.z);
        vec3 cream=mix(vec3(.882,.832,.817),vec3(.944,.899,.89),beneath);
        col=mix(col,paint*cream,(1.-dark)*jaw*.712);
        col+=paint*vec3(.016,.028,.036)*pads*(1.-dark);
        #ifdef RAGDOLL
          float collar=smoothstep(195.,266.,v);
          float satin=(1.-smoothstep(44.,86.,abs(point.x)))*smoothstep(176.,211.,v)*frontal;
          nap*=1.-.661*satin;
          col+=paint*vec3(.047,.049,.058)*satin*exp(-.0023*pow(abs(v-241.),2.));
          col*=vec3(1.)-vec3(.068,.072,.085)*collar-vec3(.021,.037,.045)*pads;
        #endif
        col+=vec3(.018,.013,.01)*(1.-dark)*exp(-.00027*pow(abs(v-164.),2.));
        #ifdef SIAMESE
          col*=vec3(.955,.893,.838)+vec3(.052,.093,.142)*(1.-dark);
        #endif
      #else
        col*=1.-.172*smoothstep(123.,283.,v)*dark;
        col+=sky*.083*exp(-.0009*pow(abs(v-187.),2.))*frontal*dark;
        col+=sky*gloss*dark*.099;
      #endif
      float upper=1.-smoothstep(108.,174.,v);
      col+=sky*dark*(.052*upper*diffuse+.018*gloss);
      #ifdef SNOW
        col*=1.-.046*upper-.057*pads;
      #endif
    #endif
    #ifdef TORSO
      float ground=1.-smoothstep(.014,.268,point.y/170.);
      col*=1.-.068*ground;
      #ifdef RAGDOLL
        float sock=1.-smoothstep(.14,.382,point.y/170.);
        col*=1.-.024*ground;
        float foreleg=smoothstep(.158,.633,point.z/170.)*(1.-smoothstep(.663,1.134,point.y/170.));
        col=mix(col,paint*vec3(.983,.991,1.),foreleg*(.597+.191*sock));
        col+=vec3(.012,.016,.019)*foreleg;
        nap*=1.-.375*max(sock,foreleg);
        // The two shallow clefts between three toes are narrower than
        // the surface grid. Follow the planted paw in its own coordinates.
        vec3 paw=point.x<0.?footL:footR;
        vec3 delta=point/170.-paw;
        float ahead=delta.z+.061*sign(paw.x)*delta.x;
        float split=abs(delta.x-.061*sign(paw.x)*delta.z)-.058;
        float crease=exp(-9642.*split*split)*smoothstep(.19,.324,ahead);
        crease*=1.-smoothstep(.269,.343,point.y/170.);
        col*=1.-.109*crease-.009*sock*(1.-ground);
        edge*=1.-.734*sock;
        back*=1.-.527*sock;
      #endif
      col*=vec3(.984,.968,.951)+dark*vec3(.039,.04,.037);
      #if defined(RAGDOLL) || defined(SNOW)
        // The floor and the adjacent warm coat add a little colour to shadows.
        col=mix(col,col*vec3(1.,.978,.938),1.-diffuse);
      #endif
      #ifdef DACHSHUND
        col+=sky*(.085*pow(top,5.)+.019*gloss)*dark;
      #endif
      #ifdef SIAMESE
        col=mix(col,col*vec3(.865,.784,.738),dark);
      #endif
    #endif
    #ifdef EAR
      col+=sky*gloss*dark*.029;
      #ifdef RAGDOLL
        nap*=.557;
        col+=trim*.058*smoothstep(68.,121.,point.y);
      #endif
      #ifdef DACHSHUND
        col*=vec3(.965,.954,.937);
        col+=sky*.022*gloss;
      #endif
    #endif
    #ifdef TAIL
      #if defined(SIAMESE) || defined(RAGDOLL)
        col*=vec3(.908,.869,.851);
        col*=.824+.217*smoothstep(-.809,.676,N.y);
        #ifdef RAGDOLL
          col+=vec3(.109,.104,.101)*smoothstep(.34,.901,N.y);
        #endif
      #endif
    #endif
    #if defined(TAIL) && defined(SNOW)
      col*=vec3(.944,.924,.913);
      edge*=.286;
      back*=.391;
    #elif defined(TAIL)
      edge*=.62;
      back*=.639;
    #endif
    col+=trim*(.084*back+edge*(.047+.179*horizon))*(1.-.648*dark);
    col+=sky*(.034*gloss+.052*edge)*dark;
    float pale=smoothstep(.815,.994,paint.r);
    #ifdef GUARD
      // Individual shafts go from occluded roots through a bright bend
      // to a translucent tip. Flyaways are sparse rather than a hard outline.
      float fiber=variation.z-.505;
      float glint=pow(variation.z,5.);
      float reflection=sin(height*3.1415926)*glint;
      float glimmer=smoothstep(.682,.998,variation.z);
      #if defined(PORTRAIT)
        float sharp=.356;
      #elif defined(EAR)
        #ifdef RAGDOLL
          float sharp=.291;
        #else
          float sharp=.392;
        #endif
      #else
        #if defined(TAIL) && defined(RAGDOLL)
          float sharp=.584;
        #else
          float sharp=.496;
        #endif
      #endif
      col+=warm*sharp*(fiber*(.388-.201*pale)+.204*reflection+.086*height-.071);
      col+=vec3(.113,.128,.157)*(glimmer-.219)*sharp;
      col+=trim*edge*(.103+.168*height)*horizon;
      float alpha=(.421+.173*variation.y+.071*edge)*density*(1.-.337*height);
      alpha*=.726+.271*smoothstep(.04,.8,N.z);
      #ifdef TORSO
        alpha*=.336+.664*smoothstep(.163,.338,point.y/170.);
        #ifdef RAGDOLL
          col=mix(col,paint*vec3(.945,.935,.951),sock*.483);
        #endif
      #endif
      #ifdef PORTRAIT
        alpha*=.32+.639*smoothstep(.37,.93,density);
      #endif
      gl_FragColor=vec4(col,alpha);
    #elif defined(FUZZ)
      float thick=smoothstep(-.18,.38,nap+.24*strand.y+.211-.614*height);
      float alpha=density*(.214+.263*edge)*thick*(1.-.33*height);
      col+=vec3(.962,.887,.856)*(nap*(.436-.201*pale)+.061*strand.y+.037*height);
      gl_FragColor=vec4(col,alpha);
    #else
      col+=vec3(.961,.932,.912)*(nap*(.417-.209*pale)+.039*strand.y);
      gl_FragColor=vec4(col,1.);
    #endif
`;
