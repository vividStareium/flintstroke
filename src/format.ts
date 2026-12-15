export const tenths = (ms: number) => Math.floor(ms / 100)
export function time(ms: number) {
  const d = tenths(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return pad(Math.floor(d / 600)) + ':' + pad(Math.floor(d / 10) % 60) + '.' + (d % 10)
}
export function pct(v: number | null) {
  return v === null ? '—' : (100 * v).toFixed(1) + '%'
}
export function html(s: string) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
