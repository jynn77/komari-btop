import { throughput, type Node } from "@/lib/api"
import { bytes, percent, speed, truncate, uptime } from "@/lib/format"
import { useMemo } from "react"
import { DEMO, demoThroughput } from "@/lib/demo"
import { useNarrow } from "@/lib/useMedia"
import { BraillePlot } from "./BraillePlot"
import { Frame } from "./Frame"
import { Meter } from "./Meter"

type Props = {
  nodes: Node[]
  selected: number
  onSelect: (index: number) => void
  onOpen: (index: number) => void
  showAggregate: boolean
  error: string | null
}

/** btop's aggregate row: one line of fleet-wide figures above the table. */
function Aggregate({ nodes, meter }: { nodes: Node[]; meter: number }) {
  const stats = useMemo(() => {
    const online = nodes.filter((n) => n.online && n.metrics)
    const count = online.length || 1
    const avg = (pick: (n: Node) => number) =>
      online.length ? online.reduce((sum, n) => sum + pick(n), 0) / count : 0
    return {
      online: online.length,
      total: nodes.length,
      cpu: avg((n) => n.metrics?.cpu ?? 0),
      mem: avg((n) => percent(n.metrics?.mem_used, n.metrics?.mem_total || n.mem_total)),
      disk: avg((n) => percent(n.metrics?.disk_used, n.metrics?.disk_total || n.disk_total)),
      rx: online.reduce((sum, n) => sum + (n.metrics?.net_rx ?? 0), 0),
      tx: online.reduce((sum, n) => sum + (n.metrics?.net_tx ?? 0), 0),
      traffic: online.reduce((sum, n) => sum + (n.metrics?.total_rx ?? 0) + (n.metrics?.total_tx ?? 0), 0),
    }
  }, [nodes])

  return (
    <div className="agg">
      <span className="agg-item"><i>hosts</i><b>{stats.online}<em>/{stats.total}</em></b></span>
      <span className="agg-item"><i>cpu</i><Meter value={stats.cpu} width={meter} showValue /></span>
      <span className="agg-item"><i>mem</i><Meter value={stats.mem} width={meter} showValue /></span>
      <span className="agg-item"><i>disk</i><Meter value={stats.disk} width={meter} showValue /></span>
      <span className="agg-item"><i>net</i><b className="t-down">↓ {speed(stats.rx)}</b><b className="t-up">↑ {speed(stats.tx)}</b></span>
      <span className="agg-item"><i>traffic</i><b>{bytes(stats.traffic)}</b></span>
    </div>
  )
}

/** Last ten minutes of fleet-wide throughput, summed from the live samples. */
function useBandwidth(nodes: Node[]) {
  return useMemo(() => {
    if (DEMO) return demoThroughput()
    const series = throughput(nodes.map((n) => n.id))
    return { rx: series.map((p) => p.rx), tx: series.map((p) => p.tx) }
  }, [nodes])
}

export function HostsView({ nodes, selected, onSelect, onOpen, showAggregate, error }: Props) {
  // A meter is a fixed run of glyphs, so on a phone the bars themselves have to
  // shrink — CSS cannot reflow a bar that is 7 characters wide.
  const narrow = useNarrow()
  const meter = narrow ? 5 : 7
  const bandwidth = useBandwidth(nodes)
  const now = { rx: bandwidth.rx.at(-1) ?? 0, tx: bandwidth.tx.at(-1) ?? 0 }
  const rxPeak = Math.max(1, ...bandwidth.rx)
  const txPeak = Math.max(1, ...bandwidth.tx)
  return (
    <div className="fleet">
      {showAggregate && (
        <Frame title="fleet" right={error ? <span className="t-hot">× link interrupted</span> : <span className="t-mut">{nodes.length} nodes</span>}>
          <Aggregate nodes={nodes} meter={narrow ? 6 : 10} />
        </Frame>
      )}

      <Frame
        title="hosts"
        sub="↓↑ select · enter monitor"
        right={<span className="t-mut">{nodes.filter((n) => n.online).length} online</span>}
      >
        <div className="hosts">
          <div className="hosts-head" role="row">
            <span className="c-idx">#</span>
            <span className="c-name">host</span>
            <span className="c-reg">reg</span>
            <div className="c-meters">
              <span className="c-cpu">cpu</span>
              <span className="c-mem">mem</span>
              <span className="c-disk">disk</span>
            </div>
            <span className="c-net">net ↓ / ↑</span>
            <span className="c-load">load</span>
            <span className="c-up">up</span>
          </div>

          {nodes.map((node, i) => {
            const m = node.metrics
            const cpu = m?.cpu ?? 0
            const mem = percent(m?.mem_used, m?.mem_total || node.mem_total)
            const disk = percent(m?.disk_used, m?.disk_total || node.disk_total)
            return (
              <div
                className="host-row"
                key={node.id}
                role="row"
                data-active={i === selected ? "on" : undefined}
                data-offline={node.online ? undefined : "on"}
                tabIndex={0}
                onFocus={() => onSelect(i)}
                onClick={() => { onSelect(i); onOpen(i) }}
                onKeyDown={(e) => { if (e.key === "Enter") onOpen(i) }}
              >
                <span className="c-idx">{String(i + 1).padStart(2, "0")}</span>
                <span className="c-name">
                  <span className="row-caret">{i === selected ? "▸" : " "}</span>
                  {truncate(node.name, 22)}
                </span>
                <span className="c-reg">[{node.country || "--"}]</span>
                <div className="c-meters">
                  <span className="c-cpu" data-label="c"><Meter value={cpu} width={meter} showValue /></span>
                  <span className="c-mem" data-label="m"><Meter value={mem} width={meter} showValue /></span>
                  <span className="c-disk" data-label="d"><Meter value={disk} width={meter} showValue /></span>
                </div>
                <span className="c-net">
                  {m ? (
                    <>
                      <b className="t-down">↓{speed(m.net_rx).replace("/s", "")}</b>
                      <b className="t-up">↑{speed(m.net_tx).replace("/s", "")}</b>
                    </>
                  ) : <span className="t-dim">--</span>}
                </span>
                <span className="c-load">{m ? m.load[0].toFixed(2) : "--"}</span>
                <span className="c-up">{m ? uptime(m.uptime) : node.online ? "--" : "down"}</span>
              </div>
            )
          })}
        </div>
      </Frame>

      {bandwidth.rx.length > 1 && (
        <Frame
          title="bandwidth"
          sub="fleet aggregate · 10m"
          right={<span className="t-mut">peak ↓ {speed(rxPeak)} · ↑ {speed(txPeak)}</span>}
        >
          <div className="net-line">
            <span className="net-label t-down">↓ <b>{speed(now.rx)}</b></span>
            <BraillePlot values={bandwidth.rx} rows={3} max={rxPeak} tone="accent" axis={false} />
          </div>
          <div className="net-line">
            <span className="net-label t-up">↑ <b>{speed(now.tx)}</b></span>
            <BraillePlot values={bandwidth.tx} rows={3} max={txPeak} tone="warn" axis={false} />
          </div>
        </Frame>
      )}
    </div>
  )
}
