// Publishing read-only snapshots of a desk. It needs server storage, which is
// not switched on: with no store configured (hasBackend false), every entry
// point refuses with 503 and says so plainly. It never pretends to publish.
//
// Turning it on is one env var and a store (see README, "Publishing").
export const hasBackend = Boolean(process.env.SNAPSHOT_STORE)

export const OFF_MESSAGE =
  "Publishing isn't switched on for this site yet, so no desk can be shared or opened from a link. Your own desks are unaffected: they live in your browser."

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  })
}

export function refuseOff(): Response {
  return json(503, { error: "publishing-off", message: OFF_MESSAGE }, { "retry-after": "86400" })
}

/** The id from /api/snapshots/<id>, however the platform passes it. */
export function idFrom(request: Request): string | null {
  const m = /\/api\/snapshots\/([A-Za-z0-9_-]{4,64})\/?$/.exec(new URL(request.url).pathname)
  return m ? m[1] : null
}
