// Binary point-cloud loader for the 5 morphing ember silhouettes (00-hero .. 04-vijay).
// Each .bin file holds 30,000 shuffled Float32 tuples: [x, y, z, brightness] (480,000 bytes).

export const FULL_POINTS = 30_000
export const MOBILE_POINTS = 15_000
export const FLOATS_PER_POINT = 4
export const EXPECTED_FLOATS = FULL_POINTS * FLOATS_PER_POINT

export const CLOUD_URLS = [
  '/clouds/00-hero.bin',
  '/clouds/01-aadi.bin',
  '/clouds/02-virasat.bin',
  '/clouds/03-udaan.bin',
  '/clouds/04-vijay.bin',
] as const

export const ERA_ACCENTS = [
  '#FF9E44', // 0 Hero · Amber/Orange
  '#FFB067', // 1 AADI · Ember Gold
  '#00D8FF', // 2 VIRASAT · Electric Blue
  '#DCE6F5', // 3 UDAAN · Silver/White
  '#FFD700', // 4 VIJAY · Olympic Gold
] as const

// Measured canonical lowest foot/cleat Y per era so every athlete stands flush on y = 0.0
export const CLOUD_MIN_Y = [-0.8747, -0.9620, -0.5835, -0.9615, -0.8846]

let cachedPromise: Promise<Float32Array[]> | null = null

export function parseCloudBuffer(buffer: ArrayBuffer): Float32Array {
  const floats = new Float32Array(buffer)
  if (floats.length !== EXPECTED_FLOATS) {
    throw new Error(`Invalid cloud buffer length: got ${floats.length} floats, expected ${EXPECTED_FLOATS}`)
  }
  return floats
}

export function loadClouds(): Promise<Float32Array[]> {
  if (cachedPromise) return cachedPromise
  cachedPromise = Promise.all(
    CLOUD_URLS.map(async (url, idx) => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`)
      const floats = parseCloudBuffer(await res.arrayBuffer())
      let minY = Infinity
      for (let i = 1; i < floats.length; i += FLOATS_PER_POINT) {
        if (floats[i] < minY) minY = floats[i]
      }
      if (Number.isFinite(minY)) CLOUD_MIN_Y[idx] = minY
      return floats
    })
  ).catch((err) => {
    cachedPromise = null
    throw err
  })
  return cachedPromise
}
