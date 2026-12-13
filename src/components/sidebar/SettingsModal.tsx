import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Modal } from '@/components/ui/modal'
import { useUIStore } from '@/stores/ui-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useThemeStore } from '@/stores/theme-store'
import { useHistoryStore } from '@/stores/history-store'

export default function SettingsModal() {
  const { settingsOpen, setSettingsOpen } = useUIStore()
  const { settings, updateSettings } = useSettingsStore()
  const { theme, setTheme } = useThemeStore()
  const clearHistory = useHistoryStore((s) => s.clearHistory)

  return (
    <Modal
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      title="Settings"
      description="Preferences are stored locally on this device."
      bodyClassName="px-5 py-5"
    >
            <div className="space-y-6">
              <Section label="Theme">
                <div className="flex gap-1.5">
                  {(['light', 'dark', 'system'] as const).map((t) => (
                    <button
                      key={t}
                      className={`flex-1 rounded-sm border px-2 py-2 text-[12px] font-medium transition-all duration-200 ease-out-expo ${
                        theme === t
                          ? 'border-accent bg-accent/[0.08] text-accent'
                          : 'border-line text-muted hover:border-line-strong hover:text-body'
                      }`}
                      onClick={() => setTheme(t)}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </Section>

              <Section label="Editor font size" hint={`${settings.fontSize}px`}>
                <input
                  type="range"
                  min="12"
                  max="18"
                  value={settings.fontSize}
                  onChange={(e) => updateSettings({ fontSize: parseInt(e.target.value) })}
                  className="h-1 w-full accent-accent"
                />
              </Section>

              <Section label="Request timeout" hint="milliseconds">
                <Input
                  type="number"
                  value={settings.timeout}
                  onChange={(e) => updateSettings({ timeout: parseInt(e.target.value) || 30000 })}
                  className="h-9 text-xs"
                />
              </Section>

              <Section label="Behavior">
                <div className="space-y-3">
                  <Row label="Auto save">
                    <Switch checked={settings.autoSave} onCheckedChange={(c) => updateSettings({ autoSave: c })} />
                  </Row>
                  <Row label="Restore session">
                    <Switch checked={settings.restoreSession} onCheckedChange={(c) => updateSettings({ restoreSession: c })} />
                  </Row>
                  <Row label="Follow redirects">
                    <Switch checked={settings.followRedirects} onCheckedChange={(c) => updateSettings({ followRedirects: c })} />
                  </Row>
                </div>
              </Section>

              <Separator />

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-body">Clear history</p>
                  <p className="mt-0.5 text-[12px] text-muted">Removes every stored request from this device.</p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (confirm('Clear all history?')) {
                      clearHistory()
                    }
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>
    </Modal>
  )
}

function Section({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-[12px] font-medium tracking-wide text-muted">{label}</span>
        {hint && <span className="font-mono text-[11px] text-faint">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[13px] text-body">{label}</span>
      {children}
    </div>
  )
}
