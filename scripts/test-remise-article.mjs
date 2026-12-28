// Remise par article et retour du livreur (C-T0124) : seules les remises des articles gardés restent.
// PA22 35 000 + PA20 40 000, remise globale 10 000, frais 4 000 → total 69 000.
// Le client garde PA22 : prorata 4 667 → 30 333 ; corrigé à 5 000 → 30 000 (+ 4 000 = 34 000).
// Le client garde PA20 : corrigé à 5 000 → 35 000. Remise saisie par article : 5 000 directement.
// Échange pendant la livraison : la part de remise de l'article rendu est retirée.
// Commandes terminées avant : inchangées. Usage : node scripts/test-remise-article.mjs [largeur] (BASE, SHOTS facultatifs)
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'http://localhost:5173';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/t';
const W = Number(process.argv[2] || 1280);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
const p = await (await b.newContext({ viewport: { width: W, height: 1000 }, timezoneId: 'Indian/Antananarivo', deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage();
p.on('pageerror', (e) => { console.log('ERR', e.message); fail++; });
const N = (t) => t.replace(/[  ]/g, ' ').replace(/\s+/g, ' ');
const shot = (n) => p.screenshot({ path: `${SHOTS}/${n}.png` });
await p.goto(BASE + '/'); await p.waitForTimeout(600);
await p.getByLabel("Nom d'utilisateur").fill('super-adm'); await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
const later = p.getByRole('button', { name: 'Continuer sans rien changer' }); if (await later.count()) await later.click(); await p.waitForTimeout(400);

const seed = (cases) => p.evaluate(async (cases) => {
  const t = window.__tsena; const d = new Date(); d.setHours(9, 0, 0, 0); const morning = d.toISOString();
  await t.save('categories', [{ id: 'cat', name: 'PYJAMA FEMME' }]);
  await t.save('products', [{ id: 'p22', code: 'PA22', name: 'PA22 L BLE', categoryId: 'cat', priceRetail: 35000, active: true }, { id: 'p20', code: 'PA20', name: 'PA20 L BLE', categoryId: 'cat', priceRetail: 40000, active: true }, { id: 'p21', code: 'PA21', name: 'PA21 L ROSE', categoryId: 'cat', priceRetail: 38000, active: true }]);
  await t.save('variants', [{ id: 'v22', productId: 'p22', sku: 'PYJFEMME-PA22-L-BLE', size: 'L', color: 'Bleu', costAvg: 18000, active: true }, { id: 'v20', productId: 'p20', sku: 'PYJFEMME-PA20-L-BLE', size: 'L', color: 'Bleu', costAvg: 20000, active: true }, { id: 'v21', productId: 'p21', sku: 'PYJFEMME-PA21-L-ROS', size: 'L', color: 'Rose', costAvg: 19000, active: true }]);
  await t.save('couriers', { id: 'k1', name: 'Tina', active: true });
  for (const c of cases) {
    await t.save('stockMoves', [{ variantId: 'v22', qty: 5, type: 'initial', at: morning }, { variantId: 'v20', qty: 5, type: 'initial', at: morning }, { variantId: 'v21', qty: 5, type: 'initial', at: morning },
      { variantId: 'v22', qty: -1, type: 'dispatch', at: morning, refType: 'order', refId: c.id }, { variantId: 'v20', qty: -1, type: 'dispatch', at: morning, refType: 'order', refId: c.id }]);
    await t.save('orders', { id: c.id, number: c.number, kind: 'order', channel: 'facebook', phone: '0347315213', name: 'Lova', zoneId: 'zone-proche', place: 'Ambatoroka am clinique Lajoie', courierId: 'k1', status: 'out', dispatchedAt: morning, createdAt: morning,
      lines: [{ id: c.id + 'a', variantId: 'v22', qty: 1, unitPrice: 35000, ...(c.ld ? { discount: 5000 } : {}) }, { id: c.id + 'b', variantId: 'v20', qty: 1, unitPrice: 40000, ...(c.ld ? { discount: 5000 } : {}) }],
      discount: 10000, deliveryFee: 4000, payments: [], ...(c.extra || {}) });
  }
}, cases);
const order = (id) => p.evaluate((id) => { const o = window.__tsena.get('orders', id); return o; }, id);
const box = async () => N(await p.getByRole('dialog').locator('.settle-box').innerText());
const openReturn = async (id) => { await p.goto(`${BASE}/#/commandes/${id}`); await p.waitForTimeout(600); await p.getByRole('button', { name: 'Confirmer le retour du livreur' }).click(); await p.waitForTimeout(400); };
const keep = async (row, v) => { await p.getByRole('dialog').locator('table.return-lines tbody tr').nth(row).getByLabel('Gardé').fill(v); await p.waitForTimeout(200); };

await seed([{ id: 'o1', number: 'C-T0124' }, { id: 'o2', number: 'C-T0125' }, { id: 'o3', number: 'C-T0126', ld: true }, { id: 'o4', number: 'C-T0127' }, { id: 'o5', number: 'C-T0128' },
  // Commande terminée avant la nouvelle règle (ancienne règle : toute la remise sur ce qui est gardé) : ne doit pas changer.
  { id: 'o6', number: 'C-T0100', extra: { status: 'partial', returnedAt: new Date().toISOString(), feeCharged: 4000, lines: [{ id: 'o6a', variantId: 'v22', qty: 1, unitPrice: 35000, qtyKept: 1, qtyReturned: 0 }, { id: 'o6b', variantId: 'v20', qty: 1, unitPrice: 40000, qtyKept: 0, qtyReturned: 1 }] } }]);
await p.reload(); await p.waitForTimeout(1200);

// 0. Fiche de la commande avant le retour (comme la capture : total 69 000).
await p.goto(`${BASE}/#/commandes/o1`); await p.waitForTimeout(700);
ok(N(await p.locator('main').innerText()).includes('69 000 Ar'), 'C-T0124 avant retour : total 69 000');
await p.locator('.summary-box').first().scrollIntoViewIfNeeded(); await shot('remise-01-commande-avant-retour');

// 1. Le client garde PA22, renvoie PA20 : remise globale au prorata → 30 333 ; corrigée à 5 000 → 30 000.
await openReturn('o1');
await keep(1, '0');
let bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 30 333 Ar'), 'garde PA22 : 35 000 − 4 667 (part de la remise globale) = 30 333, plus 25 000');
ok(bx.includes('À payer par le client (a + b) 34 333 Ar'), 'à payer 34 333 avec la livraison');
const dlg = N(await p.getByRole('dialog').innerText());
ok(dlg.includes('PA22 4 667 Ar') && dlg.includes('PA20 5 333 Ar'), 'détail du prorata affiché : PA22 4 667, PA20 5 333');
ok(dlg.includes('revient en stock : pas de remise'), 'ligne renvoyée : pas de remise');
await p.getByRole('dialog').locator('table.return-lines').scrollIntoViewIfNeeded(); await shot('remise-02-retour-prorata');
await p.getByRole('dialog').getByLabel('Remise par pièce PYJFEMME-PA22-L-BLE').fill('5000'); await p.waitForTimeout(250);
bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 30 000 Ar') && bx.includes('À payer par le client (a + b) 34 000 Ar'), 'remise corrigée à 5 000 : 30 000, avec livraison 34 000');
ok(bx.includes('Reste à verser par le livreur (frais compris) 34 000 Ar'), 'le livreur doit verser 34 000');
await p.getByRole('dialog').getByLabel('Motif de la remise').fill('remise promise de 5 000 Ar par article');
await p.getByRole('dialog').locator('table.return-lines').scrollIntoViewIfNeeded(); await shot('remise-03-retour-corrigee');
await p.getByRole('dialog').getByRole('button', { name: 'Confirmer le retour' }).click(); await p.waitForTimeout(900);
let o = await order('o1');
const tot = (id) => p.evaluate((id) => { const t = window.__tsena; const o = t.get('orders', id); return { status: o.status, rd: o.returnDiscounts, paid: (o.payments || []).reduce((s, x) => s + x.amount, 0) }; }, id);
let r = await tot('o1');
ok(r.status === 'partial' && r.rd['o1a'] === 5000 && r.rd['o1b'] === 0 && r.paid === 34000, 'enregistré : livrée en partie, remise PA22 5 000, PA20 0, encaissé 34 000');
ok(o.discount === 10000, 'remise d’origine (10 000) gardée sur la commande, pour la trace');
ok((o.events || []).some((e) => N(e.text).includes('Remise corrigée au retour : PYJFEMME-PA22-L-BLE (1 pièce(s)) prix 30 333 Ar → 30 000 Ar par pièce, remise 4 667 Ar → 5 000 Ar — motif : remise promise')), 'historique : prix 30 333 → 30 000 (remise 4 667 → 5 000) avec le motif');
ok((o.events || []).some((e) => N(e.text).includes('Remise après le retour : 10 000 Ar → 4 667 Ar')), 'historique : remise de l’article rendu retirée');
const journal = await p.evaluate(() => window.__tsena.all('audit').filter((a) => /Remise au retour|Prix corrigé au retour/.test(a.action || a.title || '')).map((a) => a.details || a.text || JSON.stringify(a)));
ok(journal.length >= 2, `journal : ${journal.length} ligne(s) « Remise au retour »`);
await p.goto(`${BASE}/#/commandes/o1`); await p.waitForTimeout(700);
let main = N(await p.locator('main').innerText());
ok(main.includes('Total 34 000 Ar') && main.includes('Reste à encaisser 0 Ar'), 'fiche : total 34 000, reste à encaisser 0');
ok(main.includes('− 5 000 Ar 30 000 Ar'), 'fiche : détail ligne PA22 (remise − 5 000, montant 30 000)');
await p.locator('table').first().scrollIntoViewIfNeeded(); await shot('remise-04-fiche-apres-retour');
await p.locator('.timeline').scrollIntoViewIfNeeded(); await shot('remise-05-historique');

// 2. Le client garde PA20 : 40 000 − 5 000 = 35 000.
await openReturn('o2');
await keep(0, '0');
bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 34 667 Ar'), 'garde PA20 : prorata 40 000 − 5 333 = 34 667');
await p.getByRole('dialog').getByLabel('Remise par pièce PYJFEMME-PA20-L-BLE').fill('5000'); await p.waitForTimeout(250);
await p.getByRole('dialog').getByLabel('Motif de la remise').fill('remise promise');
bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 35 000 Ar') && bx.includes('(a + b) 39 000 Ar'), 'garde PA20 corrigé : 35 000 (+ 4 000 = 39 000)');
await p.getByRole('dialog').getByRole('button', { name: 'Confirmer le retour' }).click(); await p.waitForTimeout(900);
r = await tot('o2'); ok(r.paid === 39000 && r.rd['o2b'] === 5000, 'C-T0125 enregistrée : 39 000');

// 3. Remise saisie par article (5 000 chacun) : le retour donne directement 30 000, sans correction.
await openReturn('o3');
await keep(1, '0');
bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 30 000 Ar') && bx.includes('(a + b) 34 000 Ar'), 'remise par article : garde PA22 → 30 000 directement');
ok(!N(await p.getByRole('dialog').innerText()).includes('Motif de la remise'), 'pas de correction : pas de motif demandé');
await p.getByRole('dialog').locator('table.return-lines').scrollIntoViewIfNeeded(); await shot('remise-06-retour-remise-par-article');
await p.getByRole('dialog').getByRole('button', { name: 'Confirmer le retour' }).click(); await p.waitForTimeout(900);
r = await tot('o3'); ok(r.paid === 34000, 'C-T0126 enregistrée : 34 000');

// 4. Tout livré : la remise reste entière (69 000), comme avant.
await openReturn('o4');
bx = await box(); ok(bx.includes('(a + b) 69 000 Ar'), 'tout livré : 69 000, remise entière');
await p.getByRole('dialog').getByRole('button', { name: 'Confirmer le retour' }).click(); await p.waitForTimeout(900);
r = await tot('o4'); ok(r.paid === 69000 && r.rd['o4a'] + r.rd['o4b'] === 10000, 'tout livré : 10 000 de remise gardés, 69 000 encaissés');

// 5. Échange pendant la livraison : rend PA20, prend PA21 (38 000) → remise de PA20 (5 333) retirée.
await p.goto(`${BASE}/#/commandes/o5`); await p.waitForTimeout(600);
await p.getByRole('button', { name: 'Le client veut échanger' }).click(); await p.waitForTimeout(300);
const ex = p.getByRole('dialog');
await ex.getByLabel(/Quantité rendue PA22/).fill('0'); await ex.getByLabel(/Quantité rendue PA20/).fill('1');
await ex.getByRole('button', { name: /Continuer/ }).click(); await p.waitForTimeout(400);
const f = p.getByRole('dialog');
await f.getByRole('button', { name: 'Ajouter un article' }).click(); await p.waitForTimeout(300);
const ip = p.getByRole('dialog').last();
await ip.getByLabel('Rechercher un article').fill('PA21'); await p.waitForTimeout(300);
await ip.getByRole('button', { name: /PA21/ }).first().click(); await p.waitForTimeout(300);
const cell = p.getByRole('dialog').last().locator('.variant-cell').first();
await cell.locator('input').first().fill('1');
await p.getByRole('dialog').last().getByRole('button', { name: 'Ajouter', exact: true }).click(); await p.waitForTimeout(300);
const sel = f.getByLabel('Livreur'); if (await sel.count()) { try { await sel.selectOption('k1'); } catch {} }
await f.getByRole('button', { name: /Enregistrer la commande/ }).click(); await p.waitForTimeout(1000);
o = await order('o5');
ok(o.lines.map((l) => l.variantId).join() === 'v22,v21' && o.discount === 4667, `échange : PA22 + PA21, remise 10 000 → ${o.discount} (part de PA20 retirée)`);
ok(N((o.exchanges || [])[0]?.text || '').includes('remise 10 000 → 4 667 Ar'), 'historique de l’échange : remise 10 000 → 4 667');
await p.goto(`${BASE}/#/commandes/o5`); await p.waitForTimeout(700);
main = N(await p.locator('main').innerText());
ok(main.includes('Total 72 333 Ar'), 'échange : 35 000 − 4 667 + 38 000 = 68 333, + 4 000 = 72 333');
await p.locator('table').first().scrollIntoViewIfNeeded(); await shot('remise-07-echange');
// Retour après l'échange : le client garde tout → 72 333 ; s'il renvoie PA21, il paie 30 333 + 4 000.
await openReturn('o5');
bx = await box(); ok(bx.includes('(a + b) 72 333 Ar'), 'retour après échange, tout gardé : 72 333');
await keep(1, '0'); bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 30 333 Ar'), 'après échange, PA21 renvoyé : la remise reste sur PA22 (30 333), pas reportée sur PA21');
await p.getByRole('dialog').getByRole('button', { name: 'Confirmer le retour' }).click(); await p.waitForTimeout(900);

// 6. Commande terminée avant : inchangée (ancienne règle, 35 000 − 10 000 + 4 000 = 29 000).
await p.goto(`${BASE}/#/commandes/o6`); await p.waitForTimeout(700);
main = N(await p.locator('main').innerText());
ok(main.includes('Total 29 000 Ar'), 'commande terminée avant la règle : 29 000, inchangée');

// 7. Caisse du jour et rapports : ventes = ce qui est réellement payé.
await p.goto(`${BASE}/#/caisse-du-jour`); await p.waitForTimeout(1200);
const stats = N((await p.locator('.stat').allInnerTexts()).join(' | '));
console.log('Caisse du jour :', stats.slice(0, 400));
// Attendu : ventes nettes = 30 000 + 35 000 + 30 000 + 65 000 + 30 333 (o5) + 25 000 (o6, ancienne règle)
ok(stats.includes('215 333'), 'caisse du jour : ventes nettes 215 333 (30 000 + 35 000 + 30 000 + 65 000 + 30 333 + 25 000)');
await shot('remise-08-caisse-du-jour');

// 8. Saisie d'une remise par article dans le formulaire (modifier une commande enregistrée).
await p.evaluate(async () => { const t = window.__tsena; const at = new Date().toISOString();
  await t.save('orders', { id: 'o7', number: 'C-T0129', kind: 'order', channel: 'facebook', phone: '0347315213', name: 'Lova', zoneId: 'zone-proche', place: 'Ambatoroka', courierId: 'k1', status: 'confirmed', createdAt: at,
    lines: [{ id: 'o7a', variantId: 'v22', qty: 1, unitPrice: 35000 }, { id: 'o7b', variantId: 'v20', qty: 1, unitPrice: 40000 }], discount: 0, deliveryFee: 4000, payments: [] }); });
await p.goto(`${BASE}/#/commandes/o7`); await p.waitForTimeout(600);
await p.getByRole('button', { name: /^Modifier/ }).first().click(); await p.waitForTimeout(400);
const fm = p.getByRole('dialog');
await fm.getByLabel('Remise sur PA22').fill('5000'); await fm.getByLabel('Remise sur PA20').fill('5000'); await p.waitForTimeout(200);
const sum = N(await fm.locator('.summary-box').innerText());
ok(sum.includes('Remises par article − 10 000 Ar') && sum.includes('Total à payer 69 000 Ar'), 'formulaire : remises par article 10 000, total 69 000');
await fm.getByLabel('Remise sur PA22').scrollIntoViewIfNeeded(); await shot('remise-09-saisie-par-article');
await fm.getByRole('button', { name: 'Enregistrer', exact: true }).click(); await p.waitForTimeout(700);
o = await order('o7');
ok(o.discount === 10000 && o.lines[0].discount === 5000 && o.lines[1].discount === 5000, 'enregistré : 5 000 sur chaque article, remise totale 10 000');

console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT OK');
await b.close();
process.exit(fail ? 1 : 0);
