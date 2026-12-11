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
  const now = new Date(); const y = new Date(now.getTime() - 86400000);
  const yIso = y.toISOString(), nIso = now.toISOString();
  await pt('products', { id: 'p1', name: 'Boxer', active: true, createdAt: yIso, updatedAt: yIso });
  for (const v of ['a', 'b', 'c', 'd', 'e']) await pt('variants', { id: v, productId: 'p1', sku: v, active: true, createdAt: yIso, updatedAt: yIso });
  await pt('couriers', { id: 'c1', name: 'Johnson', active: true, createdAt: yIso, updatedAt: yIso });
  await pt('orders', { id: 'o1', number: 'C-G0181', kind: 'order', channel: 'facebook', phone: '0347721566', zoneId: 'zone-centre', deliveryFee: 3000, discount: 0, payments: [], status: 'partial', courierId: 'c1', dispatchedAt: yIso, returnedAt: yIso,
    choiceNote: { at: nIso, since: nIso, kept: { l4: 2, l5: 1 } },
    lines: [{ id: 'l1', variantId: 'a', qty: 5, unitPrice: 6000, qtyKept: 5 }, { id: 'l2', variantId: 'b', qty: 3, unitPrice: 9000, qtyKept: 3 }, { id: 'l3', variantId: 'c', qty: 1, unitPrice: 7000, qtyKept: 0, qtyReturned: 1 },
      { id: 'l4', variantId: 'd', qty: 4, unitPrice: 6000, isChoice: true, qtyKept: 2, qtyReturned: 2 }, { id: 'l5', variantId: 'e', qty: 3, unitPrice: 6000, isChoice: true, qtyKept: 1, qtyReturned: 2 }], createdAt: yIso, updatedAt: nIso });
});
await p.reload(); await p.waitForTimeout(1500);
const tot = async (ymd) => { await p.goto('http://localhost:5173/#/caisse-du-jour'); await p.waitForTimeout(800); if (ymd) { await p.getByLabel('Jour précédent').click(); await p.waitForTimeout(600); } return (await p.locator('.stat').first().innerText()).replace(/\s/g, '').match(/[\d]+Ar/)[0]; };
const y = new Date(Date.now() - 86400000); const ymd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
console.log('today', await tot(null), 'yesterday', await tot(ymd));
await b.close();
