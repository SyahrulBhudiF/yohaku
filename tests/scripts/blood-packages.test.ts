import { execFileSync } from "node:child_process"
import { readdir, readFile, stat } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"

const root = resolve(process.cwd())
const output = resolve(root, "dist-packages")

beforeAll(() => {
  execFileSync(process.execPath, ["scripts/blood-packages.mjs", "build"], {
    cwd: root,
    stdio: "pipe",
  })
})

describe("Blood npm packages", () => {
  it("builds one scoped package for every Blood core", async () => {
    const cores = (await readdir(resolve(root, "packages"), { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && entry.name.endsWith("-core"))
      .map((entry) => entry.name)
      .sort()

    expect(cores).toHaveLength(14)

    for (const core of cores) {
      const dir = resolve(output, core)
      const manifest = JSON.parse(await readFile(resolve(dir, "package.json"), "utf8"))
      const source = await readFile(resolve(root, "packages", core, "package.blood"), "utf8")
      const version = /^\s*version:\s*"([^"]+)"/m.exec(source)?.[1]

      expect(manifest).toMatchObject({
        name: `@ryuko4w/blood-${core.replace(/-core$/, "")}`,
        version,
        type: "module",
        publishConfig: { access: "public" },
        repository: { directory: `packages/${core}` },
      })
      expect(manifest.exports["."].types).toMatch(/\.d\.ts$/)
      expect(manifest.exports["."].node).toMatch(/\.node\.js$/)
      expect(manifest.exports["./wasm"]).toMatch(/_bg\.wasm$/)

      for (const file of manifest.files) {
        expect((await stat(resolve(dir, file))).isFile()).toBe(true)
      }
    }
  })

  it("initializes and runs a built package through its Node entry", async () => {
    const entry = pathToFileURL(resolve(output, "qr-core", "qr_core.node.js")).href
    const qr = await import(entry)

    await qr.default()

    const svg = new TextDecoder().decode(qr.qr_generate(new TextEncoder().encode("Yohaku"), true))

    expect(svg).toContain("<svg")
  })
})
