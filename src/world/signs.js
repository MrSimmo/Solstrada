// Gantries, direction signs, chevrons and the crash cushion. Lettering is drawn once per stage
// into one picture that all boards share.
import * as THREE from 'three/webgpu';
import { attribute, varying, vec3, vec4, float, texture, uv, normalize, normalWorldGeometry, positionWorld, step, max, mix, time, sin } from 'three/tsl';
import { release } from '../core/release.js';
import { env, headlight } from './sky.js';
import { atRoad, box, strip, toGeometry } from './road.js';
import { forkNose } from './gen.js';
import { FORK, HALF, TUNNEL_IN } from '../track/path.js';
import { nextStage, STAGES } from '../track/stages.js';

const TINT = { cala: '#0f7fb8', vigna: '#8a7a1c', redgate: '#b4471b', elder: '#1f6b3a', marsh: '#8a5a68', thunder: '#3f5668', whitecrown: '#3f6ea8', tramonto: '#d4562a', neon: '#a3178a', aurora: '#0b7f78' };
const FONT = '"Barlow Semi Condensed", "Barlow Condensed", sans-serif';
const W = 1024, H = 1024;

function board(g, x, y, w, h, fill, edge = '#ffffff') { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeStyle = edge; g.lineWidth = 7; g.strokeRect(x + 9, y + 9, w - 18, h - 18); }
function arrow(g, x, y, s, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.8, 0); g.lineTo(s * 0.32, 0); g.lineTo(s * 0.32, s); g.lineTo(-s * 0.32, s); g.lineTo(-s * 0.32, 0); g.lineTo(-s * 0.8, 0); g.closePath(); g.fill(); g.restore(); }
function fit(g, text, w, size, weight = 700, font = FONT) { do g.font = `${weight} ${size}px ${font}`; while (g.measureText(text).width > w && (size -= 2) > 10); }

// Cells of the picture, in pixels.
const CELL = { left: [0, 0, 512, 230], right: [512, 0, 512, 230], banner: [0, 232, 1024, 150], chevR: [0, 384, 256, 256], chevL: [256, 384, 256, 256], nose: [512, 384, 256, 256], check: [768, 384, 256, 128], plain: [768, 514, 128, 126], goal: [0, 642, 1024, 190], stripe: [898, 514, 126, 126] };

export function drawSigns(stage) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (!stage.goal && !stage.race) for (const [k, side] of [['left', -1], ['right', 1]]) {
    const [x, y, w, h] = CELL[k], n = STAGES[nextStage(stage.id, side)]; board(g, x, y, w, h, TINT[n.id]); g.fillStyle = '#fff';
    arrow(g, side < 0 ? x + 76 : x + w - 76, y + h / 2, 54, side * 0.72); fit(g, n.name, w - 180, 76); g.fillText(n.name, x + w / 2 + (side < 0 ? 52 : -52), y + h / 2 + 4);
  }
  { const [x, y, w, h] = CELL.banner; g.fillStyle = stage.first ? '#ff4a3d' : '#ffc21f'; g.fillRect(x, y, w, h); g.fillStyle = stage.first ? '#ffffff' : '#23186b'; g.font = '800 118px "Sansita Swashed", serif'; g.fillText('Checkpoint', x + w / 2, y + h / 2 + 6); }
  { const [x, y, w, h] = CELL.goal; g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h); g.fillStyle = '#ff4a3d'; g.font = '800 140px "Sansita Swashed", serif'; g.fillText(stage.first && !stage.race ? 'Solstrada' : 'Finish', x + w / 2, y + h / 2 + 8); for (const s of [0, 1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i + j) & 1) { g.fillStyle = '#17171d'; g.fillRect(s ? x + w - 21 * (i + 1) : x + 21 * i, y + 21.2 * j, 21, 21.2); } }
  for (const [k, s] of [['chevR', 1], ['chevL', -1]]) { const [x, y, w, h] = CELL[k]; g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h); g.fillStyle = '#d3261c'; g.save(); g.translate(x + w / 2, y + h / 2); g.scale(s, 1); g.beginPath(); g.moveTo(-86, -112); g.lineTo(-10, -112); g.lineTo(86, 0); g.lineTo(-10, 112); g.lineTo(-86, 112); g.lineTo(6, 0); g.closePath(); g.fill(); g.restore(); }
  { const [x, y, w, h] = CELL.nose; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#ffc21f'; g.fillRect(x, y, w, h); g.fillStyle = '#17171d'; for (let i = -4; i < 6; i++) { g.beginPath(); g.moveTo(x + w / 2, y + i * 84); g.lineTo(x, y + i * 84 + 128); g.lineTo(x, y + i * 84 + 170); g.lineTo(x + w / 2, y + i * 84 + 42); g.lineTo(x + w, y + i * 84 + 170); g.lineTo(x + w, y + i * 84 + 128); g.closePath(); g.fill(); } g.restore(); }
  { const [x, y, w, h] = CELL.check; for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) & 1 ? '#17171d' : '#f6f6f2'; g.fillRect(x + i * 16, y + j * 16, 16, 16); } }
  { const [x, y, w, h] = CELL.stripe; g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h); g.fillStyle = '#ff4a3d'; for (let i = 0; i < 3; i++) g.fillRect(x + i * 42, y, 21, h); }
  g.fillStyle = '#ffffff'; g.fillRect(...CELL.plain);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

let shared = null;
function signMaterial() {
  if (shared) return shared;
  const m = new THREE.MeshStandardNodeMaterial(), map = texture(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)), glow = varying(attribute('aGlow', 'float'));
  const c = map.sample(uv()).rgb, n = normalize(normalWorldGeometry);
  m.colorNode = vec4(c.mul(0.78), 1); m.roughnessNode = float(0.45); m.metalnessNode = float(0); m.side = THREE.DoubleSide;
  // Reflective sheeting: bright in the headlights, and floodlit at night.
  m.emissiveNode = c.mul(headlight(positionWorld, n).mul(1.6).add(vec3(0.95, 0.92, 0.85).mul(glow).mul(env.lamps.mul(0.75).add(0.05))));
  shared = { m, map }; return shared;
}

export class Signs {
  constructor(road) { this.road = road; this.group = new THREE.Group(); this.mat = signMaterial(); this.list = []; }

  // A flat board at a matrix, showing one cell of the picture.
  quad(b, m, w, h, cell, glow = 1) {
    const [x, y, cw, ch] = CELL[cell], s = b.pos.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3(0, 0, 1).transformDirection(m);
    for (const [a, c] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { v.set(a * w / 2, c * h / 2, 0).applyMatrix4(m); b.pos.push(v.x, v.y, v.z); b.nrm.push(n.x, n.y, n.z); b.uv.push((x + (a + 1) / 2 * cw) / W, (y + (1 - c) / 2 * ch) / H); b.glow.push(glow); }
    b.idx.push(s, s + 3, s + 2, s, s + 2, s + 1);
  }

  build(stage, roads) {
    this.clear(); const b = { pos: [], nrm: [], uv: [], glow: [], idx: [] }, f = strip(), steel = { col: [0.40, 0.42, 0.45, 0], surf: [0.45, 0.8, 0, 0] }, M = (p, s, d, y = 0, yaw = 0) => atRoad(p, s, d, y, yaw, new THREE.Matrix4());
    const trunk = roads.trunk;
    // Steel frame over the road, with a truss across the top.
    const gantry = (s, hw, top, path = trunk) => { const at = [0, s]; for (const d of [-hw, hw]) for (const o of [-0.28, 0.28]) box(f, M(path, s, d, top / 2 - 0.3).multiply(new THREE.Matrix4().makeTranslation(0, 0, o)), 0.16, top + 0.8, 0.16, { ...steel, at }); for (const y of [top - 0.9, top]) for (const o of [-0.28, 0.28]) box(f, M(path, s, 0, y).multiply(new THREE.Matrix4().makeTranslation(0, 0, o)), hw * 2, 0.11, 0.11, { ...steel, at }); for (let x = -hw; x < hw; x += 1.6) box(f, M(path, s, x + 0.8, top - 0.45).multiply(new THREE.Matrix4().makeRotationZ(0.51 * ((x / 1.6) & 1 ? 1 : -1))), 1.8, 0.07, 0.07, { ...steel, at }); };
    this.marks = {};
    if (roads.left && !stage.race) {
      for (const s of [roads.split - FORK.hold - 60, roads.split - 16]) { const hw = trunk.at(s, {}).hw + 1.7; gantry(s, hw, 8.4); for (const d of [-1, 1]) this.quad(b, M(trunk, s, d * hw * 0.50, 7.5).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.42)), Math.min(8.6, hw * 0.9), 3.6, d < 0 ? 'left' : 'right'); }
      const n = forkNose(roads);
      if (n) { const m = new THREE.Matrix4().makeRotationY(-n.h).setPosition(n.x, n.y, n.z); for (let i = 0; i < 5; i++) for (const x of i < 1 ? [0] : [-0.5, 0.5]) { const q = m.clone().multiply(new THREE.Matrix4().makeTranslation(x * (1 + i * 0.12), 0.5, -i * 1.05 + 0.6)); box(f, q, 0.86, 1.0, 0.86, { col: i & 1 ? [0.10, 0.10, 0.11, 0] : [0.92, 0.55, 0.02, 0], surf: [0.55, 0, 0, 0], at: [0, roads.split] }); } this.quad(b, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.05, -0.6)), 1.9, 1.9, 'nose'); box(f, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.9, -0.72)), 0.14, 2.4, 0.10, steel); }
    }
    // Checkpoint half way, start or finish line.
    const arch = (s, cell, h) => { const hw = trunk.at(s, {}).hw + 1.75; for (const d of [-hw, hw]) { box(f, M(trunk, s, d, 3.4), 0.72, 7.4, 0.72, { col: [0.94, 0.93, 0.90, 0], surf: [0.5, 0, 0, 0], at: [d, s] }); for (const y of [0.7, 2.1, 3.5, 4.9]) this.quad(b, M(trunk, s, d, y + 0.3).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.375)), 0.70, 1.0, 'stripe'); } for (const o of [0.40, -0.40]) this.quad(b, M(trunk, s, 0, 6.9).multiply(new THREE.Matrix4().makeRotationY(o < 0 ? Math.PI : 0)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.40)), hw * 2 + 0.7, h, cell); box(f, M(trunk, s, 0, 6.9), hw * 2 + 0.7, h, 0.72, { col: [0.9, 0.9, 0.88, 0], surf: [0.6, 0, 0, 0], at: [0, s] }); };
    const goal = roads.finish ?? roads.split - FORK.hold - FORK.widen; this.marks.check = Math.round(goal / 2 / 10) * 10; arch(this.marks.check, 'banner', 2.3);
    this.marks.goal = goal; this.marks.start = stage.first ? 226 : TUNNEL_IN + 70;
    if (stage.race && !stage.first) { arch(this.marks.start, 'banner', 2.3); this.line(b, trunk, this.marks.start); }
    if (stage.race && !roads.finish) { arch(goal, 'goal', 2.9); this.line(b, trunk, goal); }
    if (stage.first) { arch(226, stage.race ? 'banner' : 'goal', 2.9); this.line(b, trunk, 226); }
    if (roads.finish) { arch(roads.finish, 'goal', 2.9); this.line(b, trunk, roads.finish); }
    // Chevrons round the outside of the sharper bends.
    for (const p of trunk.segs) { const R = Math.abs(p.turn) * Math.PI / 180 / ((p.s1 - p.s0) * 0.7); if (R < 0.0041) continue; const side = p.turn > 0 ? -1 : 1; for (let s = p.s0 + (p.s1 - p.s0) * 0.20; s < p.s1 - (p.s1 - p.s0) * 0.12; s += 21) { if (Math.abs(s - this.marks.check) < 10) continue; const q = trunk.at(s, {}), d = side * (q.hw + 2.3); this.quad(b, M(trunk, s, d, 1.32, side * 0.30 + (p.turn > 0 ? 0.1 : -0.1)), 1.15, 1.15, side < 0 ? 'chevR' : 'chevL', 0.6); box(f, M(trunk, s, d, 0.4), 0.08, 1.2, 0.08, { ...steel, at: [d, s] }); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(b.glow, 1)); g.setIndex(b.idx);
    const boards = new THREE.Mesh(g, this.mat.m), frames = new THREE.Mesh(toGeometry(f), this.road.fixtures); this.tex = drawSigns(stage);
    for (const m of [boards, frames]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; this.group.add(m); this.list.push(m); }
  }
  // Chequered line across the tarmac.
  line(b, path, s) { for (let i = 0; i < 4; i++) { const d = (i - 1.5) * (HALF / 2), m = atRoad(path, s, d, 0.05, 0, new THREE.Matrix4()).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); this.quad(b, m, HALF / 2, 1.8, 'check', 0.2); } }

  show() { this.mat.map.value = this.tex; }
  clear() { for (const m of this.list) release(m); this.list.length = 0; this.tex?.dispose(); this.tex = null; }
}
export { TINT, TUNNEL_IN };
