// A signed distance to the lens rim drives a symmetric two-channel displacement map.
export function lensMap(w: number, h: number, radius: number, depth: number) {
  const bytes = new Uint8ClampedArray(w * h * 4)
  const r = Math.min(w / 2, h / 2, radius)
  for (let y = 0; y < Math.ceil(h / 2); y++) {
    for (let x = 0; x < Math.ceil(w / 2); x++) {
      const dx = Math.max(r - x - 0.5, 0),
        dy = Math.max(r - y - 0.5, 0)
      const length = Math.hypot(dx, dy)
      const d = r - length
      const t = Math.max(0, Math.min(1, d / depth))
      const bend =
        d < 0 || !length ? 0 : (Math.sin(Math.sqrt(t) * Math.PI) * (0.96 - 0.32 * t)) / length
      const write = (i: number, j: number, sx: number, sy: number) => {
        const k = 4 * (j * w + i)
        bytes[k] = 127.5 + sx * dx * bend * 127
        bytes[k + 1] = 127.5 + sy * dy * bend * 127
        bytes[k + 3] = 255
      }
      write(x, y, 1, 1)
      write(w - 1 - x, y, -1, 1)
      write(x, h - 1 - y, 1, -1)
      write(w - 1 - x, h - 1 - y, -1, -1)
    }
  }
  return bytes
}
