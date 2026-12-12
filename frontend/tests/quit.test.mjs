import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'
import { createServer } from 'vite'

test('quit is unavailable without a launcher', async () => {
  const previousPid = process.env.MARGARITINI_LAUNCHER_PID
  process.env.MARGARITINI_LAUNCHER_PID = '0'
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false } })
  try {
    await server.listen()
    const address = server.httpServer.address()
    assert.ok(address && typeof address !== 'string')
    const origin = `http://127.0.0.1:${address.port}`
    const response = await fetch(`${origin}/__margaritini/quit`, {
      method: 'POST', headers: { Origin: origin, 'X-Margaritini-Quit': '1' },
    })
    assert.equal(response.status, 503)
    assert.match(await response.text(), /only available when started with a Margaritini launcher/)
  } finally {
    await server.close()
    if (previousPid === undefined) delete process.env.MARGARITINI_LAUNCHER_PID
    else process.env.MARGARITINI_LAUNCHER_PID = previousPid
  }
})

test('quit rejects cross-origin requests and stops its launcher services', { timeout: 20000 }, async () => {
  const launcher = spawn(process.execPath, ['tests/quit-launcher.mjs'], { cwd: process.cwd() })
  let output = ''
  let errors = ''
  launcher.stdout.on('data', (data) => { output += data.toString() })
  launcher.stderr.on('data', (data) => { errors += data.toString() })
  try {
    for (let attempt = 0; attempt < 100 && !output.includes('PORT '); attempt++) {
      assert.equal(launcher.exitCode, null, errors)
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    const port = output.match(/PORT (\d+)/)?.[1]
    assert.ok(port, `Frontend did not start: ${errors}`)
    const origin = `http://127.0.0.1:${port}`
    const url = `${origin}/__margaritini/quit`
    const headers = { Origin: origin, 'X-Margaritini-Quit': '1' }
    assert.equal((await fetch(url, { method: 'POST', headers: { ...headers, Origin: 'http://evil.example' } })).status, 403)
    assert.equal((await fetch(url, { method: 'POST', headers: { Origin: origin } })).status, 403)
    assert.equal((await fetch(url, { method: 'POST' })).status, 403)
    assert.equal(launcher.exitCode, null)
    const exited = once(launcher, 'exit')
    const response = await fetch(url, { method: 'POST', headers })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { stopping: true })
    const [code] = await exited
    assert.equal(code, 0, errors)
    assert.match(output, /STOPPED/)
    await assert.rejects(fetch(origin))
  } finally {
    if (launcher.exitCode === null && launcher.signalCode === null) {
      const exited = once(launcher, 'exit')
      launcher.kill('SIGTERM')
      await exited
    }
  }
})
