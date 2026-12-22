'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { EnfyraClient } from '@enfyra/sdk-core'
import { getBrowserClient, getAuthStore } from './internal/browser-runtime'
import type { AuthStore, UseAuthReturn } from './types'
export type { UseAuthReturn } from './types'

export function useEnfyra(): EnfyraClient {
  return getBrowserClient()
}

export { getBrowserClient as enfyra }

function useAuthStoreSelector<T>(selector: (state: AuthStore) => T): T {
  const store = getAuthStore()
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState()),
  )
}

export function useAuth(): UseAuthReturn {
  const user = useAuthStoreSelector((s) => s.user)
  const isAuthenticated = useAuthStoreSelector((s) => s.isAuthenticated)
  const pending = useAuthStoreSelector((s) => s.pending)
  const status = useAuthStoreSelector((s) => s.status)
  const error = useAuthStoreSelector((s) => s.error)
  const refresh = useAuthStoreSelector((s) => s.refresh)

  const hydrated = useRef(false)

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true
      void refresh()
    }
  }, [refresh])

  const login = useAuthStoreSelector((s) => s.login)
  const logout = useAuthStoreSelector((s) => s.logout)

  return {
    user,
    isAuthenticated,
    pending,
    status,
    error,
    login,
    logout,
    refresh,
  }
}

export interface UseQueryReturn<T> {
  data: T | null
  pending: boolean
  error: Error | null
  execute: () => Promise<void>
}

export function useQuery<T>(fetcher: () => Promise<T>): UseQueryReturn<T> {
  const [data, setData] = useState<T | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const generationRef = useRef(0)

  const execute = useCallback(async () => {
    const current = ++generationRef.current
    setPending(true)
    setError(null)
    try {
      const result = await fetcherRef.current()
      if (current !== generationRef.current) return
      setData(result)
    } catch (err) {
      if (current !== generationRef.current) return
      setError(err instanceof Error ? err : new Error('Query failed'))
    } finally {
      if (current === generationRef.current) setPending(false)
    }
  }, [])

  useEffect(() => {
    void execute()
    return () => {
      generationRef.current++
    }
  }, [execute])

  return { data, pending, error, execute }
}

export interface UseMutationReturn<T, V> {
  data: T | null
  pending: boolean
  error: Error | null
  execute: (variables: V) => Promise<T | null>
}

export function useMutation<T, V = void>(
  mutator: (variables: V) => Promise<T>,
): UseMutationReturn<T, V> {
  const [data, setData] = useState<T | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const execute = useCallback(
    async (variables: V): Promise<T | null> => {
      setPending(true)
      setError(null)
      try {
        const result = await mutator(variables)
        setData(result)
        return result
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Mutation failed'))
        return null
      } finally {
        setPending(false)
      }
    },
    [mutator],
  )

  return { data, pending, error, execute }
}

export interface UseStorageReturn {
  upload: (params: {
    file: File
    folder?: number | string
    title?: string
    description?: string
    storageConfig?: number | string
    isPublic?: boolean
    uploadId?: string
  }) => Promise<unknown>
  pending: boolean
  error: Error | null
}

export function useStorage(): UseStorageReturn {
  const client = useEnfyra()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const upload = useCallback(
    async (params: {
      file: File
      folder?: number | string
      title?: string
      description?: string
      storageConfig?: number | string
      isPublic?: boolean
      uploadId?: string
    }) => {
      setPending(true)
      setError(null)
      try {
        return await client.storage.upload(params)
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Upload failed'))
        return null
      } finally {
        setPending(false)
      }
    },
    [client],
  )

  return { upload, pending, error }
}
