import fs from 'node:fs';
import { launch, connect, newPage, shutdown } from './cdp.mjs';

const OUT = '/tmp/elselk/live_sweep.jsonl';
const s = fs.readFileSync('/tmp/elselk/audit-repo/index.html', 'utf8');
const i = s.indexOf('const CHANNELS = [');
const j = s.indexOf('];const CATS = ', i);
const channels = JSON.parse(s.slice(i + 'const CHANNELS = '.length, j + 1));
const done = new Set();
if (fs.existsSync(OUT)) for (const l of fs.readFileSync(OUT, 'utf8').split('\n')) { if (l.trim()) { try { done.add(JSON.parse(l).name); } catch {} } }

const b = await launch(['--user-data-dir=/tmp/sw-' + Date.now()]);
const browser = await connect(b.wsUrl);
try {
  const p = await newPage(browser, { width: 390, height: 844, dpr: 1, mobile: true });
  await p.goto('https://osamafwz.github.io/el-selk/'); await p.wait(4500);
  for (const c of channels) {
    if (done.has(c.name)) continue;
    const region = c.region === 'world' ? 'world' : 'ar';
    await p.eval(`(() => {const t=[...document.querySelectorAll('#maintabs button')].find(b=>b.textContent.includes('${region === 'world' ? 'العالمية' : 'العربية'}')); if(t && !t.classList.contains('on')) t.click();})()`);
    await p.wait(400);
    const found = await p.eval(`(() => {const inp=document.querySelector('input'); inp.value=${JSON.stringify(c.name)}; inp.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`);
    await p.wait(700);
    const clicked = await p.eval(`(() => {const card=[...document.querySelectorAll('.card')].find(e=>e.querySelector('b').textContent===${JSON.stringify(c.name)}); if(!card) return false; card.click(); return true;})()`);
    if (!clicked) { fs.appendFileSync(OUT, JSON.stringify({name:c.name, region, result:'not found'}) + '\n'); continue; }
    await p.wait(9000);
    const st = await p.eval(`(() => {const v=document.getElementById('v'); const yt=document.getElementById('yt'); const ns=document.getElementById('nostream'); return {w:v.videoWidth, yt: yt?!yt.hidden:false, ns: ns?!ns.hidden:false};})()`);
    let result = 'no picture';
    if (st.w > 0) result = 'plays';
    else if (st.yt) result = 'youtube';
    else if (!st.ns) result = 'no broadcast';
    fs.appendFileSync(OUT, JSON.stringify({name:c.name, region, result, w:st.w}) + '\n');
  }
  fs.appendFileSync(OUT, JSON.stringify({name:'__DONE__', result:'done'}) + '\n');
} finally { await shutdown({proc:b.proc,browser}); process.exit(0); }
