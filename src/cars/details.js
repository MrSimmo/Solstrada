// Panel gaps, windows, trim and lamps, drawn in metres and projected onto the bodywork.
// Four panels share one picture: side (l, y), top (|x|, l), tail (|x|, y), nose (|x|, y).
import * as THREE from 'three/webgpu';

const GAP = '#050506', GLASS = '#04080f', TRIM = '#0d0e10', TAIL = '#d40a06', HEAD = '#ffffff', AMBER = '#e87606', PLATE = '#cfc9a8', STEEL = '#9aa0a6';

class Panel {
  constructor(g, x, y, w, h, u0, u1, v0, v1) { Object.assign(this, { g, x, y, w, h, u0, u1, v0, v1 }); this.k = w / Math.abs(u1 - u0); }
  p(u, v) { return [this.x + (u - this.u0) / (this.u1 - this.u0) * this.w, this.y + (v - this.v0) / (this.v1 - this.v0) * this.h]; }
  clip(fn) { const g = this.g; g.save(); g.beginPath(); g.rect(this.x, this.y, this.w, this.h); g.clip(); fn(this); g.restore(); }
  path(pts, close) { const g = this.g; g.beginPath(); pts.forEach((q, i) => { const a = this.p(q[0], q[1]); if (q.length === 4) { const b = this.p(q[2], q[3]); g.quadraticCurveTo(...a, ...b); } else i ? g.lineTo(...a) : g.moveTo(...a); }); if (close) g.closePath(); }
  line(pts, w = 0.006, col = GAP, close = false) { this.path(pts, close); this.g.strokeStyle = col; this.g.lineWidth = w * this.k; this.g.lineJoin = 'round'; this.g.stroke(); }
  // Shapes that start on the centre line run past it, so no outline shows down the middle.
  fill(pts, col, edge) { if (this.half) pts = pts.map(([a, b]) => [a === 0 ? -0.15 : a, b]); this.path(pts, true); this.g.fillStyle = col; this.g.fill(); if (edge) { this.g.strokeStyle = edge[1]; this.g.lineWidth = edge[0] * this.k; this.g.lineJoin = 'round'; this.g.stroke(); } }
  rect(u, v, du, dv, col) { this.fill([[u, v], [u + du, v], [u + du, v + dv], [u, v + dv]], col); }
}

// Bounds: [l min, l max], height, half width. Must match what the material is told.
export const BOUNDS = { vela: [-2.3, 2.3, 1.2, 1.1], kestrel: [-2.3, 2.3, 1.2, 1.1], magna: [-2.4, 2.4, 1.35, 1.1], hatch: [-2, 2, 1.5, 1.0], saloon: [-2.4, 2.4, 1.5, 1.05], van: [-2.4, 2.4, 2.1, 1.05], pickup: [-2.6, 2.6, 1.7, 1.1], truck: [-5, 5, 3.9, 1.4], coach: [-5.2, 5.2, 3.4, 1.4] };

const DRAW = {
  vela(s, t, r, n) {
    s.line([[0.70, 0.76], [0.62, 0.60], [0.55, 0.30], [-0.05, 0.27], [-0.50, 0.30], [-0.52, 0.62], [-0.46, 0.80]]); s.line([[2.2, 0.40], [1.70, 0.40]]); s.line([[-1.72, 0.45], [-2.2, 0.45]]); s.rect(-0.38, 0.645, 0.15, 0.022, GAP); s.line([[-1.1, 0.80], [-1.1, 0.72], [-0.95, 0.72], [-0.95, 0.80], [-1.1, 0.80]], 0.005);
    s.rect(1.92, 0.44, 0.09, 0.03, AMBER);
    t.line([[0, 1.95], [0.52, 1.92], [0.66, 0.80]]); t.line([[0, -0.86], [0.56, -0.86], [0.62, -1.92], [0, -1.92]]); t.line([[0.45, 1.60], [0.75, 1.60], [0.75, 1.84], [0.45, 1.84]], 0.007, GAP, true);
    for (let i = 0; i < 5; i++) t.rect(0.14, 1.02 + i * 0.05, 0.30, 0.018, GAP);
  },
  kestrel(s, t, r, n) {
    s.fill([[0.74, 0.785], [0.30, 1.030], [0.05, 1.062], [-0.40, 1.050], [-0.62, 0.990], [-0.62, 0.830]], GLASS, [0.018, TRIM]); s.rect(-0.40, 0.80, 0.03, 0.27, TRIM); s.fill([[-0.70, 0.84], [-0.70, 0.975], [-1.05, 0.90], [-1.15, 0.865]], TRIM);
    s.line([[0.74, 0.78], [0.64, 0.58], [0.58, 0.28], [-0.36, 0.28], [-0.46, 0.60], [-0.40, 0.81]]); s.line([[2.2, 0.375], [-2.2, 0.375]], 0.016, TRIM); s.rect(-0.32, 0.63, 0.15, 0.022, GAP); s.line([[-1.56, 0.45], [-2.1, 0.47]]);
    t.fill([[0, 0.93], [0.66, 0.86], [0.575, 0.36], [0, 0.31]], GLASS, [0.02, TRIM]); t.fill([[0, -0.78], [0.50, -0.80], [0.44, -1.66], [0, -1.66]], TRIM);
    t.line([[0, 1.92], [0.60, 1.88], [0.70, 0.98]]); t.line([[0.47, 1.51], [0.77, 1.51], [0.77, 1.73], [0.47, 1.73]], 0.007, GAP, true); t.fill([[0.12, 1.06], [0.46, 1.06], [0.42, 1.24], [0.16, 1.24]], TRIM); t.line([[0, -1.74], [0.78, -1.72]]); t.line([[0, 0.26], [0.50, 0.26], [0.50, -0.42], [0, -0.42]], 0.005);
  },
  magna(s, t, r, n) {
    s.fill([[0.68, 0.905], [0.26, 1.165], [0.0, 1.205], [-0.42, 1.205], [-0.56, 0.925]], GLASS, [0.018, TRIM]); s.fill([[-0.66, 0.93], [-0.55, 1.185], [-0.86, 1.13], [-1.26, 0.965]], GLASS, [0.016, TRIM]);
    s.line([[0.68, 0.90], [0.62, 0.62], [0.58, 0.29], [-0.48, 0.29], [-0.58, 0.60], [-0.58, 0.92]]); s.rect(-0.46, 0.70, 0.16, 0.024, STEEL); s.line([[2.3, 0.42], [1.78, 0.42]]); s.line([[-1.78, 0.45], [-2.3, 0.45]]); s.rect(-1.42, 0.80, 0.13, 0.11, GAP); s.rect(-1.412, 0.808, 0.114, 0.094, '#00000000');
    t.fill([[0, 0.92], [0.68, 0.85], [0.565, 0.34], [0, 0.27]], GLASS, [0.02, TRIM]); t.fill([[0, -0.92], [0.50, -0.90], [0.62, -1.62], [0, -1.70]], GLASS, [0.02, TRIM]);
    t.line([[0, 2.06], [0.50, 2.02], [0.70, 0.98]]); t.line([[0.10, 1.98], [0.13, 1.0]], 0.006); t.line([[0, -1.80], [0.66, -1.76]]); for (const l of [1.30, 1.36, 1.42]) t.rect(0.20, l, 0.24, 0.022, GAP);
  },
  hatch(s, t, r, n) {
    s.fill([[0.78, 0.955], [0.36, 1.27], [-0.22, 1.315], [-0.22, 0.965]], GLASS, [0.02, TRIM]); s.fill([[-0.30, 0.965], [-0.30, 1.315], [-1.05, 1.295], [-1.40, 1.02], [-1.40, 0.97]], GLASS, [0.02, TRIM]);
    s.line([[0.78, 0.95], [0.70, 0.60], [0.66, 0.30], [-0.24, 0.30], [-0.26, 0.96]]); s.rect(-0.16, 0.80, 0.15, 0.03, TRIM); s.rect(-2, 0.40, 4, 0.075, TRIM); s.rect(1.44, 0.66, 0.3, 0.11, HEAD); s.rect(-1.75, 0.70, 0.14, 0.24, TAIL);
    t.fill([[0, 0.92], [0.64, 0.84], [0.56, 0.40], [0, 0.34]], GLASS, [0.02, TRIM]); t.line([[0, 1.62], [0.56, 1.58], [0.66, 0.98]]);
    r.fill([[0, 0.985], [0.56, 0.985], [0.50, 1.28], [0, 1.30]], GLASS, [0.02, TRIM]); r.rect(0.50, 0.68, 0.24, 0.24, TAIL); r.rect(0.50, 0.76, 0.24, 0.05, AMBER); r.rect(0, 0.36, 0.9, 0.12, TRIM); r.rect(0, 0.60, 0.25, 0.11, PLATE); r.line([[0, 0.54], [0.66, 0.54], [0.70, 0.95]]);
    n.rect(0.40, 0.62, 0.30, 0.15, HEAD); n.rect(0, 0.64, 0.37, 0.10, TRIM); n.rect(0, 0.36, 0.9, 0.12, TRIM); n.rect(0, 0.46, 0.25, 0.10, PLATE); n.rect(0.58, 0.52, 0.14, 0.06, AMBER);
  },
  saloon(s, t, r, n) {
    s.fill([[0.88, 0.965], [0.42, 1.255], [-0.18, 1.300], [-0.18, 0.980]], GLASS, [0.02, STEEL]); s.fill([[-0.25, 0.980], [-0.25, 1.300], [-0.78, 1.275], [-1.22, 1.05], [-1.22, 0.985]], GLASS, [0.02, STEEL]);
    s.line([[0.88, 0.96], [0.82, 0.60], [0.80, 0.30], [-0.22, 0.30], [-0.22, 0.97]]); s.line([[-0.22, 0.30], [-0.92, 0.30], [-1.06, 0.62], [-1.20, 0.98]]); s.rect(-0.14, 0.82, 0.16, 0.028, STEEL); s.rect(-1.14, 0.82, 0.16, 0.028, STEEL); s.rect(-2.4, 0.50, 4.8, 0.045, TRIM); s.rect(1.86, 0.66, 0.3, 0.12, HEAD); s.rect(-2.2, 0.72, 0.24, 0.15, TAIL);
    t.fill([[0, 1.00], [0.70, 0.92], [0.60, 0.43], [0, 0.37]], GLASS, [0.02, TRIM]); t.fill([[0, -0.98], [0.56, -0.96], [0.66, -1.44], [0, -1.50]], GLASS, [0.02, TRIM]); t.line([[0, 2.0], [0.62, 1.96], [0.74, 1.06]]); t.line([[0, -1.62], [0.66, -1.58], [0.68, -2.2]]);
    r.rect(0.38, 0.71, 0.44, 0.17, TAIL); r.rect(0.60, 0.71, 0.06, 0.17, HEAD); r.rect(0, 0.36, 1, 0.13, TRIM); r.rect(0, 0.72, 0.26, 0.11, PLATE); r.line([[0, 0.62], [0.72, 0.62]]);
    n.rect(0.44, 0.64, 0.34, 0.14, HEAD); n.rect(0, 0.64, 0.40, 0.14, TRIM); n.rect(0, 0.36, 1, 0.12, TRIM); n.rect(0, 0.42, 0.26, 0.10, PLATE);
  },
  van(s, t, r, n) {
    s.fill([[1.64, 1.18], [1.40, 1.74], [0.95, 1.78], [0.95, 1.18]], GLASS, [0.025, TRIM]); s.fill([[0.80, 1.20], [0.80, 1.76], [-0.30, 1.76], [-0.30, 1.20]], GLASS, [0.025, TRIM]); s.fill([[-0.45, 1.20], [-0.45, 1.76], [-1.75, 1.76], [-1.75, 1.20]], GLASS, [0.025, TRIM]);
    s.line([[1.70, 1.16], [1.68, 0.34], [0.86, 0.34], [0.86, 1.84], [1.34, 1.82]]); s.line([[0.86, 0.34], [-0.36, 0.34], [-0.36, 1.84], [0.86, 1.84]]); s.rect(0.92, 0.98, 0.16, 0.03, TRIM); s.rect(-2.4, 0.98, 4.8, 0.02, '#e9e4d6'); s.rect(-2.4, 0.40, 4.8, 0.06, TRIM); s.rect(-2.2, 0.80, 0.12, 0.34, TAIL);
    t.line([[0.70, 1.2], [0.70, -1.8]], 0.03, TRIM);
    r.fill([[0, 1.20], [0.70, 1.20], [0.66, 1.72], [0, 1.74]], GLASS, [0.025, TRIM]); r.rect(0.72, 0.78, 0.14, 0.36, TAIL); r.rect(0.72, 0.90, 0.14, 0.09, AMBER); r.rect(0, 0.34, 1, 0.12, TRIM); r.rect(0, 0.70, 0.26, 0.12, PLATE); r.line([[0, 0.56], [0.74, 0.56], [0.74, 1.8]]);
    n.fill([[0, 1.16], [0.76, 1.16], [0.70, 1.72], [0, 1.75]], GLASS, [0.025, TRIM]); n.rect(0.52, 0.68, 0.26, 0.18, HEAD); n.rect(0, 0.70, 0.46, 0.12, TRIM); n.rect(0, 0.34, 1, 0.12, TRIM); n.rect(0, 0.46, 0.26, 0.11, PLATE);
  },
  pickup(s, t, r, n) {
    s.fill([[0.86, 1.13], [0.50, 1.455], [-0.05, 1.500], [-0.46, 1.480], [-0.50, 1.14]], GLASS, [0.022, TRIM]); s.line([[0.88, 1.12], [0.84, 0.72], [0.80, 0.46], [-0.50, 0.46], [-0.58, 1.12]]); s.line([[-0.66, 1.10], [-0.66, 0.46]]); s.rect(-0.44, 0.95, 0.16, 0.03, TRIM); s.rect(-2.6, 0.48, 5.2, 0.06, TRIM); s.rect(2.12, 0.80, 0.26, 0.16, HEAD); s.rect(-2.42, 0.82, 0.12, 0.24, TAIL);
    t.fill([[0, 0.98], [0.76, 0.90], [0.68, 0.52], [0, 0.46]], GLASS, [0.022, TRIM]); t.line([[0, 2.22], [0.66, 2.18], [0.80, 1.06]]); t.line([[0.14, 2.1], [0.17, 1.1]]);
    r.fill([[0, 1.18], [0.62, 1.18], [0.58, 1.46], [0, 1.48]], GLASS, [0.022, TRIM]); r.rect(0.74, 0.76, 0.14, 0.30, TAIL); r.rect(0, 0.40, 1.1, 0.14, STEEL); r.rect(0, 0.58, 0.26, 0.11, PLATE); r.line([[0, 0.72], [0.70, 0.72], [0.70, 1.1]]);
    n.rect(0.56, 0.78, 0.28, 0.18, HEAD); n.rect(0, 0.78, 0.52, 0.18, TRIM); for (let i = 0; i < 4; i++) n.rect(0, 0.80 + i * 0.045, 0.52, 0.012, STEEL); n.rect(0, 0.44, 1.1, 0.16, STEEL); n.rect(0, 0.48, 0.26, 0.10, PLATE);
  },
  truck(s, t, r, n) {
    s.fill([[3.80, 1.72], [3.72, 2.48], [2.90, 2.48], [2.90, 1.72]], GLASS, [0.03, TRIM]); s.line([[3.86, 0.80], [3.84, 2.60], [2.72, 2.60], [2.72, 0.80]], 0.02); s.rect(2.80, 1.52, 0.26, 0.05, TRIM); s.rect(-4.7, 2.05, 6.7, 0.42, '#c9271f'); s.rect(-4.7, 1.90, 6.7, 0.09, '#ffc21f'); s.rect(-4.7, 0.90, 6.7, 0.06, STEEL); for (let i = 0; i < 7; i++) s.rect(-4.5 + i * 1.0, 0.98, 0.16, 0.07, AMBER);
    r.rect(0, 0.90, 1.3, 0.10, STEEL); r.line([[0, 1.0], [0, 3.6]], 0.03, TRIM); r.line([[0.30, 1.0], [0.30, 3.6]], 0.03, STEEL); r.line([[0.72, 1.0], [0.72, 3.6]], 0.03, STEEL); r.line([[1.16, 1.0], [1.16, 3.6]], 0.03, TRIM); r.rect(0.84, 0.93, 0.36, 0.17, TAIL); r.rect(0.84, 0.93, 0.10, 0.17, AMBER); r.rect(0, 1.90, 1.3, 0.56, '#c9271f'); r.rect(0, 1.78, 1.3, 0.10, '#ffc21f'); r.rect(0, 1.06, 0.28, 0.13, PLATE);
    n.fill([[0, 1.72], [1.02, 1.72], [0.98, 2.54], [0, 2.56]], GLASS, [0.03, TRIM]); n.rect(0, 1.02, 0.86, 0.46, TRIM); for (let i = 0; i < 5; i++) n.rect(0, 1.08 + i * 0.08, 0.86, 0.02, STEEL); n.rect(0.66, 0.68, 0.36, 0.17, HEAD); n.rect(0, 0.66, 0.6, 0.18, STEEL);
  },
  coach(s, t, r, n) {
    s.fill([[4.60, 1.55], [4.42, 2.72], [3.80, 2.72], [3.80, 1.30]], GLASS, [0.03, TRIM]); for (let i = 0; i < 6; i++) s.fill([[3.60 - i * 1.38, 1.66], [3.60 - i * 1.38, 2.72], [2.34 - i * 1.38, 2.72], [2.34 - i * 1.38, 1.66]], GLASS, [0.03, TRIM]);
    s.rect(-5.2, 1.26, 10.4, 0.10, '#ffffffff'); s.rect(-5.2, 1.40, 10.4, 0.05, '#ffc21f'); s.rect(-5.2, 0.44, 10.4, 0.05, TRIM); for (let i = 0; i < 4; i++) s.line([[2.4 - i * 1.3, 0.52], [2.4 - i * 1.3, 1.18], [1.2 - i * 1.3, 1.18], [1.2 - i * 1.3, 0.52]], 0.016, GAP, true);
    r.fill([[0, 1.86], [0.94, 1.86], [0.90, 2.70], [0, 2.74]], GLASS, [0.03, TRIM]); r.rect(0.90, 0.78, 0.20, 0.62, TAIL); r.rect(0.90, 1.02, 0.20, 0.14, AMBER); r.rect(0, 0.46, 1.3, 0.12, TRIM); r.rect(0, 0.80, 0.28, 0.13, PLATE); for (let i = 0; i < 6; i++) r.rect(0, 1.10 + i * 0.09, 0.72, 0.035, GAP);
    n.fill([[0, 1.42], [1.08, 1.42], [1.02, 2.80], [0, 2.84]], GLASS, [0.03, TRIM]); n.rect(0.66, 0.80, 0.40, 0.20, HEAD); n.rect(0, 0.46, 1.3, 0.14, TRIM); n.rect(0, 0.64, 0.28, 0.12, PLATE); n.rect(0, 2.88, 0.8, 0.2, '#ffd98a');
  },
};

export function detailMap(name, big) {
  const W = big ? 2048 : 1024, H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), [l0, l1, top, half] = BOUNDS[name];
  const side = new Panel(g, 0, 0, W, H / 2, l0, l1, top, 0), roof = new Panel(g, 0, H / 2, W, H / 4, l0, l1, 0, half), tail = new Panel(g, 0, H * 0.75, W / 2, H / 4, 0, half, top, 0), nose = new Panel(g, W / 2, H * 0.75, W / 2, H / 4, 0, half, top, 0);
  // The top panel is drawn with (x, l), so swap its axes.
  roof.p = (x, l) => [(l - l0) / (l1 - l0) * W, H / 2 + x / half * H / 4]; roof.k = W / (l1 - l0); tail.k = nose.k = H / 4 / top;
  const all = [side, roof, tail, nose]; for (const p of [roof, tail, nose]) p.half = true;
  // Each panel clips itself, so strokes never leak into its neighbour.
  const rec = all.map((p) => new Proxy(p, { get: (t, k) => (['line', 'fill', 'rect'].includes(k) ? (...a) => t.clip(() => Panel.prototype[k].apply(t, a)) : t[k]) }));
  DRAW[name](...rec);
  const tex = new THREE.CanvasTexture(c); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
