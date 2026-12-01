// Lorenz atlas, 30″ grid. The author's point lookup documents the binary format:
// https://github.com/djlorenz/djlorenz.github.io/blob/master/astronomy/lp/overlay/dark.html#L281-L325
export const LORENZ_ATLAS_YEAR = 2025
const ATLAS_URL = `https://djlorenz.github.io/astronomy/binary_tiles/${LORENZ_ATLAS_YEAR}`
const TILE_DEGREES = 5
const CELLS_PER_DEGREE = 120
const TILE_WIDTH = TILE_DEGREES * CELLS_PER_DEGREE
const TILE_BYTES = TILE_WIDTH * TILE_WIDTH + 1
const MAX_CACHED_TILES = 4
const cachedTiles = new Map<string, Int8Array>()
const pendingTiles = new Map<string, Promise<Int8Array>>()

export function isLorenzCoverage(lat: number): boolean {
  return lat >= -65 && lat < 75
}

async function downloadTile(url: string): Promise<Int8Array> {
  for (let attempt = 0; ; attempt++) {
    let retryable = true
    try {
      const response = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) {
        retryable = response.status === 408 || response.status >= 500
        throw new Error(`Lorenz atlas HTTP ${response.status}`)
      }

      let buffer = await response.arrayBuffer()
      retryable = false
      // Some HTTP hosts/proxies already decode gzip using Content-Encoding.
      const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength))
      if (header[0] === 0x1f && header[1] === 0x8b) {
        const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
        buffer = await new Response(stream).arrayBuffer()
      }
      if (buffer.byteLength !== TILE_BYTES) throw new Error('Invalid Lorenz atlas tile size')
      return new Int8Array(buffer)
    } catch (error) {
      if (!retryable || attempt > 0) throw error
    }
  }
}

async function getTile(url: string): Promise<Int8Array> {
  const cached = cachedTiles.get(url)
  if (cached) {
    cachedTiles.delete(url)
    cachedTiles.set(url, cached)
    return cached
  }

  const pending = pendingTiles.get(url)
  if (pending) return pending
  const download = downloadTile(url).then((tile) => {
    cachedTiles.set(url, tile)
    const oldest = cachedTiles.keys().next().value
    if (cachedTiles.size > MAX_CACHED_TILES && oldest !== undefined) cachedTiles.delete(oldest)
    return tile
  }).finally(() => pendingTiles.delete(url))
  pendingTiles.set(url, download)
  return download
}

function gridCell(coordinate: number, origin: number) {
  // Tiles and cells include their south/west edge. Cell centres lie half a cell in.
  const lowerEdge = Math.floor(coordinate / TILE_DEGREES) * TILE_DEGREES
  const tile = (lowerEdge - origin) / TILE_DEGREES + 1
  const cell = Math.floor((coordinate - lowerEdge) * CELLS_PER_DEGREE)
  return { tile, cell: Math.max(0, Math.min(TILE_WIDTH - 1, cell)) }
}

/** Artificial zenith brightness divided by the atlas's natural zenith reference. */
export async function getLorenzLpi(lat: number, lng: number): Promise<number> {
  if (!isLorenzCoverage(lat) || !Number.isFinite(lng)) throw new RangeError('Outside Lorenz atlas coverage')
  let longitude = lng % 360
  if (longitude >= 180) longitude -= 360
  if (longitude < -180) longitude += 360
  const x = gridCell(longitude, -180)
  const y = gridCell(lat, -65)
  const tile = await getTile(`${ATLAS_URL}/binary_tile_${x.tile}_${y.tile}.dat.gz`)

  // The southwest corner uses two base-128 bytes. Row starts hold signed
  // differences from the previous row start. Other deltas go west to east.
  let encoded = 128 * tile[0] + tile[1]
  for (let row = 1; row <= y.cell; row++) encoded += tile[1 + TILE_WIDTH * row]
  const rowOffset = 1 + TILE_WIDTH * y.cell
  for (let col = 1; col <= x.cell; col++) encoded += tile[rowOffset + col]
  const lpi = (5 / 195) * Math.expm1(0.0195 * encoded)
  if (!Number.isFinite(lpi) || lpi < 0) throw new Error('Invalid Lorenz atlas brightness')
  return lpi
}
