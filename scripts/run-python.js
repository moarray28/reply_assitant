import { existsSync } from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const candidates = process.platform === 'win32'
  ? [path.resolve('.venv/Scripts/python.exe')]
  : [path.resolve('.venv/bin/python')]
const pythonPath = candidates.find((candidate) => existsSync(candidate))
const command = pythonPath || (process.platform === 'win32' ? 'py' : 'python3')
const child = spawn(command, ['-m', 'uvicorn', 'python.agent_service.main:app', '--reload', '--port', '8000'], {
  stdio: 'inherit',
  env: process.env,
})

child.on('error', (error) => {
  console.error(`Unable to start the Python AI service: ${error.message}`)
  process.exitCode = 1
})
child.on('exit', (code, signal) => {
  if (signal) process.exitCode = 128
  else process.exitCode = code ?? 1
})
