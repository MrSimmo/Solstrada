// Visual tiers. `scale` is render resolution relative to the output; `maxPixels` caps output size
// so a 5K display does not cost more than the tier was tuned for.
export const TIERS = {
  low: {
    label: 'Low', order: 0, maxPixels: 1.0e6, maxRatio: 1.25, scale: 1, msaa: 0,
    taa: false, ao: false, bloom: true, motionBlur: false, shafts: false, ssr: false, liveReflections: false,
    shadow: { cascades: 1, size: 1024, far: 60 }, view: 620, grass: 0, lod: 0.55, sky: 2048, cols: 81, particles: 0.4,
  },
  medium: {
    label: 'Medium', order: 1, maxPixels: 1.9e6, maxRatio: 1.6, scale: 1, msaa: 4,
    taa: false, ao: false, bloom: true, motionBlur: false, shafts: true, ssr: false, liveReflections: false,
    shadow: { cascades: 2, size: 1024, far: 110 }, view: 820, grass: 0.35, lod: 0.8, sky: 2048, cols: 97, particles: 0.7,
  },
  high: {
    label: 'High', order: 2, maxPixels: 3.7e6, maxRatio: 2, scale: 0.72, msaa: 0,
    taa: true, ao: true, bloom: true, motionBlur: true, shafts: true, ssr: true, liveReflections: false,
    shadow: { cascades: 3, size: 2048, far: 170 }, view: 1000, grass: 0.7, lod: 1, sky: 4096, cols: 113, particles: 1,
  },
  ultra: {
    label: 'Ultra', order: 3, maxPixels: 8.3e6, maxRatio: 2, scale: 0.85, msaa: 0,
    taa: true, ao: true, bloom: true, motionBlur: true, shafts: true, ssr: true, liveReflections: true,
    shadow: { cascades: 3, size: 2048, far: 230 }, view: 1250, grass: 1, lod: 1.35, sky: 4096, cols: 113, particles: 1.4,
  },
};
export const TIER_NAMES = ['low', 'medium', 'high', 'ultra'];

// iPad Pro panels that only shipped with an M4 or later, in physical pixels, long side first.
const M4_IPADS = ['2752x2064', '2420x1668'];

// First guess from what the browser tells us; the governor corrects it from real frame times.
// Safari never reports more than 8 cores on a Mac, so 8 has to be enough for the top tier, and
// core counts are not used at all on phones and tablets.
export function detectTier(isWebGPU) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const sides = [screen.width, screen.height].map((v) => Math.round(v * devicePixelRatio)).sort((a, b) => b - a);
  if (!isWebGPU) return mobile ? 'low' : cores >= 8 ? 'high' : 'medium';
  if (mobile) return M4_IPADS.includes(sides.join('x')) ? 'ultra' : sides[0] * sides[1] > 3.7e6 && Math.min(screen.width, screen.height) >= 768 ? 'high' : 'medium';
  return cores >= 8 ? 'ultra' : 'medium';
}
