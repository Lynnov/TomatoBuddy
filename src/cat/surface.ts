import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

// The front view of docs/design/suki-turnaround-v3.png is the modelling grid.
// The origin is the pivot between the ears and cheeks. +Z points at the nose.
export const unit = 1 / 170;
export const local = (u: number, v: number, z: number) => new Vector3(u * unit, (166 - v) * unit, z * unit);

export function ramp(lo: number, hi: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - t * 2);
}

export function spline(keys: number[][], t: number) {
  const i = Math.min(Math.floor(t), keys.length - 2);
  const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)];
  const f = t - i;
  return b.map((v, k) => v + 0.5 * f * ((c[k] - a[k]) + f * ((2*a[k] - 5*v + 4*c[k] - d[k]) +
    f * (3*(v-c[k]) + d[k] - a[k]))));
}

type Vertex = (u: number, v: number) => { point: Vector3; tint?: number[] };

// Weld periodic seams and poles so light sweeps smoothly around the entire head.
export function surface(cols: number, rows: number, at: Vertex, wrap = false, poles = false) {
  const points: number[] = [], colors: number[] = [], uv: number[] = [], faces: number[] = [];
  const width = wrap ? cols : cols + 1;
  let previous: number[] = [];
  for (let j = 0; j <= rows; ++j) {
    const row: number[] = [];
    for (let i = 0; i < width; ++i) {
      if (poles && (j === 0 || j === rows) && i > 0) {
        row.push(row[0]);
        continue;
      }
      const { point, tint } = at(i / cols, j / rows);
      row.push(points.length / 3);
      points.push(point.x, point.y, point.z);
      uv.push(i / cols, j / rows);
      if (tint) colors.push(...tint);
    }
    if (j > 0) {
      for (let i = 0; i < cols; ++i) {
        const k = (i + 1) % width;
        const a = previous[i], b = previous[k], c = row[i], d = row[k];
        if (a !== b) faces.push(a, c, b);
        if (c !== d) faces.push(b, c, d);
      }
    }
    previous = row;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (colors.length) geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}
