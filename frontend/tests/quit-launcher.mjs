import { spawn } from 'node:child_process'
import { createServer } from 'node:net'

const probe = createServer()
await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
const port = probe.address().port
await new Promise((resolve) => probe.close(resolve))
const frontend = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port)], {
  cwd: process.cwd(),
  env: { ...process.env, MARGARITINI_LAUNCHER_PID: String(process.pid), FORCE_COLOR: '0' },
})
const backend = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])
frontend.stderr.pipe(process.stderr)
process.on('SIGTERM', async () => {
  const stopped = [frontend, backend].map((child) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve()
    child.once('exit', resolve)
    child.kill('SIGTERM')
  }))
  await Promise.all(stopped)
  console.log('STOPPED')
  process.exit(0)
})
for (let attempt = 0; attempt < 100; attempt++) {
  try {
    if ((await fetch(`http://127.0.0.1:${port}/`)).ok) {
      console.log(`PORT ${port}`)
      break
    }
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}
