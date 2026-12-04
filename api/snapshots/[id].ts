import { fetchSnapshot, takeDown } from "../_snapshots.js"

export function GET(request: Request): Promise<Response> {
  return fetchSnapshot(request)
}

export function DELETE(request: Request): Promise<Response> {
  return takeDown(request)
}
