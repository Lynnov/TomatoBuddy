import { describe, expect, it } from 'vitest';
import { validPhotoSource, prepareAsset, supportedMask, requireOutline } from './assets';
import { six, slots, MASK_SIZE, angles, type Photo } from './types';

describe('private companion images', () => {
  it('stops a full rectangular background from becoming a body but lets a close-up fill the frame',()=>{
    const mask=new Uint8Array(MASK_SIZE**2).fill(255);
    expect(()=>requireOutline(mask,4)).toThrow(/俯视全身.*背景/);
    expect(()=>requireOutline(mask,5)).not.toThrow();
    mask.fill(0,0,Math.floor(mask.length*.48));
    expect(()=>requireOutline(mask,0)).not.toThrow();
  });
  it('requires real nontransparent image samples inside every selected silhouette',()=>{
    const mask=new Uint8Array(MASK_SIZE**2).fill(255);
    for (const slot of slots) {
      const blank=new Uint8Array(mask.length);
      expect(()=>supportedMask(mask,blank,slot)).toThrow(angles[slot]);
      blank.fill(255,0,blank.length/2);
      expect(()=>supportedMask(mask,blank,slot)).toThrow(/选区/);
    }
    const alpha=new Uint8Array(mask.length).fill(255);
    alpha.fill(0,0,64);
    const actual=supportedMask(mask,alpha,2);
    expect(actual[0]).toBe(0);
    expect(actual[100]).toBe(255);
    expect(mask[0]).toBe(255);
  });
  it('accepts only stored raster data URLs, never outside resources', () => {
    for (const src of ['data:image/webp;base64,AA==','data:image/png;base64,QQ==','data:image/jpeg;base64,RA==']) {
      expect(validPhotoSource(src)).toBe(true);
    }
    for (const src of ['file:///my.jpg','https://example.test/image.png','data:image/svg+xml;base64,AA==', 'data:text/html,abc','javascript:alert(1)']) {
      expect(validPhotoSource(src)).toBe(false);
    }
  });
  it('rejects broken or external sources before creating any rendering context',async () => {
    await expect(prepareAsset(six(() => ({src:'https://example.test/secret'} as Photo)))).rejects.toThrow('正面全身');
  });
});
