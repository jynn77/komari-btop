import assert from "node:assert/strict"
import { blockTier, carryForward, slotCount } from "./latency.ts"

assert.equal(slotCount(300, 1), 12)
assert.equal(slotCount(300, 6), 30)
assert.equal(slotCount(300, 24), 30)
assert.equal(slotCount(undefined, 6), 30)
assert.equal(slotCount(0, 6), 30)
assert.deepEqual(carryForward([10, undefined, null, undefined]), {
  slots: [10, 10, null, null],
  filled: [false, true, false, true],
})
assert.deepEqual(blockTier(50, 50), { tone: "ok", depth: 0 })
assert.equal(blockTier(110, 100).tone, "warn")
assert.equal(blockTier(150, 50).tone, "hot")
assert.equal(blockTier(300, 50).tone, "hot")
assert.equal(blockTier(null, 50).tone, "timeout")
console.log("latency tests passed")
