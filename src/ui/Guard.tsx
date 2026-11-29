// Error boundary for every module mount (DOM and inside the Canvas): logs "[module <name> crashed]" with the error
// and renders null, so one module can never blank the page. Also a Suspense boundary (fallback null), so a module
// that suspends never blocks its siblings.
import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react'

interface Props { name: string; children?: ReactNode; onError?: (error: unknown) => void }

export class Guard extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`[module ${this.props.name} crashed]`, error, info.componentStack ?? '')
    try { this.props.onError?.(error) } catch { /* never rethrow from a boundary */ }
  }
  render() {
    if (this.state.failed) return null
    return <Suspense fallback={null}>{this.props.children}</Suspense>
  }
}
