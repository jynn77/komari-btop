import assert from "node:assert/strict"
import { braille } from "./braille.ts"

const BLANK = 0x2800
const FULL = 0x28ff

// Shape: one string per text row, all exactly `cols` characters wide. Rows with
// the wrong length would leave the plot ragged on the right edge.
{
  const lines = braille([1, 2, 3], 10, 3, 100)
  assert.equal(lines.length, 3)
  for (const line of lines) assert.equal([...line].length, 10)
}

// Empty cells must be U+2800, never a space: a space is laid out at the terminal
// font's advance (8.4px) while the dots come from the fallback braille font
// (10.5px), and a row mixing the two drifts off the grid column by column.
{
  const lines = braille([], 6, 2, 100)
  for (const line of lines) {
    for (const ch of line) assert.equal(ch.codePointAt(0), BLANK)
  }
}

// A full-value series fills every cell; an empty one fills none.
{
  const full = braille(Array(4).fill(100), 4, 2, 100)
  for (const line of full) for (const ch of line) assert.equal(ch.codePointAt(0), FULL)
  const none = braille(Array(4).fill(0), 4, 2, 100)
  for (const line of none) for (const ch of line) assert.equal(ch.codePointAt(0), BLANK)
}

// A ramp must rise monotonically column by column: every dot column's fill count
// is the rounded share of the ceiling, so no column can jump ahead of the next.
{
  const cols = 9
  const rows = 3
  const dots = rows * 4
  const ramp = Array.from({ length: cols }, (_, i) => (i / (cols - 1)) * 100)
  const lines = braille(ramp, cols, rows, 100)
  const heights: number[] = []
  for (let c = 0; c < cols; c++) {
    let top = dots
    for (let r = 0; r < rows; r++) {
      const bits = lines[r].codePointAt(c)! - BLANK
      for (let d = 0; d < dots; d++) {
        if (d < r * 4 || d >= r * 4 + 4) continue
        const inCell = d - r * 4
        const bit = inCell < 3 ? [0x01, 0x02, 0x04][inCell] : 0x40
        const bitR = inCell < 3 ? [0x08, 0x10, 0x20][inCell] : 0x80
        if (bits & (bit | bitR)) top = Math.min(top, d)
      }
    }
    heights.push(dots - top)
  }
  for (let i = 1; i < heights.length; i++) {
    assert.ok(heights[i] >= heights[i - 1], `column ${i} (${heights[i]}) is shorter than ${i - 1} (${heights[i - 1]})`)
  }
  // The first cell holds two dot columns, and the second one already carries the
  // ramp's first step, so it may show a single dot rather than none.
  assert.ok(heights[0] <= 1, `leftmost column should start at the floor, got ${heights[0]}`)
  assert.equal(heights[heights.length - 1], dots)
}

console.log("braille tests passed")
