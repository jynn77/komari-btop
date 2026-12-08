import type { Node } from "./api.ts"
import type { ThemeHistory, ThemePingPoint, ThemePoint } from "./komari.ts"

/** `?demo=1` runs the whole theme without a Komari backend. */
export const DEMO = typeof location !== "undefined" && new URLSearchParams(location.search).get("demo") === "1"

function metrics(cpu: number, memUsed: number, memTotal: number, diskUsed: number, diskTotal: number, rx: number, tx: number, uptimeSeconds: number) {
  return {
    uptime: uptimeSeconds,
    cpu,
    load: [cpu / 100 * 4, cpu / 100 * 3.5, cpu / 100 * 3] as [number, number, number],
    mem_total: memTotal,
    mem_used: memUsed,
    swap_total: memTotal / 2,
    swap_used: memTotal / 8,
    disk_total: diskTotal,
    disk_used: diskUsed,
    net_rx: rx,
    net_tx: tx,
    total_rx: rx * 86400 * 12,
    total_tx: tx * 86400 * 12,
    month_rx: rx * 86400 * 12,
    month_tx: tx * 86400 * 12,
    tcp: 42,
    udp: 18,
    procs: 96,
  }
}

const base = {
  sort: 0,
  public: true,
  last_seen: Date.now(),
  last_seen_ago: 0,
  os: "Debian GNU/Linux 12",
  kernel: "6.1.0-28-amd64",
  arch: "x86_64",
  virt: "kvm",
  cpu_name: "AMD EPYC 7R13",
  cpu_cores: 8,
  agent_version: "1.0.0",
  price: 49,
  currency: "CNY",
  billing_cycle: "30",
  expires_at: "2027-01-08T00:00:00Z",
  traffic_limit: 1024 ** 3 * 1024,
  traffic_mode: "max",
  traffic_reset_day: 1,
  total_rx: 0,
  total_tx: 0,
  month_rx: 0,
  month_tx: 0,
  month_start: "2026-12-01",
  day_rx: 0,
  day_tx: 0,
}

export const demoNodes: Node[] = [
  { ...base, id: 1, sort: 10, name: "hk-01 · 香港", country: "HK", group: "亚太", online: true, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: metrics(23, 3.2 * 1024 ** 3, 8 * 1024 ** 3, 31 * 1024 ** 3, 80 * 1024 ** 3, 12_400_000, 3_100_000, 90061) },
  { ...base, id: 2, sort: 60, name: "sg-02 · 新加坡", country: "SG", group: "亚太", online: true, mem_total: 4 * 1024 ** 3, swap_total: 2 * 1024 ** 3, disk_total: 40 * 1024 ** 3, metrics: metrics(67, 2.8 * 1024 ** 3, 4 * 1024 ** 3, 18 * 1024 ** 3, 40 * 1024 ** 3, 8_200_000, 1_700_000, 3660) },
  { ...base, id: 3, sort: 20, name: "jp-03 · 东京", country: "JP", group: "亚太", online: true, mem_total: 16 * 1024 ** 3, swap_total: 8 * 1024 ** 3, disk_total: 160 * 1024 ** 3, metrics: metrics(41, 7.1 * 1024 ** 3, 16 * 1024 ** 3, 64 * 1024 ** 3, 160 * 1024 ** 3, 21_500_000, 5_400_000, 172800) },
  { ...base, id: 4, sort: 80, name: "us-04 · 洛杉矶", country: "US", group: "美洲", online: true, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: metrics(88, 6.9 * 1024 ** 3, 8 * 1024 ** 3, 52 * 1024 ** 3, 80 * 1024 ** 3, 5_600_000, 2_200_000, 604800) },
  { ...base, id: 5, sort: 30, name: "de-05 · 法兰克福", country: "DE", group: "欧洲", online: true, mem_total: 4 * 1024 ** 3, swap_total: 2 * 1024 ** 3, disk_total: 40 * 1024 ** 3, metrics: metrics(12, 1.1 * 1024 ** 3, 4 * 1024 ** 3, 9 * 1024 ** 3, 40 * 1024 ** 3, 3_400_000, 900_000, 2592000) },
  { ...base, id: 6, sort: 70, name: "uk-06 · 伦敦", country: "GB", group: "欧洲", online: false, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: null },
  { ...base, id: 7, sort: 40, name: "kr-07 · 首尔", country: "KR", group: "亚太", online: true, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: metrics(35, 4.4 * 1024 ** 3, 8 * 1024 ** 3, 22 * 1024 ** 3, 80 * 1024 ** 3, 9_800_000, 2_800_000, 432000) },
  { ...base, id: 8, sort: 50, name: "ca-08 · 多伦多", country: "CA", group: "美洲", online: true, mem_total: 16 * 1024 ** 3, swap_total: 8 * 1024 ** 3, disk_total: 160 * 1024 ** 3, metrics: metrics(54, 9.2 * 1024 ** 3, 16 * 1024 ** 3, 71 * 1024 ** 3, 160 * 1024 ** 3, 7_100_000, 1_900_000, 1209600) },
]

// ---------------------------------------------------------------------------
// Backend-less history. The detail page asks history() for metrics and ping;
// without a hub those requests would hang and the sparklines / latency grid
// would stay empty. Generate a deterministic, slowly waving series instead so
// ?demo=1 previews the whole theme (and screenshots stay stable).
// ---------------------------------------------------------------------------

const DEMO_PROBES: Record<string, string> = { "1": "电信", "2": "联通", "3": "移动" }

/** A smooth, repeatable 0..1 wobble — no Math.random, so previews never flicker. */
function wave(seed: number, i: number): number {
  const a = Math.sin(seed * 1.7 + i * 0.13)
  const b = Math.sin(seed * 0.9 + i * 0.047 + 1.3)
  const c = Math.sin(seed * 2.3 + i * 0.31 + 2.1)
  return (a * 0.6 + b * 0.3 + c * 0.1 + 1) / 2
}

export function demoHistory(path: string): unknown {
  const match = path.match(/^\/nodes\/(\d+)\/metrics\?(.*)$/)
  if (!match) return null
  const id = Number(match[1])
  const params = new URLSearchParams(match[2])
  const hours = Math.max(1, Number(params.get("hours")) || 1)
  const step = 60
  const now = Math.floor(Date.now() / 1000)
  const start = now - hours * 3600
  const count = hours * 60

  if (params.get("series") !== "ping") {
    const metrics: ThemePoint[] = Array.from({ length: count }, (_, i) => {
      const w = wave(id, i)
      const mem = 3 * 1024 ** 3
      const disk = 40 * 1024 ** 3
      return {
        ts: start + i * step,
        cpu: Math.round(18 + w * 62 + wave(id + 5, i * 4) * 8),
        mem_used: mem * (0.35 + w * 0.3),
        disk_used: disk * 0.42,
        net_rx: 1_000_000 + w * 18_000_000,
        net_tx: 500_000 + wave(id + 2, i) * 5_000_000,
        swap_used: 1024 ** 3 * (0.1 + w * 0.1),
        tcp: 30 + Math.round(w * 60),
        udp: 12 + Math.round(w * 20),
        procs: 80 + Math.round(w * 40),
      }
    })
    return { metrics, step }
  }

  const ping: ThemePingPoint[] = []
  const loss: Record<string, number> = {}
  Object.keys(DEMO_PROBES).forEach((tid, t) => {
    const task = Number(tid)
    loss[tid] = Number((0.2 + t * 0.7).toFixed(1))
    for (let i = 0; i < count; i++) {
      const w = wave(id + task * 11, i)
      // Occasional timeouts render as the tallest cell in the grid, and a few
      // scattered spikes push a probe past the yellow band so the demo shows
      // the whole green → blue → yellow → red ramp rather than one hue.
      const timeout = Math.sin(id * 3.1 + task * 5.7 + i * 0.83) > 0.985
      const spike = Math.sin(id * 1.7 + task * 4.3 + i * 0.31) > 0.94
      const base = 18 + t * 22 + w * (35 + t * 18) + wave(task, i * 7) * 9
      ping.push({
        task_id: task,
        ts: start + i * step,
        latency: timeout ? null : Math.round(base * (spike ? 2.4 : 1)),
      })
    }
  })
  const history: ThemeHistory = { metrics: [], ping, probes: { ...DEMO_PROBES }, loss, step }
  return history
}

/**
 * Fleet-wide throughput for the demo build. Without a socket there are no live
 * samples, so the bandwidth panel would sit empty on a preview screenshot.
 */
export function demoThroughput(count = 48): { rx: number[]; tx: number[] } {
  const rx = Array.from({ length: count }, (_, i) => 42_000_000 + wave(3, i) * 26_000_000 + wave(11, i * 3) * 6_000_000)
  const tx = Array.from({ length: count }, (_, i) => 11_000_000 + wave(7, i * 1.4) * 7_000_000)
  return { rx, tx }
}
