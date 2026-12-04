import { assert, describe, it } from "@effect/vitest"

import { groupConsecutivePages } from "@/libs/utils/pdf/pages"
import { parsePageRanges, parsePageSelection, validatePageRanges } from "@/libs/utils/pdf/ranges"

describe("PDF page ranges", () => {
  it("parses page numbers and ranges", () => {
    const result = parsePageRanges("1-3, 5, 7-9", 10)

    assert.isTrue(result.ok)

    if (result.ok) {
      assert.deepEqual(result.ranges, [
        { start: 1, end: 3 },
        { start: 5, end: 5 },
        { start: 7, end: 9 },
      ])
    }
  })

  it("rejects an out-of-bounds range", () => {
    const result = parsePageRanges("1-11", 10)

    assert.isFalse(result.ok)
  })

  it("rejects a reversed range", () => {
    const result = parsePageRanges("5-3", 10)

    assert.isFalse(result.ok)
  })

  it("rejects non-numeric input", () => {
    const result = parsePageRanges("1-3, all", 10)

    assert.isFalse(result.ok)
  })

  it("rejects an empty range list", () => {
    const result = validatePageRanges([], 10)

    assert.isFalse(result.ok)
  })

  it("groups only consecutive pages from the same file", () => {
    const runs = groupConsecutivePages([
      { fileId: "a", pageNumber: 2 },
      { fileId: "a", pageNumber: 1 },
      { fileId: "b", pageNumber: 1 },
      { fileId: "a", pageNumber: 3 },
    ])

    assert.deepEqual(runs, [
      { fileId: "a", pages: [2, 1] },
      { fileId: "b", pages: [1] },
      { fileId: "a", pages: [3] },
    ])
  })

  it("expands an empty selection to every page", () => {
    const result = parsePageSelection("", 4)

    assert.isTrue(result.ok)

    if (result.ok) {
      assert.deepEqual(result.pages, [1, 2, 3, 4])
    }
  })

  it("expands ranges, single pages, and overlaps in order", () => {
    const result = parsePageSelection("3-5, 1, 2-4", 10)

    assert.isTrue(result.ok)

    if (result.ok) {
      assert.deepEqual(result.pages, [1, 2, 3, 4, 5])
    }
  })

  it("matches the bounded page-selection contract for pairs of ranges", () => {
    for (let total = 1; total <= 3; total += 1) {
      for (let first = 0; first <= 4; first += 1) {
        for (let last = 0; last <= 4; last += 1) {
          for (let otherFirst = 0; otherFirst <= 4; otherFirst += 1) {
            for (let otherLast = 0; otherLast <= 4; otherLast += 1) {
              const ranges = [
                { start: first, end: last },
                { start: otherFirst, end: otherLast },
              ]
              const result = parsePageSelection(
                `${first}-${last},${otherFirst}-${otherLast}`,
                total,
              )
              const valid = ranges.every(
                ({ start, end }) => start >= 1 && start <= end && end <= total,
              )

              assert.strictEqual(result.ok, valid)

              if (result.ok) {
                const expected = Array.from({ length: total }, (_, index) => index + 1).filter(
                  (page) => ranges.some(({ start, end }) => start <= page && page <= end),
                )

                assert.deepEqual(result.pages, expected)
              }
            }
          }
        }
      }
    }
  })

  it("rejects an out-of-bounds page selection", () => {
    const result = parsePageSelection("1-11", 10)

    assert.isFalse(result.ok)
  })
})
