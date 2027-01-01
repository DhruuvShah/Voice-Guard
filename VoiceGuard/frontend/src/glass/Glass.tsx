import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { lensMap } from './optics'

// Equal-sized lenses share the same displacement map across page changes.
const textures = new Map<string, string>()
function texture(w: number, h: number, round: boolean) {
  const key = [w, h, round].join('-')
  const saved = textures.get(key)
  if (saved) return saved
  const surface = document.createElement('canvas')
  surface.width = w
  surface.height = h
  const ctx = surface.getContext('2d')
  if (!ctx) return ''
  const pixels = lensMap(w, h, h / 2, round ? h * 0.38 : h * 0.32)
  ctx.putImageData(new ImageData(pixels, w, h), 0, 0)
  const url = surface.toDataURL()
  const oldest = textures.keys().next().value
  if (textures.size >= 24 && oldest) textures.delete(oldest)
  textures.set(key, url)
  return url
}

// Filter the target itself. Labels are siblings so text and focus rings stay sharp.
export function Lens({ children, round = false }: { children: ReactNode; round?: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [map, set] = useState({ w: 0, h: 0, url: '' })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width),
        h = Math.round(entry.contentRect.height)
      if (!w || !h) return
      set({ w, h, url: texture(w, h, round) })
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [round])
  const id = 'vg' + uid + 'x' + map.w + 'y' + map.h
  return (
    <span ref={box} className="lens" aria-hidden="true">
      {map.url && (
        <svg width="0" height="0" className="absolute">
          <defs>
            <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
              <feImage href={map.url} x="0" y="0" width={map.w} height={map.h} result="map" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                xChannelSelector="R"
                yChannelSelector="G"
                scale={map.h * (round ? 0.49 : 0.36)}
              />
            </filter>
          </defs>
        </svg>
      )}
      <span className="refracted" style={{ filter: map.url ? 'url(#' + id + ')' : undefined }}>
        {children}
      </span>
      <span className="rim" />
    </span>
  )
}

export function Segments({
  items,
  value,
  onChange,
  label,
}: {
  items: string[]
  value: string
  onChange: (v: string) => void
  label: string
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      <motion.div
        className="selection"
        initial={false}
        animate={{ x: items.indexOf(value) * 100 + '%' }}
        style={{ width: 100 / items.length + '%' }}
        transition={{ type: 'spring', stiffness: 440, damping: 33 }}
      >
        <Lens>
          <span className="highlight" />
        </Lens>
      </motion.div>
      {items.map((item) => (
        <button
          type="button"
          key={item}
          aria-pressed={item === value}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  )
}
