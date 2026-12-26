# A NaN times zero is still NaN, and it paints the world black

`pow(x, 2.0)` with negative `x`, and `normalize(vec3(0))`, are NaN in WGSL. A term switched off by multiplying with a zero uniform still poisons the sum, and the final `max(0)` turns it black, so the symptom looks like missing light. Square with `x.mul(x)`, and never leave a direction uniform at zero (`env.beamDir` in `src/world/sky.js`).

Related: with several render targets, blend modes set for transparent surfaces also apply to opaque ones, so the alpha channel of a target cannot carry data. `surfaceInfo` in `src/core/gfx.js` packs the normal into two channels and keeps alpha at 1.
