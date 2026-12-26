import { generate } from './gen.js';
onmessage = (e) => {
  const { id, opts, job } = e.data;
  try {
    const w = generate(id, opts), t = [w.band.buffer, w.centre.buffer];
    for (const c of w.chunks) t.push(c.pos.buffer, c.nrm.buffer, c.mix.buffer, c.idx.buffer);
    for (const k in w.scatter) t.push(w.scatter[k].buffer);
    postMessage({ job, world: w }, t);
  } catch (err) { postMessage({ job, error: String(err && err.stack || err) }); }
};
