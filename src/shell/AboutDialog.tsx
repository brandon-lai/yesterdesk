import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CREDITS_URL, NOTICE, PRIVACY, REPO_URL } from "@/lib/copy"

export function AboutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:w-[32rem]">
        <DialogHeader>
          <DialogTitle>About Yesterdesk</DialogTitle>
          <DialogDescription>
            One website where you can step into the desktops that shaped personal computing, from the 1980s to the 2000s. Each era is a desk of your own: your files, wallpaper and open windows are where you left them when you come back.
          </DialogDescription>
        </DialogHeader>
        <p className="text-[15px] leading-relaxed">{PRIVACY}</p>
        <p className="text-[14px] leading-relaxed text-ink-muted [hanging-punctuation:first]">{NOTICE}</p>
        <DialogFooter className="items-center sm:justify-between">
          <p className="flex gap-4 text-[14px]">
            <a className="text-primary-on-paper underline" href={CREDITS_URL} target="_blank" rel="noreferrer">
              Credits and licences
            </a>
            <a className="text-primary-on-paper underline" href={REPO_URL} target="_blank" rel="noreferrer">
              Source
            </a>
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
