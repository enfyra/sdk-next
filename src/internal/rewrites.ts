import type {
  EnfyraRewriteRule,
  ExistingRewrites,
  ResolvedConfig,
} from '../types'
export type { ExistingRewrites } from '../types'

export function buildRewriteRules(config: ResolvedConfig): EnfyraRewriteRule[] {
  const rules: EnfyraRewriteRule[] = []

  if (config.realtime) {
    rules.push({
      source: `${config.routePrefix}/socket.io/:path*`,
      destination: `${config.appUrl}/ws/socket.io/:path*`,
    })
  }

  rules.push({
    source: `${config.routePrefix}/:path*`,
    destination: `${config.appUrl}/api/:path*`,
  })

  return rules
}

export async function mergeRewrites(
  existing: ExistingRewrites | (() => Promise<ExistingRewrites>) | undefined,
  enfyraRules: EnfyraRewriteRule[],
): Promise<{
  beforeFiles: EnfyraRewriteRule[]
  afterFiles: EnfyraRewriteRule[]
  fallback: EnfyraRewriteRule[]
}> {
  let resolved: ExistingRewrites | undefined

  if (typeof existing === 'function') {
    resolved = await existing()
  } else {
    resolved = existing
  }

  if (Array.isArray(resolved) || resolved === undefined) {
    return {
      beforeFiles: enfyraRules,
      afterFiles: resolved ?? [],
      fallback: [],
    }
  }

  return {
    beforeFiles: [...enfyraRules, ...(resolved.beforeFiles ?? [])],
    afterFiles: resolved.afterFiles ?? [],
    fallback: resolved.fallback ?? [],
  }
}
