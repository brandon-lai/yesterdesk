import { hasBackend, refuseOff } from "../_snapshots.js"

export async function POST(): Promise<Response> {
  if (!hasBackend) return refuseOff()
  return refuseOff()
}
