import { Deferred, Effect } from "effect"
import { strFromU8, unzipSync } from "fflate"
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

it("reports out-of-order results and retries only failed input positions", async () => {
  const files = [new File(["first"], "same.txt"), new File(["second"], "same.txt")]
  const slow = Deferred.makeUnsafe<void>()
  const failureReported = Deferred.makeUnsafe<void>()
  const reports: Array<readonly [number, boolean]> = []
  const initial = Effect.runPromise(
    processFileBatch(
      files,
      "files.zip",
      (file) =>
        file === files[1]
          ? Effect.fail({ message: "Temporary failure." })
          : Deferred.await(slow).pipe(Effect.as({ blob: file, fileName: file.name })),
      {
        onSettled: (index, ok) => {
          reports.push([index, ok])
          if (!ok) Effect.runSync(Deferred.succeed(failureReported, undefined))
        },
      },
    ),
  )

  await Effect.runPromise(Deferred.await(failureReported))
  expect(reports).toEqual([[1, false]])
  Effect.runSync(Deferred.succeed(slow, undefined))

  const previous = await initial
  const retried: File[] = []
  const result = await Effect.runPromise(
    processFileBatch(
      files,
      "files.zip",
      (file) =>
        Effect.sync(() => {
          retried.push(file)

          return { blob: file, fileName: file.name }
        }),
      { previous, onSettled: (index, ok) => reports.push([index, ok]) },
    ),
  )
  const zip = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))

  expect(retried).toEqual([files[1]])
  expect(reports).toEqual([
    [1, false],
    [0, true],
    [1, true],
  ])
  expect(result.failures).toEqual([])
  expect(result.completed).toBe(2)
  expect(Object.entries(zip).map(([name, bytes]) => [name, strFromU8(bytes)])).toEqual([
    ["same.txt", "first"],
    ["same-2.txt", "second"],
  ])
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

it("stops scheduling conversions when the signal aborts", async () => {
  const files = Array.from({ length: 8 }, (_, index) => new File([`${index}`], `${index}.txt`))
  const controller = new AbortController()
  let started = 0
  const running = Effect.runPromise(
    processFileBatch(
      files,
      "files.zip",
      (file) =>
        Effect.gen(function* () {
          started += 1
          yield* Effect.sleep("20 millis")

          return { blob: file, fileName: file.name }
        }),
      { signal: controller.signal },
    ),
  )

  await Effect.runPromise(Effect.sleep("35 millis"))
  controller.abort()

  await expect(running).rejects.toBeDefined()
  expect(started).toBeLessThan(files.length)
})

it("does not start a conversion when the signal is already aborted", async () => {
  const controller = new AbortController()
  let started = 0

  controller.abort()

  await expect(
    Effect.runPromise(
      processFileBatch(
        [new File(["a"], "a.txt"), new File(["b"], "b.txt")],
        "files.zip",
        (file) =>
          Effect.sync(() => {
            started += 1

            return { blob: file, fileName: file.name }
          }),
        { signal: controller.signal },
      ),
    ),
  ).rejects.toBeDefined()
  expect(started).toBe(0)
})
