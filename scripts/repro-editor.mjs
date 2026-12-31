// Reproduces editor typing via Chrome DevTools Protocol. Usage: node scripts/repro-editor.mjs [url] [width] [height]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://localhost:4173/';
const W = Number(process.argv[3] || 1440);
const H = Number(process.argv[4] || 900);
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9333;
const proc = spawn(chromePath, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'zr-'))}`,
  '--no-first-run', `--window-size=${W},${H}`, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.length) break; } catch {}
  await sleep(250);
}
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const logs = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); return; }
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type))
    logs.push(d.params.type.toUpperCase() + ': ' + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 400));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 768 });
await send('Page.navigate', { url: base }); await sleep(3000);
const clickText = (t) => ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(${JSON.stringify(t)}));if(b){b.click();return true}return false})()`);
console.log('local', await clickText('Iniciar 100% Local')); await sleep(1500);
console.log('demo', await clickText('Dados de Demonstração')); await sleep(3500);
await send('Page.navigate', { url: base + '#/document/doc-getting-started' }); await sleep(2500);
console.log('state', JSON.stringify(await ev(`(()=>{const p=document.querySelector('.ProseMirror');return {has:!!p,editable:p?.getAttribute('contenteditable'),err:document.body.innerText.includes('Erro ao exibir')}})()`)));
if (W < 768) {
  const pt = await ev(`(()=>{const p=document.querySelector('.ProseMirror p');p.scrollIntoView({block:'center'});const r=p.getBoundingClientRect();return {x:r.left+20,y:r.top+r.height/2}})()`);
  await sleep(300);
  const pt2 = await ev(`(()=>{const r=document.querySelector('.ProseMirror p').getBoundingClientRect();return {x:r.left+20,y:r.top+r.height/2}})()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: pt2.x, y: pt2.y, button: 'left', clickCount: 1 });
  await sleep(700);
  console.log('editable after plain click on text?', await ev(`document.querySelector('.ProseMirror').getAttribute('contenteditable')`));
}
await ev(`(()=>{const p=document.querySelector('.ProseMirror');p.focus();const r=document.createRange();r.selectNodeContents(p);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);})()`);
await send('Input.insertText', { text: ' TESTEDIGITACAO' }); await sleep(800);
console.log('typed in editor?', await ev(`document.querySelector('.ProseMirror').innerText.includes('TESTEDIGITACAO')`));
console.log('active', await ev(`document.activeElement?.className?.toString().slice(0,60)`));
// title
await ev(`document.querySelector('textarea')?.focus()`);
await send('Input.insertText', { text: 'XYZ' }); await sleep(500);
console.log('title has XYZ?', await ev(`document.querySelector('textarea')?.value.includes('XYZ')`));
// slash
await ev(`(()=>{const p=document.querySelector('.ProseMirror');p.focus();})()`);
await send('Input.insertText', { text: '\n/' }); await sleep(600);
console.log('slash menu?', await ev(`document.body.innerText.includes('Título 1')||document.body.innerText.includes('Texto')`));
console.log('LOGS:\n' + [...new Set(logs)].join('\n'));
ws.close(); proc.kill();
process.exit(0);
