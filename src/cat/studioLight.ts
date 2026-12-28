import {
  DepthTexture, Mesh, NearestFilter, NoBlending, OrthographicCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three';

// A small, depth-aware fill pass adds soft contact shadows where surfaces meet
// (especially the folded leaf, chin and front paws). Sampling opposite pairs
// cancels a simple slope so the middle of a cheek doesn't acquire a shadow.
const fragment = `
  varying vec2 vUv;
  uniform sampler2D subject, depths;
  uniform vec2 pixel;
  uniform float depthRange, scale, radius;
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
    vec4 colour=mix(base,around*.25,.435);
    float z=texture2D(depths,vUv).r;
    if(z<.999) {
      // Pale fibres scatter the fill light into a crease. A depth step alone
      // would trace a hard dark line across the entire white ruff.
      float down=smoothstep(.544,.812,base.r)*smoothstep(.352,.618,base.b);
      colour.rgb*=1.-vec3(.193,.254,.28)*ambient(z)*(1.-.884*down);
    }
    gl_FragColor=colour;
  }`;

export function studioLight(renderer: WebGLRenderer, lens: OrthographicCamera) {
  const target = new WebGLRenderTarget(1,1,{
    samples:Math.min(renderer.capabilities.maxSamples,4),
    depthTexture:new DepthTexture(1,1), stencilBuffer:false,
  });
  target.depthTexture!.minFilter = target.depthTexture!.magFilter = NearestFilter;
  const pixel = new Vector2();
  const stage = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,0,2);
  const material = new ShaderMaterial({
    blending:NoBlending, depthWrite:false, depthTest:false,
    uniforms:{
      subject:{value:target.texture},depths:{value:target.depthTexture},
      pixel:{value:pixel},depthRange:{value:lens.far-lens.near},
      scale:{value:1},radius:{value:.86},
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
    material.uniforms.radius.value = Math.min(1.31,.18+pixel.y*.000756);
    pixel.set(1/pixel.x,1/pixel.y);
  }
  function draw(scene: Scene) {
    material.uniforms.scale.value = target.height*lens.zoom/(lens.top-lens.bottom);
    renderer.setRenderTarget(target);
    renderer.render(scene,lens);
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
