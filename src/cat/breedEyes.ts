// The lid opening is an almond. A round, independently moving iris sits
// behind it. All radii are in the tangent plane of a single eye. +Y is up.
export const cornea = `
  varying vec2 lens;
  varying vec3 facing;
  uniform vec2 gaze, pupilSize;
  uniform vec3 gem;
  uniform float blink, side;
  float square(float x){return x*x;}
  float ellipse(vec2 p,vec2 centre,vec2 size){
    vec2 d=(p-centre)/size;
    return dot(d,d);
  }
  void main() {
    vec2 q=lens;
    float r=length(lens);
    // Undo the lid contour before measuring distances on the globe.
    float x=q.x*side;
    q.y=q.y*(1.-.081*x*x+.053*q.y+.051*x-.099*max(0.,-q.y)*(1.-x*x))-(x>0.?-.046:.291)*x*x;
    float top=smoothstep(-.15,.63,q.y);
    float lower=1.-smoothstep(-.87,.18,q.y);
    // Iris intersects both lids. A thin crescent of sclera stays visible
    // at the outer canthus even with the pupil in its central position.
    #ifdef DACHSHUND
      vec2 axes=vec2(.873,1.062);
      vec3 edge=vec3(.152,.052,.024);
      vec3 sky=vec3(.179,.128,.113);
      float depth=.031;
    #elif defined(RAGDOLL)
      vec2 axes=vec2(.973-.012*side,1.04);
      vec3 edge=vec3(.045,.068,.168);
      vec3 sky=vec3(.154,.158,.298);
      float depth=.012;
    #else
      vec2 axes=vec2(.948,1.008);
      vec3 edge=vec3(.043,.109,.223);
      vec3 sky=vec3(.189,.194,.273);
      float depth=.015;
    #endif
    vec2 d=q-gaze;
    #ifdef RAGDOLL
      // A wide iris sits behind both lids. Its outer rim moves less than
      // the pupil when the kitten turns to look up.
      vec2 uv=(q-gaze*vec2(.562,.59)-vec2(-.033+side*.007,depth))/axes;
    #else
      vec2 uv=(d-vec2(0.,depth))/axes;
    #endif
    float rho=length(uv);
    float theta=atan(uv.y,uv.x);
    float fibres=.57*sin(63.*theta+.92*sin(21.*theta)+3.3*rho)
      +.36*sin(96.*theta-13.*rho+4.1*sin(theta*14.))
      +.49*cos(47.*theta+.85*sin(113.*theta)+5.*rho);
    float lobes=.67*sin(24.*theta+rho*3.)+.33*cos(38.*theta-rho*8.);
    #ifdef RAGDOLL
      // Scatter shorter, interrupted fibres behind the cornea. Shifting
      // the phase on one side keeps the irises from reading as copies.
      float ripple=1.52*sin(31.*theta+43.*rho+side)+.68*sin(82.*theta-5.*rho);
      fibres=.491*fibres+.314*sin(48.*theta+ripple+side*3.66)+.102*sin(99.*theta+61.*rho);
      lobes*=.66;
    #endif
    float sun=smoothstep(-.64,.894,-uv.y+.181*uv.x);
    float band=smoothstep(.56,.827,rho+.028*lobes);
    float caustic=exp(-30.*square(rho-.801))*lower;
    vec3 iris=mix(edge,gem,.273+.248*band+.476*sun);
    iris+=vec3(.81,.978,1.)*(.137*caustic+.088*fibres+.039*lobes+.045*sin(16.*theta+19.*rho))*band;
    iris-=.179*gem*(1.-smoothstep(.448,.736,rho));
    iris=mix(iris,edge*.67,smoothstep(.872,.985,rho));
    vec3 sclera=mix(vec3(.343,.218,.207),vec3(.944,.891,.893),.546+.318*lower);
    iris=mix(iris,sclera,smoothstep(.957,1.026,rho));
    // The top lid casts a soft shadow over the globe, including the white.
    iris*=1.-.595*smoothstep(.145,.891,q.y+.242*q.x*q.x);
    float pupil=length((d-vec2(-side*.042,.072))/pupilSize);
    float horizon=1.-smoothstep(-.041,.034,q.y+.14+.046*q.x*q.x-.019*q.x);
    #ifdef RAGDOLL
      horizon=1.-smoothstep(-.094,.082,q.y+.116-.049*q.x*q.x-.125*q.x+.016*side);
      iris*=1.-.257*smoothstep(.056,.438,q.y);
      iris+=vec3(.011,.014,.017)*lower*band;
      iris+=vec3(.031,.042,.062)*(fibres+.48*lobes)*band*lower;
      iris*=1.-.191*smoothstep(.787,.946,r);
      iris+=vec3(.062,.086,.161)*smoothstep(.03,.47,q.y)*(1.-top*.28);
    #endif
    vec3 ink=mix(vec3(.058,.042,.052),sky*.846,horizon);
    ink+=vec3(.029,.023,.03)*exp(-12.*square(d.x-.4));
    ink*=1.-(.238+.184*horizon)*smoothstep(.781,1.048,pupil);
    vec3 col=mix(ink,iris,smoothstep(.968,1.036,pupil));
    // A curved studio window on the convex surface. Its reflection moves
    // only a fraction as far as a change of gaze behind the cornea.
    vec2 w=q-vec2(.198+.22*gaze.x-.118*side,.429);
    #ifdef RAGDOLL
      w.y-=.098+.055*side+.163*w.x;
      w.x+=.041+.016*side+.139*w.y;
      w.y*=1.-.034*side;
    #else
      w.x+=.074*w.y;
    #endif
    float glass=exp(-2.42*square(q.x+.143)) * smoothstep(.066,.386,q.y+.034*q.x*q.x);
    float shade=smoothstep(.279,.83,q.y);
    float softbox=(1.-smoothstep(.179,.302,abs(q.x+.149)))*(1.-smoothstep(.194,.237,abs(q.y-.389)));
    float fleck=exp(-ellipse(q,vec2(.372,.153),vec2(.126,.058)));
    col+=vec3(.132,.083,.038)*fleck+.058*softbox;
    float scene=(1.-smoothstep(.09,.141,abs(q.x-.368-.143*q.y)))*smoothstep(.101,.202,q.y);
    col+=vec3(.145,.164,.203)*scene*(1.-shade);
    col-=vec3(.042,.046,.059)*smoothstep(.099,.417,q.y)*exp(-20.*square(q.x-.077));
    float moon=1.-smoothstep(.778,1.096,dot(w/vec2(.19,.166),w/vec2(.19,.166)));
    #ifdef RAGDOLL
      vec2 reflectionCoord=w/vec2(.199-.01*side,.162-.004*side);
      float bounce=dot(reflectionCoord,reflectionCoord)+.11*reflectionCoord.x*reflectionCoord.x*reflectionCoord.y;
      moon=1.-smoothstep(.539,1.275,bounce);
      // The upper lid shadows the broad window but leaves the small
      // catchlight crisp. Keep the same light direction in both eyes.
      col-=vec3(.057,.063,.072)*glass+.051*softbox+.077*scene*(1.-shade);
      col+=vec3(.058,.052,.059)*exp(-.78*bounce);
    #endif
    float echo=exp(-ellipse(q,vec2(-.358,.372),vec2(.231,.284)));
    float spot=1.-smoothstep(.58,1.17,ellipse(q,vec2(-.392,.239),vec2(.046,.062)));
    float rim=pow(1.-min(1.,abs(normalize(facing).z)),2.);
    col+=vec3(.124,.127,.148)*glass+.069*vec3(.75,.934,1.)*echo;
    col+=vec3(.093,.113,.147)*rim+.038*exp(-15.4*dot(w,w));
    col*=1.-.334*shade;
    col=mix(col,vec3(.722,.739,.801),moon);
    float flank=1.-smoothstep(.638,1.316,ellipse(q,gaze+vec2(.391,.236),vec2(.136,.291)));
    float panel=exp(-ellipse(q,gaze+vec2(-.396,.211),vec2(.145,.239)));
    float cross=exp(-ellipse(q,gaze+vec2(.378,.232),vec2(.148,.075)));
    col+=vec3(.048,.055,.093)*(flank+1.412*panel);
    col+=vec3(.086,.079,.066)*cross;
    #ifdef RAGDOLL
      col-=vec3(.024,.033,.068)*panel+.029*spot;
      col-=vec3(.021,.029,.052)*(1.-side)*.5*moon;
      col+=vec3(.069,.039,.038)*exp(-ellipse(q,vec2(-.522,.344),vec2(.111,.164)));
      col+=vec3(.031,.028,.047)*caustic*(1.-smoothstep(.84,.997,rho));
      float flint=exp(-ellipse(q,vec2(-.483+.083*side,.351+.001*side),vec2(.118,.084)));
      col+=vec3(.267,.214,.157)*flint;
      col+=vec3(.164,.151,.137)*exp(-ellipse(w,vec2(.217,-.118),vec2(.067,.091)));
      col-=.162*vec3(.829,.786,.71)*smoothstep(.124,.218,abs(w.x-.062))*moon;
    #else
      col+=vec3(.415,.415,.435)*spot;
    #endif
    float flare=1.-smoothstep(.42,1.27,ellipse(q,gaze+vec2(.504,.296),vec2(.065,.045)));
    #ifdef RAGDOLL
      col+=.065*vec3(.923,.963,1.)*flare;
    #else
      col+=.338*vec3(.923,.963,1.)*flare;
    #endif
    #ifdef RAGDOLL
      col+=vec3(.023,.046,.056)*exp(-127.*square(rho-.761))*lower;
    #else
      col+=vec3(.061,.087,.088)*exp(-246.*square(rho-.721))*lower;
    #endif
    col+=.218*exp(-ellipse(q,vec2(-.366,-.709),vec2(.049,.035)));
    // Lash line is fuller at the top and tapers into a moist lower lid.
    vec3 lash=mix(vec3(.271,.128,.098),vec3(.138,.069,.048),top);
    lash+=vec3(.219,.159,.139)*lower;
    float line=smoothstep(.951-.072*top,.998-.066*top,r);
    col+=vec3(.161,.146,.123)*exp(-544.*square(rho-.996))*smoothstep(.376,.897,x)*(1.-top);
    #ifdef RAGDOLL
      float corner=smoothstep(.791,.936,-x)*(1.-smoothstep(-.427,-.116,q.y));
      col=mix(col,vec3(.462,.316,.279),corner);
      lash=mix(lash,vec3(.138,.066,.063),.426);
      line=smoothstep(.948-.103*top,.993-.075*top,r);
      lash*=1.-.315*top;
    #endif
    col=mix(col,lash,line);
    col+=.139*lower*exp(-4400.*square(r-.941));
    col=mix(col,vec3(.149,.072,.054),smoothstep(.467,.959,blink));
    gl_FragColor=vec4(col,1.);
  }`;
