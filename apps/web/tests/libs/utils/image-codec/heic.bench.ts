import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { test } from "vitest"

import { decodeHeic } from "@stacksjs/ts-heic"
import { decode as decodeHeif } from "heif-js/heic"

const fixture = process.env.HEIC_BENCH_FIXTURE
  ? resolve(process.env.HEIC_BENCH_FIXTURE)
  : new URL("../../../support/fixtures/sample.heic", import.meta.url)
const bytes = new Uint8Array(readFileSync(fixture))

const result = (name: string) => ({ writeResult: `.amp/in/bench-heic-${name}.json` })
const runOptions = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

test("decodes HEIC", { timeout: 240_000 }, async ({ bench }) => {
  await bench.compare(
    bench("ts-heic", result("ts-heic"), () => decodeHeic(bytes)),
    bench("heif-js", result("heif-js"), () => decodeHeif(bytes)),
    runOptions,
  )
})
