const fs = require('node:fs')
const path = require('node:path')
const WebSocket = require('ws')
async function capture(port, outputPath) {
  const pages = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json())
  const page = pages.find((candidate) => candidate.type === 'page')
  if (!page) throw new Error('No debuggable page found')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  let id = 0
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const requestId = ++id
      const listener = (raw) => {
        const message = JSON.parse(raw.toString())
        if (message.id !== requestId) return
        socket.off('message', listener)
        if (message.error) reject(new Error(message.error.message))
        else resolve(message.result)
      }
      socket.on('message', listener)
      socket.send(JSON.stringify({ id: requestId, method, params }))
    })
  await call('Page.enable')
  await call('Runtime.evaluate', {
    expression:
      'document.fonts.ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))',
    awaitPromise: true,
  })
  const result = await call('Page.captureScreenshot', { format: 'png', fromSurface: true })
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, Buffer.from(result.data, 'base64'))
  socket.close()
}

capture(Number(process.argv[2]), path.resolve(process.argv[3])).catch((error) => {
  console.error(error)
  process.exitCode = 1
})
