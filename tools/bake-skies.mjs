// Ray-marches the cloudscapes in src/world/skies.js on the GPU and writes assets/sky/<stage>.jpg.
//   node tools/bake-skies.mjs [stage ...]
// The image holds light, not colour: red is sunlight reaching the viewer through the cloud, green is
// skylight, blue is opacity. The game tints them, so one bake works for any time of day.
// Layout (must match cloudUV in src/world/sky.js): u covers azimuth, stretched towards straight
// ahead; v is the square root of elevation, so the horizon gets most of the pixels.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from './browser.mjs';
import { SKIES, sunVec } from '../src/world/skies.js';

const W = 4096, H = 768, PORT = 8129;
const out = new URL('../assets/sky/', import.meta.url).pathname.replaceAll('%20', ' ');
mkdirSync(out, { recursive: true });

const NOISE = /* wgsl */`
@group(0) @binding(0) var dst : texture_storage_3d<rgba8unorm, write>;
fn h3(p: vec3i) -> vec3f { var q = vec3u(p + vec3i(4096)); q = q * vec3u(1597334673u, 3812015801u, 2798796415u); let n = (q.x ^ q.y ^ q.z); let r = vec3u(n) * vec3u(1597334673u, 3812015801u, 2798796415u); return vec3f(r ^ (r >> vec3u(15u))) / 4294967295.0; }
fn wrap(p: vec3i, n: i32) -> vec3i { return ((p % n) + n) % n; }
fn worley(p: vec3f, n: i32) -> f32 { let i = vec3i(floor(p)); let f = fract(p); var d = 9.0;
  for (var z=-1; z<=1; z++) { for (var y=-1; y<=1; y++) { for (var x=-1; x<=1; x++) { let o = vec3i(x,y,z); let q = vec3f(o) + h3(wrap(i+o, n)) - f; d = min(d, dot(q,q)); } } }
  return 1.0 - clamp(sqrt(d), 0.0, 1.0); }
fn grad(p: vec3f, n: i32) -> f32 { let i = vec3i(floor(p)); let f = fract(p); let u = f*f*f*(f*(f*6.0-15.0)+10.0); var r = 0.0;
  for (var k=0; k<8; k++) { let o = vec3i(k&1, (k>>1)&1, (k>>2)&1); let g = normalize(h3(wrap(i+o, n))*2.0-1.0); let w = mix(1.0-u, u, vec3f(o)); r += w.x*w.y*w.z*dot(g, f-vec3f(o)); } return r; }
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id)+0.5)/128.0; var g = 0.0; var a = 1.0; var fr = 4.0;
  for (var i=0; i<5; i++) { g += a*grad(p*fr, i32(fr)); a *= 0.5; fr *= 2.0; }
  let w0 = worley(p*4.0,4)*0.625 + worley(p*8.0,8)*0.25 + worley(p*16.0,16)*0.125;
  let w1 = worley(p*8.0,8)*0.625 + worley(p*16.0,16)*0.25 + worley(p*32.0,32)*0.125;
  let w2 = worley(p*16.0,16)*0.625 + worley(p*32.0,32)*0.25 + worley(p*64.0,64)*0.125;
  let pw = clamp(((g*0.9+0.5) - (1.0-w0)) / (1.0-(1.0-w0)) , 0.0, 1.0);
  textureStore(dst, id, vec4f(mix(pw, g*0.9+0.5, 0.25), w0, w1, w2)); }`;

const MARCH = /* wgsl */`
struct U { sun: vec4f, a: vec4f, b: vec4f, tile: vec4f };
@group(0) @binding(0) var<uniform> u : U;
@group(0) @binding(1) var n3 : texture_3d<f32>;
@group(0) @binding(2) var smp : sampler;
@group(0) @binding(3) var<storage, read_write> dst : array<vec4f>;
const R = 900000.0; const PI = 3.14159265;
fn rem(x: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return c + (x-a)/(b-a)*(d-c); }
fn height(p: vec3f) -> f32 { return length(p + vec3f(0.0,R,0.0)) - R; }
fn dens(p: vec3f, h: f32, fine: bool) -> f32 {
  let t = (h-u.a.y)/(u.a.z-u.a.y); if (t<0.0 || t>1.0) { return 0.0; }
  let q = p*u.b.x + vec3f(u.b.w*937.0, 0.0, u.b.w*611.0);
  // A footprint on the map decides where clouds stand and how tall they grow; three sizes of
  // billow then swell and eat the dome. Bases stay flat.
  let w1 = textureSampleLevel(n3, smp, vec3f(q.x/46000.0, 0.13+u.b.w*0.07, q.z/46000.0), 0.0);
  let w2 = textureSampleLevel(n3, smp, vec3f(q.x/15000.0, 0.61+u.b.w*0.03, q.z/15000.0), 0.0);
  let far = smoothstep(8000.0, 26000.0, length(p.xz));
  let F = w2.g*0.55 + w2.b*0.2 + w1.r*0.45;
  let m = clamp((F - (1.02 - u.a.x*0.62 - far*u.a.w*0.16))*3.0, 0.0, 1.0);
  if (m<=0.0) { return 0.0; }
  let top = pow(m, 0.62)*mix(0.40, 1.0, far)*mix(0.55, 1.0, w1.g);
  let n = textureSampleLevel(n3, smp, q/6400.0, 0.0);
  var bil = n.g; var soft = 0.10;
  if (fine) { let f = textureSampleLevel(n3, smp, q/2300.0 + vec3f(0.3), 0.0); let f2 = textureSampleLevel(n3, smp, q/760.0 + vec3f(0.7), 0.0); bil = n.g*0.52 + f.g*0.30 + f2.g*0.18; }
  let e = top - t + (bil - 0.60)*u.b.y*(0.30 + top*0.9);
  let base = smoothstep(0.0, 0.035, t + (bil-0.6)*0.05);
  let d = smoothstep(0.0, soft, e)*base*mix(1.0, 0.55, t);
  return d; }
fn hit(ro: vec3f, rd: vec3f, h: f32) -> f32 { let o = ro+vec3f(0.0,R,0.0); let b = dot(o,rd); let c = dot(o,o)-(R+h)*(R+h); return -b+sqrt(max(b*b-c,0.0)); }
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let px = vec2f(f32(id.x)+u.tile.x+0.5, f32(id.y)+0.5) / vec2f(${W}.0, ${H}.0); if (id.x+u32(u.tile.x) >= ${W}u || id.y>=${H}u) { return; }
  // Invert u = .5+.5*(1.5t-.5t^3) by Newton.
  let k = px.x*2.0-1.0; var t = k*0.7; for (var i=0;i<14;i++) { t -= (1.5*t-0.5*t*t*t-k)/max(1.5-1.5*t*t, 0.03); t = clamp(t,-1.0,1.0); }
  let az = t*PI; let v = 1.0-px.y; let el = v*v*PI*0.5;
  let rd = vec3f(sin(az)*cos(el), sin(el), -cos(az)*cos(el)); let ro = vec3f(0.0,2.0,0.0);
  let t0 = hit(ro,rd,u.a.y); let t1 = min(hit(ro,rd,u.a.z), 70000.0);
  var T = 1.0; var S = 0.0; var A = 0.0; let N = 420; 
  let jit = fract(sin(dot(vec2f(f32(id.x)+u.tile.x,f32(id.y)), vec2f(12.9898,78.233)))*43758.5453);
  let sig = 0.016*u.b.z; let span = min(t1-t0, 42000.0); let dt = span/f32(N); let mu = dot(rd,u.sun.xyz);
  var x = t0 + dt*jit;
  for (var i=0; i<N; i++) {
    let p = ro+rd*x; let h = height(p); let d = dens(p,h,true);
    if (d>0.001) {
      var od = 0.0; var ls = 40.0; var lp = p;
      for (var j=0;j<7;j++) { lp += u.sun.xyz*ls; od += dens(lp,height(lp), j<3)*ls; ls *= 1.75; }
      let ht = clamp((h-u.a.y)/(u.a.z-u.a.y),0.0,1.0);
      // Two exponentials stand in for multiple scattering.
      let beer = max(exp(-od*sig), exp(-od*sig*0.22)*0.42); let powder = 1.0-0.55*exp(-d*sig*260.0);
      let dT = exp(-d*sig*dt); let w = T*(1.0-dT);
      S += w*beer*powder; A += w*mix(0.35,1.0,pow(ht,0.6)); T *= dT; if (T<0.004) { break; }
    }
    x += dt;
  }
  let far = exp(-t0/60000.0);
  dst[(id.x) + id.y*${256}u] = vec4f(S, A, 1.0-T, far); }`;

const server = spawn(process.execPath, [new URL('./serve.mjs', import.meta.url).pathname.replaceAll('%20', ' '), String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await launch('chromium');
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
await page.goto(`http://localhost:${PORT}/manifest.webmanifest`).catch(() => {});
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SKIES);
for (const id of names) {
  const s = SKIES[id], t0 = Date.now();
  const b64 = await page.evaluate(async ({ NOISE, MARCH, W, H, s, sun }) => {
    const ad = await navigator.gpu.requestAdapter(), dev = await ad.requestDevice();
    dev.addEventListener('uncapturederror', (e) => console.log('gpu', e.error.message));
    const tex = dev.createTexture({ size: [128, 128, 128], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    const pipe = (code) => dev.createComputePipeline({ layout: 'auto', compute: { module: dev.createShaderModule({ code }), entryPoint: 'main' } });
    const pn = pipe(NOISE), pm = pipe(MARCH);
    let enc = dev.createCommandEncoder(), cp = enc.beginComputePass();
    cp.setPipeline(pn); cp.setBindGroup(0, dev.createBindGroup({ layout: pn.getBindGroupLayout(0), entries: [{ binding: 0, resource: tex.createView() }] })); cp.dispatchWorkgroups(32, 32, 32); cp.end(); dev.queue.submit([enc.finish()]);
    const TW = 256, ub = dev.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const sb = dev.createBuffer({ size: TW * H * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), rb = dev.createBuffer({ size: TW * H * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const bg = dev.createBindGroup({ layout: pm.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ub } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: dev.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' }) }, { binding: 3, resource: { buffer: sb } }] });
    const img = new Uint8Array(W * H * 3);
    for (let x0 = 0; x0 < W; x0 += TW) {
      dev.queue.writeBuffer(ub, 0, new Float32Array([...sun, 0, s.cover, s.base, s.top, s.bank, 1 / s.scale, s.fluff, s.dense, s.seed, x0, 0, 0, 0]));
      enc = dev.createCommandEncoder(); cp = enc.beginComputePass(); cp.setPipeline(pm); cp.setBindGroup(0, bg); cp.dispatchWorkgroups(TW / 8, H / 8); cp.end();
      enc.copyBufferToBuffer(sb, 0, rb, 0, TW * H * 16); dev.queue.submit([enc.finish()]);
      await rb.mapAsync(GPUMapMode.READ); const f = new Float32Array(rb.getMappedRange());
      const q = (v) => Math.min(255, Math.max(0, Math.sqrt(v) * 255 + Math.random() - 0.5));
      for (let y = 0; y < H; y++) for (let x = 0; x < TW; x++) { const a = (y * TW + x) * 4, b = (y * W + x0 + x) * 3; img[b] = q(f[a]); img[b + 1] = q(f[a + 1]); img[b + 2] = Math.min(255, Math.max(0, f[a + 2] * 255)); }
      rb.unmap();
    }
    let str = ''; for (let i = 0; i < img.length; i += 32768) str += String.fromCharCode.apply(null, img.subarray(i, i + 32768));
    return btoa(str);
  }, { NOISE, MARCH, W, H, s, sun: sunVec(s.sun) });
  const raw = join(tmpdir(), `sky-${id}.rgb`);
  writeFileSync(raw, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', raw, '-pix_fmt', 'yuvj444p', '-q:v', '4', `${out}${id}.jpg`]);
  rmSync(raw);
  console.log(id, Date.now() - t0, 'ms');
}
await browser.close(); server.kill();
