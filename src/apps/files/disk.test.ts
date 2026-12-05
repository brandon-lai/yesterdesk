import { describe, expect, it } from "vitest"
import { eraDisk, fmtWinBig } from "./disk"

const K = 1024
const DISKS = [400 * K, 800 * K, 20 * K * K]

describe("eraDisk", () => {
  it("shows the smallest period disk the files fit with a quarter to spare", () => {
    expect(eraDisk(38 * K, 10e9, DISKS)).toEqual({ used: 38 * K, free: 362 * K, total: 400 * K })
    expect(eraDisk(350 * K, 10e9, DISKS).total).toBe(800 * K)
  })
  it("never claims more room than the browser has", () => {
    expect(eraDisk(38 * K, 100 * K, DISKS).free).toBe(100 * K)
  })
  it("stays on the largest disk, never below zero, when the files outgrow every one", () => {
    expect(eraDisk(30 * K * K, 10e9, DISKS)).toEqual({ used: 30 * K * K, free: 0, total: 20 * K * K })
  })
  it("passes the browser's figure through for an era that names no disks", () => {
    expect(eraDisk(5, 1234, undefined)).toEqual({ used: 5, free: 1234, total: null })
  })
  it("counts the era's own system as used, including when choosing the disk", () => {
    expect(eraDisk(1 * K, 10e9, DISKS, 200 * K)).toEqual({ used: 201 * K, free: 199 * K, total: 400 * K })
    expect(eraDisk(120 * K, 10e9, DISKS, 200 * K).total).toBe(800 * K)
  })
})

describe("fmtWinBig", () => {
  it("keeps three significant figures, truncated", () => {
    expect(fmtWinBig(312 * K * K + 900 * K)).toBe("312MB")
    expect(fmtWinBig(35.29 * K * K)).toBe("35.2MB")
    expect(fmtWinBig(1.189 * K * K * K)).toBe("1.18GB")
    expect(fmtWinBig(512 * K)).toBe("512KB")
  })
})
