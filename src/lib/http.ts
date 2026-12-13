import type { FlamingoRequest } from './types'

export interface PreparedRequest {
  method: string
  url: string
  headers: Record<string, string>
  bodyType: 'none' | 'text' | 'form-data'
  textBody?: string
  formEntries?: Array<[string, string]>
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function toBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

export function buildResolvedUrl(
  request: Pick<FlamingoRequest, 'url' | 'params'>,
  resolve: (value: string) => string
): string {
  const enabled = request.params.filter((param) => param.enabled && param.key)
  if (enabled.length === 0) return resolve(request.url)

  const queryIndex = request.url.indexOf('?')
  const base = queryIndex === -1 ? request.url : request.url.slice(0, queryIndex)
  const existingQuery = queryIndex === -1 ? '' : request.url.slice(queryIndex + 1)

  const enabledKeys = new Set(enabled.map((param) => param.key))
  const pairs: Array<[string, string]> = []

  if (existingQuery) {
    for (const part of existingQuery.split('&')) {
      if (!part) continue
      const eqIndex = part.indexOf('=')
      const key = safeDecode(eqIndex === -1 ? part : part.slice(0, eqIndex))
      if (enabledKeys.has(key)) continue
      const value = safeDecode(eqIndex === -1 ? '' : part.slice(eqIndex + 1))
      pairs.push([key, resolve(value)])
    }
  }

  for (const param of enabled) {
    pairs.push([param.key, resolve(param.value)])
  }

  const query = pairs
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')

  const resolvedBase = resolve(base)
  return query ? `${resolvedBase}?${query}` : resolvedBase
}

export function prepareRequest(
  request: FlamingoRequest,
  resolve: (value: string) => string
): PreparedRequest {
  const method = request.method.toUpperCase()
  const headers: Record<string, string> = {}

  for (const header of request.headers) {
    if (header.enabled && header.key) {
      headers[header.key] = resolve(header.value)
    }
  }

  let bodyType: PreparedRequest['bodyType'] = 'none'
  let textBody: string | undefined
  let formEntries: Array<[string, string]> | undefined

  const hasBody =
    method !== 'GET' && method !== 'HEAD' && request.body.type !== 'none'

  if (hasBody) {
    switch (request.body.type) {
      case 'json':
        bodyType = 'text'
        textBody = resolve(request.body.content)
        headers['Content-Type'] = 'application/json'
        break
      case 'xml':
        bodyType = 'text'
        textBody = resolve(request.body.content)
        headers['Content-Type'] = 'application/xml'
        break
      case 'text':
        bodyType = 'text'
        textBody = resolve(request.body.content)
        headers['Content-Type'] = 'text/plain'
        break
      case 'x-www-form-urlencoded':
        bodyType = 'text'
        textBody = (request.body.urlEncoded ?? [])
          .filter((field) => field.enabled && field.key)
          .map(
            (field) =>
              `${encodeURIComponent(field.key)}=${encodeURIComponent(resolve(field.value))}`
          )
          .join('&')
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
        break
      case 'form-data':
        bodyType = 'form-data'
        formEntries = (request.body.formData ?? [])
          .filter((field) => field.enabled && field.key)
          .map((field) => [field.key, resolve(field.value)])
        break
      default:
        break
    }
  }

  const auth = request.auth
  if (auth.type === 'basic' && auth.basic) {
    headers['Authorization'] =
      'Basic ' + toBase64Utf8(`${auth.basic.username}:${auth.basic.password}`)
  } else if (auth.type === 'bearer' && auth.bearer) {
    headers['Authorization'] = `Bearer ${auth.bearer.token}`
  } else if (auth.type === 'api-key' && auth.apiKey && auth.apiKey.key) {
    if (auth.apiKey.in === 'header') {
      headers[auth.apiKey.key] = auth.apiKey.value
    }
  }

  return {
    method,
    url: buildResolvedUrl(request, resolve),
    headers,
    bodyType,
    textBody,
    formEntries,
  }
}

export function preparedToFetchBody(
  prepared: PreparedRequest
): BodyInit | undefined {
  if (prepared.bodyType === 'text') return prepared.textBody ?? ''

  if (prepared.bodyType === 'form-data') {
    const form = new FormData()
    for (const [key, value] of prepared.formEntries ?? []) {
      form.append(key, value)
    }
    return form
  }

  return undefined
}
