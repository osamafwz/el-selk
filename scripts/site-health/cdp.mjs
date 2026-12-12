import { spawn } from 'node:child_process';
import fs from 'node:fs';

const CHROME = '/usr/bin/google-chrome';
const PORT = 9333;

export async function launch(extraArgs = []) {
  const args = [
    '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage',
    '--font-render-hinting=none', '--force-device-scale-factor=1',
    `--remote-debugging-port=${PORT}`, 'about:blank', ...extraArgs,
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', () => {});
  let ver;
  for (let i = 0; i < 60; i++) {
    try {
      ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
      break;
    } catch { await new Promise(r => setTimeout(r, 250)); }
  }
  if (!ver) throw new Error('chrome did not start');
  return { proc, wsUrl: ver.webSocketDebuggerUrl };
}

class Conn {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = []; }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new Conn(ws);
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && c.pending.has(m.id)) {
        const { res, rej } = c.pending.get(m.id); c.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) c.events.push(m);
    };
    return c;
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 60000);
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

export async function newPage(browser, { width, height, mobile = false, dpr = 1 }) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const p = {
    sessionId,
    send: (m, params = {}) => browser.send(m, params, sessionId),
  };
  await p.send('Page.enable');
  await p.send('Runtime.enable');
  await p.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: dpr, mobile,
    screenWidth: width, screenHeight: height,
  });
  if (mobile) await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  p.goto = async (url) => {
    await p.send('Page.navigate', { url });
    await new Promise(r => setTimeout(r, 2500));
  };
  p.eval = async (expr, awaitPromise = false) => {
    const r = await p.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  };
  p.wait = (ms) => new Promise(r => setTimeout(r, ms));
  p.shot = async (file, { full = false, clip } = {}) => {
    let params = { format: 'png' };
    if (full) {
      const { cssContentSize } = await p.send('Page.getLayoutMetrics');
      params.captureBeyondViewport = true;
      params.clip = { x: 0, y: 0, width: Math.ceil(cssContentSize.width), height: Math.ceil(cssContentSize.height), scale: 1 };
    } else if (clip) { params.captureBeyondViewport = true; params.clip = { scale: 1, ...clip }; }
    const { data } = await p.send('Page.captureScreenshot', params);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  };
  return p;
}

export async function shutdown({ proc, browser }) {
  try { browser.close(); } catch {}
  try { proc.kill('SIGKILL'); } catch {}
}

export async function connect(wsUrl) { return await Conn.open(wsUrl); }
