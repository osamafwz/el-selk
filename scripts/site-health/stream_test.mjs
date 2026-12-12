import fs from 'node:fs';
import http from 'node:http';
import { launch, connect, newPage, shutdown } from './cdp.mjs';

const LIST = process.argv[2] || '/tmp/pluto_cand.tsv';
const OUT = process.argv[3] || '/tmp/elselk/pluto_ok.tsv';
const P = Number(process.argv[4] || 5);
const PER = Number(process.argv[5] || 6);
const MS = Number(process.argv[6] || 8000);

const html = fs.readFileSync(process.env.HARNESS || '/tmp/elselk/harness/h3.html', 'utf8');
const srv = http.createServer((req, res) => { res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}); res.end(html); });
const PORT = Number(process.env.PORT || 8059);
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));

const list = fs.readFileSync(LIST, 'utf8').trim().split('\n').filter(Boolean).map(l => l.split('\t'));
const b = await launch(['--user-data-dir=/tmp/pt-' + Date.now()]);
const browser = await connect(b.wsUrl);
const pages = [];
for (let i = 0; i < P; i++) { const p = await newPage(browser, { width: 480, height: 420, dpr: 1, mobile: false }); await p.goto('http://127.0.0.1:' + PORT + '/'); pages.push(p); }
const chunks = Array.from({ length: P }, () => []);
list.forEach((it, i) => chunks[i % P].push(it));
const res = [];
await Promise.all(pages.map(async (p, pi) => {
  for (const [id, cat, name, url] of chunks[pi]) {
    let r;
    try { r = await p.eval(`window.run(${JSON.stringify(url)}, ${MS})`, true); } catch (e) { r = { err: 'eval:' + e.message, w: 0, h: 0, t: 0 }; }
    res.push({ id, cat, name, url, ...r });
    if (r && r.w > 0) fs.appendFileSync(OUT, [id, cat, name, url, r.w + 'x' + r.h].join('\t') + '\n');
  }
}));
res.sort((a, b2) => a.name.localeCompare(b2.name));
for (const r of res) console.log(`${r.w > 0 ? 'OK  ' : 'FAIL'} ${r.name} | ${r.cat} | ${r.w}x${r.h} t=${r.t} ${r.err || ''}`);
console.log(`--- tested ${res.length}, ok ${res.filter(r => r.w > 0).length}`);
await shutdown({ proc: b.proc, browser });
srv.close();
process.exit(0);
