import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 1300, height: 950 } })).newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/');
await p.getByLabel("Nom d'utilisateur").fill('super-adm');
await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter');
await p.getByRole('button', { name: 'Continuer sans rien changer' }).click(); await p.waitForTimeout(800);
const put = async (c) => p.evaluate(async (c) => {
  const db = await new Promise(r => { const q = indexedDB.open('tsena'); q.onsuccess = () => r(q.result); });
  const now = new Date().toISOString(); const d = new Date(); d.setHours(8, 30, 0, 0); const morning = d.toISOString();
  const pt = (t, rec) => new Promise(r => { const tx = db.transaction(t, 'readwrite'); tx.objectStore(t).put(rec); tx.oncomplete = r; });
  await pt('products', { id: 'p1', name: 'Robe', active: true, createdAt: now, updatedAt: now });
  await pt('variants', { id: 'v1', productId: 'p1', sku: 'R1', active: true, createdAt: now, updatedAt: now });
  await pt('variants', { id: 'v2', productId: 'p1', sku: 'R2', active: true, createdAt: now, updatedAt: now });
  await pt('couriers', { id: 'c1', name: 'Rado', active: true, createdAt: now, updatedAt: now });
  const o = { id: 'o1', number: 'C-N0227', kind: 'order', channel: 'facebook', phone: '0341234567', name: 'Fara', zoneId: 'zone-centre', deliveryFee: 3000, discount: 4000, courierId: 'c1', dispatchedAt: morning, createdAt: morning, updatedAt: now, payments: [] };
  if (c === 'refused') Object.assign(o, { status: 'refused', returnedAt: now, lines: [{ id: 'a', variantId: 'v1', qty: 1, unitPrice: 20000, qtyKept: 0, qtyReturned: 1 }] });
  if (c === 'cancel') Object.assign(o, { status: 'cancelled', statusDates: { cancelled: now }, lines: [{ id: 'a', variantId: 'v1', qty: 1, unitPrice: 20000 }] });
  if (c === 'partial') Object.assign(o, { status: 'partial', returnedAt: now, lines: [{ id: 'a', variantId: 'v1', qty: 1, unitPrice: 20000, qtyKept: 1, qtyReturned: 0 }, { id: 'b', variantId: 'v2', qty: 1, unitPrice: 20000, qtyKept: 0, qtyReturned: 1 }] });
  const ch = (kept, ret) => Object.assign(o, { choiceNote: { at: now, kept: { a: kept, b: 0 } }, lines: [{ id: 'a', variantId: 'v1', qty: 1, unitPrice: 20000, isChoice: true, ...(ret ? { qtyKept: ret.a, qtyReturned: 1 - ret.a } : {}) }, { id: 'b', variantId: 'v2', qty: 1, unitPrice: 20000, isChoice: true, ...(ret ? { qtyKept: 0, qtyReturned: 1 } : {}) }] });
  if (c === 'choix-out') { ch(1); o.status = 'out'; }
  if (c === 'choix-livre') { ch(1, { a: 1 }); o.status = 'partial'; o.returnedAt = now; }
  if (c === 'choix-refuse') { ch(1, { a: 0 }); o.status = 'refused'; o.returnedAt = now; }
  if (c === 'choix-annule') { ch(1); o.status = 'cancelled'; o.statusDates = { cancelled: now }; }
  await pt('orders', o);
}, c);
for (const c of ['refused', 'cancel', 'partial', 'choix-out', 'choix-livre', 'choix-refuse', 'choix-annule']) {
  await put(c); await p.reload(); await p.waitForTimeout(1500); await p.goto('http://localhost:5173/#/caisse-du-jour'); await p.waitForTimeout(1200);
  console.log((await p.locator('.stat').allInnerTexts()).map(t=>t.replace(/\s+/g,' ')).join(' | ')); await p.locator('.stat-click').nth(2).click(); await p.waitForTimeout(400);
  console.log(c, '=>', (await p.locator('.modal').innerText()).replace(/\s+/g, ' ').slice(200, 700));
  await p.getByRole('button', { name: 'Fermer' }).last().click(); await p.waitForTimeout(200);
  await p.goto('http://localhost:5173/#/tresorerie'); await p.waitForTimeout(1000);
}
await b.close();
