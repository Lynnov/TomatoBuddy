import { CanvasTexture, LinearFilter, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { PhotoAsset } from './assets';

// Each camera samples its own photo. Alpha is also the support mask. The current
// direction selects a pair of adjacent cameras; the surface normal localizes the
// seam. No colour lookup across the opposite side of a pet.
export function photoMaterial(asset: PhotoAsset) {
  const {surface, face} = asset;
  const textures = asset.textures.map(image => {
    const texture = new CanvasTexture(image);
    texture.flipY = false;
    texture.magFilter = LinearFilter;
    return texture;
  });
  const material = new ShaderMaterial({
    uniforms: {
      dimensions:{value:new Vector3(surface.width,1,surface.depth)},
      portrait:{value:new Vector4(face.x,face.y,face.width,face.height)},
      frontMap:{value:textures[0]}, leftMap:{value:textures[1]}, rightMap:{value:textures[2]},
      backMap:{value:textures[3]}, topMap:{value:textures[4]}, closeMap:{value:textures[5]},
    },
    vertexShader: `
      attribute vec3 bindPoint;
      attribute vec4 edgeTint;
      varying vec4 seam;
      attribute vec4 visibleFrom;
      attribute float fromAbove;
      varying vec4 support;
      varying float overhead;
      uniform vec3 dimensions;
      varying vec3 location;
      void main(){
        location = bindPoint/dimensions + vec3(.5,0.,.5);
        seam = edgeTint;
        support = visibleFrom;
        overhead = fromAbove;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec4 seam;
      uniform vec4 portrait;
      varying vec4 support;
      varying float overhead;
      uniform sampler2D frontMap, leftMap, rightMap, backMap, topMap, closeMap;
      varying vec3 location;
      void main() {
        vec2 uv = vec2(location.x,1.-location.y);
        vec4 front = texture2D(frontMap,uv);
        vec2 closeUV = (uv-portrait.xy)/portrait.zw;
        vec2 edge = min(closeUV,1.-closeUV);
        vec4 face = texture2D(closeMap,closeUV);
        float inside = smoothstep(.025,.175,min(edge.x,edge.y)) * face.a;
        front.rgb = mix(front.rgb, face.rgb, inside);
        vec4 left = texture2D(leftMap,vec2(1.-location.z,uv.y));
        vec4 right = texture2D(rightMap,vec2(location.z,uv.y));
        vec4 back = texture2D(backMap,vec2(1.-location.x,uv.y));
        vec4 top = texture2D(topMap,vec2(1.-location.x,1.-location.z));
        vec4 alpha = smoothstep(vec4(.27),vec4(.84),vec4(front.a,left.a,right.a,back.a));
        vec4 weights = max(support,vec4(0.))*alpha*alpha;
        float up = max(0.,overhead)*top.a*top.a;
        float total = dot(weights,vec4(1.)) + up;
        vec3 color = front.rgb*weights.x + left.rgb*weights.y + right.rgb*weights.z
                   + back.rgb*weights.w + top.rgb*up;
        float border = smoothstep(.0000003,.000019,total);
        if (seam.a < .01 && total < 1e-15) discard;
        vec3 edgeColor = seam.rgb/max(seam.a,.01);
        gl_FragColor = vec4(mix(edgeColor,color/max(total,1e-15),seam.a>.01?border:1.),1.);
      }
    `,
  });
  return { material, dispose() {
    textures.forEach(t => t.dispose());
    material.dispose();
  }};
}
