// Dépense « payée par le patron (hors caisse) » dans une semaine déjà versée (21 → 26/12/2026).
// Contrôle : + 100 000 Ar payés par le patron ⇒ bénéfice − 100 000 ; versement, à verser, écart et soldes inchangés.
// Usage : node scripts/test-depense-patron.mjs [largeur]   (BASE, SHOTS facultatifs)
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
const shot = (n) => p.screenshot({ path: `${SHOTS}/${tag}-patron-${n}.png` });
const main = async () => N(await p.locator('main').innerText());
const login = async (u) => { await p.goto(BASE + '/'); await p.waitForTimeout(700); await p.getByLabel("Nom d'utilisateur").fill(u); await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const later = p.getByRole('button', { name: 'Continuer sans rien changer' }); if (await later.count()) await later.click(); await p.waitForTimeout(400); };
await login('super-adm');

await p.evaluate(async () => {
  const t = window.__tsena;
  const at = (d, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00+03:00`).toISOString();
  await t.save('categories', [{ id: 'pg1', name: 'PYJAMAS' }]);
  await t.save('products', [{ id: 'p1', code: 'PY', name: 'Pyjama', categoryId: 'pg1', priceRetail: 1, active: true }]);
  await t.save('variants', [{ id: 'v1', productId: 'p1', sku: 'PY-1', costAvg: 1000000, active: true }]);
  const sale = (id, d, price) => ({ id, number: `V-${id}`, kind: 'order', channel: 'shop', status: 'delivered', createdAt: at(d), createdByName: 'Hery', lines: [{ id: 'l', variantId: 'v1', qty: 1, qtyKept: 1, unitPrice: price }], payments: [{ id: 'pay', method: 'cash', amount: price, at: at(d), receivedBy: 'shop' }], discount: 0, deliveryFee: 0 });
  await t.save('orders', [sale('d', '2026-12-23', 4500000)]);
  await t.save('financeCategories', [{ id: 'fc-carb', kind: 'expense', name: 'Carburant', active: true }, { id: 'fc-rep', kind: 'expense', name: 'Réparations', active: true }]);
  const ex = (id, d, amount, cat) => ({ id, at: at(d, 15), account: 'cash', amount: -amount, type: 'expense', categoryId: cat, label: `Dépense ${id}`, userName: 'Gérant' });
  await t.save('cashMoves', [ex('e4', '2026-12-22', 2100000, 'fc-carb'), ex('e5', '2026-12-24', 100000, 'fc-carb')]);
  await t.save('payouts', [{ id: 'po_2026-12-21', weekStart: '2026-12-21', weekEnd: '2026-12-26', sales: 4500000, expenses: 2200000, expected: 2300000, amount: 2250000, account: 'cash', gap: -50000, status: 'paid', at: at('2026-12-26', 18), byName: 'Gérant' }]);
});
const snapshot = () => p.evaluate(() => JSON.stringify(['orders', 'cashMoves', 'payouts'].map((t) => window.__tsena.all(t).map((r) => ({ ...r, updatedAt: 0, _v: 0, _f: 0 })).sort((a, b) => a.id.localeCompare(b.id)))));
const before = await snapshot();

// Relevés avant : soldes (Trésorerie), versement de la semaine, Mois, Rapport au patron, Caisse du jour.
const treasury = async () => { await p.goto(`${BASE}/#/tresorerie`); await p.waitForTimeout(900); return N((await p.locator('.stat').allInnerTexts()).join(' | ')); };
const week = async () => { await p.goto(`${BASE}/#/recapitulatif`); await p.waitForTimeout(800); await p.getByRole('button', { name: 'Semaine (lun. → sam.)' }).click(); await p.waitForTimeout(500);
  return { payout: N(await p.locator('.payout-card').innerText()), grid: N(await p.locator('.card', { hasText: 'Tableau de la semaine' }).first().innerText()) }; };
const month = async () => { await p.goto(`${BASE}/#/recapitulatif`); await p.waitForTimeout(800); await p.getByRole('button', { name: 'Mois', exact: true }).click(); await p.waitForTimeout(400);
  await p.getByLabel('Première semaine').selectOption('2026-12-21'); await p.getByLabel('Dernière semaine').selectOption('2026-12-21'); await p.waitForTimeout(400); return main(); };
const benStat = async () => N(await p.locator('.month-totals .stat', { hasText: 'Bénéfice' }).innerText());
const boss = async () => { await p.goto(`${BASE}/#/rapports/patron?p=week&a=2026-12-23`); await p.waitForTimeout(1200); return main(); };
const daycash = async () => { await p.goto(`${BASE}/#/caisse-du-jour`); await p.waitForTimeout(1000); return N((await p.locator('.stat').allInnerTexts()).join(' | ')); };
const T0 = await treasury(); const W0 = await week(); const M0 = await month(); const BEN0 = await benStat(); const B0 = await boss(); const D0 = await daycash();
ok(W0.payout.includes('Montant à verser 2 300 000 Ar') && W0.payout.includes('2 250 000 Ar') && W0.payout.includes('50 000 Ar'), 'avant : à verser 2 300 000, remis 2 250 000, écart − 50 000');
ok(BEN0.includes('1 300 000 Ar'), 'avant : bénéfice (semaine 21/12) 1 300 000 = 4 500 000 − 1 000 000 − 2 200 000');

// 1) Dépense normale dans la semaine versée : toujours bloquée.
await p.goto(`${BASE}/#/depenses/liste`); await p.waitForTimeout(700);
await p.getByRole('button', { name: 'Ajouter une dépense' }).click(); await p.waitForTimeout(400);
const dlg = p.getByRole('dialog');
await dlg.getByLabel('Catégorie').selectOption('fc-rep').catch(async () => { await dlg.getByLabel('Catégorie').click(); await p.getByRole('option', { name: 'Réparations', exact: true }).click(); });
await dlg.getByLabel('Montant (Ar)').fill('100000');
await dlg.getByLabel('Date').fill('2026-12-23');
await p.waitForTimeout(300);
const dt = N(await dlg.innerText());
const saveBtn = dlg.getByRole('button', { name: /Enregistrer/ }).last();
const blocked = dt.includes('versée') || dt.includes('clôturée') || (await saveBtn.isDisabled());
if (!blocked) { await saveBtn.click(); await p.waitForTimeout(600); }
const normalSaved = await p.evaluate(() => window.__tsena.all('cashMoves').some((m) => m.categoryId === 'fc-rep'));
ok(!normalSaved, 'dépense normale datée dans la semaine versée : refusée (comme avant)');
if (await p.getByRole('dialog').count()) await p.keyboard.press('Escape');
await p.waitForTimeout(300);

// 2) Dépense payée par le patron : autorisée, avec avertissement de doublon (même montant, même catégorie).
await p.goto(`${BASE}/#/depenses/patron`); await p.waitForTimeout(700);
await shot('01-onglet');
await p.getByRole('button', { name: 'Dépense payée par le patron' }).click(); await p.waitForTimeout(300);
const f = p.getByRole('dialog');
await f.getByLabel('Date de la dépense').fill('2026-12-23');
await f.getByLabel('Montant (Ar)').fill('100000');
await f.getByLabel('Catégorie').selectOption('fc-carb').catch(async () => { await f.getByLabel('Catégorie').click(); await p.getByRole('option', { name: 'Carburant', exact: true }).click(); });
await p.waitForTimeout(200);
let ft = N(await f.innerText());
ok(ft.includes('Doublon possible') && ft.includes('dépense de la caisse du 24/12/2026'), 'avertissement : même montant et même catégorie dans la semaine (sans bloquer)');
ok(ft.includes('Semaine déjà versée au patron') && ft.includes('le versement et la clôture ne changent pas'), 'semaine versée : autorisé pour ce type, clôture conservée');
ok(await f.getByRole('button', { name: 'Enregistrer' }).isDisabled(), 'description et motif obligatoires');
await f.getByLabel('Description').fill('Carburant groupe électrogène');
await f.getByLabel('Motif', { exact: true }).fill('Oubliée dans la semaine du 21/12, payée par le patron');
await shot('02-formulaire');
await f.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(800);
const be = await p.evaluate(() => window.__tsena.all('settings').filter((s) => s.kind === 'bossExpense'));
ok(be.length === 1 && be[0].amount === 100000 && be[0].reason.includes('Oubliée'), 'enregistrée (100 000, motif)');
ok((await main()).includes('Carburant groupe électrogène') && (await main()).includes('semaine versée'), 'liste : la dépense, badge « semaine versée »');
await shot('03-liste');

// 3) Effets : bénéfice − 100 000 partout ; versement, à verser, écart, soldes, caisse du jour inchangés.
const T1 = await treasury(); ok(T1 === T0, 'soldes (caisse, MVola, Orange, Airtel, banque) inchangés');
const D1 = await daycash(); ok(D1 === D0, 'Caisse du jour inchangée');
const W1 = await week(); ok(W1.payout === W0.payout, 'versement de la semaine : à verser, remis, écart inchangés ; semaine toujours clôturée');
ok(W1.grid.includes('Dépenses payées par le patron') && W1.grid.includes('− 100 000 Ar') && W1.grid.includes('Reste (ventes − dépenses de la caisse) ') , 'tableau de la semaine : ligne « payées par le patron », reste inchangé');
ok(/Bénéfice net \(après les dépenses payées par le patron\).*1 200 000 Ar/.test(W1.grid), 'tableau de la semaine : bénéfice net 1 200 000 (− 100 000)');
{ const g = p.locator('.card', { hasText: 'Tableau de la semaine' }).first(); await g.locator('tr.boss-row').scrollIntoViewIfNeeded(); await g.locator('.table-wrap').first().evaluate((el) => { el.scrollLeft = el.scrollWidth; const s = el.querySelector('.table-scroll, div'); if (s) s.scrollLeft = s.scrollWidth; }); await p.waitForTimeout(200); await shot('04-semaine'); }
const M1 = await month();
ok((await benStat()).includes('1 200 000 Ar'), 'Mois : bénéfice 1 200 000 (− 100 000)');
ok(N(await p.locator('.month-totals .stat', { hasText: 'Dépenses de la caisse' }).innerText()).includes('2 200 000 Ar') && N(await p.locator('.month-totals .stat', { hasText: 'payées par le patron' }).innerText()).includes('100 000 Ar') && M1.includes('Total des dépenses : 2 300 000 Ar'), 'Mois : dépenses de la caisse 2 200 000, payées par le patron 100 000, total 2 300 000');
const pay = N(await p.locator('.month-payout').innerText());
ok(pay.includes('À verser (ventes − dépenses) 2 300 000 Ar') && pay.includes('Remis au patron 2 250 000 Ar') && pay.includes('− 50 000 Ar'), 'Mois : à verser 2 300 000 (caisse seulement), remis 2 250 000, écart − 50 000 inchangés');
ok(M1.includes('Dépenses de la caisse par catégorie') && M1.includes('Total des dépenses (caisse + patron) 2 300 000 Ar'), 'Mois : catégories de la caisse et du patron');
await shot('05-mois');
await p.getByRole('link', { name: 'Envoyer par WhatsApp' }).click(); await p.waitForTimeout(300);
const wa = N(await p.locator('pre[aria-label="Aperçu du message"]').innerText());
ok(wa.includes('*DÉPENSES DE LA CAISSE : 2 200 000 Ar*') && wa.includes('*DÉPENSES PAYÉES PAR LE PATRON : 100 000 Ar*') && wa.includes('*TOTAL DES DÉPENSES : 2 300 000 Ar*') && wa.includes('*BÉNÉFICE : 1 200 000 Ar*'), 'WhatsApp : trois lignes de dépenses séparées, bénéfice 1 200 000');
ok(wa.includes('• À verser (ventes − dépenses de la caisse) : 2 300 000 Ar') && wa.includes('*Dépenses payées par le patron (hors caisse), par catégorie*') && wa.includes('• Carburant : 100 000 Ar'), 'WhatsApp : à verser = ventes − caisse ; catégories du patron');
await p.locator('.month-share').scrollIntoViewIfNeeded(); await shot('06-whatsapp');
const B1 = await boss();
const net = (t) => (t.match(/Bénéfice net ([−-]? ?[\d  ]+) Ar/) || [])[1];
ok(net(B0) && net(B1) && Number(net(B0).replace(/\D/g, '')) - Number(net(B1).replace(/\D/g, '')) === 100000, `Rapport au patron : bénéfice net − 100 000 (${net(B0)} → ${net(B1)})`);
await p.goto(`${BASE}/#/rapports/resultat`); await p.waitForTimeout(1000);
ok((await p.evaluate(() => document.body.innerText)).length > 0, 'Bénéfice et perte : s’ouvre');

// 4) Correction et suppression avec motif ; journal.
await p.goto(`${BASE}/#/depenses/patron`); await p.waitForTimeout(700);
await p.getByRole('button', { name: 'Corriger' }).click(); await p.waitForTimeout(300);
const ed = p.getByRole('dialog');
await ed.getByLabel('Montant (Ar)').fill('120000');
ok(await ed.getByRole('button', { name: 'Enregistrer la correction' }).isDisabled(), 'correction : motif de la correction obligatoire');
await ed.getByLabel('Motif de la correction').fill('Montant du reçu : 120 000'); await ed.getByRole('button', { name: 'Enregistrer la correction' }).click(); await p.waitForTimeout(600);
ok(await p.evaluate(() => window.__tsena.all('settings').find((s) => s.kind === 'bossExpense').amount) === 120000, 'corrigée : 120 000');
await p.getByRole('button', { name: 'Supprimer' }).click(); await p.waitForTimeout(300);
const dd = p.getByRole('dialog');
ok(await dd.getByRole('button', { name: 'Supprimer' }).isDisabled(), 'suppression : motif obligatoire');
await dd.getByLabel('Motif de la suppression').fill('Doublon'); await dd.getByRole('button', { name: 'Supprimer' }).click(); await p.waitForTimeout(600);
ok(await p.evaluate(() => window.__tsena.all('settings').filter((s) => s.kind === 'bossExpense').length) === 0, 'supprimée');
const aud = await p.evaluate(() => window.__tsena.all('audit').filter((a) => /patron/i.test(a.action || '')).map((a) => [a.action, a.userName, a.at ? 1 : 0, a.details]));
ok(aud.length === 3 && aud.every((a) => a[1] && a[2]) && aud.some((a) => /100 000 Ar.*→.*120 000 Ar/.test(N(a[3] || ''))), `journal : ajout, correction (ancien → nouveau), suppression, avec qui et quand (${aud.length})`);
await month(); ok((await benStat()).includes('1 300 000 Ar'), 'après suppression : bénéfice revenu à 1 300 000');
ok((await snapshot()) === before, 'aucune donnée existante modifiée (ventes, dépenses de la caisse, versements)');

// 5) Autre rôle (dépenses mais pas Administrateur) : pas de saisie.
await p.evaluate(async () => { const t = window.__tsena; const hash = t.get('users', 'user-superadmin').passwordHash;
  await t.save('roles', { id: 'role-d', name: 'Dépenses', permissions: ['expenses.manage', 'treasury.view'] });
  await t.save('users', { id: 'u8', username: 'compta', fullName: 'Compta', roleId: 'role-d', active: true, passwordHash: hash, mustChangePassword: false }); });
await p.goto(`${BASE}/#/compte`); await p.waitForTimeout(500); await p.locator('main').getByRole('button', { name: 'Se déconnecter' }).click(); await p.waitForTimeout(500);
await login('compta');
await p.goto(`${BASE}/#/depenses/patron`); await p.waitForTimeout(700);
ok(await p.getByRole('button', { name: 'Dépense payée par le patron' }).count() === 0 && (await main()).includes('réservées à l’Administrateur / Gérant'), 'autre rôle : pas de saisie (réservé à l’Administrateur / Gérant)');
await b.close();
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT OK');
process.exit(fail ? 1 : 0);
