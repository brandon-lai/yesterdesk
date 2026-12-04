// The mute button in the bar above every era's screen, your own desks and
// shared ones alike.
import { Volume2Icon, VolumeXIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { DeskHandle } from "@/engine/Desk"
import { unlockAudio } from "@/engine/sound"
import { useSettings } from "./use-settings"

export function SoundToggle({ handle }: { handle: DeskHandle }) {
  const [settings, set] = useSettings(handle)
  const on = settings.sound
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-pressed={!on}
      aria-label="Mute"
      title={on ? "Mute" : "Unmute"}
      onClick={() => {
        unlockAudio()
        set("sound", !on)
      }}
    >
      {on ? <Volume2Icon absoluteStrokeWidth strokeWidth={1.75} /> : <VolumeXIcon absoluteStrokeWidth strokeWidth={1.75} />}
    </Button>
  )
}
