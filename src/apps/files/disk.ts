/**
 * The disk an era shows. The browser's quota can run to hundreds of
 * gigabytes, which no 1984 Finder ever printed, so each era names the disks
 * of its day (FilesOptions.disks, smallest first) and shows the first one that
 * holds the visitor's files with a quarter to spare. The era's own system and
 * apps (FilesOptions.diskSystem) count as used, as they did on every disk of
 * the day, so a new desk's disk isn't empty. Free space never claims more
 * than the browser will really store.
 */
export function eraDisk(files: number, browserFree: number | null, disks?: number[], system = 0): { used: number; free: number | null; total: number | null } {
  if (!disks?.length) return { used: files, free: browserFree, total: null }
  const used = files + system
  const total = disks.find((d) => used <= d * 0.75) ?? disks[disks.length - 1]
  const room = Math.max(0, total - used)
  return { used, free: browserFree === null ? room : Math.min(room, browserFree), total }
}

/** Windows' way with sizes: three significant figures ("312MB", "35.2MB", "1.18GB"). */
export function fmtWinBig(n: number): string {
  const [v, unit] = n >= 1073741824 ? [n / 1073741824, "GB"] : n >= 1048576 ? [n / 1048576, "MB"] : [n / 1024, "KB"]
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2
  // Windows truncated rather than rounded, so a full disk never reads as larger than it is.
  const f = 10 ** digits
  return `${(Math.floor(v * f) / f).toFixed(digits)}${unit}`
}
