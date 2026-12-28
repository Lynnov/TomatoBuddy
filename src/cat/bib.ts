// The markings are defined in spine / paw space. A paw can wave or stretch
// without the spot being projected onto the tummy behind it.
export const bib = `
  uniform vec3 chin, spine, shoulderL, shoulderR, footL, footR, hip, tailEnd;
  uniform float seated;

  float feather(float d) { return smoothstep(-.051,.051,d); }
  float roundedJoin(float a, float b, float radius) {
    float h = max(0.,radius-abs(a-b));
    return max(a,b)+h*h/(4.*radius);
  }
  float occlusion(vec3 dir, float radius, vec3 N) {
    float d = max(.001,length(dir));
    float facingLight = smoothstep(-.71,.85,dot(dir/d,N));
    return (1.-smoothstep(.6,1.92,d/radius)) * (.29+.71*facingLight);
  }

  vec3 coatPattern(vec3 p, vec3 n, float nap) {
    vec3 d = p-spine;
    float x = d.x, y = d.y, z = d.z;
    float w = .024*sin(8.*y-5.*z)+.011*sin(21.*x+11.*z)+.007*sin(38.*y-34.*x)+nap*.059;

    // Dark saddle high over the right shoulder, with a low patch on the left.
    float border = .06 + .263*x + .347*y - z + w;
    float right = -roundedJoin(.758-p.x-.033*sin(6.*z),.316-y-.555*(p.x-.8),.189);
    float left = .239-length((d-vec3(-.957,.118,.319))*vec3(.885,1.,.877));
    float rump = -roundedJoin(.642-p.x-.058*sin(8.*y),.514+y-.278*x+.151*z,.263);
    float side = roundedJoin(right,rump,.188);
    float frontEdge = .336+z-.32*y-.117*sin(3.*y);
    float bib = smoothstep(.44,.785,-x)*smoothstep(.021,.476,frontEdge);
    // The white bib continues around the left shoulder to the nape.
    float shawl = smoothstep(.318,.524,y-.69*(x+.724)+.085*z+w);
    shawl *= smoothstep(.07,.32,-x)*smoothstep(-1.,-.42,z+.62*y);
    float saddle = feather(roundedJoin(border,seated*2.-2. + side+w,.161));
    saddle = max(saddle*(1.-max(bib,shawl)*seated),seated*.75*feather(left+w));
    // The shoulders sit behind the paws even when waving or hugging.
    saddle *= 1.-smoothstep(.794,1.023,z);
    // The white ruff shades into the gingery mantle under the jaw.
    float throat = y+.334*z-.054*smoothstep(.478,.777,z);
    saddle *= 1.-.87*seated*smoothstep(.846,1.041,throat+w*.42)*smoothstep(-.473,.07,z);
    float socks = 1.-smoothstep(.16,.37,p.y);
    saddle *= 1.-socks * max(1.-seated, smoothstep(.18,.54,z)*(1.-smoothstep(.56,.88,abs(x))));

    // Back spot, diagonal shoulder dab, lower stripe over the haunch.
    float back = .376-length(vec2(x+.299-.487*(y-.837),1.479*(y-.873-.064*z+.084*x)));
    float tip = .18-length((d-vec3(.018,.775,-.82))*vec3(1.34,1.32,.46));
    float taper = .08+max(0.,y-.731)*.269;
    float fleck = taper-length(vec2((x+.516)*1.21,(y-.651)*.654));
    back = roundedJoin(max(back,tip),fleck,.108);
    // A narrow continuation across the crest follows the upper back.
    float ridge = min(.168-abs(x-.106-.256*(.794-y)),.179-abs(z+.798+.879*(.773-y)));
    ridge = min(ridge, min(.976-y,min(y-.568,x+.127)));
    back = roundedJoin(back,ridge,.24);
    back = min(back,-.34-z);
    saddle = max(saddle,feather(back+w));
    float tabby = .102-abs(y-.378+.644*z-.089*x);
    tabby = -roundedJoin(-tabby,max(.747-x,-z-.122-.41*(x-.894)),.166);
    float rear = smoothstep(.17,1.16,-p.z);
    float rise = .239+.019*rear+.11*max(0.,-p.z-.63)+.045*smoothstep(.82,1.18,-p.z);
    float band = .049+.078*rear+.139*smoothstep(.892,1.27,-p.z)-abs(p.y-rise-(1.-seated)*.166);
    float haunch = .551-length(vec2(.957*(x-.745),.934*(y+.583)));
    band = -roundedJoin(-band,max(.514-p.x+.13*abs(.41-p.y),p.z-.228+.314*(1.133-p.x)),.169);
    band = min(band,haunch+.307-.386*rear);
    float lower = min(.775-.921*(x-.366)-p.y,min(x-.368,-p.z-1.11-.262*abs(p.y-.447)));
    band = roundedJoin(band,lower,.208);
    band = roundedJoin(band,min(.442-p.y,min(-p.z-.94,x-.408))-.068,.148);
    saddle = max(saddle,feather(band+w+.038)*seated);
    float amber = feather(max(back,max(tabby,band))+w);
    vec3 cream = vec3(.988,.906,.828);
    vec3 apricot = vec3(.879,.626,.399);
    vec3 base = mix(cream, mix(vec3(.36,.294,.277),apricot,amber),saddle);
    float warm = smoothstep(.563,.991,p.x)*smoothstep(-.73,.15,p.z);
    base += vec3(.076,.067,.052)*saddle*(1.-amber)*warm;
    vec3 spot = mix(shoulderR,footR,.351) + vec3(.112,.045,.246);
    vec3 daub = p-spot;
    float curl = smoothstep(-.085,.237,daub.x)*seated*(1.-smoothstep(.553,.899,footR.y));
    daub.x -= .085*curl;
    daub.y -= .111*curl*(1.-smoothstep(-.2,.045,daub.z));
    daub.z += .183*curl;
    float biscuit = .18 - length(daub*vec3(1.185,.896,.502));
    base = mix(base,vec3(.911,.69,.474),feather(biscuit+.55*w));

    // Contact shadows are tied to animated joints, including the underside of
    // the jaw and the two front paws. Keep a little warm bounced light in them.
    float head = occlusion((chin-p)*vec3(.89,1.,.96),.855,n);
    float jaw = (1.-smoothstep(.805,1.224,length((chin-p)*vec3(.759,1.,.719))));
    float cavity = occlusion(tailEnd-p,.342,n);
    float arms = 0.;
    vec3 a = mix(shoulderL,footL,.463)-p;
    vec3 b = mix(shoulderR,footR,.463)-p;
    arms += occlusion(a,.325,n)+occlusion(b,.325,n);
    arms += occlusion(footL-p,.236,n)+occlusion(footR-p,.236,n);
    float lap = occlusion((hip-p)*vec3(.81,1.,.97),.808,n);
    float ao = min(.71,.334*head+.196*jaw+.617*cavity+.305*arms+.241*lap);
    vec3 chest = p - mix(shoulderL,shoulderR,.5);
    float split = 1.-smoothstep(.002,.067,abs(chest.x+.055));
    float bridge = 1.-smoothstep(.181,.86,p.y);
    ao += .274*split*seated*bridge*smoothstep(.425,.738,p.z);
    vec3 nearPaw = abs(p.x-footL.x) < abs(p.x-footR.x) ? p-footL : p-footR;
    float groove = abs(abs(nearPaw.x)-.067-.042*nearPaw.y);
    float toes = (1.-smoothstep(.0,.014,groove)) * smoothstep(.187,.256,nearPaw.z);
    ao += .079*toes*(1.-smoothstep(-.012,.151,nearPaw.y));
    float floor = (1.-smoothstep(-.015,.089,p.y))*.199;
    float bibLight = (1.-saddle)*seated*smoothstep(.63,.843,p.z)*bridge;
    base += vec3(.032,.039,.052)*bibLight;
    return base * (1.-vec3(.74,.936,1.128)*(ao+floor));
  }`;
