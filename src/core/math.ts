// Small, allocation-free math helpers shared by every module. Node-importable.
import { smootherstep } from './wave.ts'
import type { SpringToken } from './motion.ts'

export { smootherstep }
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const invLerp = (a: number, b: number, x: number) => (a === b ? 0 : (x - a) / (b - a))
export const remap = (x: number, a: number, b: number, c: number, d: number) => c + (d - c) * clamp01(invLerp(a, b, x))
export const fract = (x: number) => x - Math.floor(x)
export const smoothstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const deg = Math.PI / 180

/**
 * Frame-rate independent exponential smoothing toward `target`. `smoothTime` is the time constant in
 * seconds (63% of the remaining gap closes per smoothTime). This is the `damp(x, smoothTime)` of DESIGN.md §2.4.
 */
export function damp(current: number, target: number, smoothTime: number, dt: number): number {
  if (smoothTime <= 0) return target
  return target + (current - target) * Math.exp(-dt / smoothTime)
}

/** Second-order critically damped follow (Unity SmoothDamp). Keeps velocity continuous; mutates `s`. */
export interface Damped { x: number; v: number }
export function smoothDamp(s: Damped, target: number, smoothTime: number, dt: number, maxSpeed = Infinity): number {
  const st = Math.max(1e-4, smoothTime), omega = 2 / st, x = omega * dt
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  let change = s.x - target
  const maxChange = maxSpeed * st
  change = clamp(change, -maxChange, maxChange)
  const t = s.x - change
  const temp = (s.v + omega * change) * dt
  s.v = (s.v - omega * temp) * e
  let out = t + (change + temp) * e
  if ((target - s.x > 0) === (out > target)) { out = target; s.v = 0 }
  s.x = out
  return out
}

/** Damped angle (radians), shortest way round. */
export function dampAngle(current: number, target: number, smoothTime: number, dt: number): number {
  let d = (target - current) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  else if (d < -Math.PI) d += Math.PI * 2
  return damp(current, current + d, smoothTime, dt)
}

/** One semi-implicit Euler step of x'' = k(target − x) − c·x' (DESIGN.md: physics at 120 Hz). Mutates `s`. */
export function springStep(s: Damped, target: number, k: number, c: number, h: number): void {
  s.v += (k * (target - s.x) - c * s.v) * h
  s.x += s.v * h
}

export const PHYSICS_HZ = 120
export const MAX_SUBSTEPS = 8 // substep cap: dt is already clamped to 1/20 s → at most 6 steps at 120 Hz

/**
 * Advance a spring token (motion.ts) by dt in fixed ≤1/120 s substeps (capped). Mutates `s`, returns s.x.
 * For many springs sharing a clock, run your own accumulator with `springStep` instead.
 */
export function springTo(s: Damped, target: number, sp: SpringToken, dt: number): number {
  const n = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(dt * PHYSICS_HZ)))
  const h = dt / n
  for (let i = 0; i < n; i++) springStep(s, target, sp.k, sp.c, h)
  return s.x
}

/** True when a spring is at rest within tolerances (position and velocity). */
export const springAtRest = (s: Damped, target: number, eps = 1e-3, vEps = 1e-2) =>
  Math.abs(target - s.x) < eps && Math.abs(s.v) < vEps

/** Linear RGB <-> sRGB transfer for one channel in 0..1. */
export const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
export const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)
