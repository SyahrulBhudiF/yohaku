import { beforeAll, describe, expect, it } from "vitest"

import { convertJsonCsv } from "@/features/json-csv/process"
import { initTabularCore } from "../../support/tabular"

beforeAll(initTabularCore)

const jsonFile = (content: unknown) =>
  new File([JSON.stringify(content)], "people.json", { type: "application/json" })

const csvFile = (content: string) => new File([content], "people.csv", { type: "text/csv" })

describe("JSON and CSV conversion", () => {
  it("turns a JSON array of objects into CSV with a header union", async () => {
    const output = await convertJsonCsv({
      file: jsonFile([
        { name: "Ada", age: 36, note: 'hello, "world"', meta: { active: true } },
        { name: "Grace", age: 85, city: "Arlington" },
      ]),
      mode: "json-to-csv",
    })

    expect(output.fileName).toBe("people.csv")
    expect(output.mimeType).toBe("text/csv;charset=utf-8")
    expect(output.rows).toBe(2)
    expect(output.columns).toBe(5)

    const bytes = new Uint8Array(await output.blob.arrayBuffer())
    const text = await output.blob.text()

    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    expect(text).toBe(
      'name,age,note,meta,city\r\nAda,36,"hello, ""world""","{""active"":true}",\r\nGrace,85,,,Arlington\r\n',
    )
  })

  it("aligns values to the first-seen column order for different object shapes", async () => {
    const shapes = [[], ["a"], ["b"], ["a", "b"], ["b", "a"]] as const

    for (const first of shapes) {
      for (const second of shapes) {
        if (first.length === 0 && second.length === 0) continue

        const objects = [first, second].map((keys, index) =>
          Object.fromEntries(keys.map((key) => [key, `${key}${index}`])),
        )
        const columns = [...new Set([...first, ...second])]
        const expected = [
          columns.join(","),
          ...objects.map((object) => columns.map((key) => object[key] ?? "").join(",")),
        ].join("\r\n")
        const output = await convertJsonCsv({ file: jsonFile(objects), mode: "json-to-csv" })

        expect(await output.blob.text()).toBe(`${expected}\r\n`)
      }
    }
  })

  it("rejects JSON that is not an array of objects", async () => {
    await expect(
      convertJsonCsv({ file: jsonFile({ name: "Ada" }), mode: "json-to-csv" }),
    ).rejects.toThrow("JSON must be an array of objects.")

    await expect(
      convertJsonCsv({ file: jsonFile([{ name: "Ada" }, "Grace"]), mode: "json-to-csv" }),
    ).rejects.toThrow("Every item in the JSON array must be an object.")

    await expect(convertJsonCsv({ file: jsonFile([]), mode: "json-to-csv" })).rejects.toThrow(
      "The JSON array is empty.",
    )

    await expect(
      convertJsonCsv({
        file: new File(['{ "name": "Ada", }'], "broken.json", { type: "application/json" }),
        mode: "json-to-csv",
      }),
    ).rejects.toThrow("This file is not valid JSON.")
  })

  it("turns CSV into a JSON array and handles quoted commas and newlines", async () => {
    const output = await convertJsonCsv({
      file: csvFile('\uFEFFname,note\r\nAda,"hello, ""world"""\r\nGrace,"line1\r\nline2"\r\n'),
      mode: "csv-to-json",
    })

    expect(output.fileName).toBe("people.json")
    expect(output.mimeType).toBe("application/json;charset=utf-8")
    expect(output.rows).toBe(2)
    expect(output.columns).toBe(2)
    expect(JSON.parse(await output.blob.text())).toEqual([
      { name: "Ada", note: 'hello, "world"' },
      { name: "Grace", note: "line1\r\nline2" },
    ])
  })

  it("fills missing values and allows a CSV with no data rows", async () => {
    const output = await convertJsonCsv({
      file: csvFile("name,age\nAda\n"),
      mode: "csv-to-json",
    })

    expect(JSON.parse(await output.blob.text())).toEqual([{ name: "Ada", age: "" }])

    const empty = await convertJsonCsv({
      file: csvFile("name,age\n"),
      mode: "csv-to-json",
    })

    expect(JSON.parse(await empty.blob.text())).toEqual([])
    expect(empty.rows).toBe(0)
  })

  it("rejects malformed CSV headers and rows", async () => {
    await expect(
      convertJsonCsv({ file: csvFile("name,name\nAda,Grace\n"), mode: "csv-to-json" }),
    ).rejects.toThrow('The CSV header repeats "name".')

    await expect(
      convertJsonCsv({ file: csvFile("name,age\nAda,36,extra\n"), mode: "csv-to-json" }),
    ).rejects.toThrow("CSV row 2 has more columns than the header.")
  })

  it("keeps special header names as ordinary data keys", async () => {
    const output = await convertJsonCsv({
      file: csvFile("__proto__,name\npolluted,Ada\n"),
      mode: "csv-to-json",
    })
    const [record] = JSON.parse(await output.blob.text()) as Array<Record<string, string>>

    expect(record).toBeDefined()

    if (!record) return

    expect(Object.hasOwn(record, "__proto__")).toBe(true)
    expect(record["__proto__"]).toBe("polluted")
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it("rejects a file that does not match the selected direction", async () => {
    await expect(
      convertJsonCsv({ file: csvFile("name\nAda\n"), mode: "json-to-csv" }),
    ).rejects.toThrow("Choose a JSON file.")
  })
})
