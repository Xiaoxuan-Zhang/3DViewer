const subtract = (a, b) => a.map((v, i) => v - b[i]);
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const unit = (v) => v.map((x) => x / (Math.hypot(...v) || 1));
const vector = (data, index, size = 3) => data.slice(index * size, (index + 1) * size);

export function calcTangents(vertices, uvs, indices, normals = []) {
  const tangents = Array(vertices.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const face = indices.slice(i, i + 3);
    const [a, b, c] = face.map((j) => vector(vertices, j));
    const [p, q, r] = face.map((j) => vector(uvs, j, 2));
    const [u, v] = subtract(q, p),
      [s, t] = subtract(r, p);
    const det = u * t - v * s;
    if (Math.abs(det) < 1e-10) continue;
    const ab = subtract(b, a),
      ac = subtract(c, a);
    const tangent = unit(ab.map((x, k) => (t * x - v * ac[k]) / det));
    face.forEach((j) => tangent.forEach((x, k) => (tangents[j * 3 + k] += x)));
  }
  for (let i = 0; i < vertices.length; i += 3) {
    const n = normals.slice(i, i + 3);
    let t = tangents.slice(i, i + 3);
    if (n.length && Math.hypot(...cross(n, t)) < 1e-7)
      t = cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n);
    tangents.splice(i, 3, ...unit(t));
  }
  return tangents;
}

export default function parseObj(text) {
  const data = { v: [], vt: [], vn: [] };
  const vertices = [],
    texCoords = [],
    normals = [],
    indices = [];
  const cache = new Map();
  for (const [line, raw] of text.split(/\r?\n/).entries()) {
    const [kind, ...args] = raw.split("#")[0].trim().split(/\s+/);
    const invalid = () => {
      throw new Error("Invalid OBJ data at line " + (line + 1));
    };
    if (["v", "vn", "vt"].includes(kind)) {
      const count = kind === "vt" ? 2 : 3;
      const values = args.slice(0, count).map(Number);
      if (values.length !== count || !values.every(Number.isFinite)) invalid();
      data[kind].push(values);
    } else if (kind === "f") {
      if (args.length < 3) invalid();
      const face = args.map((token) => {
        const refs = token.split("/");
        return ["v", "vt", "vn"].map((type, i) => {
          if (i && !refs[i]) return null;
          const index = Number(refs[i]);
          const id = index < 0 ? data[type].length + index : index - 1;
          if (!data[type][id]) invalid();
          return id;
        });
      });
      for (let i = 2; i < face.length; i++) {
        const tri = [face[0], face[i - 1], face[i]];
        const [a, b, c] = tri.map(([j]) => data.v[j]);
        const normal = unit(cross(subtract(b, a), subtract(c, a)));
        for (const [v, uv, n] of tri) {
          const key = [v, uv, n].join("/");
          if (n === null || !cache.has(key)) {
            cache.set(key, vertices.length / 3);
            vertices.push(...data.v[v]);
            texCoords.push(...(data.vt[uv] || [0, 0]));
            normals.push(...(data.vn[n] || normal));
          }
          indices.push(cache.get(key));
        }
      }
    }
  }
  if (!indices.length) throw new Error("Choose an OBJ containing faces.");
  // Centre and scale every model to the same bounding sphere for orbit controls.
  const lo = [Infinity, Infinity, Infinity],
    hi = lo.map((x) => -x);
  vertices.forEach((v, i) => {
    const k = i % 3;
    lo[k] = Math.min(lo[k], v);
    hi[k] = Math.max(hi[k], v);
  });
  const centre = lo.map((x, i) => (x + hi[i]) / 2);
  let radius = 0;
  for (let i = 0; i < vertices.length; i += 3)
    radius = Math.max(radius, Math.hypot(...subtract(vertices.slice(i, i + 3), centre)));
  if (!radius || !Number.isFinite(radius)) throw new Error("Invalid OBJ dimensions.");
  vertices.forEach((v, i) => (vertices[i] = ((v - centre[i % 3]) * 2) / radius));
  return {
    vertices,
    texCoords,
    normals,
    indices,
    tangents: calcTangents(vertices, texCoords, indices, normals),
  };
}
