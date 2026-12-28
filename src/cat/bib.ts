// The markings are defined in spine / paw space. A paw can wave or stretch
// without the spot being projected onto the tummy behind it.
export const bib = `
  uniform vec3 chin, spine, shoulderL, shoulderR, footL, footR, hip, tailEnd;
  uniform float seated;

  float feather(float d) { return smoothstep(-.035,.035,d); }
  float occlusion(vec3 dir, float radius, vec3 N) {
    float d = max(.001,length(dir));
    float facingLight = smoothstep(-.71,.85,dot(dir/d,N));
    return (1.-smoothstep(.6,1.92,d/radius)) * (.29+.71*facingLight);
  }

  vec3 coatPattern(vec3 p, vec3 n, float nap) {
    vec3 d = p-spine;
    float x = d.x, y = d.y, z = d.z;
    float w = .033*sin(8.*y-5.*z)+.016*sin(21.*x+11.*z)+.011*sin(38.*y-34.*x)+nap*.04;

    // Dark saddle high over the right shoulder, with a low patch on the left.
    float border = .03 + .38*x + .34*y - z + w;
    float right = min(p.x-.745+.031*sin(6.*z), y-.227+.721*(p.x-.8));
    float left = min(-p.x-.818-.084*z, .184-abs(y-.128+.155*z));
    float rump = min(p.x-.649+.071*sin(8.*y), -.432-y+.262*x-.181*z);
    float saddle = feather(max(border,seated*2.-2. + max(right,max(left,rump))+w));
    float bib = feather(.39+.43*x+.26*y+.46*z+w)*feather(-x-.584-.26*y+w);
    saddle *= 1.-seated*bib*feather(.17-z);
    // The shoulders sit behind the paws even when waving or hugging.
    saddle *= 1.-smoothstep(.801,1.071,z);
    float socks = 1.-smoothstep(.16,.37,p.y);
    saddle *= 1.-socks * max(1.-seated, smoothstep(.18,.54,z)*(1.-smoothstep(.56,.88,abs(x))));

    // Back spot, diagonal shoulder dab, lower stripe over the haunch.
    float back = .39-length(vec2(x+.269-.17*(y-.5),1.41*(y-.629-.024*z)));
    back = min(back,-.36-z);
    float tabby = .112-abs(y-.38+.61*z-.106*x);
    tabby = min(tabby,min(x-.73,z+.037+.46*(x-.92)));
    float band = .132-abs(y+.778-.115*x+.13*z+.133*z*z);
    band = min(band, min(p.x-.5,.641-z));
    float amber = feather(max(back,max(tabby,band))+w);
    vec3 cream = vec3(.993,.913,.836);
    vec3 apricot = vec3(.896,.645,.416);
    vec3 base = mix(cream, mix(vec3(.36,.294,.277),apricot,amber),saddle);
    vec3 spot = mix(shoulderR,footR,.351) + vec3(.105,.037,.287);
    float biscuit = .186 - length((p-spot)*vec3(1.04,.94,.67));
    base = mix(base,apricot,feather(biscuit+.43*w));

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
    float ao = min(.70,.427*head+.182*jaw+.502*cavity+.399*arms+.212*lap);
    vec3 nearPaw = abs(p.x-footL.x) < abs(p.x-footR.x) ? p-footL : p-footR;
    float groove = abs(abs(nearPaw.x)-.068)-.004;
    float toes = (1.-smoothstep(.0,.024,groove)) * smoothstep(.188,.293,nearPaw.z);
    ao += .124*toes*(1.-smoothstep(.016,.145,nearPaw.y));
    float floor = (1.-smoothstep(-.025,.097,p.y))*.185;
    return base * (1.-vec3(.78,.93,1.)*(ao+floor));
  }`;
