import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function assertNoRouteCollision(routePrefix: string): void {
  const cwd = process.cwd()
  const candidates = [
    `app${routePrefix}`,
    `pages${routePrefix}`,
    `src/app${routePrefix}`,
    `src/pages${routePrefix}`,
  ]

  for (const relative of candidates) {
    if (existsSync(resolve(cwd, relative))) {
      throw new Error(
        `[@enfyra/sdk-next] Route collision: directory "${relative}" already exists. ` +
          `The SDK owns this prefix for its proxy rewrite. Move your route handler or set a different routePrefix.`,
      )
    }
  }
}
