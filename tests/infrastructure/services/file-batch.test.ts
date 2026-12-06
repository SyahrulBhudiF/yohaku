import { Effect } from "effect"
import { expect, it } from "vitest"

import { processFileBatch } from "@/infrastructure/services/file-batch"
import { MAX_BATCH_FILES } from "@/libs/schemas/file-batch"

it("runs independent conversions concurrently with at most two active", async () => {
  let active = 0
  let peak = 0
  const files = Array.from({ length: 5 }, (_, index) => new File([`${index}`], `${index}.txt`))
  const result = await Effect.runPromise(
    processFileBatch(files, "files.zip", (file) =>
      Effect.gen(function* () {
        active += 1
        peak = Math.max(peak, active)
        yield* Effect.sleep("5 millis")
        active -= 1

        return { blob: file, fileName: file.name }
      }),
    ),
  )

  expect(peak).toBe(2)
  expect(result.completed).toBe(5)
})

it("rejects over-limit batches before starting a converter", async () => {
  let started = 0
  const file = new File(["content"], "file.txt")

  await expect(
    Effect.runPromise(
      processFileBatch(
        Array.from({ length: MAX_BATCH_FILES + 1 }, () => file),
        "files.zip",
        (input) =>
          Effect.sync(() => {
            started += 1

            return { blob: input, fileName: input.name }
          }),
      ),
    ),
  ).rejects.toMatchObject({ _tag: "FileBatchError" })
  expect(started).toBe(0)
})
