import { createServer, get as httpGet, type Server } from 'node:http'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const packageRoot = join(import.meta.dirname, '..')
const workspaceRoot = join(packageRoot, '..')
const nextBin = join(
  workspaceRoot,
  'node_modules',
  'next',
  'dist',
  'bin',
  'next',
)
const fixtures: string[] = []
const servers: Server[] = []
const processes: ChildProcess[] = []

async function listen(server: Server): Promise<number> {
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('Missing server port')
  return address.port
}

async function createFixture(
  upstreamPort: number,
  proxyTimeout: number,
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'enfyra-sdk-next-'))
  fixtures.push(root)
  await mkdir(join(root, 'app'), { recursive: true })
  await symlink(
    join(workspaceRoot, 'node_modules'),
    join(root, 'node_modules'),
    'dir',
  )
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({ private: true, scripts: { build: 'next build' } }),
  )
  await writeFile(
    join(root, 'app', 'layout.js'),
    'export default function Layout({ children }) { return <html><body>{children}</body></html> }\n',
  )
  await writeFile(
    join(root, 'app', 'page.js'),
    'export default function Page() { return <main>ready</main> }\n',
  )
  await mkdir(join(root, 'app', 'server-origin'), { recursive: true })
  await writeFile(
    join(root, 'app', 'server-origin', 'route.js'),
    `import { createServerEnfyra } from ${JSON.stringify(join(packageRoot, 'dist', 'server.mjs'))}\nexport const dynamic = 'force-dynamic'\nexport async function GET() { const client = await createServerEnfyra(); const result = await client.get('/immediate'); return new Response(result.data); }\n`,
  )
  await mkdir(join(root, 'app', 'local-page'), { recursive: true })
  await writeFile(
    join(root, 'app', 'local-page', 'page.js'),
    'export default function Page() { return <main>filesystem-page</main> }\n',
  )
  await writeFile(
    join(root, 'next.config.mjs'),
    `import { withEnfyra } from ${JSON.stringify(join(packageRoot, 'dist', 'index.mjs'))}\nexport default withEnfyra({ experimental: { cpus: 1 }, rewrites: async () => [{ source: '/local-page', destination: '/api/enfyra/immediate' }] }, { appUrl: 'http://127.0.0.1:${upstreamPort}', proxyTimeout: ${proxyTimeout} })\n`,
  )
  return root
}

async function runNext(
  root: string,
  args: string[],
): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, ...args], {
      cwd: root,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    processes.push(child)
    let output = ''
    child.stdout?.on('data', (chunk) => {
      output += String(chunk)
    })
    child.stderr?.on('data', (chunk) => {
      output += String(chunk)
    })
    child.once('error', reject)
    child.once('exit', (code) => {
      processes.splice(processes.indexOf(child), 1)
      resolve({ code: code ?? 1, output })
    })
  })
}

async function startNext(
  root: string,
): Promise<{ child: ChildProcess; port: number; output: () => string }> {
  const probe = createServer()
  const port = await listen(probe)
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  servers.splice(servers.indexOf(probe), 1)

  const child = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: root,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  processes.push(child)
  let output = ''
  child.stdout?.on('data', (chunk) => {
    output += String(chunk)
  })
  child.stderr?.on('data', (chunk) => {
    output += String(chunk)
  })

  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null)
      throw new Error(`Next server exited early:\n${output}`)
    try {
      const response = await fetch(`http://127.0.0.1:${port}`)
      if (response.ok) return { child, port, output: () => output }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50))
  }

  throw new Error(`Next server did not become ready:\n${output}`)
}

async function stopProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return
  child.kill('SIGTERM')
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      resolve()
    }, 2_000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
  const index = processes.indexOf(child)
  if (index >= 0) processes.splice(index, 1)
}

describe('Next external rewrite proxy timeout', () => {
  let root: string
  let port: number
  let nextProcess: ChildProcess
  let bodyGapClosed = false
  let nextOutput = () => ''

  beforeAll(async () => {
    const upstreamPort = await listen(
      createServer((request, response) => {
        if (request.url === '/api/immediate') {
          response.writeHead(200, { 'content-type': 'text/plain' })
          response.end('immediate response')
          return
        }
        if (request.url === '/api/body-gap') {
          response.writeHead(200, { 'content-type': 'text/plain' })
          response.write('first')
          response.once('close', () => {
            bodyGapClosed = true
          })
          setTimeout(() => response.end('second'), 300)
          return
        }
        if (request.url === '/api/active-stream') {
          response.writeHead(200, { 'content-type': 'text/plain' })
          let chunks = 0
          const timer = setInterval(() => {
            response.write(String(chunks++))
            if (chunks === 5) {
              clearInterval(timer)
              response.end('done')
            }
          }, 50)
          response.once('close', () => clearInterval(timer))
          return
        }
        setTimeout(() => {
          response.writeHead(200, { 'content-type': 'text/plain' })
          response.end('delayed headers')
        }, 300)
      }),
    )
    root = await createFixture(upstreamPort, 100)
    const build = await runNext(root, ['build'])
    expect(build.code, build.output).toBe(0)
    const started = await startNext(root)
    nextProcess = started.child
    nextOutput = started.output
    port = started.port
  }, 60_000)

  afterAll(async () => {
    for (const child of [...processes]) await stopProcess(child)
    await Promise.all(
      servers.splice(0).map(
        (server) =>
          new Promise<void>((resolve) => {
            server.closeAllConnections()
            server.close(() => resolve())
          }),
      ),
    )
    await Promise.all(
      fixtures
        .splice(0)
        .map((fixture) => rm(fixture, { recursive: true, force: true })),
    )
  })

  it('uses config-only appUrl in the built SSR helper', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/server-origin`)
    expect(response.status, nextOutput()).toBe(200)
    expect(await response.text()).toBe('immediate response')
  })

  it('keeps native array rewrites after filesystem matching', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/local-page`)
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('filesystem-page')
  })

  it('preserves a normal external rewrite response', async () => {
    const response = await fetch(
      `http://127.0.0.1:${port}/api/enfyra/immediate`,
    )

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('immediate response')
  })

  it('applies proxyTimeout while waiting for response headers', async () => {
    const startedAt = Date.now()
    const response = await fetch(`http://127.0.0.1:${port}/api/enfyra/delayed`)
    const elapsed = Date.now() - startedAt

    expect(response.status).toBe(500)
    expect(elapsed).toBeLessThan(1_000)
    expect(await response.text()).toBe('Internal Server Error')
  })

  it('closes the upstream when response body inactivity exceeds proxyTimeout', async () => {
    const request = httpGet(
      `http://127.0.0.1:${port}/api/enfyra/body-gap`,
      (response) => {
        response.on('error', () => {})
        response.resume()
      },
    )
    request.on('error', () => {})

    await expect.poll(() => bodyGapClosed, { timeout: 1_000 }).toBe(true)
    request.destroy()
  })

  it('keeps an active stream alive beyond the total timeout duration', async () => {
    const startedAt = Date.now()
    const response = await fetch(
      `http://127.0.0.1:${port}/api/enfyra/active-stream`,
    )
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(body).toBe('01234done')
    expect(Date.now() - startedAt).toBeGreaterThan(200)
  })
})
