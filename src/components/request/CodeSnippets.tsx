import { useMemo, useState } from 'react'
import Editor from '@monaco-editor/react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useEnvironmentStore } from '@/stores/environment-store'
import { useThemeStore } from '@/stores/theme-store'
import { generateSnippets, type CodeLanguage } from '@/lib/code-generator'
import type { FlamingoRequest } from '@/lib/types'

const LANGUAGES: { id: CodeLanguage; label: string; monaco: string }[] = [
  { id: 'curl', label: 'cURL', monaco: 'shell' },
  { id: 'javascript', label: 'JavaScript', monaco: 'javascript' },
  { id: 'python', label: 'Python', monaco: 'python' },
  { id: 'go', label: 'Go', monaco: 'go' },
]

export default function CodeSnippets({
  open,
  onClose,
  request,
}: {
  open: boolean
  onClose: () => void
  request: FlamingoRequest | null
}) {
  const resolveVariables = useEnvironmentStore((s) => s.resolveVariables)
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme)
  const [language, setLanguage] = useState<CodeLanguage>('curl')
  const [copied, setCopied] = useState(false)

  const snippets = useMemo(
    () => (request ? generateSnippets(request, resolveVariables) : null),
    [request, resolveVariables]
  )

  const code = snippets ? snippets[language] : ''
  const meta = LANGUAGES.find((item) => item.id === language)!

  const handleCopy = async () => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Code snippet"
      description="Copy this request as code in your preferred language."
      className="max-w-3xl"
      bodyClassName="px-4 py-4"
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <Tabs value={language} onValueChange={(value) => setLanguage(value as CodeLanguage)}>
            <TabsList className="h-8">
              {LANGUAGES.map((item) => (
                <TabsTrigger key={item.id} value={item.id} className="px-2.5 py-1 text-[12px]">
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" onClick={handleCopy} disabled={!code}>
            {copied ? <Check className="h-3.5 w-3.5 text-good" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>

        <div className="h-[440px] overflow-hidden rounded-sm border border-line">
          <Editor
            height="100%"
            language={meta.monaco}
            value={code}
            theme={resolvedTheme === 'dark' ? 'flamingo-dark' : 'flamingo-light'}
            loading={
              <div className="flex h-full items-center justify-center text-xs text-faint">
                <span className="animate-pulse">Loading editor…</span>
              </div>
            }
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 12.5,
              fontFamily: 'GoogleSansCode',
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              automaticLayout: true,
              padding: { top: 8 },
            }}
          />
        </div>
      </div>
    </Modal>
  )
}
