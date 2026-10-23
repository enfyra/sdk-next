import { EnfyraClient, type UserInfo } from '@enfyra/sdk-core'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { AuthStore } from '../types'

let clientInstance: EnfyraClient | null = null
let authStoreInstance: StoreApi<AuthStore> | null = null

function getRoutePrefix(): string {
  if (typeof process !== 'undefined' && process.env?.ENFYRA_ROUTE_PREFIX)
    return process.env.ENFYRA_ROUTE_PREFIX
  if (
    typeof window !== 'undefined' &&
    (window as unknown as Record<string, unknown>).ENFYRA_ROUTE_PREFIX
  )
    return (window as unknown as Record<string, unknown>)
      .ENFYRA_ROUTE_PREFIX as string
  return '/api/enfyra'
}

export function getBrowserClient(): EnfyraClient {
  if (!clientInstance) {
    const baseUrl = getRoutePrefix()
    clientInstance = new EnfyraClient({
      baseUrl,
      auth: { strategy: 'cookie', cookieBridgePrefix: baseUrl },
    })
  }
  return clientInstance
}

export function getAuthStore(): StoreApi<AuthStore> {
  if (!authStoreInstance) {
    const client = getBrowserClient()
    let generation = 0
    let refreshPromise: Promise<UserInfo | null> | null = null
    authStoreInstance = createStore<AuthStore>((set, get) => ({
      user: null,
      isAuthenticated: false,
      pending: false,
      status: null,
      error: null,
      setUser: (user) => {
        generation++
        refreshPromise = null
        set({ user, isAuthenticated: user !== null, pending: false })
      },
      setPending: (pending, status) =>
        set({ pending, ...(status !== undefined ? { status } : {}) }),
      setError: (error) => set({ error }),
      login: async (credentials) => {
        const current = ++generation
        refreshPromise = null
        set({ pending: true, status: 'pending', error: null })
        try {
          const result = await client.auth.login(credentials)
          if (current !== generation) return null
          await get().refresh()
          return result
        } catch (err) {
          if (current === generation)
            set({
              error: err instanceof Error ? err : new Error('Login failed'),
              pending: false,
              status: 'error',
            })
          return null
        }
      },
      logout: async () => {
        get().setUser(null)
        set({ pending: false, status: null, error: null })
        await client.auth.logout()
      },
      refresh: () => {
        if (refreshPromise) return refreshPromise
        const current = generation
        set({ pending: true, status: 'pending', error: null })
        refreshPromise = (async () => {
          try {
            const user = await client.auth.getMe()
            if (current !== generation) return get().user
            set({
              user,
              isAuthenticated: user !== null,
              pending: false,
              status: 'success',
            })
            return user
          } catch (err) {
            if (current !== generation) return get().user
            const is401 =
              err &&
              typeof err === 'object' &&
              'statusCode' in err &&
              err.statusCode === 401
            if (is401)
              set({
                user: null,
                isAuthenticated: false,
                pending: false,
                status: 'success',
              })
            else
              set({
                error:
                  err instanceof Error ? err : new Error('Auth check failed'),
                pending: false,
                status: 'error',
              })
            return null
          } finally {
            if (current === generation) refreshPromise = null
          }
        })()
        return refreshPromise
      },
    }))
  }
  return authStoreInstance
}

export function resetBrowserRuntime(): void {
  authStoreInstance?.getState().setUser(null)
  clientInstance?.dispose()
  clientInstance = null
  authStoreInstance = null
}
