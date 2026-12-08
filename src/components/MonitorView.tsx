import type { Node } from "@/lib/api"
import type { ThemeHistory } from "@/lib/komari"
import { bytes, percent, speed, uptime } from "@/lib/format"
import type { Config } from "@/lib/config"
import type { MetricsHistory } from "@/lib/useHistory"
import { BraillePlot } from "./BraillePlot"
import { Frame } from "./Frame"
import { Meter } from "./Meter"
import { PingGrid } from "./PingGrid"

type Props = {
  node: Node
  config: Config
  metrics: MetricsHistory | null
  ping: { data: ThemeHistory | null; loading: boolean }
}

/** Rounds a rate up to a readable ceiling so the plot's top edge means something. */
function niceMax(values: number[]): number {
  const peak = Math.max(1, ...values)
  const step = Math.pow(10, Math.floor(Math.log10(peak)))
  const scaled = peak / step
  const top = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return top * step
}

export function MonitorView({ node, config, metrics, ping }: Props) {
  const m = node.metrics
  const points = metrics?.metrics ?? []
  const cpuSeries = points.map((p) => p.cpu)
  const rxSeries = points.map((p) => p.net_rx)
  const txSeries = points.map((p) => p.net_tx)
  // Each direction gets its own ceiling: on a shared scale an upstream of 3 MiB
  // against a 19 MiB downstream is a flat line along the floor.
  const rxMax = niceMax(rxSeries)
  const txMax = niceMax(txSeries)

  const cpu = m?.cpu ?? 0
  const mem = percent(m?.mem_used, m?.mem_total || node.mem_total)
  const disk = percent(m?.disk_used, m?.disk_total || node.disk_total)
  const swap = percent(m?.swap_used, m?.swap_total || node.swap_total)

  if (!node.online || !m) {
    return (
      <Frame title="monitor" sub={node.name} right={<span className="t-dim">offline</span>} dim>
        <div className="offline-lines">
          <div><span className="t-dim">[ -- ]</span> no telemetry from this agent</div>
          <div><span className="t-dim">[ -- ]</span> last seen {node.last_seen ? new Date(node.last_seen).toLocaleString() : "never"}</div>
          <div className="t-mut">press [1] to go back to the fleet</div>
        </div>
      </Frame>
    )
  }

  return (
    <div className="monitor">
      <div className="node-line">
        <span className="node-name">{node.name}</span>
        <span className="node-tag">[{node.country || "--"}]</span>
        {node.group ? <span className="node-tag">{node.group}</span> : null}
        <span className="t-ok">● online</span>
        <span className="t-mut">{node.cpu_name || "unknown cpu"}</span>
        <span className="node-uptime">up {uptime(m.uptime)}</span>
      </div>

      <Frame
        title="cpu"
        sub={`${node.cpu_cores || "?"} cores`}
        right={<b className={cpu >= 85 ? "t-hot" : cpu >= 65 ? "t-warn" : "t-ok"}>{Math.round(cpu)}%</b>}
        className="frame-cpu"
      >
        <BraillePlot values={cpuSeries} rows="auto" max={100} tone={cpu >= 85 ? "hot" : cpu >= 65 ? "warn" : "accent"} />
        <div className="cpu-foot">
          <span>load <b>{m.load.map((v) => v.toFixed(2)).join(" ")}</b></span>
          <span>proc <b>{m.procs}</b></span>
          <span>tcp <b>{m.tcp}</b></span>
          <span>udp <b>{m.udp}</b></span>
          <span className="t-mut">{metrics ? `${points.length} samples · 1h` : "loading history…"}</span>
        </div>
      </Frame>

      <Frame title="mem" right={<span className="t-mut">{bytes(m.mem_total || node.mem_total)}</span>} className="frame-mem">
        <MeterLine label="mem" value={mem} detail={`${bytes(m.mem_used)} / ${bytes(m.mem_total || node.mem_total)}`} />
        <MeterLine label="swap" value={swap} detail={`${bytes(m.swap_used)} / ${bytes(m.swap_total || node.swap_total)}`} />
        <MeterLine label="disk" value={disk} detail={`${bytes(m.disk_used)} / ${bytes(m.disk_total || node.disk_total)}`} />
        <div className="sys-kv">
          <span>os</span><b>{node.os || "--"}</b>
          <span>kernel</span><b>{node.kernel || "--"}</b>
          <span>arch</span><b>{node.arch || "--"} / {node.virt || "--"}</b>
          <span>uptime</span><b>{uptime(m.uptime)}</b>
          <span>load</span><b>{m.load.map((v) => v.toFixed(2)).join(" ")}</b>
          <span>procs</span><b>{m.procs}</b>
        </div>
      </Frame>

      <Frame title="net" sub="physical interfaces" right={<span className="t-mut">1h</span>} className="frame-net">
        <div className="net-line">
          <span className="net-label t-down">↓ <b>{speed(m.net_rx)}</b></span>
          <BraillePlot values={rxSeries} rows="auto" max={rxMax} tone="accent" axis={false} />
        </div>
        <div className="net-line">
          <span className="net-label t-up">↑ <b>{speed(m.net_tx)}</b></span>
          <BraillePlot values={txSeries} rows="auto" max={txMax} tone="warn" axis={false} />
        </div>
        <div className="net-foot">
          <span>total ↓ {bytes(m.total_rx)}</span>
          <span>total ↑ {bytes(m.total_tx)}</span>
          <span className="t-mut">peak ↓ {speed(rxMax)} · ↑ {speed(txMax)}</span>
        </div>
      </Frame>

      {config.show_ping && (
        <Frame
          title="ping"
          sub={`last ${config.ping_hours}h`}
          right={<span className="t-mut">▂ ok · ▃ warn · ▄ slow · ▅ loss</span>}
          className="frame-ping"
        >
          <PingGrid history={ping.data} loading={ping.loading} />
        </Frame>
      )}
    </div>
  )
}

function MeterLine({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="meter-line">
      <span className="meter-label">{label}</span>
      <Meter value={value} width={14} showValue />
      <span className="meter-detail">{detail}</span>
    </div>
  )
}
