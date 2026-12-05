/** Is this File Name entry a wildcard pattern rather than a name? */
export const isPattern = (s: string) => /[*?]/.test(s)

/**
 * Does a name match a DOS wildcard pattern? '*' is any run of characters and
 * '?' any one, ignoring case; several patterns split by ';'. '*.*' and '*'
 * match everything, names without an extension included, as they did in DOS.
 */
export function dosMatch(pattern: string, name: string): boolean {
  return pattern
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .some((one) => {
      if (one === "*.*" || one === "*") return true
      const re = one.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")
      return new RegExp(`^${re}$`, "i").test(name)
    })
}
