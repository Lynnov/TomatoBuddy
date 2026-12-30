import {
  DepthTexture, Matrix4, Mesh, NearestFilter, NoBlending, type Object3D, OrthographicCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three';

// A small, depth-aware fill pass adds soft contact shadows where surfaces meet
// (especially the folded leaf, chin and front paws). Sampling opposite pairs
// cancels a simple slope so the middle of a cheek doesn't acquire a shadow.
const fragment = `
  varying vec2 vUv;
  uniform sampler2D subject, depths;
  uniform vec2 pixel;
  #ifdef LONG_NAPE
    uniform mat4 clipToHead;
    // The opaque jaw meets the neck *underneath* the longer, translucent
    // hairs. The depth texture only sees that joint. Scatter its shadow
    // through the nape instead of tracing it on the outside of the coat.
    float nape(float z) {
      vec3 p=(clipToHead*vec4(vUv*2.-1.,2.*z-1.,1.)).xyz;
      float band=smoothstep(-.81,-.598,p.y)*(1.-smoothstep(-.285,-.128,p.y));
      return band*(1.-smoothstep(.128,.362,p.z))*(1.-smoothstep(.984,1.161,abs(p.x)));
    }
  #endif
  uniform float depthRange, scale, radius, fine;
  float contact(float z, vec2 at, float distanceAlong) {
    float dz=(z-textureLod(depths,at,0.).r)*depthRange;
    // Negative depths include the background. Keep their negative weight
    // so the opposing, nearer sample cannot paint an outline at a silhouette.
    float fade=1.-smoothstep(.123,.647,dz);
    return dz*inversesqrt(dz*dz+distanceAlong*distanceAlong)*fade;
  }
  float ambient(float z) {
    float total=0.;
    vec2 axis=vec2(.961524,.274721);
    // Interleave short and medium rays to cover both a toe and an ear fold.
    for(int i=0;i<9;i++) {
      float t=fract(.399*float(i)+.056);
      float span=.013+.142*t*t;
      vec2 delta=axis*pixel*span*scale;
      float pair=contact(z,vUv+delta,span)+contact(z,vUv-delta,span);
      total+=max(0.,pair-.115);
      axis=mat2(.342020,.939693,-.939693,.342020)*axis;
    }
    return min(total/9.,.898);
  }
  void main() {
    vec4 base=texture2D(subject,vUv);
    if(base.a<.001){gl_FragColor=base;return;}
    vec2 h=pixel*radius;
    // The target contains premultiplied colour, including the fine translucent
    // whiskers. Filtering all four channels avoids a fringe over dark desktops.
    vec4 around=texture2D(subject,vUv+h*vec2(-.39,-.94))+
      texture2D(subject,vUv+h*vec2(.94,-.39))+
      texture2D(subject,vUv+h*vec2(.39,.94))+
      texture2D(subject,vUv+h*vec2(-.94,.39));
    vec4 colour=mix(base,around*.25,mix(.544,.32,fine));
    float z=texture2D(depths,vUv).r;
    if(z<.999) {
      // Pale fibres scatter the fill light into a crease. A depth step alone
      // would trace a hard dark line across the entire white ruff.
      float down=smoothstep(.544,.812,base.r)*smoothstep(.352,.618,base.b);
      float shade=ambient(z)*(1.-mix(.884,.837,fine)*down);
      #ifdef LONG_NAPE
        shade*=1.-nape(z);
      #endif
      colour.rgb*=1.-vec3(.193,.254,.28)*shade;
    }
    gl_FragColor=colour;
  }`;

export function studioLight(renderer: WebGLRenderer, lens: OrthographicCamera, fine=false, head?:Object3D) {
  const target = new WebGLRenderTarget(1,1,{
    samples:Math.min(renderer.capabilities.maxSamples,4),
    depthTexture:new DepthTexture(1,1), stencilBuffer:false,
  });
  target.depthTexture!.minFilter = target.depthTexture!.magFilter = NearestFilter;
  const pixel = new Vector2();
  const stage = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,0,2);
  const clipToHead = new Matrix4();
  const material = new ShaderMaterial({
    defines:head?{LONG_NAPE:1}:{},
    blending:NoBlending, depthWrite:false, depthTest:false,
    uniforms:{
      subject:{value:target.texture},depths:{value:target.depthTexture},
      clipToHead:{value:clipToHead},
      pixel:{value:pixel},depthRange:{value:lens.far-lens.near},
      scale:{value:1},radius:{value:.86},fine:{value:Number(fine)},
    },
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:fragment,
  });
  const screen = new Mesh(new PlaneGeometry(2,2),material);
  screen.frustumCulled=false;
  stage.add(screen);
  function resize() {
    renderer.getDrawingBufferSize(pixel);
    target.setSize(pixel.x,pixel.y);
    material.uniforms.radius.value = fine ? Math.min(.714,.19+pixel.y*.00035) : Math.min(1.72,.21+pixel.y*.00113);
    pixel.set(1/pixel.x,1/pixel.y);
  }
  function draw(scene: Scene) {
    material.uniforms.scale.value = target.height*lens.zoom/(lens.top-lens.bottom);
    renderer.setRenderTarget(target);
    renderer.render(scene,lens);
    // The offscreen draw has updated both world matrices for this frame.
    if (head) clipToHead.copy(head.matrixWorld).invert()
      .multiply(lens.matrixWorld).multiply(lens.projectionMatrixInverse);
    renderer.setRenderTarget(null);
    renderer.render(stage,camera);
  }
  function dispose() {
    screen.geometry.dispose();
    material.dispose();
    target.dispose();
  }
  return { resize, draw, dispose };
}
