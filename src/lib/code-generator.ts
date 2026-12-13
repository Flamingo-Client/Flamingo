import type { FlamingoRequest } from './types'
import { prepareRequest, type PreparedRequest } from './http'

export type CodeLanguage = 'curl' | 'javascript' | 'python' | 'go'

export type CodeSnippets = Record<CodeLanguage, string>

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`
}

function headerEntries(prepared: PreparedRequest): Array<[string, string]> {
  return Object.entries(prepared.headers)
}

function curlSnippet(prepared: PreparedRequest): string {
  const parts = [`curl -X ${prepared.method} ${shellQuote(prepared.url)}`]

  for (const [key, value] of headerEntries(prepared)) {
    parts.push(`  -H ${shellQuote(`${key}: ${value}`)}`)
  }

  if (prepared.bodyType === 'text') {
    parts.push(`  --data-raw ${shellQuote(prepared.textBody ?? '')}`)
  } else if (prepared.bodyType === 'form-data') {
    for (const [key, value] of prepared.formEntries ?? []) {
      parts.push(`  -F ${shellQuote(`${key}=${value}`)}`)
    }
  }

  return parts.join(' \\\n')
}

function jsHeaders(prepared: PreparedRequest): string {
  const entries = headerEntries(prepared)
  if (entries.length === 0) return ''
  const body = entries
    .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
    .join('\n')
  return `  headers: {\n${body}\n  },`
}

function jsSnippet(prepared: PreparedRequest): string {
  const prelude: string[] = []
  let bodyLine = ''

  if (prepared.bodyType === 'text') {
    bodyLine = `  body: ${JSON.stringify(prepared.textBody ?? '')},`
  } else if (prepared.bodyType === 'form-data') {
    prelude.push('const form = new FormData()')
    for (const [key, value] of prepared.formEntries ?? []) {
      prelude.push(`form.append(${JSON.stringify(key)}, ${JSON.stringify(value)})`)
    }
    bodyLine = '  body: form,'
  }

  const options = [
    `  method: ${JSON.stringify(prepared.method)},`,
    jsHeaders(prepared),
    bodyLine,
  ].filter(Boolean)

  const lines = [...prelude]
  if (lines.length > 0) lines.push('')

  lines.push(
    `const response = await fetch(${JSON.stringify(prepared.url)}, {`,
    options.join('\n'),
    '})',
    '',
    'const data = await response.text()',
    'console.log(data)'
  )

  return lines.join('\n')
}

function pySnippet(prepared: PreparedRequest): string {
  const lines = ['import requests', '', `url = ${JSON.stringify(prepared.url)}`]

  const entries = headerEntries(prepared)
  if (entries.length > 0) {
    const body = entries
      .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
      .join('\n')
    lines.push(`headers = {\n${body}\n}`)
  } else {
    lines.push('headers = {}')
  }

  let bodyArgument = ''
  if (prepared.bodyType === 'text') {
    lines.push(`data = ${JSON.stringify(prepared.textBody ?? '')}`)
    bodyArgument = ', data=data'
  } else if (prepared.bodyType === 'form-data') {
    const body = (prepared.formEntries ?? [])
      .map(
        ([key, value]) =>
          `    ${JSON.stringify(key)}: (None, ${JSON.stringify(value)}),`
      )
      .join('\n')
    lines.push(`files = {\n${body}\n}`)
    bodyArgument = ', files=files'
  }

  lines.push(
    '',
    `response = requests.request(${JSON.stringify(prepared.method)}, url, headers=headers${bodyArgument})`,
    'print(response.status_code)',
    'print(response.text)'
  )

  return lines.join('\n')
}

function goString(value: string): string {
  if (!value.includes('`')) return `\`${value}\``
  return JSON.stringify(value)
}

function goSnippet(prepared: PreparedRequest): string {
  const imports = new Set(['fmt', 'io', 'net/http'])
  let setup = ''
  let bodyExpression = 'nil'
  let formContentType = ''

  if (prepared.bodyType === 'text') {
    imports.add('strings')
    setup = `\tpayload := strings.NewReader(${goString(prepared.textBody ?? '')})\n`
    bodyExpression = 'payload'
  } else if (prepared.bodyType === 'form-data') {
    imports.add('bytes')
    imports.add('mime/multipart')
    const fields = (prepared.formEntries ?? [])
      .map(([key, value]) => `\twriter.WriteField(${goString(key)}, ${goString(value)})`)
      .join('\n')
    setup = [
      '\tvar buffer bytes.Buffer',
      '\twriter := multipart.NewWriter(&buffer)',
      fields,
      '\twriter.Close()',
      '',
    ]
      .filter((line) => line !== '')
      .join('\n')
    setup += '\n'
    bodyExpression = '&buffer'
    formContentType = 'writer.FormDataContentType()'
  }

  const headerLines: string[] = []
  for (const [key, value] of headerEntries(prepared)) {
    headerLines.push(`\treq.Header.Set(${goString(key)}, ${goString(value)})`)
  }
  if (formContentType && !prepared.headers['Content-Type']) {
    headerLines.push(`\treq.Header.Set("Content-Type", ${formContentType})`)
  }

  const importBlock = [...imports]
    .sort()
    .map((path) => `\t"${path}"`)
    .join('\n')

  const headerBlock = headerLines.length > 0 ? headerLines.join('\n') + '\n' : ''

  return `package main

import (
${importBlock}
)

func main() {
\turl := ${goString(prepared.url)}
${setup}\treq, err := http.NewRequest(${goString(prepared.method)}, url, ${bodyExpression})
\tif err != nil {
\t\tpanic(err)
\t}
${headerBlock}\tres, err := http.DefaultClient.Do(req)
\tif err != nil {
\t\tpanic(err)
\t}
\tdefer res.Body.Close()

\tbody, _ := io.ReadAll(res.Body)
\tfmt.Println(string(body))
}
`
}

export function generateSnippets(
  request: FlamingoRequest,
  resolve: (value: string) => string
): CodeSnippets {
  const prepared = prepareRequest(request, resolve)
  return {
    curl: curlSnippet(prepared),
    javascript: jsSnippet(prepared),
    python: pySnippet(prepared),
    go: goSnippet(prepared),
  }
}
