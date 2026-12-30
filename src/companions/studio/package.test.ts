import {describe,expect,it,vi} from 'vitest';
import { six } from '../types';
import { decodeBundle, readBundle } from './package';
import { sampleFit } from './studioFixture.testdata';

function source(width=900,height=740,id=0) {
  const a=new Uint8Array(34);
  const put=(s:string,k:number)=>a.set(Array.from(s,c=>c.charCodeAt(0)),k);
  put('RIFF',0);
  a[4]=a.length-8;
  put('WEBPVP8 ',8);
  a[16]=a.length-20;
  a.set([157,1,42],23);
  const view=new DataView(a.buffer);
  view.setUint16(26,width,true);
  view.setUint16(28,height,true);
  a[32]=id;
  return 'data:image/webp;base64,'+btoa(String.fromCharCode(...a));
}
function example() {
  return {
    format:'TomatoBuddy/studio-1',name:'  测试  ',fit:sampleFit(),
    images:six(i=>source(i===0?2352:960,840,i)),
    // No incoming ID, executable content, or example status can enter storage.
    id:'suki',active:true,example:true,script:'ignore',
  };
}
describe('offline fitted companion importer',()=>{
  it('rejects a blank shot even when the file has a plausible hand-drawn outline',async()=>{
    const src=example();
    const blank=new Uint8ClampedArray(256*256*4).fill(255);
    vi.stubGlobal('Image',class {
      naturalWidth=2352; naturalHeight=840;
      async decode(){}
    });
    const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext')
      .mockImplementation(function(this:HTMLCanvasElement){
        return {canvas:this,drawImage:vi.fn(),getImageData:()=>({data:blank})} as unknown as CanvasRenderingContext2D;
      });
    try {
      const file={size:1200,text:async()=>JSON.stringify(src)} as File;
      await expect(readBundle(file)).rejects.toThrow(/正面全身.*空白/);
    } finally {context.mockRestore();vi.unstubAllGlobals();}
  });
  it('reads six distinct bounded stills and only known measurements',()=>{
    const src=example();
    const result=decodeBundle(JSON.stringify(src));
    expect(result).toEqual({fit:src.fit,name:'测试',images:src.images});
    expect(result.fit).not.toBe(src.fit);
  });
  it('rejects malformed, animated, network, repeated, metadata-bearing and oversized inputs before decoding any image',()=>{
    const a=example();
    const inputs=[{},null,[],{...a,format:'future'},{...a,name:''},{...a,images:a.images.slice(1)},
      {...a,images:six(()=>source())},{...a,fit:{kind:'other'}}];
    for(const src of ['https://example.org/cat.webp','data:text/html;base64,YQ==',
      'data:image/webp;base64,YQ==',source(1201,1000),source(200,500),source(840,640)+'aA==',
      'data:image/webp;base64,'+btoa(atob(source().split(',')[1]).replace('VP8 ','VP8X'))])inputs.push({...a,images:[...a.images.slice(0,5),src]});
    for(const v of inputs)expect(()=>decodeBundle(JSON.stringify(v))).toThrow();
    expect(()=>decodeBundle('{"name":bad}')).toThrow(/伙伴包/);
  });
  it('caps the file size and respects cancellation',async()=>{
    await expect(readBundle({size:17*1024*1024} as File)).rejects.toThrow(/16 MB/);
    const controller=new AbortController();
    controller.abort();
    await expect(readBundle({size:1024} as File,controller.signal)).rejects.toMatchObject({name:'AbortError'});
  });
});
