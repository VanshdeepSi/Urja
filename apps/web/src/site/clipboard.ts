export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const focused = document.activeElement
    const t = document.createElement('textarea')
    t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(t); t.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    t.remove()
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    return ok
  }
}
