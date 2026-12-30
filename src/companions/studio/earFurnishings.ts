import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3,
} from 'three';

// Fine, tapered guard hair along the tragus and the rim. Each lock grows
// from its own point on the inside of the pinna and rotates with that ear.
export function furnishings(shell:BufferGeometry,side:number,small:boolean) {
  const pos=shell.getAttribute('position');
  const columns=small?48:104,rows=small?29:64;
  const points:number[]=[],tangents:number[]=[],weights:number[]=[],faces:number[]=[];
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3();
  const p=new Vector3(),q=new Vector3(),last=new Vector3();
  let seed=side<0?76:301;
  const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const count=small?110:685,n=small?4:8;
  for(let i=0;i<count;i++) {
    const loose=i<count*.097;
    const tuft=loose?0:i%7;
    const row=loose?(.64+.349*random()):.287+.041*tuft+.099*random();
    const u=(loose?.729:.358)+random()*(loose?.268:.48);
    const j=Math.max(1,Math.min(rows-2,Math.floor(rows*(1-row))));
    const s=Math.asin(u)/(2*Math.PI);
    const k=(side>0?s:1-s)*columns;
    // In a welded surface the first and last rings are a single vertex.
    const root=1+(j-1)*columns+Math.floor(k);
    a.fromBufferAttribute(pos,root); b.fromBufferAttribute(pos,root+1);
    c.fromBufferAttribute(pos,root+columns);d.fromBufferAttribute(pos,root+columns+1);
    p.lerpVectors(a,b,k%1).lerp(c.lerp(d,k%1),rows*(1-row)-j);
    const length=(loose?.071:.202)*(.455+.816*random());
    const dx=side*length*(loose?.3+random()*.57:-1.33+.56*random());
    const dy=length*(loose?.66+random()*.43:-.69+.139*tuft+.458*random());
    const dz=length*(loose?.46:1.24+.43*random());
    const f=points.length/3,lum=(loose?.81:.6)+.31*(random()-.42);
    const opacity=(loose?.275:.311)*(.4+.8*random());
    const width=(small?.00255:.00139)*(.63+.66*random());
    const bow=(random()-.283)*.077;
    for(let h=0;h<=n;h++) {
      const t=h/n;
      q.set(dx*t,dy*t+bow*4*t*(1-t),dz*t*(1.43-.46*t)).add(p);
      if(h===0)last.copy(q).sub(a.set(dx,dy+4*bow,dz*1.43).multiplyScalar(.1));
      a.copy(q).sub(last).normalize();
      for(const dir of [-1,1]) {
        points.push(q.x,q.y,q.z);
        tangents.push(a.x,a.y,a.z);
        weights.push(dir*width*(1-t)**.64,lum,opacity*(1-.79*t));
      }
      if(h<n) {
        const at=f+2*h;
        faces.push(at,at+1,at+2,at+2,at+1,at+3);
      }
      last.copy(q);
    }
  }
  return downMesh(points,tangents,weights,faces,false);
}

export function downMesh(points:number[],tangents:number[],weights:number[],faces:number[],warm:boolean) {
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setAttribute('shaft',new Float32BufferAttribute(tangents,3));
  g.setAttribute('weight',new Float32BufferAttribute(weights,3));
  g.setIndex(faces);
  const hair=new Mesh(g,new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    vertexShader:`attribute vec3 shaft,weight;
      varying vec2 tint;
      void main() {
        tint=weight.yz;
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec2 t=(mat3(modelViewMatrix)*shaft).xy;
        p.xy+=vec2(t.y,-t.x)/max(.19,length(t))*weight.x;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec2 tint;
      void main(){gl_FragColor=vec4(tint.x*${warm?'vec3(1.,.959,.921)':'vec3(.943,.972,1.)'},tint.y);}`,
  }));
  hair.renderOrder=3;
  hair.name='ear-down';
  return hair;
}
