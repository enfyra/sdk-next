import { EnfyraClient } from '@enfyra/sdk-core'
import { resolveAppUrl } from './config'

export function createRequestClient(
  cookieHeader?: string | null,
  authorization?: string | null,
  onRawResponse?: (response: Response) => void | Promise<void>,
): EnfyraClient {
  const appUrl = resolveAppUrl({ appUrl: process.env.ENFYRA_SERVER_APP_URL })

  const client = new EnfyraClient({
    baseUrl: appUrl,
    auth: { strategy: 'cookie' },
    ...(onRawResponse ? { onRawResponse } : {}),
  })

  const http = client.getHttpClient()

  if (cookieHeader) {
    http.setHeader('Cookie', cookieHeader)
  }
  if (authorization) {
    http.setHeader('Authorization', authorization)
  }

  return client
}
