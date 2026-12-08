import assert from "node:assert/strict"
import { bytes, latency, percent, speed, truncate, uptime } from "./format.ts"

assert.equal(bytes(0), "0B")
assert.equal(bytes(1024), "1.0KiB")
assert.equal(bytes(1024 ** 2), "1.0MiB")
assert.equal(speed(2048), "2.0KiB/s")
assert.equal(percent(50, 200), 25)
assert.equal(percent(300, 200), 100)
assert.equal(percent(1, 0), 0)
assert.equal(uptime(90061), "1d01h")
assert.equal(uptime(3660), "1h01m")
assert.equal(latency(null), "—")
assert.equal(latency(0), "×")
assert.equal(latency(123.4), "123ms")
assert.equal(truncate("abcdef", 4), "abc…")
console.log("format tests passed")
