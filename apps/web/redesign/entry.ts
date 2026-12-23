const path = location.pathname.replace(/\/$/, '')
if (!path || path === '/journey' || path === '/campus') {
  void import('./Home')
} else {
  void import('./Site')
}
