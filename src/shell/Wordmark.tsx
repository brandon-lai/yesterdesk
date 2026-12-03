import { cn } from "@/lib/utils"
import { linkClick } from "./router"

/** The name, set wide in Archivo like the print on a 1990s software box. */
export function Wordmark({ className, as = "link" }: { className?: string; as?: "link" | "text" }) {
  const text = <span className="font-heading font-[720] tracking-[-0.01em] [font-stretch:125%]">Yesterdesk</span>
  if (as === "text") return <span className={className}>{text}</span>
  return (
    <a href="/" onClick={linkClick} className={cn("rounded-sm text-on-wall no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-(--ring-offset,var(--wall))", className)}>
      {text}
    </a>
  )
}
