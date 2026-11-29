// M4 barrel (3D side). Stage3D imports Marking + Javelin (inside the Canvas); Fallback imports SvgMarking (DOM).
//   Marking     the Line: one ribbon morphing circle → court → pitch → arc (DESIGN.md §4.6)
//   Javelin     the lathe javelin, the user's lime trail and the 'throw' physics system (§4.7)
//   SvgMarking  the same shapes as SVG over M2's CSS wall when there is no WebGL (§5.6)
export { Marking } from './Marking'
export { Javelin } from './Javelin'
export { SvgMarking } from './SvgMarking'
