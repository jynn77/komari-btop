const UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"]

export function bytes(value: number | null | undefined, digits = 1): string {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return "0B"
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const v = n / 1024 ** i
  return `${v.toFixed(i === 0 ? 0 : v >= 100 ? 0 : digits)}${UNITS[i]}`
}

export function speed(value: number | null | undefined): string {
  return `${bytes(value)}/s`
}

export function percent(value: number | null | undefined, total: number | null | undefined): number {
  const v = Number(value)
  const t = Number(total)
  if (!Number.isFinite(v) || !Number.isFinite(t) || t <= 0) return 0
  return Math.max(0, Math.min(100, (v / t) * 100))
}

export function uptime(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.floor(Number(seconds) || 0))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d${h.toString().padStart(2, "0")}h`
  if (h > 0) return `${h}h${m.toString().padStart(2, "0")}m`
  return `${m}m`
}

export function money(value: number, currency: string): string {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return "—"
  const symbol = currency === "CNY" ? "¥" : currency === "USD" ? "$" : currency
  return `${symbol}${n.toFixed(n >= 1000 ? 0 : 2)}`
}

export function latency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—"
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return "×"
  return `${Math.round(n)}ms`
}

export function clock(date = new Date()): string {
  const p = (n: number) => n.toString().padStart(2, "0")
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`
}

export function truncate(value: string, max: number): string {
  const chars = Array.from(value)
  if (chars.length <= max) return value
  return chars.slice(0, Math.max(0, max - 1)).join("") + "…"
}

export function pad(value: string, width: number): string {
  const chars = Array.from(value)
  if (chars.length >= width) return chars.slice(0, width).join("")
  return value + " ".repeat(width - chars.length)
}
