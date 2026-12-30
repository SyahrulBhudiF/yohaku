/** File name without its final extension, or `fallback` when nothing remains. */
export const fileBaseName = (name: string, fallback = "file") =>
  name.replace(/\.[^./\\]+$/, "") || fallback

/**
 * Returns `name`, adding `-2`, `-3`, ... before the extension when the name is
 * already used. Matching ignores case so archives stay safe on every platform.
 */
export const uniqueFileName = (name: string, used: Set<string>) => {
  const dot = name.lastIndexOf(".")
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ""
  let candidate = name
  let suffix = 2

  while (used.has(candidate.toLowerCase())) {
    candidate = `${stem}-${suffix++}${extension}`
  }

  used.add(candidate.toLowerCase())

  return candidate
}
