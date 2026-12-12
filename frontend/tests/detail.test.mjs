import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { test } from 'node:test'
import react from '@vitejs/plugin-react'
import { createServer } from 'vite'

const chrome = process.env.CHROME_BIN || '/usr/bin/google-chrome'

for (const [name, fixture, key, code] of [
  ['title saves when focus moves to description without losing its draft', 'detail-fixture.html', 'Tab', 9],
  ['tabbing from a title keeps the saved goal visible in the full editor', 'app-fixture.html', 'Tab', 9],
  ['Enter adds a task without an Add button', 'task-fixture.html', 'Enter', 13],
  ['dependency errors clear on keyboard or mouse interaction', 'error-fixture.html', 'Tab', 9],
  ['Quit confirms, reports errors and shows the stopped state', 'quit-fixture.html', 'Tab', 9],
]) test(name, {
  skip: !existsSync(chrome) && 'Chrome is not installed',
  timeout: 30000,
}, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'margaritini-detail-test-'))
  const server = await createServer({
    configFile: false,
    cacheDir: join(profile, 'vite-cache'),
    plugins: [react()],
    server: { host: '127.0.0.1', port: 0, hmr: false },
  })
  let browser
  let socket
  try {
    await server.listen()
    const address = server.httpServer.address()
    assert.ok(address && typeof address !== 'string')
    browser = spawn(chrome, [
      '--headless', '--disable-gpu', '--disable-dev-shm-usage',
      `--user-data-dir=${profile}`, '--remote-debugging-port=0',
      `http://127.0.0.1:${address.port}/tests/${fixture}`,
    ], { stdio: 'ignore' })
    let port
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]
        break
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    }
    assert.ok(port, 'Chrome did not start')
    let page
    for (let attempt = 0; attempt < 100; attempt++) {
      const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json())
      page = targets.find((target) => target.type === 'page' && target.url.includes(`/tests/${fixture}`))
      if (page) break
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    assert.ok(page, 'Chrome did not open the test page')
    socket = new WebSocket(page.webSocketDebuggerUrl)
    await once(socket, 'open')
    let nextId = 0
    const pending = new Map()
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (pending.has(message.id)) {
        const { resolve, reject } = pending.get(message.id)
        pending.delete(message.id)
        if (message.error) reject(new Error(message.error.message))
        else resolve(message.result)
      }
    })
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
    const result = async () => (await send('Runtime.evaluate', {
      expression: 'document.body?.dataset.result', returnByValue: true,
    })).result.value
    const waitFor = async (expected) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const value = await result()
        if (value === expected) return
        if (value?.startsWith('fail:')) assert.fail(value)
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      assert.fail(`Timed out waiting for ${expected}`)
    }
    await waitFor('ready')
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: code })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code })
    await waitFor('pass')
  } finally {
    socket?.close()
    if (browser && browser.exitCode === null) {
      browser.kill('SIGTERM')
      await once(browser, 'exit')
    }
    await server.close()
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
})
