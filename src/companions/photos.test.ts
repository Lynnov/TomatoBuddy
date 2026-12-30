import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { photoProblems, readPhoto } from './photos';
import { angles, MASK_SIZE, six, type Photo, type Slot } from './types';

function ascii(text: string) {
  return Uint8Array.from(text, char => char.charCodeAt(0));
}

function file(data: Uint8Array) {
  // A misleading extension and MIME must not override a signature.
  return new File([new Uint8Array(data)], 'photo.jpg', { type: 'image/jpeg' });
}

function guide(slot: Slot, species = 'cat') {
  return sharp(`src/companions/guides/${species}-${slot}.webp`);
}

async function loadPhoto(image: sharp.Sharp, slot: Slot = 0) {
  return readPhoto(file(await image.toBuffer()), slot);
}

function compare(a: Photo, b: Photo, slot: Slot = 1) {
  const photos = six<Photo | null>(() => null);
  photos[0] = a;
  photos[slot] = b;
  return photoProblems(photos);
}

// jsdom lacks image decode and drawing. Supply codecs at that boundary only,
// keeping real encoded files, resampling, and all production checks.
interface Frame {
  pixels: Uint8ClampedArray;
  image: sharp.Sharp;
}

const close = vi.fn();
const decode = vi.fn(async (blob: Blob) => {
  const image = sharp(await blob.arrayBuffer()).autoOrient().ensureAlpha();
  const { width, height } = (await image.metadata()).autoOrient;
  const raw = await image.clone().resize(MASK_SIZE, MASK_SIZE, { fit: 'fill' }).raw().toBuffer();
  return { width, height, image, close, pixels: new Uint8ClampedArray(raw) };
});

beforeEach(() => {
  const frames = new WeakMap<HTMLCanvasElement, Frame>();
  vi.stubGlobal('createImageBitmap', decode);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return {
      drawImage: (source: Frame) => frames.set(this, source),
      getImageData: () => ({ data: frames.get(this)!.pixels }),
    } as unknown as CanvasRenderingContext2D;
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type) {
    const resized = frames.get(this)!.image.clone().resize(this.width, this.height, { fit: 'fill' });
    const encoded = type === 'image/webp' ? resized.webp() : type === 'image/jpeg' ? resized.jpeg() : resized.png();
    void encoded.toBuffer().then(data => done(new Blob([new Uint8Array(data)], { type })));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('local photo intake', () => {
  it('rejects a spoofed extension, oversized file and excessive dimensions before decoding', async () => {
    await expect(readPhoto(file(ascii('<svg/>')), 2)).rejects.toThrow(/右侧全身.*JPG/);
    const large = file(new Uint8Array(1));
    Object.defineProperty(large, 'size', { value: 24 * 1024 * 1024 + 1 });
    await expect(readPhoto(large, 0)).rejects.toThrow(/24/);
    const forged = await guide(0).png().toBuffer();
    forged.writeUInt32BE(32_000, 16);
    forged.writeUInt32BE(32_000, 20);
    await expect(readPhoto(file(forged), 4)).rejects.toThrow(/俯视全身.*尺寸/);
    expect(decode).not.toHaveBeenCalled();
  });

  it('rejects tiny JPEGs, broken streams and animated PNGs before decoding', async () => {
    await expect(loadPhoto(guide(1).resize(399, 660).jpeg(), 1)).rejects.toThrow(/左侧全身.*400/);
    const png = await guide(0).png().toBuffer();
    await expect(readPhoto(file(png.subarray(0, 33)), 0)).rejects.toThrow(/正面全身/);
    const animation = new Uint8Array(png.length + 20);
    animation.set(png.subarray(0, 33));
    animation.set([0, 0, 0, 8, 97, 99, 84, 76, 0, 0, 0, 2], 33);
    animation.set(png.subarray(33), 53);
    await expect(readPhoto(file(animation), 0)).rejects.toThrow(/动图|静态/);
    expect(decode).not.toHaveBeenCalled();
  });

  it('distinguishes lossless WebP from an animated WebP container', async () => {
    const original = await guide(0).webp().toBuffer();
    expect(original.toString('ascii', 12, 16)).toBe('VP8X');
    original[20] |= 2;
    await expect(readPhoto(file(original), 3)).rejects.toThrow(/背面全身.*动图/);
    expect(decode).not.toHaveBeenCalled();
    const lossless = guide(3).webp({ lossless: true });
    const { width } = await lossless.metadata();
    const result = await loadPhoto(lossless);
    expect(result.width).toBe(width);
  });

  it.each(['jpeg', 'webp', 'png'] as const)('rejects a second image after the %s stream', async format => {
    const first = await guide(0).toFormat(format).toBuffer();
    const second = await guide(0, 'dog').toFormat(format).toBuffer();
    const joined = new Uint8Array(first.length + second.length);
    joined.set(first);
    joined.set(second, first.length);
    await expect(readPhoto(file(joined), 4)).rejects.toThrow(/俯视全身.*单张/);
    expect(decode).not.toHaveBeenCalled();
  });

  it('accepts a progressive JPEG with a thumbnail inside an EXIF APP1 segment', async () => {
    const main = await guide(0).flatten().jpeg({ progressive: true }).toBuffer();
    const thumb = await guide(0).resize(72).jpeg().toBuffer();
    // Little-endian TIFF. The empty primary directory points to the thumbnail
    // directory, whose JPEG offset is relative to the start of the TIFF data.
    const exif = new Uint8Array(10 + 56 + thumb.length);
    exif.set([0xff, 0xe1, 0, 0, ...ascii('Exif'), 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 0, 0, 14, 0, 0, 0, 3, 0]);
    new DataView(exif.buffer).setUint16(2, exif.length - 2);
    const tiff = new DataView(exif.buffer, 10);
    for (const [offset, tag, type, value] of [[16, 0x103, 3, 6], [28, 0x201, 4, 56], [40, 0x202, 4, thumb.length]]) {
      tiff.setUint16(offset, tag, true);
      tiff.setUint16(offset + 2, type, true);
      tiff.setUint32(offset + 4, 1, true);
      tiff.setUint32(offset + 8, value, true);
    }
    exif.set(thumb, 66);
    const joined = new Uint8Array(main.length + exif.length);
    joined.set(main.subarray(0, 2));
    joined.set(exif, 2);
    joined.set(main.subarray(2), 2 + exif.length);
    const metadata = await sharp(joined).metadata();
    expect(metadata.exif?.includes(thumb)).toBe(true);
    const result = await readPhoto(file(joined), 0);
    expect([result.width, result.height]).toEqual([metadata.width, metadata.height]);
  });

  it('rejects truncated JPEG data before a permissive decoder shows half a photo', async () => {
    const data = await guide(0).flatten().jpeg().toBuffer();
    await expect(readPhoto(file(data.subarray(0, data.length - 1000)), 5)).rejects.toThrow(/正脸特写.*损坏/);
    expect(decode).not.toHaveBeenCalled();
  });

  it('rejects a blank opaque or transparent image and releases the bitmaps', async () => {
    for (const background of ['#808080', '#00000000']) {
      const image = sharp({ create: { width: 540, height: 400, channels: 4, background } });
      await expect(loadPhoto(image.png(), 3)).rejects.toThrow(/背面全身.*空白/);
    }
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('honors cancellation before reading and when a pending decode returns', async () => {
    const input = file(await guide(0).toBuffer());
    const request = new AbortController();
    request.abort();
    await expect(readPhoto(input, 1, request.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(decode).not.toHaveBeenCalled();
    const pending = new AbortController();
    const original = decode.getMockImplementation()!;
    decode.mockImplementationOnce(async blob => {
      const bitmap = await original(blob);
      pending.abort();
      return bitmap;
    });
    await expect(readPhoto(input, 3, pending.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(close).toHaveBeenCalledOnce();
  });

  it('uses the oriented dimensions, bounds the result and strips source metadata', async () => {
    const image = guide(3).resize(1600, 800, { fit: 'fill' }).flatten().withMetadata({ orientation: 6 }).jpeg();
    const result = await loadPhoto(image, 3);
    expect([result.width, result.height]).toEqual([550, 1100]);
    expect(result.src).toMatch(/^data:image\/(webp|png|jpeg);base64,/);
    const encoded = Uint8Array.from(atob(result.src.split(',')[1]), char => char.charCodeAt(0));
    const stored = await sharp(encoded).metadata();
    expect([stored.width, stored.height]).toEqual([550, 1100]);
    expect(stored.exif).toBeUndefined();
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('mask in full-image coordinates', () => {
  it('flags a severely defocused close-up while keeping the sharp source available',async()=>{
    const focus=await loadPhoto(guide(5).flatten({background:'#a7b997'}).png(),5);
    const soft=await loadPhoto(guide(5).flatten({background:'#a7b997'}).blur(24).png(),5);
    expect(focus.warning??'').not.toMatch(/清晰|模糊/);
    expect(soft.warning).toMatch(/清晰|模糊/);
  });
  it('uses source transparency, even for white fur and a non-square photo', async () => {
    const image = guide(0);
    const { width } = await image.metadata();
    const { mask } = await loadPhoto(image.extend({ left: width, background: '#00000000' }).png());
    expect(mask).toHaveLength(MASK_SIZE ** 2);
    expect(mask[128 * MASK_SIZE + 128]).toBe(0);
    expect(mask[128 * MASK_SIZE + 192]).toBe(255);
    expect(mask[0]).toBe(0);
  });

  it('separates a lightly shaded wall while retaining an enclosed white patch', async () => {
    const svg = ascii(`<svg width="640" height="480" xmlns="http://www.w3.org/2000/svg">
      <linearGradient id="g"><stop stop-color="#fff"/><stop offset="1" stop-color="#ddd"/></linearGradient>
      <rect width="640" height="480" fill="url(#g)"/>
      <ellipse cx="320" cy="205" rx="135" ry="160" fill="#633520"/>
      <ellipse cx="320" cy="205" rx="84" ry="90" fill="white"/>
    </svg>`);
    const { mask } = await loadPhoto(sharp(svg).jpeg());
    expect(mask[105 * MASK_SIZE + 128]).toBe(255);
    expect(mask[105 * MASK_SIZE + 81]).toBe(255);
    expect(mask[105 * MASK_SIZE + 215]).toBe(0);
    expect(mask[250 * MASK_SIZE + 128]).toBe(0);
  });

  it('keeps isolated background specks out of the subject bounds', async () => {
    const scene = ascii(`<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <rect width="512" height="512" fill="#eef3ed"/>
      <ellipse cx="256" cy="256" rx="130" ry="200" fill="#532810"/>
      <circle cx="28" cy="28" r="5" fill="#321"/>
    </svg>`);
    const { mask } = await loadPhoto(sharp(scene).png());
    expect(mask[14 * MASK_SIZE + 14]).toBe(0);
    expect(mask[128 * MASK_SIZE + 128]).toBe(255);
  });

  it.each(['#eee', 'none'])('warns for a clipped body on %s but allows a close portrait', async background => {
    const scene = ascii(`<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <rect width="512" height="512" fill="${background}"/>
      <ellipse cx="256" cy="315" rx="125" ry="230" fill="#423522"/>
    </svg>`);
    const photo = await loadPhoto(sharp(scene).png());
    expect(photo.warning).toMatch(/边缘.*轮廓/);
    expect(photoProblems([photo, null, null, null, null, null])).toEqual(six(() => null));
    const portrait = await loadPhoto(sharp(scene).png(), 5);
    expect(portrait.warning).toBeUndefined();
    expect(photoProblems([null, null, null, null, null, portrait])).toEqual(six(() => null));
  });

  it('rechecks tiny or empty corrected masks and never flags an absent slot', async () => {
    const photos = six<Photo | null>(() => null);
    expect(photoProblems(photos)).toEqual(six(() => null));
    const photo = await loadPhoto(guide(2));
    photos[2] = { ...photo, corrected: true, mask: new Uint8Array(MASK_SIZE ** 2) };
    expect(photoProblems(photos)[2]).toMatch(/右侧全身.*轮廓/);
    photos[2].mask.fill(255, 0, 78);
    expect(photoProblems(photos)[2]).toMatch(/主体|轮廓/);
    photos[2] = photo;
    expect(photoProblems(photos)[2]).toBeNull();
  });
});

describe('independent exposures', () => {
  it('reports the earlier angle only at the later slot for repeated bytes', async () => {
    const image = file(await guide(1).toBuffer());
    const a = await readPhoto(image, 1);
    const b = await readPhoto(image, 3);
    expect(photoProblems([null, a, null, b, null, null]))
      .toEqual([null, null, null, expect.stringContaining(angles[1]), null, null]);
  });

  it('detects a resized, mirrored or re-encoded copy without using the editable mask', async () => {
    const subject = () => guide(1, 'dog').flatten({ background: '#eee' });
    const original = await loadPhoto(subject().png());
    for (const copy of [subject().resize(420).jpeg(), subject().flop().resize(800).webp(), subject().flip().png()]) {
      const changed = await loadPhoto(copy, 1);
      changed.mask.fill(255);
      expect(compare(original, changed)[1]).toContain(angles[0]);
    }
  });

  it('catches a reframed body and an off-center face crop, in either input order', async () => {
    const subject = () => guide(0).flatten({ background: '#b39674' });
    const original = await loadPhoto(subject().png());
    for (const copy of [
      subject().extract({ left: 55, top: 17, width: 438, height: 497 }).resize(660).jpeg(),
      subject().extract({ left: 145, top: 80, width: 273, height: 245 }).resize(589).webp(),
      subject().extract({ left: 24, top: 76, width: 448, height: 266 }).resize(700).webp(),
    ]) {
      const crop = await loadPhoto(copy, 5);
      expect(compare(original, crop, 5)[5]).toContain(angles[0]);
      expect(compare(crop, original, 5)[5]).toContain(angles[0]);
    }
  });

  it('matches a close crop after fine coat texture changes resolution', async () => {
    const width = 1024;
    const rgb = new Uint8Array(width * width * 3);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        const texture = Math.sin(0.05 * x + 0.00012 * y * y) * Math.cos(0.12 * y + 0.01 * x);
        const value = Math.round(132 + 95 * texture + 23 * Math.sin((x + y) / 77));
        rgb.fill(value, 3 * (y * width + x), 3 * (y * width + x + 1));
      }
    }
    const image = () => sharp(rgb, { raw: { width, height: width, channels: 3 } });
    const original = await loadPhoto(image().png());
    const crop = await loadPhoto(image().extract({ left: 213, top: 179, width: 530, height: 419 })
      .resize(700).jpeg(), 5);
    expect(compare(original, crop, 5)[5]).toContain(angles[0]);
  });

  it('recognizes a mirrored face cut out of a transparent photo', async () => {
    const parent = await loadPhoto(guide(0).png());
    const crop = await loadPhoto(guide(0).extract({ left: 140, top: 51, width: 289, height: 393 })
      .resize(700).flop().webp({ quality: 83 }), 5);
    expect(compare(parent, crop, 5)[5]).toContain(angles[0]);
  });

  it('recognizes a tight mirrored patch of high-contrast fur after upscaling', async () => {
    const original = await loadPhoto(guide(0).png());
    const crop = await loadPhoto(guide(0).extract({ left: 203, top: 123, width: 185, height: 213 })
      .resize(700).flop().webp({ quality: 83 }), 5);
    expect(compare(original, crop, 5)[5]).toContain(angles[0]);
  });

  it('detects the same crop with partial transparency across the top edge', async () => {
    const parent = await loadPhoto(guide(0).png());
    const crop = await loadPhoto(guide(0).extract({ left: 42, top: 36, width: 310, height: 160 })
      .resize(800).webp({ quality: 83 }), 5);
    expect(compare(parent, crop, 5)[5]).toContain(angles[0]);
  });

  it('does not confuse two small subjects on the same plain background', async () => {
    const shot = (rx: number, ry: number) => sharp(ascii(
      `<svg width="640" height="480" xmlns="http://www.w3.org/2000/svg">
        <rect width="640" height="480" fill="white"/>
        <ellipse cx="320" cy="240" rx="${rx}" ry="${ry}" fill="#887766"/>
      </svg>`,
    )).png();
    const a = await loadPhoto(shot(59, 35));
    const b = await loadPhoto(shot(38, 53), 1);
    expect(compare(a, b)).toEqual(six(() => null));
  });

  it.each([90, 270])('rejects a %i degree rotation of an asymmetric photo', async angle => {
    const scene = ascii(`<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="475" cy="525" rx="310" ry="240" fill="#758ba1"/>
      <circle cx="711" cy="265" r="171" fill="#bcc3d8"/>
      <circle cx="204" cy="594" r="89" fill="#41392f"/>
    </svg>`);
    const original = await loadPhoto(sharp(scene).png());
    const rotated = await loadPhoto(sharp(scene).rotate(angle).resize(700).webp(), 4);
    expect(compare(original, rotated, 4)[4]).toContain(angles[0]);
  });

  it('keeps a small distinguishing mark that straddles four comparison blocks', async () => {
    const side = (spot: boolean) => sharp(ascii(`<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="525" cy="488" rx="110" ry="75" fill="#a6afbe"/>
      ${spot ? '<circle cx="512" cy="512" r="24" fill="#253345"/>' : ''}
    </svg>`));
    const left = await loadPhoto(side(true).png(), 1);
    const right = await loadPhoto(side(false).flop().png(), 2);
    expect(photoProblems([null, left, right, null, null, null])).toEqual(six(() => null));
  });

  it('preserves a local coat marking even on two otherwise matching profiles', async () => {
    const side = (spot: boolean) => sharp(ascii(`<svg width="640" height="640" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="300" cy="345" rx="235" ry="140" fill="#a6afbe"/>
      <circle cx="140" cy="245" r="115" fill="#c8d2db"/>
      ${spot ? '<circle cx="220" cy="365" r="34" fill="#344052"/>' : ''}
    </svg>`));
    const left = await loadPhoto(side(true).png(), 1);
    const right = await loadPhoto(side(false).flop().png(), 2);
    expect(photoProblems([null, left, right, null, null, null])).toEqual(six(() => null));
  });

  it.each(['cat', 'dog'])('rejects an actual mirrored %s profile even when recompressed', async species => {
    const left = await loadPhoto(guide(1, species), 1);
    const copy = await loadPhoto(guide(1, species).flop().resize(447).webp({ quality: 76 }), 2);
    expect(photoProblems([null, left, copy, null, null, null])[2]).toContain(angles[1]);
  });

  it.each(['cat', 'dog'])('allows all six similar independent %s views, including opposite profiles', async species => {
    const photos = await Promise.all(six(i => loadPhoto(guide(i, species), i)));
    expect(photoProblems(photos)).toEqual(six(() => null));
  });
});
