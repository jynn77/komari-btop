import { useCallback, useEffect, useMemo, useState } from "react"
import { api, useNodes } from "@/lib/api"
import type { KMe, KPublic } from "@/lib/komari"
import { measureCharGrid } from "@/lib/charGrid"
import { cachedConfig, DEFAULTS, loadConfig, VERSION, type Config } from "@/lib/config"
import { DEMO, demoNodes } from "@/lib/demo"
import { clock } from "@/lib/format"
import { useMetricsHistory, usePingHistory } from "@/lib/useHistory"
import { DetailsView } from "./components/DetailsView"
import { Frame } from "./components/Frame"
import { HostsView } from "./components/HostsView"
import { MonitorView } from "./components/MonitorView"
import { PondBackground } from "./components/PondBackground"

type View = "fleet" | "monitor" | "details"

const TABS: { key: View; hotkey: string; label: string }[] = [
  { key: "fleet", hotkey: "1", label: "fleet" },
  { key: "monitor", hotkey: "2", label: "monitor" },
  { key: "details", hotkey: "3", label: "details" },
]

export default function App() {
  const live = useNodes(!DEMO)
  const nodes = DEMO ? demoNodes : live.nodes
  const error = DEMO ? null : live.error
  const [config, setConfig] = useState<Config>(() => cachedConfig() ?? DEFAULTS)
  const [palette, setPalette] = useState<"dark" | "light">(config.color_mode)
  const [siteName, setSiteName] = useState("Komari Monitor")
  const [me, setMe] = useState<KMe | null>(null)
  const [view, setView] = useState<View>("fleet")
  const [selected, setSelected] = useState(0)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    // The pond and the text share one cell origin, so the metrics have to be
    // published before the canvas starts drawing.
    measureCharGrid()
    void loadConfig().then((cfg) => {
      setConfig(cfg)
      setPalette(cfg.color_mode)
    })
    if (!DEMO) {
      void api<KPublic["data"]>("/public").then((d) => { if (d?.sitename) setSiteName(d.sitename) }).catch(() => {})
      void api<KMe>("/me").then(setMe).catch(() => {})
    }
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // The palette has to be published on <html>: `body` draws its own background
  // and colour from the variables, and it sits outside the app element. The
  // sheet tone rides along so both the CSS and the pond engine can pick it up
  // — the water is canvas, it cannot inherit a custom property.
  useEffect(() => {
    const root = document.documentElement
    root.dataset.mode = palette
    root.dataset.tone = config.light_tone
  }, [palette, config.light_tone])

  const list = useMemo(() => nodes ?? [], [nodes])
  const index = list.length ? Math.min(selected, list.length - 1) : 0
  const node = list[index]

  const go = useCallback((next: View) => setView(next), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === "1" || e.key === "2" || e.key === "3") {
        e.preventDefault()
        go(e.key === "1" ? "fleet" : e.key === "2" ? "monitor" : "details")
        return
      }
      if (e.key === "p" || e.key === "P") {
        e.preventDefault()
        setPalette((v) => (v === "dark" ? "light" : "dark"))
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        go("fleet")
        return
      }
      if (!list.length) return
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault()
        setSelected((i) => Math.min(list.length - 1, i + 1))
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault()
        setSelected((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter") {
        e.preventDefault()
        go("monitor")
      }
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [list.length, go])

  // Series for the two single-host views. Fleet never pays for them.
  const focused = view === "fleet" ? null : node ?? null
  const metrics = useMetricsHistory(focused?.id ?? null, !!focused)
  const ping = usePingHistory(focused?.id ?? null, Number(config.ping_hours), !!focused && config.show_ping)

  useEffect(() => {
    document.title = node && view !== "fleet"
      ? `${node.name} · ${siteName}`
      : `${config.site_title || siteName} · komari-btop`
  }, [node, view, siteName, config.site_title])

  const online = list.filter((n) => n.online).length

  return (
    <div className="terminal-app" data-mode={palette}>
      <PondBackground show={config.pond} follow={config.koi_follow} charMode water={config.pond_water} koi={config.pond_koi} pane={config.pond_pane} />
      {config.crt && (
        <>
          <div className="crt-scanlines" aria-hidden />
          <div className="crt-vignette" aria-hidden />
        </>
      )}

      <div className="terminal-shell">
        <header className="topbar">
          <div className="topbar-tabs">
            {TABS.map((tab) => (
              <button
                type="button"
                key={tab.key}
                className="tab"
                data-active={view === tab.key ? "on" : undefined}
                onClick={() => go(tab.key)}
              >
                <span className="tab-key">[{tab.hotkey}]</span>{tab.label}
              </button>
            ))}
          </div>
          <div className="topbar-title">
            <b>{config.site_title || siteName}</b>
            <span className="t-dim">v{VERSION}</span>
          </div>
          <div className="topbar-meta">
            <button type="button" className="link-btn" onClick={() => setPalette((v) => (v === "dark" ? "light" : "dark"))}>
              [p] {palette}
            </button>
            {me?.logged_in ? <a className="link-btn" href="/admin">[admin]</a> : null}
            <span className={error ? "t-hot" : "t-ok"}>{error ? "× link down" : "● live"}</span>
            <span className="topbar-clock">{clock(now)}</span>
          </div>
        </header>

        <div className="rule" aria-hidden>{"─".repeat(400)}</div>

        <main className="terminal-main">
          {nodes === null ? (
            <Frame title="boot" right={<span className="t-mut">please wait</span>}>
              <div className="boot-lines">
                <div><span className="t-ok">[ ok ]</span> mounting komari-btop</div>
                <div><span className="t-ok">[ ok ]</span> connecting to /api/clients</div>
                <div><span className="t-warn">[ .. ]</span> waiting for node data…</div>
              </div>
            </Frame>
          ) : !list.length ? (
            <Frame title="fleet" right={<span className="t-mut">0 nodes</span>}>
              <div className="boot-lines">
                <div><span className="t-warn">[ !! ]</span> no nodes are visible to this visitor</div>
                <div className="t-mut">publish a node in the Komari panel, then reload</div>
              </div>
            </Frame>
          ) : view === "fleet" ? (
            <HostsView
              nodes={list}
              selected={index}
              onSelect={setSelected}
              onOpen={() => go("monitor")}
              showAggregate={config.show_aggregate}
              error={error}
            />
          ) : node ? (
            view === "monitor" ? (
              <MonitorView node={node} config={config} metrics={metrics} ping={ping} />
            ) : (
              <DetailsView node={node} config={config} ping={ping} />
            )
          ) : null}
        </main>
      </div>

      <footer className="terminal-footer">
        <div className="footer-inner">
          <span className="footer-keys">
            [↑↓] node&nbsp;&nbsp;[enter] monitor&nbsp;&nbsp;[1-3] view&nbsp;&nbsp;[p] palette&nbsp;&nbsp;[esc] fleet
          </span>
          {config.footer ? <span className="footer-message">{config.footer}</span> : null}
          <span className="footer-credit">komari-btop · {online}/{list.length} online</span>
        </div>
      </footer>
    </div>
  )
}
