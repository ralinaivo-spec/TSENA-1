import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/');
await p.getByLabel("Nom d'utilisateur").fill('super-adm');
await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter');
await p.getByRole('button', { name: 'Continuer sans rien changer' }).click(); await p.waitForTimeout(800);
await p.evaluate(async () => {
  const db = await new Promise(r => { const q = indexedDB.open('tsena'); q.onsuccess = () => r(q.result); });
  const pt = (t, rec) => new Promise(r => { const tx = db.transaction(t, 'readwrite'); tx.objectStore(t).put(rec); tx.oncomplete = r; });
  const now = new Date().toISOString();
  const pages = [['pgA', 'ANTIVOL', 5000, 10], ['pgB', 'LAMPE', 8000, 40], ['pgC', 'BOXER', 3000, 25], ['pgD', 'COFFRET', 20000, 3]];
  for (const [id, name, cost, qty] of pages) {
    await pt('categories', { id, name, createdAt: now, updatedAt: now });
    await pt('products', { id: 'p' + id, name, categoryId: id, active: true, createdAt: now, updatedAt: now });
    await pt('variants', { id: 'v' + id, productId: 'p' + id, sku: name.slice(0, 3), active: true, costAvg: cost, priceRetail: cost * 2, createdAt: now, updatedAt: now });
    await pt('stockMoves', { id: 'm' + id, variantId: 'v' + id, qty, type: 'in', at: now, createdAt: now, updatedAt: now });
  }
  const users = await new Promise(r => { const x = db.transaction('users').objectStore('users').getAll(); x.onsuccess = () => r(x.result); });
  const a = users.find(u => u.username === 'super-adm') || users[0];
  await pt('users', { id: 'u-sell', username: 'nathalie', fullName: 'Nathalie', roleId: 'role-seller', pageIds: ['pgB', 'pgC'], passwordHash: a.passwordHash, salt: a.salt, active: true, createdAt: now, updatedAt: now });
});
await p.reload(); await p.waitForTimeout(1500);
await p.goto('http://localhost:5173/#/stock'); await p.waitForTimeout(1200);
console.log('tab:', await p.locator('.tabs [aria-selected=true]').innerText());
console.log((await p.locator('.value-table tbody').innerText()).replace(/\t/g, ' | ').split('\n').slice(0, 6).join('\n'));
await p.screenshot({ path: '/tmp/claude-0/t/sv2.png' });
await p.locator('.value-table tbody tr').first().click(); await p.waitForTimeout(800);
console.log('after click tab:', await p.locator('.tabs [aria-selected=true]').innerText(), 'rows', await p.locator('table tbody tr').count());
// seller
const p2 = p;
await p2.getByText('Se déconnecter').first().click(); await p2.waitForTimeout(800);
const c = p2.getByRole('button', { name: /Se déconnecter/ }); if (await c.count() > 1) { await c.last().click(); await p2.waitForTimeout(800); }
await p2.getByLabel("Nom d'utilisateur").fill('nathalie');
await p2.locator('input[type=password]').fill('essai-local-1'); await p2.keyboard.press('Enter'); await p2.waitForTimeout(1200);
for (const n of ['Plus tard', 'Continuer']) { const bt = p2.getByRole('button', { name: n }); if (await bt.count()) { await bt.first().click(); await p2.waitForTimeout(500); } }
await p2.goto('http://localhost:5173/#/stock'); await p2.waitForTimeout(2500);
await p2.screenshot({ path: '/tmp/claude-0/t/sv3.png' });
console.log('seller tab:', await p2.locator('.tabs [aria-selected=true]').innerText().catch(() => '?'));
console.log((await p2.locator('.value-table tbody').innerText().catch(() => 'NO TABLE')).replace(/\t/g, ' | ').split('\n').slice(0, 6).join('\n'));
console.log((await p2.locator('.stat').first().innerText().catch(() => '')).replace(/\s+/g, ' '));
await b.close();
