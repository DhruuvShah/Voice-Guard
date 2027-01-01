import { useEffect, useRef } from 'react'
import { Lens } from './Glass'
import { motion, useSpring, useReducedMotion } from 'motion/react'

// Draw strands in the same coordinates for the wide field and its refracted centre.
function Strands({ inLens = false }: { inLens?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!,
      ctx = c.getContext('2d')!
    const observer = new ResizeObserver(() => {
      const size = c.closest('.art')!.getBoundingClientRect().height
      if (!size) return
      const width = c.clientWidth,
        height = c.clientHeight,
        dpr = Math.min(devicePixelRatio, 2)
      c.width = width * dpr
      c.height = height * dpr
      ctx.scale(dpr, dpr)
      ctx.translate(width / 2, height / 2)
      const grad = ctx.createLinearGradient(-size * 1.6, 0, size * 1.5, 0)
      ;['#72caff', '#02c9ed', '#1671ff', '#453dff', '#9456ff', '#deb5ff'].forEach((color, i) =>
        grad.addColorStop(i / 5, color),
      )
      ctx.strokeStyle = grad
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < 74; i++) {
          const a = i / 73
          ctx.beginPath()
          ctx.lineWidth = i % 12 === 0 ? 1.45 : 0.81
          ctx.globalAlpha = (inLens ? 0.45 : 0.33) * (0.35 + 0.65 * Math.sin(Math.PI * a))
          for (let px = -width / 2 - 2; px <= width / 2 + 2; px += 1.75) {
            const x = px / size
            const envelope = Math.exp(-0.22 * x * x)
            const amp = 0.17 + 0.09 * Math.sin(2 * x + layer)
            const y =
              amp * Math.sin(4.35 * x + layer * 1.38 + a * 1.7) * envelope +
              (a - 0.5) * 0.24 * Math.cos(x * 3.2 + layer) +
              0.045 * Math.sin(x * 8 + layer + a)
            ctx.lineTo(px, y * size)
          }
          ctx.stroke()
        }
      }
    })
    observer.observe(c)
    return () => observer.disconnect()
  }, [inLens])
  return <canvas aria-hidden="true" ref={ref} />
}

export function VoiceArt() {
  const reduce = useReducedMotion()
  const x = useSpring(0, { stiffness: 95, damping: 19 })
  const y = useSpring(0, { stiffness: 95, damping: 19 })
  // Let the lens follow the pointer without rebuilding the map on every frame.
  useEffect(() => {
    if (reduce || !matchMedia('(pointer:fine)').matches) return
    function move(e: PointerEvent) {
      x.set((e.clientX / innerWidth - 0.5) * 18)
      y.set((e.clientY / innerHeight - 0.5) * 12)
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [reduce, x, y])
  return (
    <div className="art" aria-hidden="true">
      <div className="field">
        <Strands />
      </div>
      <motion.div className="orb" style={{ x, y }}>
        <Lens round>
          <Strands inLens />
        </Lens>
        <span className="sound-bars">
          {[18, 41, 68, 45, 79, 55, 32, 16].map((h, i) => (
            <i key={i} style={{ height: h + '%' }} />
          ))}
        </span>
      </motion.div>
    </div>
  )
}
