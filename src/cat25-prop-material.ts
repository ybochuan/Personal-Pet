/** GPT-generated neutral material swatches. Existing paths remain the sole silhouette and hit geometry. */
const materials = {
  paper: 0, leather: 1, steel: 2, plastic: 3, nylon: 4, water: 5, scales: 6, cotton: 7,
  gold: 8, silk: 9, wax: 10, walnut: 11, wood: 11, glass: 12, velvet: 13, stone: 14, alloy: 15,
  wetNylon: 16, puddle: 17, frost: 18, powderSnow: 19, knit: 20, fleece: 21, rainGlass: 22, cloud: 23,
} as const
export type PropMaterial = keyof typeof materials
let baseAtlas: HTMLImageElement | undefined
let weatherAtlas: HTMLImageElement | undefined
let loading: Promise<boolean> | undefined
function loadAtlas(url: string | undefined, apply: (image: HTMLImageElement) => void): Promise<boolean> {
  if (!url) return Promise.resolve(false)
  return new Promise(resolve => {
    const img = new Image()
    img.onload = () => {
      if (img.naturalWidth < 64 || img.naturalHeight < 64) return resolve(false)
      apply(img)
      resolve(true)
    }
    img.onerror = () => resolve(false)
    img.src = url
  })
}
export function preloadPropMaterials(baseUrl?: string, weatherUrl?: string): Promise<boolean> {
  if (typeof Image === 'undefined') return Promise.resolve(false)
  if (!loading && !baseUrl && !weatherUrl) return Promise.resolve(false)
  return loading ??= Promise.all([
    loadAtlas(baseUrl, img => { baseAtlas = img }),
    loadAtlas(weatherUrl, img => { weatherAtlas = img }),
  ]).then(results => results.some(Boolean))
}
/** Overlay the generated material on the caller's current path, without changing it. */
export function paintPropMaterial(c: CanvasRenderingContext2D, kind: PropMaterial, x: number, y: number, w: number, h: number) {
  const index = materials[kind]
  const weather = index >= 16
  const img = weather ? weatherAtlas : baseAtlas
  if (!img || ![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return
  const tile = weather ? index - 16 : index
  const sw = img.naturalWidth / 4
  const sh = img.naturalHeight / (weather ? 2 : 4)
  c.save()
  try {
    c.clip()
    c.globalCompositeOperation = 'soft-light'
    c.globalAlpha *= kind === 'scales' || kind === 'water' || kind === 'puddle' || kind === 'wetNylon' ? .46 : .33
    c.drawImage(img, tile % 4 * sw, Math.floor(tile / 4) * sh, sw, sh, x, y, w, h)
  } finally { c.restore() }
}
