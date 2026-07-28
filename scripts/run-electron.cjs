const { spawn } = require('node:child_process')
const electronPath = require('electron')

const childEnvironment = { ...process.env }
delete childEnvironment.ELECTRON_RUN_AS_NODE

const child = spawn(electronPath, process.argv.slice(2), {
  stdio: 'inherit',
  env: childEnvironment,
  windowsHide: false,
})

child.on('error', (error) => {
  console.error(error)
  process.exitCode = 1
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }

  process.exitCode = code ?? 0
})
