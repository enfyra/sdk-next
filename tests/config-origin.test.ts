import { afterEach, expect, it, vi } from 'vitest'
import { withEnfyra } from '../src'
import { createRequestClient } from '../src/internal/server-client'
import type { NextConfig } from 'next'
afterEach(() => vi.unstubAllEnvs())
it('owns a private server definition matching the rewrite origin without publishing it to browsers', () => {
  vi.stubEnv('ENFYRA_APP_URL', 'https://env.invalid')
  const config = withEnfyra(
    {},
    { appUrl: 'https://configured.invalid' },
  ) as NextConfig
  expect(
    config.compiler?.defineServer?.['process.env.ENFYRA_SERVER_APP_URL'],
  ).toBe('https://configured.invalid')
  expect(JSON.stringify(config.env)).not.toContain('configured.invalid')
})
it('uses the adapter server definition before unrelated environment origin', () => {
  vi.stubEnv('ENFYRA_APP_URL', 'https://env.invalid')
  vi.stubEnv('ENFYRA_SERVER_APP_URL', 'https://configured.invalid')
  expect(createRequestClient('session=synthetic').getHttpClient().baseUrl).toBe(
    'https://configured.invalid/api',
  )
})
