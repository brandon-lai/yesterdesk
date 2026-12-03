import { useRef, useState } from "react"
import { Menu } from "@base-ui/react/menu"
import { Menubar } from "@base-ui/react/menubar"
import { ContextMenu } from "@base-ui/react/context-menu"

const pop = { background: "#fff", border: "1px solid #000", padding: 2, font: "11px sans-serif", color: "#000", minWidth: 100 }
const item = { padding: "2px 8px", outline: "none" }

export default function Spike() {
  const screen = useRef<HTMLDivElement>(null)
  const [log, setLog] = useState<string[]>([])
  const add = (s: string) => { setLog((l) => [...l, s]); (window as any).__log = [...((window as any).__log || []), s] }
  return (
    <div style={{ position: "fixed", inset: 0, background: "#222" }}>
      <div ref={screen} id="screen" style={{ position: "absolute", left: 100, top: 50, width: 640, height: 480, transform: "scale(1.5)", transformOrigin: "0 0", background: "#008080", overflow: "hidden" }}>
        <Menubar id="mb" modal={false} style={{ display: "flex", gap: 4, background: "#c0c0c0", height: 18, font: "11px sans-serif" }}>
          {["File", "Edit"].map((m) => (
            <Menu.Root key={m}>
              <Menu.Trigger id={"t-" + m} style={{ border: 0, background: "transparent", padding: "0 6px", font: "inherit" }}>{m}</Menu.Trigger>
              <Menu.Portal container={screen}>
                <Menu.Positioner side="bottom" align="start" sideOffset={0}>
                  <Menu.Popup id={"p-" + m} style={pop}>
                    {["New", "Open", "Save"].map((it) => (
                      <Menu.Item key={it} id={`i-${m}-${it}`} style={item} onClick={() => add(`${m}:${it}`)}>{it}</Menu.Item>
                    ))}
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger id={"st-" + m} style={item}>More ▸</Menu.SubmenuTrigger>
                      <Menu.Portal container={screen}>
                        <Menu.Positioner side="right" align="start">
                          <Menu.Popup id={"sp-" + m} style={pop}>
                            <Menu.Item style={item} onClick={() => add(`${m}:sub`)}>Sub item</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          ))}
        </Menubar>
        <ContextMenu.Root>
          <ContextMenu.Trigger id="desk" style={{ position: "absolute", left: 0, top: 18, right: 0, bottom: 0 }} />
          <ContextMenu.Portal container={screen}>
            <ContextMenu.Positioner>
              <ContextMenu.Popup id="ctx" style={pop}>
                <ContextMenu.Item style={item} onClick={() => add("ctx:Refresh")}>Refresh</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </div>
      <pre style={{ position: "absolute", right: 8, bottom: 8, color: "#fff" }}>{log.join("\n")}</pre>
    </div>
  )
}
