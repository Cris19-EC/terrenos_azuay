import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RotateCcw } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { statistic } from '../analysis/format'

type Point = { u: number; v: number; loss: number }
type Sample = [number, number]
type Camera = { azimuth: number; elevation: number }
type Drag = { id: number; x: number; y: number; camera: Camera; turned: boolean; sample: Sample | null }
type ScreenPoint = { x: number; y: number; depth: number }

const initialCamera: Camera = { azimuth: 37, elevation: 32 }
const radians = Math.PI / 180
const turns = [
  { key: 'ArrowLeft', label: 'Girar a la izquierda', icon: ChevronLeft, azimuth: -15, elevation: 0 },
  { key: 'ArrowRight', label: 'Girar a la derecha', icon: ChevronRight, azimuth: 15, elevation: 0 },
  { key: 'ArrowUp', label: 'Elevar la vista', icon: ChevronUp, azimuth: 0, elevation: 10 },
  { key: 'ArrowDown', label: 'Bajar la vista', icon: ChevronDown, azimuth: 0, elevation: -10 },
] as const

function turn(camera: Camera, azimuth: number, elevation: number): Camera {
  return {
    azimuth: ((camera.azimuth + azimuth) % 360 + 360) % 360,
    elevation: Math.max(12, Math.min(82, camera.elevation + elevation)),
  }
}

function projection({ azimuth, elevation }: Camera) {
  const sinA = Math.sin(azimuth * radians)
  const cosA = Math.cos(azimuth * radians)
  const sinE = Math.sin(elevation * radians)
  const cosE = Math.cos(elevation * radians)
  return (u: number, v: number, z: number): ScreenPoint => {
    // Rotate around Z, then tilt the view. Keep camera depth for drawing order.
    const across = u * cosA - v * sinA
    const towards = u * sinA + v * cosA
    return { x: 310 + 149 * across, y: 210 + 103 * (towards * sinE - z * cosE), depth: towards * cosE + z * sinE }
  }
}

const polygon = (points: ScreenPoint[]) => points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')

export function LossSurfacePlot({ grid, lossUnit, symbol, selected, pick }: {
  grid: Point[][]; lossUnit: string; symbol: string; selected: Sample; pick: (sample: Sample) => void
}) {
  const [camera, setCamera] = useState(initialCamera)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<Drag | null>(null)
  const center = Math.floor(grid.length / 2)
  const best = grid[center][center]

  const mesh = useMemo(() => {
    const span = Math.max(...grid.flat().map(point => point.loss - best.loss))
    const project = projection(camera)
    const projected = grid.map(row => row.map(point => project(point.u, point.v, span ? (point.loss - best.loss) / span : 0)))
    const faces = grid.slice(1).flatMap((row, i) => row.slice(1).map((_, j) => {
      const corners = [projected[i][j], projected[i + 1][j], projected[i + 1][j + 1], projected[i][j + 1]]
      return {
        i, j, path: polygon(corners), depth: corners.reduce((sum, point) => sum + point.depth, 0) / 4,
        shade: span ? ((grid[i][j].loss - best.loss) + (grid[i + 1][j + 1].loss - best.loss)) / (2 * span) : 0,
      }
    })).sort((a, b) => a.depth - b.depth)
    const floor = -0.07
    return {
      faces, projected,
      floor: polygon([project(-1, -1, floor), project(1, -1, floor), project(1, 1, floor), project(-1, 1, floor)]),
      origin: project(-1, -1, floor),
      axes: [
        { id: 'x', label: 'X · θ₀', tip: project(1.20, -1, floor) },
        { id: 'y', label: `Y · ${symbol}`, tip: project(-1, 1.20, floor) },
        { id: 'z', label: 'Z · J', tip: project(-1, -1, 1.17) },
      ],
    }
  }, [best.loss, camera, grid, symbol])

  const active = mesh.projected[selected[0]][selected[1]]
  const optimum = mesh.projected[center][center]

  function rotate(azimuth: number, elevation: number) {
    setCamera(current => turn(current, azimuth, elevation))
  }

  function keyboard(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === 'Home') {
      event.preventDefault()
      setCamera(initialCamera)
      return
    }
    const direction = turns.find(item => item.key === event.key)
    if (!direction) return
    event.preventDefault()
    rotate(direction.azimuth, direction.elevation)
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current) return
    const cell = (event.target as Element).closest('[data-surface-cell]')?.getAttribute('data-surface-cell')
    const indexes = cell?.split(':').map(Number)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, camera, turned: false,
      sample: indexes ? [indexes[0], indexes[1]] : null }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.id) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.turned) {
      if (Math.hypot(dx, dy) < 4) return
      current.turned = true
      setDragging(true)
    }
    setCamera(turn(current.camera, dx * 0.55, dy * 0.42))
  }

  function end(event: PointerEvent<SVGSVGElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.id) return
    if (event.type === 'pointerup' && !current.turned && current.sample) pick(current.sample)
    drag.current = null
    setDragging(false)
  }

  return <div className="surface-view">
    <div className="surface-toolbar">
      <p id="surface-controls-help">Arrastra para girar. También puedes usar las flechas o pulsar Inicio para restablecer la vista.</p>
      <div className="surface-turns" role="group" aria-label="Rotar la superficie 3D">
        {turns.map(({ key, label, icon: Icon, azimuth, elevation }) => <button className="icon-button" key={key} type="button"
          aria-label={label} title={label} onClick={() => rotate(azimuth, elevation)}><Icon size={16} aria-hidden="true" /></button>)}
        <button type="button" className="button ghost small" onClick={() => setCamera(initialCamera)}><RotateCcw size={14} aria-hidden="true" /> Restablecer vista</button>
      </div>
    </div>
    <svg className={'data-chart surface-chart' + (dragging ? ' is-dragging' : '')} viewBox="0 0 620 380"
      tabIndex={0} role="group" aria-label="Superficie de error 3D interactiva" aria-describedby="surface-controls-help"
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onKeyDown={keyboard}>
      <polygon className="surface-floor" points={mesh.floor} />
      {mesh.axes.map(({ id, tip }) => <line className={`surface-axis axis-${id}`} key={id}
        x1={mesh.origin.x} y1={mesh.origin.y} x2={tip.x} y2={tip.y} />)}
      {mesh.faces.map(({ i, j, path, shade }) => <polygon className="surface-face" key={`${i}-${j}`} points={path} data-surface-cell={`${i}:${j}`}
        fill={`hsl(${216 + 119 * shade} 58% ${80 - 35 * shade}%)`}
        onClick={() => pick([i, j])}>
        <title>{`J = ${statistic(grid[i][j].loss)} ${lossUnit}`}</title>
      </polygon>)}
      {mesh.axes.map(({ id, label, tip }) => <text className={`surface-axis-label axis-${id}`} key={id}
        x={tip.x} y={tip.y - 7} textAnchor="middle">{label}</text>)}
      <circle className="loss-optimum" cx={optimum.x} cy={optimum.y} r={5}><title>Mínimo de la superficie</title></circle>
      <circle className="loss-selection" cx={active.x} cy={active.y} r={7} />
    </svg>
  </div>
}
