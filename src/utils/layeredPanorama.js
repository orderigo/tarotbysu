const DEFAULT_LAYERS = [
  { name: 'background', depth: 1, opacity: 1, scale: 1, parallax: 0, mask: { type: 'full' } },
  { name: 'midground', depth: 0.62, opacity: 0.22, scale: 0.996, parallax: 0.006, mask: { type: 'band', x: 0, y: 0.38, width: 1, height: 0.42 } },
  { name: 'foreground', depth: 0.34, opacity: 0.28, scale: 0.992, parallax: 0.012, mask: { type: 'band', x: 0, y: 0.58, width: 1, height: 0.28 } }
]

const MASK_TYPES = new Set(['full', 'rect', 'band', 'ellipse', 'polygon'])

function clampNumber(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, number))
}

function normalizePoint(point = {}) {
  return {
    x: clampNumber(point.x, 0, 1, 0.5),
    y: clampNumber(point.y, 0, 1, 0.5)
  }
}

function normalizeMask(mask = {}, fallback = { type: 'full' }) {
  const type = MASK_TYPES.has(mask.type) ? mask.type : fallback.type
  if (type === 'polygon') {
    const points = Array.isArray(mask.points) ? mask.points.map(normalizePoint).slice(0, 16) : []
    return points.length >= 3 ? { type, points } : normalizeMask(fallback)
  }

  if (type === 'full') return { type }

  return {
    type,
    x: clampNumber(mask.x, 0, 1, fallback.x ?? 0),
    y: clampNumber(mask.y, 0, 1, fallback.y ?? 0),
    width: clampNumber(mask.width, 0.02, 1, fallback.width ?? 1),
    height: clampNumber(mask.height, 0.02, 1, fallback.height ?? 1),
    feather: clampNumber(mask.feather, 0, 0.2, fallback.feather ?? 0.04)
  }
}

export function normalizeLayeredPanoramaData(data = {}) {
  const sourceLayers = Array.isArray(data.layers) && data.layers.length > 0 ? data.layers : DEFAULT_LAYERS
  const layers = sourceLayers.slice(0, 6).map((layer, index) => {
    const fallback = DEFAULT_LAYERS[index] || DEFAULT_LAYERS[1]
    const depth = clampNumber(layer.depth, 0.05, 1, fallback.depth)
    return {
      name: String(layer.name || fallback.name || `layer-${index + 1}`),
      depth,
      zIndex: clampNumber(layer.zIndex, 0, 10, Math.round((1 - depth) * 10)),
      opacity: clampNumber(layer.opacity, 0.04, 1, fallback.opacity),
      scale: clampNumber(layer.scale, 0.94, 1.04, layer.scale ?? (0.988 + depth * 0.012)),
      parallax: clampNumber(layer.parallax, 0, 0.04, layer.parallax ?? (1 - depth) * 0.016),
      verticalParallax: clampNumber(layer.verticalParallax, 0, 0.02, layer.verticalParallax ?? (1 - depth) * 0.008),
      blendMode: layer.blendMode === 'additive' ? 'additive' : 'normal',
      region: String(layer.region || 'full-panorama'),
      segmentationModel: String(layer.segmentationModel || data.segmentationModel || 'prompt-guided-sam-compatible'),
      inpaintPrompt: String(layer.inpaintPrompt || `Inpaint hidden background behind ${layer.name || fallback.name}.`),
      mask: normalizeMask(layer.mask, fallback.mask)
    }
  }).sort((a, b) => b.depth - a.depth)

  return {
    version: String(data.version || '2.0'),
    pipeline: String(data.pipeline || 'segmentation-inpaint-depth-multiplane'),
    segmentationModel: String(data.segmentationModel || 'SAM/Mask R-CNN compatible prompt masks'),
    inpaintingModel: String(data.inpaintingModel || 'generative inpainting fallback prompt'),
    depthModel: String(data.depthModel || 'monocular depth estimation prompt prior'),
    focalHint: String(data.focalHint || 'center horizon'),
    horizonBias: clampNumber(data.horizonBias, -0.25, 0.25, 0),
    layers
  }
}

export function getLayeredPanoramaFromResult(result = {}) {
  return normalizeLayeredPanoramaData(
    result.layeredPanorama ||
    result.savedLocation?.metadata?.layered_panorama ||
    result.metadata?.layered_panorama ||
    {}
  )
}
