// Quick look: open a URL, optionally run steps, screenshot, print errors.
// node tests/e2e/look.mjs <url> <out.png> [w] [h]   env: PRE (async JS run in page), WAIT ms, CLICK=1 (gesture first), REDUCED=1
import { launch, sleep } from "./cdp.mjs"
const [url, out, w = "1440", h = "900"] = process.argv.slice(2)
const b = await launch({ width: +w, height: +h, reduced: !!process.env.REDUCED, touch: !!process.env.TOUCH, mobile: !!process.env.MOBILE })
const errors = []
b.page.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text))
try {
  await b.page.goto(url, { settle: +(process.env.SETTLE ?? 600) })
  if (process.env.PRE) {
    const r = await b.page.cdp("Runtime.evaluate", { expression: `(async()=>{${process.env.PRE}})()`, awaitPromise: true, returnByValue: true, userGesture: true })
    if (r.exceptionDetails) console.log("PRE error:", r.exceptionDetails.exception?.description)
    else if (r.result?.value !== undefined) console.log(JSON.stringify(r.result.value, null, 1))
  }
  await sleep(+(process.env.WAIT ?? 300))
  await b.page.shot(out)
  if (process.env.EVAL) console.log(JSON.stringify(await b.page.eval(process.env.EVAL), null, 1))
} finally {
  if (errors.length) console.log("ERRORS:", errors.join("\n"))
  await b.quit()
}
