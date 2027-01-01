import { spawnSync } from "node:child_process"
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const output = join(root, "dist-packages")
const tarballs = join(output, "tarballs")
const repository = "https://github.com/SyahrulBhudiF/yohaku"
const [command = "build", ...args] = process.argv.slice(2)
const scopeArg = args.find((arg) => arg.startsWith("--scope="))
const scope = scopeArg?.slice("--scope=".length) ?? process.env.YOHAKU_PACKAGE_SCOPE ?? "@ryuko4w"
const dryRun = args.includes("--dry-run")
const requested = args.filter((arg) => !arg.startsWith("--"))

if (!/^@[a-z0-9][a-z0-9._-]*$/i.test(scope)) {
  throw new Error(`Package scope must look like @ryuko4w, got ${scope}`)
}

const exists = async (path) => {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"))

const findLicense = async () => {
  for (const name of ["LICENSE", "LICENSE.md", "LICENSE.txt"]) {
    if (await exists(join(root, name))) return name
  }

  return null
}

const readCores = async () => {
  const entries = await readdir(join(root, "packages"), { withFileTypes: true })

  return entries
    .filter((entry) => entry.isDirectory() && entry.name.endsWith("-core"))
    .map((entry) => entry.name)
    .sort()
}

const loadCore = async (name, licenseFile, rootLicense) => {
  const packageDir = join(root, "packages", name)
  const wasmDir = join(root, "apps", "web", "src", "libs", "wasm", name)
  const manifest = await readFile(join(packageDir, "package.blood"), "utf8")
  const version = /^\s*version:\s*"([^"]+)"/m.exec(manifest)?.[1]

  if (!version) throw new Error(`${name}/package.blood has no version`)

  const generated = await readJson(join(wasmDir, "package.json"))
  const files = Array.isArray(generated.files) ? generated.files : []
  const wasm = files.find((file) => file.endsWith("_bg.wasm"))

  if (!generated.main || !generated.types || !wasm) {
    throw new Error(`${name} is missing generated main, types, or wasm files. Run pnpm wasm:build.`)
  }

  for (const file of files) {
    if (!(await exists(join(wasmDir, file)))) {
      throw new Error(`${name} generated file ${file} is missing. Run pnpm wasm:build.`)
    }
  }

  const readme = await readFile(join(packageDir, "README.md"), "utf8")
  const declarations = await readFile(join(wasmDir, generated.types), "utf8")
  const exports = [...declarations.matchAll(/^export (?:function|class) (\w+)/gm)].map(
    (match) => match[1],
  )

  return {
    name,
    version,
    packageDir,
    wasmDir,
    generated,
    files,
    main: generated.main,
    types: generated.types,
    wasm,
    readme,
    exports,
    licenseFile,
    rootLicense,
  }
}

const packageName = (core) => `${scope}/blood-${core.name.replace(/-core$/, "")}`

const nodeWrapper = (core) => `import { readFile } from "node:fs/promises"
import init from "./${core.main}"

export * from "./${core.main}"

export default async function initNode(input) {
  let source = await (input && typeof input === "object" && "module_or_path" in input
    ? input.module_or_path
    : input)

  if (source === undefined) source = new URL("./${core.wasm}", import.meta.url)
  if (typeof source === "string" && /^file:/i.test(source)) source = new URL(source)
  if (source instanceof URL && source.protocol === "file:") {
    source = await readFile(source)
  } else if (typeof Response === "function" && source instanceof Response) {
    if (!source.ok) throw new Error("Failed to load WebAssembly: HTTP " + source.status)
    source = await source.arrayBuffer()
  }

  return init(source)
}
`

const packageReadme = (core, name) => {
  const source = core.readme.replace(/^# .+\n+/, "").trim()
  const named = core.exports.length
    ? `\nExported functions and classes: ${core.exports.map((entry) => `\`${entry}\``).join(", ")}.\nSee \`${core.types}\` for full signatures.\n`
    : ""

  return `# ${name}

${source}

## Install

\`\`\`sh
npm install ${name}
pnpm add ${name}
yarn add ${name}
bun add ${name}
vp add ${name}
\`\`\`

\`vp\` is the Vite+ CLI and delegates to the package manager detected in your project.

\`\`\`js
import init from "${name}"

await init()
\`\`\`

\`init()\` loads the bundled WebAssembly module in browsers and Node.js. In Node.js, you can also pass a local file URL, for example \`await init(import.meta.resolve("${name}/wasm"))\`. Call the named functions or create class instances after initialization.${named}
The source lives in [${core.name}](${repository}/tree/main/packages/${core.name}).
`
}

const buildCore = async (core) => {
  const target = join(output, core.name)
  const name = packageName(core)
  const nodeMain = `${core.main.replace(/\.js$/, "")}.node.js`
  const publishedFiles = [
    ...new Set([
      ...core.files,
      nodeMain,
      "README.md",
      ...(core.licenseFile ? [core.licenseFile] : []),
    ]),
  ]

  await mkdir(target, { recursive: true })

  for (const file of core.files) {
    await copyFile(join(core.wasmDir, file), join(target, file))
  }

  if (core.licenseFile) {
    await copyFile(join(root, core.licenseFile), join(target, core.licenseFile))
  }

  await writeFile(join(target, nodeMain), nodeWrapper(core))
  await writeFile(join(target, "README.md"), packageReadme(core, name))

  const manifest = {
    name,
    version: core.version,
    description: core.generated.description,
    type: "module",
    main: `./${core.main}`,
    types: `./${core.types}`,
    exports: {
      ".": {
        types: `./${core.types}`,
        node: `./${nodeMain}`,
        default: `./${core.main}`,
      },
      "./wasm": `./${core.wasm}`,
      "./package.json": "./package.json",
    },
    files: publishedFiles,
    sideEffects: core.generated.sideEffects ?? false,
    ...(core.rootLicense ? { license: core.rootLicense } : {}),
    repository: {
      type: "git",
      url: `git+${repository}.git`,
      directory: `packages/${core.name}`,
    },
    homepage: `${repository}/tree/main/packages/${core.name}`,
    bugs: { url: `${repository}/issues` },
    keywords: ["blood", "wasm", "yohaku", ...core.name.replace(/-core$/, "").split("-")],
    publishConfig: { access: "public" },
  }

  await writeFile(join(target, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`)
  process.stdout.write(`built ${name}@${core.version}\n`)
}

const selectedCores = async () => {
  const all = await readCores()
  const unknown = requested.filter((name) => !all.includes(name))

  if (unknown.length > 0) {
    throw new Error(`Unknown Blood core: ${unknown.join(", ")}. Available: ${all.join(", ")}`)
  }

  return requested.length > 0 ? all.filter((name) => requested.includes(name)) : all
}

const build = async () => {
  const names = await selectedCores()
  const licenseFile = await findLicense()
  const rootLicense = licenseFile ? (await readJson(join(root, "package.json"))).license : null

  await mkdir(output, { recursive: true })

  const cores = []

  for (const name of names) {
    const core = await loadCore(name, licenseFile, rootLicense)

    await rm(join(output, core.name), { recursive: true, force: true })
    cores.push(core)
    await buildCore(core)
  }

  return cores
}

const pack = async () => {
  const cores = await build()

  await rm(tarballs, { recursive: true, force: true })
  await mkdir(tarballs, { recursive: true })

  for (const core of cores) {
    const result = spawnSync("pnpm", ["pack", "--pack-destination", tarballs], {
      cwd: join(output, core.name),
      encoding: "utf8",
    })

    if (result.status !== 0) {
      process.stderr.write(result.stderr)
      process.stderr.write(result.stdout)
      process.exit(result.status ?? 1)
    }

    process.stdout.write(result.stdout)
  }
}

const publish = async () => {
  const cores = await build()
  const publishArgs = [
    "publish",
    "--access",
    "public",
    "--no-git-checks",
    ...(dryRun ? ["--dry-run"] : []),
  ]

  for (const core of cores) {
    process.stdout.write(
      `${dryRun ? "dry-run " : ""}publishing ${packageName(core)}@${core.version}\n`,
    )

    const result = spawnSync("pnpm", publishArgs, {
      cwd: join(output, core.name),
      stdio: "inherit",
    })

    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}

if (command === "build") {
  await build()
} else if (command === "pack") {
  await pack()
} else if (command === "publish") {
  await publish()
} else {
  process.stderr.write(
    "usage: node scripts/blood-packages.mjs <build|pack|publish> [core ...] [--scope=@name] [--dry-run]\n",
  )
  process.exit(1)
}
