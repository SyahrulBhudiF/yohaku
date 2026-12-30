import { Effect } from "effect"
import { beforeAll, test } from "vitest"

import { ImageProcessor } from "@/infrastructure/services/image-processor"
import type { ImageFormat } from "@/libs/schemas/image"
import { initImageCodecs, makePng } from "../../support/image-codecs"

const run = (input: Uint8Array, format: ImageFormat, quality: number) =>
  Effect.runPromise(
    Effect.provide(
      Effect.flatMap(ImageProcessor, (processor) => processor.transcode(input, format, quality)),
      ImageProcessor.layer,
    ),
  )

const result = (name: string) => ({ writeResult: `.amp/in/bench-image-${name}.json` })
const runOptions = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

let source: Uint8Array

beforeAll(async () => {
  await initImageCodecs()
  source = await makePng(1200, 800)
  await run(source, "webp", 80)
}, 60_000)

test("encodes a 1200x800 png at quality 80", { timeout: 240_000 }, async ({ bench }) => {
  await bench.compare(
    bench("webp", result("webp"), () => run(source, "webp", 80)),
    bench("jpeg", result("jpeg"), () => run(source, "jpeg", 80)),
    bench("avif", result("avif"), () => run(source, "avif", 80)),
    bench("gif", result("gif"), () => run(source, "gif", 80)),
    bench("tiff", result("tiff"), () => run(source, "tiff", 80)),
    runOptions,
  )
})
