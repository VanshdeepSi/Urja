// M4 barrel (DOM side). App renders these inside the sticky stage layer (after StageHit / before the copy):
//   Labels   leader labels for the Line, pinned to world anchors through store.cam (DESIGN.md §4.6)
//   ThrowUI  the javelin grip, keyboard throw, result and live region; a static record without WebGL (§4.7)
export { Labels } from './Labels'
export { ThrowUI } from './ThrowUI'
