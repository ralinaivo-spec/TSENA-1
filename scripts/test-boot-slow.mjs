import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 1200, height: 800 } });
const p = await ctx.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/'); await p.waitForTimeout(2500);
console.log('normal: overlay', await p.locator('#tsena-boot-help').count(), 'login visible', await p.getByLabel("Nom d'utilisateur").count());
await ctx.addInitScript(() => {
  const o = indexedDB.open.bind(indexedDB);
  indexedDB.open = (...a) => { const r = o(...a); const fake = {}; let handlers = {}; r.addEventListener('success', () => setTimeout(() => handlers.onsuccess && handlers.onsuccess(), 24000)); return new Proxy(r, { set(t, k, v) { if (k === 'onsuccess') { handlers.onsuccess = v; return true; } t[k] = v; return true; }, get(t, k) { const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } }); };
  addEventListener('DOMContentLoaded', () => { const i = document.createElement('img'); i.src = ''; document.body.appendChild(i); });
});
const p2 = await ctx.newPage();
await p2.goto('http://localhost:5173/'); await p2.waitForTimeout(21500);
console.log('slow @21s: overlay', await p2.locator('#tsena-boot-help').count(), (await p2.locator('#tsena-boot-help').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(-90));
await p2.waitForTimeout(6000);
console.log('slow @27s: overlay', await p2.locator('#tsena-boot-help').count(), 'login visible', await p2.getByLabel("Nom d'utilisateur").count());
await b.close();
