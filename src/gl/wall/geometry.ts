// The wall prism (DESIGN.md §4.1): ONE InstancedBufferGeometry box, 12 triangles per slat, drawn in one call.
//   position: unit box ±.5 (the vertex shader scales xz to the prism size — physics.ts prismScale — and y to the
//             wall height)
//   aFace:    0 = +z AADI, 1 = +x VIRASAT, 2 = −z UDAAN, 3 = −x VIJAY, 4 = caps (±y)
//   aFaceUV:  x runs left → right on whichever face is frontal (x+.5, −z+.5, −x+.5, z+.5 for faces 0–3), y bottom → top
//   instanced: aSlat (static); aAngle = θ + β, aReveal and aExpose (left / right side-face exposure × slat width,
//              physics.ts sideExposure) — dynamic, uploaded only when the sim changed
import { InstancedBufferGeometry, InstancedBufferAttribute, Float32BufferAttribute, BufferAttribute, DynamicDrawUsage,
  StaticDrawUsage } from 'three'

// [normal, 4 corners (x, y, z) counter-clockwise seen from outside, faceUV of each corner]
type Face = { id: number; n: [number, number, number]; c: number[][]; uv: number[][] }
const h = 0.5
const FACES: Face[] = [
  { id: 0, n: [0, 0, 1], c: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { id: 1, n: [1, 0, 0], c: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { id: 2, n: [0, 0, -1], c: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { id: 3, n: [-1, 0, 0], c: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { id: 4, n: [0, 1, 0], c: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { id: 4, n: [0, -1, 0], c: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
]

export interface WallGeometry extends InstancedBufferGeometry {
  userData: { angle: InstancedBufferAttribute; reveal: InstancedBufferAttribute; expose: InstancedBufferAttribute }
}

export function createWallGeometry(n: number): WallGeometry {
  const pos: number[] = [], nrm: number[] = [], face: number[] = [], fuv: number[] = [], idx: number[] = []
  FACES.forEach((f, k) => {
    for (let v = 0; v < 4; v++) { pos.push(...f.c[v]); nrm.push(...f.n); face.push(f.id); fuv.push(...f.uv[v]) }
    const b = k * 4
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  })
  const g = new InstancedBufferGeometry() as WallGeometry
  g.setIndex(new BufferAttribute(new Uint16Array(idx), 1))
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
  g.setAttribute('aFace', new Float32BufferAttribute(face, 1))
  g.setAttribute('aFaceUV', new Float32BufferAttribute(fuv, 2))
  const slat = new InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)
  slat.setUsage(StaticDrawUsage)
  const angle = new InstancedBufferAttribute(new Float32Array(n), 1)
  angle.setUsage(DynamicDrawUsage)
  const reveal = new InstancedBufferAttribute(new Float32Array(n), 1)
  reveal.setUsage(DynamicDrawUsage)
  const expose = new InstancedBufferAttribute(new Float32Array(2 * n), 2)
  expose.setUsage(DynamicDrawUsage)
  g.setAttribute('aSlat', slat)
  g.setAttribute('aAngle', angle)
  g.setAttribute('aReveal', reveal)
  g.setAttribute('aExpose', expose)
  g.instanceCount = n
  g.userData = { angle, reveal, expose }
  return g
}
