import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/');
await p.getByLabel("Nom d'utilisateur").fill('super-adm');
await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter');
await p.getByRole('button', { name: 'Continuer sans rien changer' }).click(); await p.waitForTimeout(800);
const img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await p.evaluate(async (img) => {
  const db = await new Promise(r => { const q = indexedDB.open('tsena'); q.onsuccess = () => r(q.result); });
  const pt = (t, rec) => new Promise(r => { const tx = db.transaction(t, 'readwrite'); tx.objectStore(t).put(rec); tx.oncomplete = r; });
  const now = new Date().toISOString();
  await pt('products', { id: 'p1', name: 'Boxer enfant', code: 'BOXERENFANT', active: true, createdAt: now, updatedAt: now });
  await pt('variants', { id: 'v1', productId: 'p1', sku: 'BXG6', photo: img, active: true, createdAt: now, updatedAt: now });
  await pt('variants', { id: 'v2', productId: 'p1', sku: 'BXGM', photo: img, active: true, createdAt: now, updatedAt: now });
  await pt('couriers', { id: 'c1', name: 'Johnson', active: true, createdAt: now, updatedAt: now });
  await pt('orders', { id: 'o1', number: 'C-G0181', kind: 'order', channel: 'facebook', phone: '0340000000', zoneId: 'zone-centre', deliveryFee: 3000, discount: 0, payments: [], status: 'out', courierId: 'c1', dispatchedAt: now,
    lines: [{ id: 'l1', variantId: 'v1', qty: 4, unitPrice: 6000, isChoice: true }, { id: 'l2', variantId: 'v2', qty: 5, unitPrice: 6000 }], createdAt: now, updatedAt: now });
}, img);
await p.reload(); await p.waitForTimeout(1500);
await p.goto('http://localhost:5173/#/commandes/o1'); await p.waitForTimeout(1000);
for (const name of [/Préciser le choix du client/, /Confirmer le retour du livreur/]) {
  const btn = p.getByRole('button', { name }).first();
  if (!(await btn.count())) { console.log('no button', name); continue; }
  await btn.click(); await p.waitForTimeout(500);
  console.log(String(name), 'photos in modal:', await p.locator('.modal img').count());
  await p.screenshot({ path: '/tmp/claude-0/t/ph.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
}
await b.close();
