import { hasBackend, idFrom, json, refuseOff } from "../_snapshots.js"

export async function GET(request: Request): Promise<Response> {
  if (!hasBackend) return refuseOff()
  const id = idFrom(request)
  if (!id) return json(404, { error: "not-found", message: "No desk was shared at this address." })
  return json(404, { error: "not-found", message: "No desk was shared at this address." })
}
