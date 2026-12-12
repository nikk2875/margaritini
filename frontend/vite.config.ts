import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// React Flow injects styles at runtime, so inline styles have to stay allowed.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "connect-src 'self' http://localhost:8000 http://127.0.0.1:8000",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

// The dev server needs 'unsafe-inline' scripts for HMR, so the policy is only
// applied to the built application.
function injectContentSecurityPolicy(): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
            injectTo: 'head-prepend',
          },
        ],
      }
    },
  }
}

function quitLauncher(): Plugin {
  return {
    name: 'quit-launcher',
    configureServer(server) {
      server.middlewares.use('/__margaritini/quit', (req, res) => {
        const origin = req.headers.origin
        const host = req.headers.host
        if (req.method !== 'POST' || req.headers['x-margaritini-quit'] !== '1' ||
            !host || !['localhost', '127.0.0.1'].includes(host.split(':')[0]) || origin !== `http://${host}`) {
          res.writeHead(403).end('Invalid quit request')
          return
        }
        const launcherPid = Number(process.env.MARGARITINI_LAUNCHER_PID)
        if (!Number.isSafeInteger(launcherPid) || launcherPid <= 1 || launcherPid !== process.ppid) {
          res.writeHead(503).end('Quit is only available when started with a Margaritini launcher')
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ stopping: true }), () => {
          try {
            process.kill(launcherPid, 'SIGTERM')
          } catch (error) {
            server.config.logger.error(`Could not stop Margaritini: ${String(error)}`)
          }
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), injectContentSecurityPolicy(), quitLauncher()],
  // Loopback only: the local API and web app are single-user tools.
  server: { host: '127.0.0.1', port: 6002, strictPort: true },
  preview: { host: '127.0.0.1', port: 6002, strictPort: true },
})
