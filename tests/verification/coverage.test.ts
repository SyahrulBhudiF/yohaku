import { readdirSync, readFileSync, statSync } from "node:fs"
import { expect, it } from "vitest"

import { TOOLS } from "@/features/tools/registry"
import { scripts } from "../../package.json"

const verification = new URL("../../verification/", import.meta.url)
const publicIds = TOOLS.filter((tool) => tool.to !== null).map((tool) => tool.id)

it("keeps public tools and CI model coverage in sync", () => {
  const inventory = readFileSync(new URL("coverage.md", verification), "utf8")
  const rows = [...inventory.matchAll(/^\| +`([^`]+)` +\| +(.+) \|$/gm)]

  expect(rows).toHaveLength(publicIds.length)
  expect(new Set(rows.map(([, id]) => id))).toEqual(new Set(publicIds))

  const models = new Set(readdirSync(verification).filter((file) => file.endsWith(".qnt")))
  const scheduledScripts = scripts["verify:models"].split(" && ").map((command) => {
    expect(command).toMatch(/^pnpm verify:model:[\w-]+$/)

    return command.slice("pnpm ".length)
  })

  expect(new Set(scheduledScripts)).toEqual(
    new Set(Object.keys(scripts).filter((key) => key.startsWith("verify:model:"))),
  )

  const scheduledModels = scheduledScripts.map((key) => {
    const script = scripts[key as keyof typeof scripts]

    return script?.match(/^quint verify verification\/([\w-]+\.qnt) /)?.[1]
  })

  expect(scheduledModels).toHaveLength(models.size)
  expect(new Set(scheduledModels)).toEqual(models)

  const referenced = new Set<string>()

  for (const [, , description] of rows) {
    const toolModels = [...(description ?? "").matchAll(/`([\w-]+\.qnt)`/g)]

    expect(toolModels).not.toHaveLength(0)

    for (const [, model] of toolModels) {
      if (model) referenced.add(model)
    }
  }

  expect(referenced).toEqual(models)
})

it("requires success and boundary contracts with Vitest evidence for every public tool", () => {
  const contracts = readFileSync(new URL("contracts.md", verification), "utf8")
  const rows = [...contracts.matchAll(/^\| +`([^`]+)` +\|([^|]*)\|([^|]*)\|([^|]*)\|$/gm)]

  expect(rows).toHaveLength(publicIds.length)
  expect(new Set(rows.map(([, id]) => id))).toEqual(new Set(publicIds))

  for (const [, , success, boundary, evidence] of rows) {
    expect(success?.trim()).toBeTruthy()
    expect(boundary?.trim()).toBeTruthy()

    const links = [...(evidence ?? "").matchAll(/\]\(([^)]+)\)/g)]

    expect(links).not.toHaveLength(0)

    for (const [, path = ""] of links) {
      expect(path).toMatch(/^\.\.\/tests\/(?:[\w-]+\/)+[\w-]+\.test\.ts$/)
      expect(statSync(new URL(path, verification)).isFile()).toBe(true)
    }
  }
})
