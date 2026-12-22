import 'server-only'
import { headers, cookies } from 'next/headers'
import type { EnfyraClient } from '@enfyra/sdk-core'
import { createRequestClient } from './internal/server-client'
import { parseSetCookieHeaders } from './internal/cookies'
import type { ParsedSetCookie, ServerActionEnfyra } from './types'

export async function createServerEnfyra(): Promise<EnfyraClient> {
  const headerStore = await headers()
  const cookieHeader = headerStore.get('cookie')
  const authorization = headerStore.get('authorization')
  return createRequestClient(cookieHeader, authorization)
}

export async function createServerActionEnfyra(): Promise<ServerActionEnfyra> {
  const cookieStore = await cookies()
  const cookieMap = new Map<string, string>(
    cookieStore.getAll().map((c) => [c.name, c.value]),
  )
  const formatCookieHeader = () =>
    Array.from(cookieMap.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')

  let client!: EnfyraClient
  const applySetCookies = (setCookieHeaders: string[]) => {
    const parsed = parseSetCookieHeaders(setCookieHeaders)
    for (const cookie of parsed) {
      applyCookieToStore(cookieStore, cookie)
      if (
        (cookie.maxAge !== undefined && cookie.maxAge <= 0) ||
        (cookie.expires && cookie.expires.getTime() <= Date.now()) ||
        cookie.value === ''
      ) {
        cookieMap.delete(cookie.name)
      } else {
        cookieMap.set(cookie.name, cookie.value)
      }
    }
    if (client) {
      const nextHeader = formatCookieHeader()
      if (nextHeader) client.getHttpClient().setHeader('Cookie', nextHeader)
      else client.getHttpClient().removeHeader('Cookie')
    }
  }

  client = createRequestClient(formatCookieHeader() || null, null, (response) => {
    const setCookies = getSetCookieHeaders(response.headers)
    if (setCookies.length > 0) applySetCookies(setCookies)
  })

  return { client, applySetCookies }
}

function getSetCookieHeaders(headers: Headers): string[] {
  const extended = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof extended.getSetCookie === 'function') {
    return extended.getSetCookie()
  }
  const value = headers.get('set-cookie')
  return value ? [value] : []
}

function applyCookieToStore(
  store: Awaited<ReturnType<typeof cookies>>,
  cookie: ParsedSetCookie,
): void {
  store.set({
    name: cookie.name,
    value: cookie.value,
    path: cookie.path ?? '/',
    domain: cookie.domain,
    expires: cookie.expires,
    maxAge: cookie.maxAge,
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
    priority: cookie.priority,
    partitioned: cookie.partitioned,
  })
}

export type { ParsedSetCookie, ServerActionEnfyra } from './types'
