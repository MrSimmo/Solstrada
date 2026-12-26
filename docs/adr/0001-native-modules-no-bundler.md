# ADR-0001 — three.js WebGPURenderer, vendored, with native modules and no bundler

Date: 2026-12-26
Status: Accepted
Supersedes: –
Ticket: SOL-001
Spec: –

## Context
The game must run offline for ever, deploy to GitHub Pages, use WebGPU on capable devices and still run on phones without it. Every extra tool between the source and the deployed files is something that can break or need updating.

## Decision
- three.js 0.188.0 is copied into `vendor/three/` and resolved with an import map in `index.html`.
- `WebGPURenderer` with TSL node materials is the only renderer. It compiles the same materials to WGSL (WebGPU) or GLSL (WebGL2).
- Source is plain ES modules. The deployed site is the repository itself. `tools/build-sw.mjs` only rewrites the precache list in `sw.js`.
- Worker code does not import three, because workers do not get import maps.

## Alternatives Considered
- Vite + npm: smaller download through minification, but adds dependencies and a build step.
- `WebGLRenderer` with GLSL: wider sample base, but no WebGPU path.
- Babylon.js: comparable WebGPU support; the operator suggested three.js.

## Consequences
- About 800 KB (gzip) of engine code is fetched once, then cached by the service worker.
- Upgrading three.js means replacing the vendored files and rerunning the tests on both back ends.
- No type checking or minification.
