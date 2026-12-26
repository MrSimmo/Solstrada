# Meshes must announce their own disposal, and shaders die with their last user

three.js 0.188 (WebGPURenderer) keeps every drawn mesh in a strong set until the mesh dispatches `dispose`; `geometry.dispose()` is not enough. Streaming stages without it leaked about 10 MB each. Use `release()` in `src/core/release.js`.

The other half: when the last mesh using a compiled shader is released, the shader goes too. Releasing the old stage before the new one is drawn recompiled everything they share (50–130 ms). `StageWorld.show` therefore frees the old stage a few frames later, and `warm.js` keeps its warm-up objects alive on purpose. Guarded by "a stage is let go once it is behind" in `tests/platform.spec.mjs`.
