import type { Node } from "@/lib/api"
import type { ThemeHistory } from "@/lib/komari"
import { bytes, money, percent, speed, uptime } from "@/lib/format"
import type { Config } from "@/lib/config"
import { Frame } from "./Frame"
import { Meter } from "./Meter"
import { PingGrid } from "./PingGrid"

type Props = {
  node: Node
  config: Config
  ping: { data: ThemeHistory | null; loading: boolean }
}

/** One row of a spec sheet: fixed label column, value flush after it. */
function Kv({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="kv">
      {rows.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function DetailsView({ node, config, ping }: Props) {
  const m = node.metrics
  const mem = percent(m?.mem_used, m?.mem_total || node.mem_total)
  const disk = percent(m?.disk_used, m?.disk_total || node.disk_total)
  const swap = percent(m?.swap_used, m?.swap_total || node.swap_total)
  const quota = node.traffic_limit ? percent(node.month_used ?? 0, node.traffic_limit) : null
  const probes = Object.entries(ping.data?.probes ?? {})

  return (
    <div className="details">
      <div className="details-head">
        <span className="node-name">{node.name}</span>
        <span className="node-tag">[{node.country || "--"}]</span>
        <span className={node.online ? "t-ok" : "t-hot"}>{node.online ? "● online" : "○ offline"}</span>
        <span className="t-mut">{node.public_remark || node.os || "—"}</span>
      </div>

      <div className="quad">
        <Frame title="system" right={<span className="t-mut">node/{node.id}</span>}>
          <Kv rows={[
            ["os", node.os || "—"],
            ["kernel", node.kernel || "—"],
            ["arch", `${node.arch || "—"} / ${node.virt || "—"}`],
            ["cpu", node.cpu_name || "—"],
            ["cores", node.cpu_cores || "—"],
            ["uptime", m ? uptime(m.uptime) : "—"],
            ["group", node.group || "ungrouped"],
          ]} />
        </Frame>

        <Frame title="load" right={<span className="t-mut">{m ? m.load.map((v) => v.toFixed(2)).join(" / ") : "—"}</span>}>
          <div className="meter-line"><span className="meter-label">cpu</span><Meter value={m?.cpu ?? 0} width={10} showValue /></div>
          <div className="meter-line"><span className="meter-label">mem</span><Meter value={mem} width={10} showValue /></div>
          <div className="meter-line"><span className="meter-label">disk</span><Meter value={disk} width={10} showValue /></div>
          <div className="meter-line"><span className="meter-label">swap</span><Meter value={swap} width={10} showValue /></div>
          <Kv rows={[
            ["mem used", `${bytes(m?.mem_used)} / ${bytes(m?.mem_total || node.mem_total)}`],
            ["disk used", `${bytes(m?.disk_used)} / ${bytes(m?.disk_total || node.disk_total)}`],
            ["procs", m?.procs ?? "—"],
            ["tcp / udp", `${m?.tcp ?? "—"} / ${m?.udp ?? "—"}`],
          ]} />
        </Frame>

        <Frame title="network" right={<span className="t-mut">{node.online ? "● live" : "○ no data"}</span>}>
          <Kv rows={[
            ["down", m ? <span className="t-down">{speed(m.net_rx)}</span> : "—"],
            ["up", m ? <span className="t-up">{speed(m.net_tx)}</span> : "—"],
            ["total ↓", bytes(m?.total_rx)],
            ["total ↑", bytes(m?.total_tx)],
            ["this period", node.traffic_limit ? `${bytes(node.month_used ?? 0)} / ${bytes(node.traffic_limit)}` : bytes(node.month_used ?? 0)],
          ]} />
          {quota !== null && (
            <div className="meter-line">
              <span className="meter-label">quota</span>
              <Meter value={quota} width={10} showValue />
            </div>
          )}
        </Frame>

        {config.show_price ? (
          <Frame title="billing" right={<span className="t-mut">{node.currency || "—"}</span>}>
            <Kv rows={[
              ["price", `${money(node.price, node.currency)} / ${node.billing_cycle || "?"}d`],
              ["expires", node.expires_at ? new Date(node.expires_at).toLocaleDateString() : "—"],
              ["auto renew", node.expires_at ? "auto" : "manual"],
              ["traffic", node.traffic_limit ? bytes(node.traffic_limit) : "unlimited"],
              ["mode", node.traffic_mode || "max"],
            ]} />
          </Frame>
        ) : (
          <Frame title="probes" right={<span className="t-mut">{probes.length} tasks</span>}>
            {probes.length ? (
              <Kv rows={probes.map(([id, name]) => [name, `${ping.data?.loss?.[id]?.toFixed(1) ?? "--"}% loss`])} />
            ) : (
              <div className="t-mut">no probe tasks configured</div>
            )}
          </Frame>
        )}
      </div>

      {config.show_ping && (
        <Frame title="ping" sub={`last ${config.ping_hours}h`} right={<span className="t-mut">▂ ok · ▃ warn · ▄ slow · ▅ loss</span>}>
          <PingGrid history={ping.data} loading={ping.loading} />
        </Frame>
      )}
    </div>
  )
}
