import { execFileSync } from "node:child_process"
import { readdir, readFile, stat } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"

const root = fileURLToPath(new URL("../../../../", import.meta.url))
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

  it("registers every Blood core as a pnpm workspace and Moon project", async () => {
    const cores = (await readdir(resolve(root, "packages"), { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && entry.name.endsWith("-core"))
      .map((entry) => entry.name)
      .sort()
    const workspace = await readFile(resolve(root, "pnpm-workspace.yaml"), "utf8")
    const moonWorkspace = await readFile(resolve(root, ".moon/workspace.yml"), "utf8")

    expect(workspace).toContain('"packages/*"')
    expect(workspace).toContain('"apps/*"')
    expect(moonWorkspace).toContain('web: "apps/web"')

    for (const core of cores) {
      const dir = resolve(root, "packages", core)
      const manifest = JSON.parse(await readFile(resolve(dir, "package.json"), "utf8"))
      const source = await readFile(resolve(dir, "package.blood"), "utf8")
      const version = /^\s*version:\s*"([^"]+)"/m.exec(source)?.[1]
      const base = core.replace(/-core$/, "")

      expect(manifest).toMatchObject({
        name: `@ryuko4w/blood-${base}`,
        version,
        private: true,
        type: "module",
        scripts: {
          build: `bash ../../scripts/wasm.sh build ${core}`,
          test: `bash ../../scripts/wasm.sh test ${core}`,
          pack: `node ../../scripts/blood-packages.mjs pack ${core}`,
        },
      })
      expect((await stat(resolve(dir, "moon.yml"))).isFile()).toBe(true)
      expect(moonWorkspace).toContain(`blood-${base}: "packages/${core}"`)
    }
  })
})
