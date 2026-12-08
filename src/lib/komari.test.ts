import assert from "node:assert/strict"
import { regionToCode, toMetrics, toNode, toPingHistory } from "./komari.ts"

assert.equal(regionToCode("🇭🇰"), "HK")
assert.equal(regionToCode("hk"), "HK")
assert.equal(regionToCode("中国香港"), "HK")
assert.equal(regionToCode("日本"), "JP")
assert.equal(regionToCode(""), "")

const ping = toPingHistory({
  tasks: [{ id: 1, name: "电信", interval: 300 }, { id: 2, name: "联通", interval: 300 }],
  records: [
    { task_id: 1, time: "2026-12-08T00:00:00Z", value: 20 },
    { task_id: 1, time: "2026-12-08T00:05:00Z", value: 0 },
  ],
})
assert.equal(ping.step, 300)
assert.equal(ping.probes["1"], "电信")
assert.equal(ping.ping[1].latency, null)

const node = toNode({ uuid: "u1", name: "test", region: "🇭🇰", mem_total: 1024 }, {
  cpu: { usage: 12.5 }, ram: { used: 256 }, network: { down: 100, up: 50 }, uptime: 60,
}, true, Date.now())
assert.equal(node.country, "HK")
assert.equal(node.online, true)
assert.equal(node.metrics?.cpu, 12.5)
assert.equal(node.metrics?.mem_total, 1024)
assert.equal(toMetrics(undefined, undefined), null)
console.log("komari tests passed")
