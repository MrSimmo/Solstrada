// Keeps the frame rate up: lowers render resolution first, then drops the costliest effects.
// Some devices cap the frame rate (battery saver, 50 Hz screens). There, drawing less changes
// nothing, so a step that does not help is undone and the cap becomes the new target.
const FLOOR = 0.55;

export class Governor {
  constructor(gfx, world) { this.gfx = gfx; this.world = world; this.target = 53; this.stage = 0; this.ceiling = 1; this.trial = null; this.reset(); }
  reset() { this.sum = 0; this.n = 0; this.good = 0; }

  sample(dt, active) {
    // Long gaps are tab switches or loads, not slow frames.
    if (this.off || !active || dt >= 0.25) { this.reset(); return; }
    this.sum += dt; this.n++;
    if (this.sum < 1.2) return;
    const fps = this.n / this.sum, g = this.gfx, s = g.dynamicScale;
    this.sum = 0; this.n = 0;

    if (this.trial) {
      const helped = fps > this.trial.fps * 1.05;
      if (helped) this.trial = null;
      else if (++this.trial.misses >= 2) {
        this.target = Math.min(this.target, fps * 0.9);
        this.ceiling = this.trial.scale;
        g.setDynamicScale(this.trial.scale);
        this.trial = null;
        return;
      }
    }
    if (fps < this.target) {
      this.good = 0;
      if (s > FLOOR) {
        this.trial = this.trial || { fps, scale: s, misses: 0 };
        if (!this.trial.misses) this.ceiling = Math.min(this.ceiling, s);
        g.setDynamicScale(Math.max(FLOOR, s - (fps < 38 ? 0.16 : 0.08)));
      } else if (this.stage === 0 && fps < 45) {
        this.stage = 1;
        g.tier = { ...g.tier, ao: false, motionBlur: false, shafts: false };
        g.buildPipeline(this.world.scene, this.world.camera);
        g.resize(g.width, g.height);
      }
    } else if (++this.good > 10 && s < this.ceiling - 0.05) { this.good = 0; g.setDynamicScale(Math.min(this.ceiling, s + 0.05)); }
  }
}
