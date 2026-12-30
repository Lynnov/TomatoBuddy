import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3 } from 'three';

// Blend a small set of anatomical volumes, then extract their shared skin with
// surface nets. The grid, vertices and index buffers are reused across poses.
const original = { startX:-1.65, startY:-.42, startZ:-1.79, width:3.3, height:3.52, depth:4.52, area:64 };
export function createSculpt(step: number, bounds=original) {
  const {startX,startY,startZ,width,height,depth,area}=bounds;
  const nx = Math.ceil(width / step), ny = Math.ceil(height / step), nz = Math.ceil(depth / step);
  const layer = nx * ny;
  const field = new Float32Array(layer * nz);
  const capacity = Math.ceil(area / (step * step));
  const Ids = capacity>65535 ? Uint32Array : Uint16Array;
  const ids = new Ids(field.length);
  const pos = new Float32Array(capacity * 3), norm = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 3);
  // A persistent cell coordinate keeps the local tuft distribution stable
  // when a different paw adds or removes vertices earlier in the mesh.
  const cell = new Float32Array(capacity);
  const indices = new Ids(capacity * 6);
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(norm, 3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(colors, 3).setUsage(DynamicDrawUsage);
  const index = new BufferAttribute(indices, 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', color);
  geometry.setAttribute('cell', new BufferAttribute(cell,1));
  geometry.setIndex(index);

  // The local bounds keep the cost proportional to the volume of each muscle.
  function volume(x: number, y: number, z: number, rx: number, ry: number, rz: number, blend: number) {
    const lo = (v: number, r: number) => Math.max(0, Math.floor((v - r - blend) / step));
    const hi = (v: number, r: number, n: number) => Math.min(n, Math.ceil((v + r + blend) / step) + 1);
    x -= startX; y -= startY; z -= startZ;
    const l = lo(x, rx), r = hi(x, rx, nx), b = lo(y, ry), t = hi(y, ry, ny);
    const near = lo(z, rz), far = hi(z, rz, nz);
    const unit = Math.min(rx, ry, rz);
    for (let k = near; k < far; k++) {
      const dz = (k * step - z) / rz;
      for (let j = b; j < t; j++) {
        const dy = (j * step - y) / ry;
        const yz = dy * dy + dz * dz;
        let p = k * layer + j * nx + l;
        for (let i = l; i < r; i++, p++) {
          const dx = (i * step - x) / rx;
          const d = (Math.sqrt(dx * dx + yz) - 1) * unit;
          const prev = field[p];
          const h = Math.max(0, blend - Math.abs(prev - d));
          field[p] = Math.min(prev, d) - h * h / (4 * blend);
        }
      }
    }
  }

  function limb(a: Vector3, b: Vector3, from: number, to: number, blend: number) {
    const count = Math.ceil(a.distanceTo(b) / 0.135);
    for (let i = 0; i <= count; i++) {
      const u = i / Math.max(count, 1);
      const r = from + (to - from) * u;
      volume(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u, r, r, r, i === 0 ? blend : 0.079);
    }
  }

  const corners = [0, 1, nx, nx + 1, layer, layer + 1, layer + nx, layer + nx + 1];
  const edges = [0,1, 2,3, 4,5, 6,7, 0,2, 1,3, 4,6, 5,7, 0,4, 1,5, 2,6, 3,7];
  let count = 0, vertexCount = 0;
  function quad(p: number, u: number, v: number) {
    const a = ids[p], b = ids[p - u], c = ids[p - u - v], d = ids[p - v];
    indices[count++] = a; indices[count++] = b; indices[count++] = c;
    indices[count++] = a; indices[count++] = c; indices[count++] = d;
  }

  function finish() {
    // Compress the underside where soft paws and haunches rest on the floor.
    for (let j = 0; startY + j * step < .105; ++j) {
      const ground = -startY - j * step;
      for (let k = 0; k < nz; ++k) for (let x = 0; x < nx; ++x) {
        const p = k * layer + j * nx + x;
        const d = field[p], h = Math.max(0, .094 - Math.abs(ground - d));
        field[p] = Math.max(ground, d) + h * h / .376;
      }
    }
    let n = 0;
    count = 0;
    for (let k = 0; k < nz - 1; ++k) for (let j = 0; j < ny - 1; ++j) {
      let p = k * layer + j * nx;
      for (let i = 0; i < nx - 1; ++i, ++p) {
        const inside = field[p] < 0;
        if ((field[p + 1] < 0) === inside && (field[p + nx] < 0) === inside &&
            (field[p + nx + 1] < 0) === inside && (field[p + layer] < 0) === inside &&
            (field[p + layer + 1] < 0) === inside && (field[p + layer + nx] < 0) === inside &&
            (field[p + layer + nx + 1] < 0) === inside) continue;
        let x = 0, y = 0, z = 0, crosses = 0;
        for (let e = 0; e < edges.length; e += 2) {
          const a = edges[e], b = edges[e + 1];
          const d = field[p + corners[a]], f = field[p + corners[b]];
          if ((d < 0) === (f < 0)) continue;
          const u = d / (d - f);
          x += (a & 1) + (e < 8 ? u : 0);
          y += ((a >> 1) & 1) + (e >= 8 && e < 16 ? u : 0);
          z += ((a >> 2) & 1) + (e >= 16 ? u : 0);
          crosses++;
        }
        const at = 3 * n;
        pos[at] = startX + (i + x / crosses) * step;
        pos[at + 1] = startY + (j + y / crosses) * step;
        pos[at + 2] = startZ + (k + z / crosses) * step;
        colors[at] = colors[at+1] = colors[at+2] = 1;
        // The gradient of the implicit field gives continuous lighting on the skin.
        const a = field[p], b = field[p+1], c = field[p+nx], d = field[p+nx+1];
        const f = field[p+layer], g = field[p+layer+1], h = field[p+layer+nx], q = field[p+layer+nx+1];
        const dx = b+d+g+q-a-c-f-h, dy = c+d+h+q-a-b-f-g, dz = f+g+h+q-a-b-c-d;
        const scale = 1 / Math.max(0.000001, Math.sqrt(dx*dx + dy*dy + dz*dz));
        norm[at] = dx * scale; norm[at+1] = dy * scale; norm[at+2] = dz * scale;
        cell[n] = p;
        ids[p] = n++;
        if ((b < 0) !== inside) inside ? quad(p, nx, layer) : quad(p, layer, nx);
        if ((c < 0) !== inside) inside ? quad(p, layer, 1) : quad(p, 1, layer);
        if ((f < 0) !== inside) inside ? quad(p, 1, nx) : quad(p, nx, 1);
      }
    }
    if (n > capacity || count > indices.length) throw new Error('Cat mesh exceeded its surface budget');
    vertexCount = n;
    geometry.setDrawRange(0, count);
    for (const attribute of [position, color, normal, index]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, attribute === index ? count : n * 3);
      attribute.needsUpdate = true;
    }
  }

  return { geometry, begin: () => field.fill(1), volume, limb, finish, get vertexCount() { return vertexCount; } };
}
