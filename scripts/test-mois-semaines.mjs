// Récapitulatifs → Mois : de la semaine du … à la semaine du … (choisies), totaux = somme exacte des semaines.
// Contrôle : semaines du 30/11 au 26/12/2026 = ventes 18 780 500, dépenses 8 956 000, à verser 9 824 500 Ar.
// Usage : node scripts/test-mois-semaines.mjs [largeur]   (BASE, SHOTS facultatifs)
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'http://localhost:5173';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/t';
const W = Number(process.argv[2] || 1280);
const tag = W < 600 ? 'tel' : 'pc';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 844 : 1000 }, timezoneId: 'Indian/Antananarivo', deviceScaleFactor: 2, isMobile: W < 600, hasTouch: W < 600, acceptDownloads: true });
const p = await ctx.newPage();
p.on('pageerror', (e) => { console.log('ERR', e.message); fail++; });
const N = (t) => t.replace(/[  ]/g, ' ').replace(/\s+/g, ' ');
const shot = (n) => p.screenshot({ path: `${SHOTS}/${tag}-mois-${n}.png`, fullPage: false });
const login = async (u) => { await p.goto(BASE + '/'); await p.waitForTimeout(700); await p.getByLabel("Nom d'utilisateur").fill(u); await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const later = p.getByRole('button', { name: 'Continuer sans rien changer' }); if (await later.count()) await later.click(); await p.waitForTimeout(400); };
await login('super-adm');

// Données : une vente sur place par semaine (1 pièce, coût 1 000 000), dépenses de la caisse commune, une dépense MVola,
// une vente un dimanche (hors semaine lun. → sam., comme le versement), deux semaines versées, la semaine en cours.
await p.evaluate(async () => {
  const t = window.__tsena;
  const at = (d, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00+03:00`).toISOString();
  await t.save('categories', [{ id: 'pg1', name: 'PYJAMAS' }, { id: 'pg2', name: 'SANDALE' }]);
  await t.save('products', [{ id: 'p1', code: 'PY', name: 'Pyjama', categoryId: 'pg1', priceRetail: 1, active: true }, { id: 'p2', code: 'SD', name: 'Sandale', categoryId: 'pg2', priceRetail: 1, active: true }]);
  await t.save('variants', [{ id: 'v1', productId: 'p1', sku: 'PY-1', costAvg: 1000000, active: true }, { id: 'v2', productId: 'p2', sku: 'SD-1', costAvg: 1000000, active: true }]);
  const sale = (id, d, price, v = 'v1') => ({ id, number: `V-${id}`, kind: 'order', channel: 'shop', status: 'delivered', createdAt: at(d), createdByName: 'Hery', lines: [{ id: 'l', variantId: v, qty: 1, qtyKept: 1, unitPrice: price }], payments: [{ id: 'pay', method: 'cash', amount: price, at: at(d), receivedBy: 'shop' }], discount: 0, deliveryFee: 0 });
  await t.save('orders', [sale('a', '2026-12-01', 4200000), sale('b', '2026-12-09', 5100500, 'v2'), sale('c', '2026-12-15', 4980000), sale('d', '2026-12-26', 4500000, 'v2'),
    sale('dim', '2026-12-06', 1000000), sale('cur', '2026-12-28', 300000)]);
  await t.save('financeCategories', [{ id: 'fc-loyer', kind: 'expense', name: 'Loyer', active: true }, { id: 'fc-sal', kind: 'expense', name: 'Salaires', active: true }, { id: 'fc-carb', kind: 'expense', name: 'Carburant', active: true }]);
  const ex = (id, d, amount, cat, account = 'cash') => ({ id, at: at(d, 15), account, amount: -amount, type: 'expense', categoryId: cat, label: `Dépense ${id}`, userName: 'Gérant' });
  await t.save('cashMoves', [ex('e1', '2026-12-02', 2000000, 'fc-loyer'), ex('e2', '2026-12-10', 2456000, 'fc-sal'), ex('e3', '2026-12-16', 2300000, 'fc-sal'), ex('e4', '2026-12-22', 1200000, 'fc-carb'), ex('e5', '2026-12-24', 1000000, 'fc-carb'),
    ex('mv', '2026-12-17', 500000, 'fc-carb', 'mvola'), ex('cur', '2026-12-28', 100000, 'fc-carb')]);
  await t.save('payouts', [
    { id: 'po_2026-11-30', weekStart: '2026-11-30', weekEnd: '2026-12-05', sales: 4200000, expenses: 2000000, expected: 2200000, amount: 2200000, account: 'cash', gap: 0, status: 'paid', at: at('2026-12-05', 18), byName: 'Gérant' },
    { id: 'po_2026-12-07', weekStart: '2026-12-07', weekEnd: '2026-12-12', sales: 5100500, expenses: 2456000, expected: 2644500, amount: 2600000, account: 'cash', gap: -44500, status: 'paid', at: at('2026-12-12', 18), byName: 'Gérant' },
  ]);
});
const snapshot = () => p.evaluate(() => JSON.stringify(['orders', 'cashMoves', 'payouts'].map((t) => window.__tsena.all(t).map((r) => ({ ...r, updatedAt: 0, _v: 0, _f: 0 })).sort((a, b) => a.id.localeCompare(b.id)))));
const before = await snapshot();

await p.goto(`${BASE}/#/recapitulatif`); await p.waitForTimeout(900);
await p.getByRole('button', { name: 'Mois', exact: true }).click(); await p.waitForTimeout(600);
const main = async () => N(await p.locator('main').innerText());
let t = await main();
ok(t.includes('Première semaine') && t.includes('Dernière semaine'), 'Mois : deux listes « Première semaine » et « Dernière semaine »');
ok(t.includes('Du lundi 30/11/2026 au samedi 02/01/2027') && t.includes('5 semaines'), 'par défaut : semaine du 30/11 (contient le 1er décembre) → semaine en cours, 5 semaines');
ok(t.includes('provisoire'), 'semaine en cours marquée provisoire');
await p.getByLabel('Dernière semaine').selectOption('2026-12-21'); await p.waitForTimeout(400);
t = await main();
ok(t.includes('Du lundi 30/11/2026 au samedi 26/12/2026') && t.includes('4 semaines'), 'période exacte et nombre de semaines (30/11 → 26/12 : 4)');
const stat = async (label) => N(await p.locator('.month-totals .stat', { hasText: label }).first().innerText());
ok((await stat('Ventes')).includes('18 780 500 Ar'), 'CONTRÔLE ventes 18 780 500 Ar');
ok((await stat('Dépenses')).includes('8 956 000 Ar'), 'CONTRÔLE dépenses 8 956 000 Ar');
const pay = N(await p.locator('.month-payout').innerText());
ok(pay.includes('À verser (ventes − dépenses) 9 824 500 Ar'), 'CONTRÔLE à verser 9 824 500 Ar');
ok(pay.includes('Remis au patron 4 800 000 Ar') && pay.includes('− 44 500 Ar'), 'remis au patron 4 800 000, écart − 44 500 (séparés du bénéfice)');
ok((await stat('Bénéfice')).includes('5 324 500 Ar'), 'bénéfice = 18 780 500 − 4 × 1 000 000 − (8 956 000 + 500 000 MVola) = 5 324 500');
ok(!t.includes('provisoire'), 'semaines terminées : pas de mention provisoire');
const rows = await p.locator('table.month-weeks tbody tr').allInnerTexts();
ok(rows.length === 5, `4 semaines + Total (${rows.length})`);
ok(N(rows[0]).includes('30/11/2026 → 05/12/2026') && N(rows[0]).includes('4 200 000 Ar') && N(rows[0]).includes('Versée'), 'semaine 30/11 : 4 200 000, Versée (vente du dimanche 06/12 non comptée, comme le versement)');
ok(N(rows[1]).includes('2 644 500 Ar') && N(rows[1]).includes('2 600 000 Ar'), 'semaine 07/12 : à verser 2 644 500, remis 2 600 000');
ok(N(rows[3]).includes('À verser') && N(rows[3]).includes('2 300 000 Ar'), 'semaine 21/12 : à verser 2 300 000, état À verser');
const tot = N(rows[4]); ok(tot.includes('18 780 500') && tot.includes('8 956 000') && tot.includes('9 824 500') && tot.includes('4 800 000'), 'ligne Total = somme des semaines');
const cats = N(await p.locator('.card', { hasText: 'Dépenses par catégorie' }).last().innerText());
ok(cats.includes('Salaires 4 756 000 Ar') && cats.includes('Carburant 2 200 000 Ar') && cats.includes('Loyer 2 000 000 Ar') && cats.includes('Total 8 956 000 Ar'), 'dépenses par catégorie sur la période (caisse commune)');
ok(t.includes('coût des articles vendus 4 000 000 Ar'), 'écran : coût des articles vendus affiché dans le calcul du bénéfice');
// WhatsApp : aperçu avant envoi, message = chiffres de l'écran.
const wa = p.getByRole('link', { name: 'Envoyer par WhatsApp' });
await wa.click(); await p.waitForTimeout(300);
const pre = await p.locator('pre[aria-label="Aperçu du message"]').innerText();
ok(pre.length > 0, '1er clic : l’aperçu s’affiche (rien n’est envoyé)');
const href = await wa.getAttribute('href');
ok(href.startsWith('https://wa.me/?text=') && decodeURIComponent(href.slice('https://wa.me/?text='.length)) === pre, 'lien WhatsApp sans numéro (choix du contact ou du groupe), texte = aperçu');
const P = N(pre);
ok(P.includes('*Récapitulatif — Mois*') && P.includes('Du lundi 30/11/2026 au samedi 26/12/2026 · 4 semaines'), 'message : « Mois », période exacte, 4 semaines');
ok(P.includes('*VENTES : 18 780 500 Ar*') && P.includes('*DÉPENSES : 8 956 000 Ar*') && P.includes('*BÉNÉFICE : 5 324 500 Ar*'), 'message : ventes, dépenses, bénéfice en gras (= écran)');
ok(P.includes('− Coût des articles vendus : 4 000 000 Ar') && P.includes('− Dépenses (toutes, caisse et Mobile Money) : 9 456 000 Ar') && P.includes('= *Bénéfice : 5 324 500 Ar*'), 'message : calcul du bénéfice avec le coût des articles');
ok(P.includes('• À verser (ventes − dépenses) : 9 824 500 Ar') && P.includes('• Remis au patron : 4 800 000 Ar (2/4 semaines versées)'), 'message : à verser et remis, à part');
ok(P.includes('• 30/11 → 05/12 : ventes 4 200 000 Ar, dépenses 2 000 000 Ar, bénéfice 1 200 000 Ar') && P.includes('• 21/12 → 26/12 : ventes 4 500 000 Ar'), 'message : une ligne par semaine');
ok(P.includes('• Salaires : 4 756 000 Ar') && P.includes('*Total des dépenses : 8 956 000 Ar*'), 'message : dépenses par catégorie et total');
ok(!P.includes('PROVISOIRE'), 'message : pas « provisoire » quand toutes les semaines sont terminées');
const fs = await import('fs'); fs.writeFileSync(`${SHOTS}/${tag}-mois-message.txt`, pre);
await p.locator('.month-share').scrollIntoViewIfNeeded(); await shot('04-whatsapp');
await shot('01-totaux');
await p.locator('table.month-weeks').scrollIntoViewIfNeeded(); await shot('02-semaines');

// Enregistrer, rouvrir, modifier, chevauchement, supprimer.
await p.getByRole('button', { name: 'Enregistrer ce mois' }).click(); await p.waitForTimeout(300);
await p.getByRole('dialog').getByLabel('Nom').fill('Décembre 2026'); await p.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(600);
ok((await p.getByLabel('Mois enregistrés').inputValue()).startsWith('month_') && (await main()).includes('« Décembre 2026 »'), 'mois enregistré « Décembre 2026 »');
await p.getByLabel('Dernière semaine').selectOption('2026-12-28'); await p.waitForTimeout(300);
ok((await main()).includes('5 semaines') && (await main()).includes('provisoire'), 'modifier : jusqu’à la semaine du 28/12 (5 semaines, provisoire)');
{ const P2 = N(await p.locator('pre[aria-label="Aperçu du message"]').innerText());
  ok(P2.includes('⚠️ *PROVISOIRE : la semaine du 28/12 au 02/01 est en cours') && P2.includes('• 28/12 → 02/01 *(PROVISOIRE, en cours)*') && P2.includes('*VENTES : 19 080 500 Ar*'), 'message : « provisoire » en haut et sur la semaine en cours'); }
await p.getByRole('button', { name: 'Enregistrer les modifications' }).click(); await p.waitForTimeout(300);
await p.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(600);
const saved = await p.evaluate(() => window.__tsena.all('settings').filter((s) => s.kind === 'monthPeriod').map((s) => [s.name, s.first, s.last]));
ok(JSON.stringify(saved) === JSON.stringify([['Décembre 2026', '2026-11-30', '2026-12-28']]), `modification enregistrée (${JSON.stringify(saved)})`);
await p.getByLabel('Première semaine').selectOption('2026-12-21'); await p.waitForTimeout(300);
await p.getByRole('button', { name: 'Enregistrer comme nouveau' }).click(); await p.waitForTimeout(300);
const dtext = N(await p.getByRole('dialog').innerText());
ok(dtext.includes('Déjà dans un autre mois enregistré : « Décembre 2026 »'), 'chevauchement signalé (sans bloquer)');
await p.getByRole('dialog').getByLabel('Nom').fill('Fin d’année'); await p.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(600);
t = await main(); ok(t.includes('déjà dans « Décembre 2026 »') && t.includes('pas bloquant'), 'avertissement de chevauchement à l’écran');
await shot('03-chevauchement');
await p.getByRole('button', { name: 'Supprimer' }).click(); await p.waitForTimeout(300);
await p.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click(); await p.waitForTimeout(600);
ok(await p.evaluate(() => window.__tsena.all('settings').filter((s) => s.kind === 'monthPeriod').length) === 1, 'suppression : il reste « Décembre 2026 »');
await p.getByLabel('Mois enregistrés').selectOption({ label: 'Décembre 2026 (5 sem.)' }); await p.waitForTimeout(400);
ok((await main()).includes('Du lundi 30/11/2026 au samedi 02/01/2027'), 'rouvrir « Décembre 2026 »');

// Excel et impression.
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Excel' }).click()]);
ok(dl.suggestedFilename() === 'Decembre_2026.xlsx', `export Excel (${dl.suggestedFilename()})`);
await p.getByRole('button', { name: 'Imprimer / PDF' }).click(); await p.waitForTimeout(600);
const pv = N(await p.getByRole('dialog').locator('.ticket-preview').innerText()); ok(pv.toUpperCase().includes('RÉCAPITULATIF - DÉCEMBRE 2026') && pv.includes('19 080 500') && pv.includes('provisoire'), 'impression : document du mois (aperçu)');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);

// Clic sur une semaine → vue Semaine.
await p.getByLabel('Dernière semaine').selectOption('2026-12-21'); await p.waitForTimeout(300);
await p.locator('table.month-weeks tbody tr').nth(1).click(); await p.waitForTimeout(800);
t = await main(); ok(t.includes('Du 07/12/2026 au') && (await p.getByRole('button', { name: 'Semaine (lun. → sam.)' }).getAttribute('aria-pressed')) === 'true', 'clic sur une semaine : la semaine du 07/12 s’ouvre');

ok((await snapshot()) === before, 'affichage seulement : ventes, dépenses et versements inchangés');

// Rôle sans « voir les prix d'achat » : pas de bénéfice.
await p.evaluate(async () => { const t = window.__tsena; const hash = t.get('users', 'user-superadmin').passwordHash;
  await t.save('roles', { id: 'role-r', name: 'Lecteur rapports', permissions: ['reports.view', 'treasury.view'] });
  await t.save('users', { id: 'u9', username: 'lecteur', fullName: 'Lecteur', roleId: 'role-r', active: true, passwordHash: hash, mustChangePassword: false }); });
await p.goto(`${BASE}/#/compte`); await p.waitForTimeout(500); await p.locator('main').getByRole('button', { name: 'Se déconnecter' }).click(); await p.waitForTimeout(500);
await login('lecteur');
await p.goto(`${BASE}/#/recapitulatif`); await p.waitForTimeout(900);
await p.getByRole('button', { name: 'Mois', exact: true }).click(); await p.waitForTimeout(500);
await p.getByLabel('Dernière semaine').selectOption('2026-12-21'); await p.waitForTimeout(300);
t = await main();
ok(!t.includes('Bénéfice') && t.includes('18 780 500') && t.includes('9 824 500'), 'sans le droit « voir les prix d’achat » : pas de bénéfice, mêmes ventes / à verser');
await p.getByRole('button', { name: 'Voir l’aperçu' }).click(); await p.waitForTimeout(200);
{ const P3 = N(await p.locator('pre[aria-label="Aperçu du message"]').innerText());
  ok(!/b[ée]n[ée]fice|co[uû]t/i.test(P3) && P3.includes('*VENTES : 18 780 500 Ar*') && P3.includes('9 824 500 Ar'), 'message sans le droit « prix d’achat » : ni bénéfice ni coût'); }
await p.locator('.month-share').scrollIntoViewIfNeeded(); await shot('05-whatsapp-sans-cout');
await b.close();
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT OK');
process.exit(fail ? 1 : 0);
