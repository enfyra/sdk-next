import { afterEach, expect, it, vi } from 'vitest'
import {
  getAuthStore,
  getBrowserClient,
  resetBrowserRuntime,
} from '../src/internal/browser-runtime'

afterEach(() => {
  resetBrowserRuntime()
  vi.restoreAllMocks()
})
it('does not restore identity when an old refresh settles after clear', async () => {
  let resolve!: (value: any) => void
  vi.spyOn(getBrowserClient().auth, 'getMe').mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  const store = getAuthStore()
  const pending = store.getState().refresh()
  store.getState().setUser(null)
  resolve({ id: 'old' })
  await pending
  expect(store.getState().user).toBeNull()
})
it('configures OAuth callback prefix internally for browser cookie sessions', () => {
  const url = getBrowserClient().auth.getOAuthRedirectUrl(
    'google',
    'https://consumer.invalid/callback',
  )
  expect(
    new URL(url, 'https://consumer.invalid').searchParams.get(
      'cookieBridgePrefix',
    ),
  ).toBe('/api/enfyra')
})
