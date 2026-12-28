// The markings are defined in spine / paw space. A paw can wave or stretch
// without the spot being projected onto the tummy behind it.
export const bib = `
  uniform vec3 chin, spine, shoulderL, shoulderR, footL, footR, hip, tailEnd;
  uniform float seated;

  float feather(float d) { return smoothstep(-.035,.035,d); }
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
    float border = .037 + .287*x + .303*y - z + w;
    float right = -roundedJoin(.798-p.x-.057*sin(6.*z),.291-y-.503*(p.x-.8),.141);
    float left = .239-length((d-vec3(-.957,.118,.319))*vec3(.885,1.,.877));
    float rump = -roundedJoin(.641-p.x-.059*sin(8.*y),.438+y-.263*x+.172*z,.211);
    float side = roundedJoin(right,rump,.188);
    float frontEdge = .336+z-.32*y-.117*sin(3.*y);
    float bib = smoothstep(.44,.785,-x)*smoothstep(.021,.476,frontEdge);
    // The white bib continues around the left shoulder to the nape.
    float shawl = smoothstep(.318,.524,y-.69*(x+.724)+.085*z+w);
    shawl *= smoothstep(.07,.32,-x)*smoothstep(-1.,-.42,z+.62*y);
    float saddle = feather(roundedJoin(border,seated*2.-2. + side+w,.161));
    saddle = max(saddle*(1.-max(bib,shawl)*seated),seated*.75*feather(left+w));
    // The shoulders sit behind the paws even when waving or hugging.
    saddle *= 1.-smoothstep(.801,1.071,z);
    float socks = 1.-smoothstep(.16,.37,p.y);
    saddle *= 1.-socks * max(1.-seated, smoothstep(.18,.54,z)*(1.-smoothstep(.56,.88,abs(x))));

    // Back spot, diagonal shoulder dab, lower stripe over the haunch.
    float back = .415-length(vec2(x+.349-.414*(y-.837),1.458*(y-.848-.064*z+.084*x)));
    back = min(back,-.34-z);
    saddle = max(saddle,feather(back+w));
    float tabby = .114-abs(y-.341+.661*z-.086*x);
    tabby = -roundedJoin(-tabby,max(.742-x,-z-.054-.41*(x-.894)),.166);
    float rear = smoothstep(.17,1.16,-p.z);
    float rise = .239+.056*rear+.141*max(0.,-p.z-.63);
    float band = .092+.158*rear-abs(p.y-rise-(1.-seated)*.166);
    float haunch = .551-length(vec2(.957*(x-.745),.934*(y+.583)));
    band = -roundedJoin(-band,max(.432-p.x-.137*(.28-p.y),p.z-.182+.437*(1.133-p.x)),.219);
    band = min(band,haunch+.315-.433*rear);
    float amber = feather(max(back,max(tabby,band))+w);
    vec3 cream = vec3(.988,.906,.828);
    vec3 apricot = vec3(.861,.608,.389);
    vec3 base = mix(cream, mix(vec3(.36,.294,.277),apricot,amber),saddle);
    float warm = smoothstep(.563,.991,p.x)*smoothstep(-.73,.15,p.z);
    base += vec3(.076,.067,.052)*saddle*(1.-amber)*warm;
    vec3 spot = mix(shoulderR,footR,.351) + vec3(.105,.037,.287);
    float biscuit = .19 - length((p-spot)*vec3(1.025,.93,.67));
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
    float ao = min(.70,.301*head+.164*jaw+.604*cavity+.284*arms+.218*lap);
    vec3 chest = p - mix(shoulderL,shoulderR,.5);
    float split = 1.-smoothstep(.002,.075,abs(chest.x+.055));
    float bridge = 1.-smoothstep(.181,.86,p.y);
    ao += .319*split*seated*bridge*smoothstep(.425,.738,p.z);
    vec3 nearPaw = abs(p.x-footL.x) < abs(p.x-footR.x) ? p-footL : p-footR;
    float groove = abs(abs(nearPaw.x)-.067-.042*nearPaw.y);
    float toes = (1.-smoothstep(.0,.014,groove)) * smoothstep(.187,.256,nearPaw.z);
    ao += .129*toes*(1.-smoothstep(-.012,.151,nearPaw.y));
    float floor = (1.-smoothstep(-.025,.097,p.y))*.201;
    float bibLight = (1.-saddle)*seated*smoothstep(.63,.843,p.z)*bridge;
    base += vec3(.035,.046,.061)*bibLight;
    return base * (1.-vec3(.74,.936,1.128)*(ao+floor));
  }`;
