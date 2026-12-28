// Prix promo oublié à la commande : remise par pièce saisie au retour du livreur (Administrateur, motif obligatoire).
// Cas de référence (C-N0289) : article 26 000 − remise 3 000 + livraison 5 000 = 28 000 Ar.
// A. retour ordinaire (sans choix) ; B. « Préciser le choix du client » (2 en choix, 1 gardé) ; C. remise > prix refusée ;
// D. remise déjà saisie : préremplie, pas comptée deux fois ; E. autre rôle : remise non modifiable.
// Usage : node scripts/test-remise-retour-prix.mjs [largeur] (BASE, SHOTS facultatifs)
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'http://localhost:5173';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/t';
const W = Number(process.argv[2] || 1280);
const tag = W < 600 ? 'tel' : 'pc';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 844 : 1000 }, timezoneId: 'Indian/Antananarivo', deviceScaleFactor: 2, isMobile: W < 600, hasTouch: W < 600 });
const p = await ctx.newPage();
p.on('pageerror', (e) => { console.log('ERR', e.message); fail++; });
const N = (t) => t.replace(/[  ]/g, ' ').replace(/\s+/g, ' ');
const shot = (n, el) => (el ? el.screenshot({ path: `${SHOTS}/${tag}-${n}.png` }) : p.screenshot({ path: `${SHOTS}/${tag}-${n}.png` }));
const login = async (u) => { await p.goto(BASE + '/'); await p.waitForTimeout(700); await p.getByLabel("Nom d'utilisateur").fill(u); await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const later = p.getByRole('button', { name: 'Continuer sans rien changer' }); if (await later.count()) await later.click(); await p.waitForTimeout(400); };
const logout = async () => { await p.goto(BASE + '/#/compte'); await p.waitForTimeout(500); await p.locator('main').getByRole('button', { name: 'Se déconnecter' }).click(); await p.waitForTimeout(500); };
await login('super-adm');

await p.evaluate(async () => {
  const t = window.__tsena; const d = new Date(); d.setHours(9, 0, 0, 0); const morning = d.toISOString(); const y = new Date(d.getTime() - 864e5).toISOString();
  await t.save('categories', [{ id: 'cat', name: 'ROBE' }]);
  await t.save('products', [{ id: 'pr', code: 'RB12', name: 'RB12 Robe longue', categoryId: 'cat', priceRetail: 26000, active: true }]);
  await t.save('variants', [{ id: 'vm', productId: 'pr', sku: 'ROBE-RB12-M', size: 'M', color: 'Noir', costAvg: 15000, active: true }, { id: 'vl', productId: 'pr', sku: 'ROBE-RB12-L', size: 'L', color: 'Noir', costAvg: 15000, active: true }]);
  await t.save('couriers', { id: 'k1', name: 'Tina', active: true });
  const base = (id, number, lines, extra = {}) => ({ id, number, kind: 'order', channel: 'facebook', phone: '0341122334', name: 'Voahangy', zoneId: 'zone-proche', place: 'Ankadindramamy', courierId: 'k1', status: 'out', dispatchedAt: morning, createdAt: morning, deliveryFee: 5000, discount: 0, payments: [], lines, ...extra });
  const mv = (id, v, q) => ({ variantId: v, qty: -q, type: 'dispatch', at: morning, refType: 'order', refId: id });
  await t.save('stockMoves', [{ variantId: 'vm', qty: 20, type: 'initial', at: morning }, { variantId: 'vl', qty: 20, type: 'initial', at: morning },
    mv('oa', 'vm', 1), mv('ob', 'vm', 1), mv('ob', 'vl', 1), mv('oc', 'vm', 1), mv('od', 'vm', 1), mv('oe', 'vm', 1)]);
  await t.save('orders', [
    base('oa', 'C-N0289', [{ id: 'oa1', variantId: 'vm', qty: 1, unitPrice: 26000 }]),
    base('ob', 'C-N0290', [{ id: 'ob1', variantId: 'vm', qty: 1, unitPrice: 26000, isChoice: true }, { id: 'ob2', variantId: 'vl', qty: 1, unitPrice: 26000, isChoice: true }], { choiceNote: { at: morning, by: 'Hery', kept: { ob1: 1, ob2: 0 } } }),
    base('oc', 'C-N0291', [{ id: 'oc1', variantId: 'vm', qty: 1, unitPrice: 26000 }], { dispatchedAt: y, createdAt: y }),
    base('od', 'C-N0292', [{ id: 'od1', variantId: 'vm', qty: 1, unitPrice: 26000, discount: 3000 }], { discount: 3000 }),
    base('oe', 'C-N0293', [{ id: 'oe1', variantId: 'vm', qty: 1, unitPrice: 26000 }], { dispatchedAt: y, createdAt: y }),
  ]);
});
const dlg = () => p.getByRole('dialog');
const box = async () => N(await dlg().locator('.settle-box').innerText());
const openReturn = async (id) => { await p.goto(`${BASE}/#/commandes/${id}`); await p.waitForTimeout(700); await p.getByRole('button', { name: 'Confirmer le retour du livreur' }).click(); await p.waitForTimeout(500); };
const state = (id) => p.evaluate((id) => { const o = window.__tsena.get('orders', id); return { status: o.status, rd: o.returnDiscounts, paid: (o.payments || []).reduce((s, x) => s + x.amount, 0), fee: o.feeCharged, events: (o.events || []).map((e) => e.text) }; }, id);
const confirmBtn = () => dlg().getByRole('button', { name: /Confirmer le retour|Indiquez le motif/ });

// A. Retour ordinaire : 26 000 − 3 000 + 5 000 = 28 000.
await openReturn('oa');
let t = N(await dlg().innerText());
ok(await dlg().locator('th', { hasText: 'Remise (Ar) par pièce' }).count() === 1 && await dlg().locator('th', { hasText: 'Prix par pièce' }).count() === 1, 'A. colonne « Remise (Ar) par pièce » visible même sans remise à la commande');
ok((await dlg().getByLabel('Remise par pièce ROBE-RB12-M').inputValue()) === '', 'A. champ vide par défaut');
ok((await box()).includes('(a + b) 31 000 Ar'), 'A. avant : 26 000 + 5 000 = 31 000');
await shot('01-retour-avant');
await dlg().getByLabel('Remise par pièce ROBE-RB12-M').fill('3000'); await p.waitForTimeout(250);
let bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 23 000 Ar'), 'A. articles 23 000 aussitôt');
ok(bx.includes('b. Frais de livraison') && bx.includes('(a + b) 28 000 Ar'), 'A. à payer par le client 28 000 (frais 5 000 inchangés)');
ok(bx.includes('Reste à verser par le livreur (frais compris) 28 000 Ar'), 'A. le livreur doit verser 28 000');
ok(await dlg().locator('table.return-lines s').count() === 1 && N(await dlg().locator('table.return-lines').innerText()).includes('26 000 Ar 23 000 Ar'), 'A. prix normal barré 26 000, prix après remise 23 000');
ok(await confirmBtn().isDisabled() && N(await confirmBtn().innerText()).includes('Indiquez le motif'), 'A. motif obligatoire : confirmation bloquée');
await dlg().getByLabel('Motif de la remise').fill('Prix promo accordé par la commerciale, oublié à la saisie'); await p.waitForTimeout(200);
ok(!(await confirmBtn().isDisabled()), 'A. motif saisi : confirmation possible');
await dlg().locator('table.return-lines').scrollIntoViewIfNeeded(); await shot('02-retour-remise-saisie');
await dlg().locator('.settle-box').scrollIntoViewIfNeeded(); await shot('03-retour-totaux');
await confirmBtn().click(); await p.waitForTimeout(1000);
let r = await state('oa');
ok(r.status === 'delivered' && r.rd.oa1 === 3000 && r.paid === 28000 && r.fee === 5000, `A. enregistré : remise 3 000, encaissé 28 000, frais 5 000 (${JSON.stringify({ s: r.status, rd: r.rd, paid: r.paid, fee: r.fee })})`);
ok(r.events.some((e) => N(e).includes('prix 26 000 Ar → 23 000 Ar par pièce') && N(e).includes('motif : Prix promo')), 'A. historique : ancien et nouveau prix + motif');
const j = await p.evaluate(() => window.__tsena.all('audit').filter((a) => /Prix corrigé au retour/.test(a.action || '')).map((a) => ({ who: a.userName || a.user || a.by, at: a.at, d: a.details })));
ok(j.length === 1 && j[0].at && j[0].who && j[0].who !== '—' && N(j[0].d || '').includes('26 000 Ar → 23 000 Ar'), `A. journal : qui, quand, ancien → nouveau prix (${JSON.stringify(j[0] || {})})`);
await p.goto(`${BASE}/#/commandes/oa`); await p.waitForTimeout(800);
let main = N(await p.locator('main').innerText());
ok(main.includes('Total 28 000 Ar'), 'A. fiche commande : total 28 000');
ok(main.includes('− 3 000 Ar') && main.includes('23 000 Ar'), 'A. fiche commande : ligne remise − 3 000, montant 23 000');
await shot('04-fiche-commande');

// B. « Préciser le choix du client » : 2 robes en choix, 1 gardée ; remise seulement sur la gardée.
await openReturn('ob');
t = N(await dlg().innerText());
ok(t.includes('Préciser le choix du client — C-N0290'), 'B. fenêtre « Préciser le choix du client »');
ok(await dlg().getByLabel('Remise par pièce ROBE-RB12-L').count() === 0 && t.includes('revient en stock : pas de remise'), 'B. aucune remise possible sur l’article qui revient en stock');
await dlg().getByLabel('Remise par pièce ROBE-RB12-M').fill('3000'); await p.waitForTimeout(250);
bx = await box();
ok(bx.includes('a. Articles (après le choix du client) 23 000 Ar') && bx.includes('(a + b) 28 000 Ar') && bx.includes('frais compris) 28 000 Ar'), 'B. 23 000 + 5 000 = 28 000, livreur 28 000');
await dlg().getByLabel('Motif de la remise').fill('Prix promo oublié'); await p.waitForTimeout(150);
await dlg().locator('table.return-lines').scrollIntoViewIfNeeded(); await shot('05-choix-remise');
await confirmBtn().click(); await p.waitForTimeout(1000);
r = await state('ob'); ok(r.rd.ob1 === 3000 && !r.rd.ob2 && r.paid === 28000, `B. enregistré : 28 000 (${JSON.stringify(r.rd)} ${r.paid})`);

// C. Remise plus grande que le prix : refusée.
await openReturn('oc');
await dlg().getByLabel('Remise par pièce ROBE-RB12-M').fill('30000'); await p.waitForTimeout(200);
t = N(await dlg().innerText());
ok(t.includes('entre 0 et le prix de l’article (26 000 Ar)') && await confirmBtn().isDisabled(), 'C. remise 30 000 > 26 000 : message et confirmation bloquée');
await dlg().getByRole('button', { name: 'Annuler' }).click(); await p.waitForTimeout(300);

// D. Remise déjà saisie à la commande : préremplie, comptée une seule fois, pas de motif demandé.
await openReturn('od');
ok((await dlg().getByLabel('Remise par pièce ROBE-RB12-M').inputValue()) === '3000', 'D. remise existante préremplie (3 000)');
bx = await box(); ok(bx.includes('(a + b) 28 000 Ar'), 'D. 28 000, pas 25 000 (pas comptée deux fois)');
ok(!N(await dlg().innerText()).includes('Motif de la remise') && !(await confirmBtn().isDisabled()), 'D. inchangée : pas de motif demandé');
await confirmBtn().click(); await p.waitForTimeout(1000);
r = await state('od'); ok(r.rd.od1 === 3000 && r.paid === 28000, `D. enregistré : remise 3 000 une fois, 28 000 (${JSON.stringify(r.rd)} ${r.paid})`);

// Partout : caisse du jour, compte du livreur, récapitulatif, bénéfice.
await p.goto(`${BASE}/#/caisse-du-jour`); await p.waitForTimeout(1300);
const stats = N((await p.locator('.stat').allInnerTexts()).join(' | '));
ok(stats.includes('Ventes en livraison (3) 69 000 Ar'), `caisse du jour : 3 × 23 000 = 69 000 (${stats.slice(0, 160)})`);
await p.locator('.stat-click').nth(2).click(); await p.waitForTimeout(400);
const det = N(await dlg().innerText()); ok(det.includes('Total (5 lignes) 69 000 Ar') && det.includes('Remise sur RB12') && !det.includes('article ?'), `caisse du jour, détail : total 69 000, ligne « Remise sur … » (${det.slice(det.indexOf('Heure'))})`);
await shot('06-caisse-detail'); await dlg().getByRole('button', { name: 'Fermer' }).last().click();
await p.goto(`${BASE}/#/recapitulatif`); await p.waitForTimeout(1500);
main = N(await p.locator('main').innerText());
ok(main.includes('Total des ventes 69 000'), 'récapitulatif : total des ventes 69 000');
ok(/Bénéfice brut 24 000/.test(main), `bénéfice brut : 69 000 − 3 × 15 000 = 24 000 (${(main.match(/Bénéfice brut[^A-Za-zé]{0,20}/) || [''])[0]})`);
await shot('07-recapitulatif');
await p.goto(`${BASE}/#/commandes`); await p.waitForTimeout(900);
await p.locator('main').getByText(/^À régler \(livreur\)/).first().click(); await p.waitForTimeout(700);
main = N(await p.locator('main').innerText());
ok((main.match(/28 000/g) || []).length >= 3, 'à régler (livreur) : 28 000 pour chacun des 3 colis');
await shot('08-a-regler-livreur');

// E. Autre rôle (Responsable avec règlement des livreurs) : remise visible mais non modifiable.
await p.evaluate(async () => { const t = window.__tsena; const hash = t.get('users', 'user-superadmin').passwordHash; const perms = t.get('roles', 'role-manager')?.permissions || [];
  await t.save('roles', { id: 'role-x', name: 'Responsable + livreurs', permissions: [...new Set([...perms, 'couriers.settle', 'orders.view', 'returns.manage'])] });
  await t.save('users', { id: 'u7', username: 'resp1', fullName: 'Responsable Test', roleId: 'role-x', active: true, passwordHash: hash, mustChangePassword: false }); });
await logout(); await login('resp1');
await openReturn('oe');
t = N(await dlg().innerText());
ok(await dlg().getByLabel('Remise par pièce ROBE-RB12-M').count() === 0, 'E. pas de champ remise pour un autre rôle que l’Administrateur');
ok((await box()).includes('(a + b) 31 000 Ar'), 'E. prix normal 31 000 (rien changé)');
await dlg().getByRole('button', { name: 'Annuler' }).click();
await b.close();
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT OK');
process.exit(fail ? 1 : 0);
