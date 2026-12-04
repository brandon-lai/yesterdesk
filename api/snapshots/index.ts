import { publish, status } from "../_snapshots.js"

export function GET(): Promise<Response> {
  return status()
}

export function POST(request: Request): Promise<Response> {
  return publish(request)
}
