import type { NextConfig } from 'next'
import type {
  AuthLoginResult,
  EnfyraClient,
  LoginCredentials,
  RequestStatus,
  UserInfo,
} from '@enfyra/sdk-core'

export interface AuthState {
  user: UserInfo | null
  isAuthenticated: boolean
  pending: boolean
  status: RequestStatus | null
  error: Error | null
}

export interface AuthActions {
  refresh: () => Promise<UserInfo | null>
  setUser: (user: UserInfo | null) => void
  setPending: (pending: boolean, status?: RequestStatus | null) => void
  setError: (error: Error | null) => void
  login: (credentials: LoginCredentials) => Promise<AuthLoginResult | null>
  logout: () => Promise<void>
}

export type AuthStore = AuthState & AuthActions

export interface UseAuthReturn extends AuthState {
  login: AuthActions['login']
  logout: AuthActions['logout']
  refresh: AuthActions['refresh']
}

export interface ServerActionEnfyra {
  client: EnfyraClient
  applySetCookies: (setCookieHeaders: string[]) => void
}

export interface ParsedSetCookie {
  name: string
  value: string
  path?: string
  domain?: string
  expires?: Date
  maxAge?: number
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'strict' | 'lax' | 'none'
  priority?: 'low' | 'medium' | 'high'
  partitioned?: boolean
}

export interface ResolvedConfig {
  appUrl: string
  routePrefix: string
  realtime: boolean
  proxyTimeout: number
}

export type ExistingRewrites =
  | EnfyraRewriteRule[]
  | {
      beforeFiles?: EnfyraRewriteRule[]
      afterFiles?: EnfyraRewriteRule[]
      fallback?: EnfyraRewriteRule[]
    }

export interface EnfyraNextConfigOptions {
  appUrl?: string
  routePrefix?: string
  realtime?: boolean
  proxyTimeout?: number
}

export type NextConfigInput =
  | NextConfig
  | ((phase: string, context: { defaultConfig: NextConfig }) => NextConfig)
  | ((
      phase: string,
      context: { defaultConfig: NextConfig },
    ) => Promise<NextConfig>)

export interface EnfyraRewriteRule {
  source: string
  destination: string
  basePath?: false
}
