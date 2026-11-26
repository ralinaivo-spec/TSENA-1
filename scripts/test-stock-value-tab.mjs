import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/');
await p.getByLabel("Nom d'utilisateur").fill('super-adm');
await p.locator('input[type=password]').fill('anosy'); await p.keyboard.press('Enter');
await p.getByRole('button', { name: 'Plus tard' }).click(); await p.waitForTimeout(800);
await p.evaluate(async () => {
  const db = await new Promise(r => { const q = indexedDB.open('tsena'); q.onsuccess = () => r(q.result); });
  const pt = (t, rec) => new Promise(r => { const tx = db.transaction(t, 'readwrite'); tx.objectStore(t).put(rec); tx.oncomplete = r; });
  const now = new Date().toISOString();
  const pages = [['pgA', 'ANTIVOL', 5000, 10], ['pgB', 'LAMPE', 8000, 40], ['pgC', 'BOXER', 3000, 25], ['pgD', 'COFFRET', 20000, 3]];
  for (const [id, name, cost, qty] of pages) {
    await pt('categories', { id, name, createdAt: now, updatedAt: now });
    await pt('products', { id: 'p' + id, name, categoryId: id, active: true, createdAt: now, updatedAt: now });
    await pt('variants', { id: 'v' + id, productId: 'p' + id, sku: name.slice(0, 3), active: true, costAvg: cost, createdAt: now, updatedAt: now });
    await pt('stockMoves', { id: 'm' + id, variantId: 'v' + id, qty, type: 'in', at: now, createdAt: now, updatedAt: now });
  }
});
await p.reload(); await p.waitForTimeout(1500);
await p.goto('http://localhost:5173/#/stock'); await p.waitForTimeout(1200);
console.log('tab:', await p.locator('.tabs [aria-selected=true]').innerText());
console.log((await p.locator('.value-table tbody').innerText()).replace(/\t/g, ' | ').split('\n').slice(0, 6).join('\n'));
await p.screenshot({ path: '/tmp/claude-0/t/sv2.png' });
await p.locator('.value-table tbody tr').first().click(); await p.waitForTimeout(800);
console.log('after click tab:', await p.locator('.tabs [aria-selected=true]').innerText(), 'rows', await p.locator('table tbody tr').count());
await b.close();
