#!/usr/bin/env node
/**
 * 用本机已登录的 Tabbit Linux 客户端刷新 Tabbit 凭据，写入
 * $DSH_HOME/.tabbit-auth.json（权限 600）。不打印任何凭据值。
 *
 * 环境变量：
 *   DSH_HOME                默认 ~/.dsh
 *   TABBIT_EDITION          cn（默认）或 global
 *   TABBIT_PROFILE_DIR      Tabbit 浏览器 profile，默认 ~/.config/tabbit-browser
 *   TABBIT_BROWSER_BIN      Tabbit 浏览器可执行文件，默认 /usr/bin/tabbit-browser
 *   TABBIT_DEBUG_PORT       临时 CDP 端口，默认 9333
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const EDITION = process.env.TABBIT_EDITION === 'global' ? 'global' : 'cn'
const DSH_HOME = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const AUTH_FILE = join(DSH_HOME, '.tabbit-auth.json')
const PROFILE = process.env.TABBIT_PROFILE_DIR ?? join(homedir(), '.config', 'tabbit-browser')
const BROWSER = process.env.TABBIT_BROWSER_BIN ?? '/usr/bin/tabbit-browser'
const DEBUG_PORT = Number(process.env.TABBIT_DEBUG_PORT ?? 9333)
const START_URL = EDITION === 'global' ? 'https://web.tabbit.ai/newtab' : 'https://web.tabbit.com/newtab'
const COOKIE_DOMAIN = EDITION === 'global' ? /(^|\.)tabbit\.ai$/ : /(^|\.)tabbit\.com$/

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function getTargets() {
  const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`, { signal: AbortSignal.timeout(2000) })
  return await res.json()
}

async function waitForPage(timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const targets = await getTargets()
      const page = targets.find(t => t.type === 'page' && COOKIE_DOMAIN.test(new URL(t.url).hostname))
      if (page) return page
    } catch {}
    await sleep(500)
  }
  throw new Error('Timed out waiting for Tabbit browser page')
}

async function readCookies(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', event => {
    const data = JSON.parse(event.data)
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data)
      pending.delete(data.id)
    }
  })
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('CDP websocket error')), { once: true })
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id
    pending.set(i, data => data.error ? reject(new Error('CDP error')) : resolve(data.result))
    ws.send(JSON.stringify({ id: i, method, params }))
  })
  try {
    const { cookies } = await send('Network.getAllCookies')
    const pick = name => cookies.find(c => c.name === name && COOKIE_DOMAIN.test(c.domain))?.value
    return { token: pick('token'), userId: pick('user_id') }
  } finally {
    ws.close()
  }
}

async function main() {
  if (!existsSync(PROFILE)) throw new Error('Tabbit profile not found; sign in to Tabbit Linux first')
  const child = spawn(BROWSER, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${PROFILE}`,
    START_URL,
  ], { stdio: 'ignore', detached: true })
  let exited = false
  child.on('exit', () => { exited = true })
  try {
    const page = await waitForPage()
    // 给页面一点时间在需要时刷新登录态，再取 cookie。
    await sleep(4000)
    const fresh = await readCookies(page.webSocketDebuggerUrl)
    if (!fresh.token || !fresh.userId) throw new Error('Tabbit profile has no sign-in token')
    let saved = {}
    try { saved = JSON.parse(readFileSync(AUTH_FILE, 'utf8')) } catch {}
    saved[EDITION] = { token: fresh.token, userId: fresh.userId }
    const tmp = AUTH_FILE + '.tmp'
    writeFileSync(tmp, JSON.stringify(saved), { mode: 0o600 })
    renameSync(tmp, AUTH_FILE)
    console.log(JSON.stringify({ ok: true, refreshed: true }))
  } finally {
    if (!exited) {
      try { process.kill(-child.pid, 'SIGTERM') } catch { try { child.kill('SIGTERM') } catch {} }
      for (let i = 0; i < 20; i++) {
        if (exited) break
        await sleep(200)
      }
      if (!exited) {
        try { process.kill(-child.pid, 'SIGKILL') } catch { try { child.kill('SIGKILL') } catch {} }
      }
    }
  }
}

main().catch(error => {
  console.error(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }))
  process.exitCode = 1
})
