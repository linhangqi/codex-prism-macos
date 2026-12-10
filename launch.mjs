import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const folder = path.dirname(fileURLToPath(import.meta.url));
const bundle = '/Applications/ChatGPT.app';
const executable = path.join(bundle, 'Contents/MacOS/ChatGPT');
const standardProfile = path.join(process.env.HOME, 'Library/Application Support/Codex');
const bridgeFlags = ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0'];
const renderer = readFileSync(path.join(folder, 'renderer.js'), 'utf8');
const rig = readFileSync(path.join(folder, 'dual-mascot-rig.js'), 'utf8');
const checkDocument = 'document.readyState === "loading" || !document.body ? 0 : (window.__localCodexPrism?.version === 7 ? 2 : 1)';
const install = `(() => {
  if (window.__localCodexPrism?.version === 7) return true;
  ${rig}
  (${renderer})(globalThis.__agDualMascotRig);
  return true;
})()`;

function appProcesses() {
  return execFileSync('/bin/ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8' }).split('\n')
    .flatMap(line => {
      const match = line.trim().match(/^(\d+) (.+)$/);
      if (!match) return [];
      const command = match[2].trim();
      return command === executable || command.startsWith(executable + ' ') ? [{ pid: Number(match[1]), command }] : [];
    });
}

function normalApp(processes = appProcesses()) {
  return processes.find(({ command }) => !command.includes('--user-data-dir=') ||
    command.includes(`--user-data-dir=${standardProfile} `));
}

function localBridge(processes) {
  const portFile = path.join(standardProfile, 'DevToolsActivePort');
  if (!existsSync(portFile)) return null;
  const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  try {
    const output = execFileSync('/usr/sbin/lsof', ['-nP', '-a', '-iTCP:' + port, '-sTCP:LISTEN', '-Fpnu'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const listeners = output.split(/\n(?=p)/).map(entry => {
      const fields = entry.split('\n');
      return {
        pid: Number(fields[0].slice(1)),
        uid: fields.find(field => field.startsWith('u')),
        addresses: fields.filter(field => field.startsWith('n')),
      };
    });
    if (listeners.some(listener => !Number.isInteger(listener.pid) || listener.uid !== 'u' + process.getuid() ||
        listener.addresses.length !== 1 || listener.addresses[0] !== 'n127.0.0.1:' + port)) return null;
    const profileApp = normalApp(processes);
    if (!profileApp || !bridgeFlags.every(flag => profileApp.command.includes(flag)) ||
        !listeners.some(({ pid }) => pid === profileApp.pid)) return null;
    const allBelongToApp = listeners.every(({ pid }) => pid === profileApp.pid ||
      Number(execFileSync('/bin/ps', ['-p', String(pid), '-o', 'ppid='], { encoding: 'utf8' }).trim()) === profileApp.pid);
    return allBelongToApp ? { port, pid: profileApp.pid } : null;
  } catch {
    return null;
  }
}

async function pagesAt(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) });
  if (!response.ok) throw new Error('无法读取主题窗口');
  const pages = await response.json();
  return pages.filter(page => page.type === 'page' && page.url === 'app://-/index.html' &&
    page.webSocketDebuggerUrl?.startsWith(`ws://127.0.0.1:${port}/devtools/page/`));
}

function evaluate(page, expression) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    const timer = setTimeout(() => finish(new Error('主题窗口连接超时')), 4000);
    function finish(error, value) {
      clearTimeout(timer);
      socket.close();
      if (error) reject(error);
      else resolve(value);
    }
    socket.addEventListener('error', () => finish(new Error('无法连接主题窗口')), { once: true });
    socket.addEventListener('open', () => socket.send(JSON.stringify({
      id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true },
    })), { once: true });
    socket.addEventListener('message', event => {
      const data = JSON.parse(event.data);
      if (data.id !== 1) return;
      const error = data.error ?? data.result?.exceptionDetails;
      if (error) finish(new Error(error.exception?.description ?? error.message ?? error.text));
      else finish(null, data.result.result.value);
    });
  });
}

async function apply(bridge) {
  const pages = await pagesAt(bridge.port);
  const state = await Promise.all(pages.map(page => evaluate(page, checkDocument)));
  const results = await Promise.all(pages.filter((_, i) => state[i] === 1).map(page => evaluate(page, install)));
  return state.includes(2) || results.some(Boolean);
}

const ownAppAction = `function run(argv) {
  ObjC.import("AppKit");
  const app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(Number(argv[0]));
  if (argv[1] === "terminate") return app.terminate;
  app.unhide;
  return app.activateWithOptions(2);
}`;
async function handleApp(pid, action) {
  const result = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', ownAppAction, String(pid), action]);
  return result.stdout.trim() === 'true';
}

async function startOrAttach(expectedPid) {
  const active = normalApp();
  if (expectedPid && active?.pid !== expectedPid) return;
  if (active && !bridgeFlags.every(flag => active.command.includes(flag))) {
    await handleApp(active.pid, 'activate');
    const dialog = 'display dialog "当前 Codex 已打开。重新打开后，棱镜会使用你平时的账号和聊天。请先确认正在运行的任务可以中断。" with title "启用 Codex 棱镜" buttons {"稍后", "重新打开并加载"} default button 1 cancel button 1';
    try {
      await run('/usr/bin/osascript', ['-e', dialog]);
    } catch (error) {
      if (error.stderr?.includes('(-128)')) return;
      throw error;
    }
    const current = normalApp();
    if (current && current.pid !== active.pid) return;
    if (current && !await handleApp(active.pid, 'terminate')) throw new Error('Codex 尚未退出。请用菜单退出后再打开棱镜。');
    const deadline = Date.now() + 15000;
    while (appProcesses().some(app => app.pid === active.pid)) {
      if (Date.now() >= deadline) throw new Error('仍有 Codex 窗口在运行，请处理窗口提示后再试。');
      await delay(300);
    }
  }
  if (!normalApp()) await run('/usr/bin/open', ['-n', '-a', bundle, '--args', ...bridgeFlags]);
  const deadline = Date.now() + 18000;
  while (Date.now() < deadline) {
    const bridge = localBridge(appProcesses());
    if (bridge && await apply(bridge).catch(() => false)) {
      await handleApp(bridge.pid, 'activate');
      return;
    }
    await delay(450);
  }
  throw new Error('Codex 已尝试启动，但棱镜尚未连上标准窗口。');
}

async function watch() {
  let lastError;
  let lastOfferedPid = normalApp()?.pid;
  let offering = false;
  while (true) {
    try {
      const processes = appProcesses();
      const standard = normalApp(processes);
      if (!offering && standard && standard.pid !== lastOfferedPid &&
          !bridgeFlags.every(flag => standard.command.includes(flag))) {
        lastOfferedPid = standard.pid;
        offering = true;
        startOrAttach(standard.pid).catch(error => console.error(error.message))
          .finally(() => { offering = false; });
      }
      const bridge = localBridge(processes);
      if (bridge) await apply(bridge);
      lastError = undefined;
    } catch (error) {
      if (error.message !== lastError) console.error(error.message);
      lastError = error.message;
    }
    await delay(2300);
  }
}

async function main(action) {
  if (action === 'watch') return watch();
  if (action === 'open') return startOrAttach();
  if (action === 'off') {
    const bridge = localBridge(appProcesses());
    if (!bridge) throw new Error('棱镜窗口未打开。');
    for (const page of await pagesAt(bridge.port)) {
      await evaluate(page, 'window.__localCodexPrism?.setConfig({...window.__localCodexPrism.status(), enabled:false})');
    }
    return console.log('主题已关闭');
  }
  throw new Error('未知启动操作');
}
main(process.argv[2] || 'open').catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
