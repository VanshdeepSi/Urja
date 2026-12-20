// Binary point-cloud loader with priority-staged Hero loading and sequential idle queuing for Eras 1-4.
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

export const cloudsReady: (Float32Array | null)[] = [null, null, null, null, null]
const inFlight: (Promise<Float32Array> | null)[] = [null, null, null, null, null]
let cachedAllPromise: Promise<Float32Array[]> | null = null

export function parseCloudBuffer(buffer: ArrayBuffer): Float32Array {
  const floats = new Float32Array(buffer)
  if (floats.length !== EXPECTED_FLOATS) {
    throw new Error(`Invalid cloud buffer length: got ${floats.length} floats, expected ${EXPECTED_FLOATS}`)
  }
  return floats
}

function scheduleIdle(cb: () => void): number {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    return (window as unknown as { requestIdleCallback: (fn: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback(cb, { timeout: 600 })
  }
  return globalThis.setTimeout(cb, 150) as unknown as number
}

function cancelIdle(id: number) {
  if (!id) return
  if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
    ;(window as unknown as { cancelIdleCallback: (n: number) => void }).cancelIdleCallback(id)
  } else {
    clearTimeout(id)
  }
}

/** Fetch, validate, and cache a single stage cloud buffer (idempotent across overlapping requests). */
export function loadCloudAt(idx: number): Promise<Float32Array> {
  if (idx < 0 || idx >= CLOUD_URLS.length) {
    return Promise.reject(new Error(`Cloud index out of range: ${idx}`))
  }
  const existing = cloudsReady[idx]
  if (existing) return Promise.resolve(existing)
  const pending = inFlight[idx]
  if (pending) return pending

  const url = CLOUD_URLS[idx]
  const job = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`)
      const floats = parseCloudBuffer(await res.arrayBuffer())
      let minY = Infinity
      for (let i = 1; i < floats.length; i += FLOATS_PER_POINT) {
        if (floats[i] < minY) minY = floats[i]
      }
      if (Number.isFinite(minY)) CLOUD_MIN_Y[idx] = minY
      cloudsReady[idx] = floats
      return floats
    })
    .catch((err) => {
      inFlight[idx] = null
      throw err
    })

  inFlight[idx] = job
  return job
}

/** Stage 0 priority loader: fetches ONLY 00-hero.bin on cold boot. */
export function loadHeroCloud(): Promise<Float32Array> {
  return loadCloudAt(0)
}

/** Boosts an era's cloud fetch immediately if the user scrolls ahead early. */
export function prioritizeCloud(idx: number): void {
  if (idx < 0 || idx >= CLOUD_URLS.length || cloudsReady[idx] || inFlight[idx]) return
  void loadCloudAt(idx).catch(() => {})
}

/**
 * Sequentially loads Eras 1..4 one at a time inside requestIdleCallback (150ms setTimeout fallback)
 * so main-thread parsing and GPU uploads never stall initial Hero rendering.
 */
export function scheduleRemainingClouds(onEach?: (idx: number, floats: Float32Array) => void): () => void {
  let cancelled = false
  let handle = 0
  let nextIdx = 1

  const step = () => {
    if (cancelled) return
    while (nextIdx < CLOUD_URLS.length && cloudsReady[nextIdx]) {
      nextIdx++
    }
    if (nextIdx >= CLOUD_URLS.length) return
    const idx = nextIdx++
    void loadCloudAt(idx)
      .then((arr) => {
        if (cancelled) return
        onEach?.(idx, arr)
        if (nextIdx < CLOUD_URLS.length) handle = scheduleIdle(step)
      })
      .catch(() => {
        if (!cancelled && nextIdx < CLOUD_URLS.length) handle = scheduleIdle(step)
      })
  }

  handle = scheduleIdle(step)
  return () => {
    cancelled = true
    cancelIdle(handle)
  }
}

/** Convenience wrapper when all 5 clouds are explicitly awaited. */
export function loadClouds(): Promise<Float32Array[]> {
  if (cachedAllPromise && cloudsReady.every(Boolean)) return cachedAllPromise
  cachedAllPromise = (async () => {
    const out: Float32Array[] = []
    for (let i = 0; i < CLOUD_URLS.length; i++) {
      out.push(await loadCloudAt(i))
    }
    return out
  })().catch((err) => {
    cachedAllPromise = null
    throw err
  })
  return cachedAllPromise
}
