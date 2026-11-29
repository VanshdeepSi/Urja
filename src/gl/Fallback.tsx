// No-WebGL stage (DESIGN.md §5.6): no WebGL2, ?nowebgl, "Continue without 3D", or a context lost > 2 s.
// M2's CssWall (driven by the same physics) + M4's SvgMarking over a palette gradient and a DOM "URJA" that belongs to
// the cover only (it sinks and fades by s ≈ .55, echoing the 3D monument; stage.css).
// Same fixed box as the canvas (.gl), under the DOM layers; paused with the canvas past the stage. Its wrapper is one
// of the palette's live layers (bus.ts), so it re-registers on mount.
import { useLayoutEffect } from 'react'
import { Guard } from '../ui/Guard'
import { CssWall } from './wall'
import { SvgMarking } from './marking'
import { refreshLiveLayers } from './bus'

export function Fallback() {
  useLayoutEffect(() => { refreshLiveLayers() }, [])
  return (
    <div className="gl gl--fallback" aria-hidden="true">
      <div className="fallback__sky" />
      <Guard name="CssWall"><CssWall /></Guard>
      <Guard name="SvgMarking"><SvgMarking /></Guard>
    </div>
  )
}
