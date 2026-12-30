import { execFileSync, spawn } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const session = "yohaku-browser-bench"
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..")
const providedUrl = process.env.BROWSER_BENCH_URL
const port = Number(process.env.BROWSER_BENCH_PORT ?? 4174)
let server = null

const waitForServer = async (url) => {
  const deadline = Date.now() + 30_000

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)

      if (response.ok) return
    } catch {
      // The dev server is still starting.
    }

    await delay(250)
  }

  throw new Error(`Timed out waiting for ${url}.`)
}

const closeBrowser = () => {
  try {
    execFileSync("agent-browser", ["--session", session, "close"], { stdio: "ignore" })
  } catch {
    // The session may not exist yet.
  }
}

const parseEval = (value) => {
  const trimmed = value.trim()

  if (!trimmed) return null

  try {
    const parsed = JSON.parse(trimmed)

    return typeof parsed === "string" ? JSON.parse(parsed) : parsed
  } catch {
    return null
  }
}

try {
  let baseUrl = providedUrl?.replace(/\/$/, "")

  if (!baseUrl) {
    baseUrl = `http://127.0.0.1:${port}`
    server = spawn(
      "pnpm",
      ["exec", "vite", "dev", "--port", String(port), "--host", "127.0.0.1", "--strictPort"],
      { stdio: "ignore" },
    )
    await waitForServer(`${baseUrl}/`)
  }

  closeBrowser()

  const run = (args) =>
    execFileSync("agent-browser", ["--session", session, ...args], { encoding: "utf8" })
  const evalCode = `(() => {
    if (window.__browserBenchError) return JSON.stringify({ error: window.__browserBenchError })
    if (window.__browserBenchResult) return JSON.stringify(window.__browserBenchResult)
    return ""
  })()`

  run(["open", `${baseUrl}/`])
  run([
    "eval",
    "import('/scripts/browser-bench-runner.mjs').catch((cause) => { window.__browserBenchError = cause instanceof Error ? `${cause.message}\\n${cause.stack ?? ''}` : String(cause); })",
  ])

  const deadline = Date.now() + 600_000
  let result = null

  while (Date.now() < deadline) {
    const parsed = parseEval(run(["eval", evalCode]))

    if (parsed?.error) throw new Error(parsed.error)

    if (parsed?.results) {
      result = parsed
      break
    }

    await delay(1_000)
  }

  if (!result) throw new Error("Timed out waiting for browser benchmark results.")

  mkdirSync(resolve(repoRoot, ".amp/in"), { recursive: true })
  writeFileSync(
    resolve(repoRoot, ".amp/in/bench-browser.json"),
    `${JSON.stringify(result, null, 2)}\n`,
  )

  for (const entry of result.results) {
    process.stdout.write(
      `${entry.group.padEnd(14)} ${entry.name.padEnd(44)} ${entry.medianMs} ms\n`,
    )
  }
} finally {
  closeBrowser()
  server?.kill("SIGTERM")
}
