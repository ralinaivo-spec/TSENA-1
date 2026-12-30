// Dépenses habituelles : boutons dans « Nouvelle dépense », suggestions de libellés, « Saisie rapide du jour »,
// « déjà saisie », épingler / masquer / ajouter. Rien n'est enregistré automatiquement.
// Usage : node scripts/test-depenses-habituelles.mjs [largeur]   (BASE, SHOTS facultatifs)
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
const shot = (n) => p.screenshot({ path: `${SHOTS}/${tag}-habit-${n}.png` });
await p.goto(BASE + '/'); await p.waitForTimeout(700); await p.getByLabel("Nom d'utilisateur").fill('super-adm'); await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
{ const later = p.getByRole('button', { name: 'Continuer sans rien changer' }); if (await later.count()) await later.click(); await p.waitForTimeout(400); }

const today = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
await p.evaluate(async (today) => {
  const t = window.__tsena;
  const day = (n, h = 12) => { const d = new Date(`${today}T${String(h).padStart(2, '0')}:00:00+03:00`); d.setDate(d.getDate() - n); return d.toISOString(); };
  await t.save('financeCategories', [{ id: 'fc-sak', kind: 'expense', name: 'Sakafo', active: true }, { id: 'fc-tr', kind: 'expense', name: 'Transport', active: true }, { id: 'fc-cr', kind: 'expense', name: 'Crédit téléphone', active: true }, { id: 'fc-div', kind: 'expense', name: 'Divers', active: true }, { id: 'fc-loy', kind: 'expense', name: 'Loyer', active: true }]);
  const ex = (id, n, amount, cat, label, extra = {}) => ({ id, at: day(n), account: 'cash', amount: -amount, type: 'expense', categoryId: cat, typeId: 'et-courante', label, userName: 'Hery', ...extra });
  const rows = [
    ex('s1', 10, 20000, 'fc-sak', 'Sakafo antoandro'), ex('s2', 8, 22000, 'fc-sak', 'sakafo ANTOANDRO'), ex('s3', 6, 24000, 'fc-sak', 'Sakafo antoandro'), ex('s4', 4, 25000, 'fc-sak', 'Sakafo antoandro'), ex('s5', 2, 25000, 'fc-sak', 'Sakafo antoandro'),
    ex('s6', 0, 25000, 'fc-sak', 'Sakafo antoandro'), // déjà saisie aujourd'hui
    ex('t1', 9, 8000, 'fc-tr', 'Frais taxi'), ex('t2', 5, 9000, 'fc-tr', 'Frais taxi'), ex('t3', 3, 10000, 'fc-tr', 'Frais taxi'),
    ex('c1', 12, 5000, 'fc-cr', 'Crédit Telma', { account: 'mvola' }), ex('c2', 7, 5000, 'fc-cr', 'Crédit Telma', { account: 'mvola' }), ex('c3', 1, 5000, 'fc-cr', 'Crédit Telma', { account: 'mvola' }),
    ex('a1', 20, 200000, 'fc-div', 'Avance salaire Hery'), ex('a2', 5, 250000, 'fc-div', 'Avance salaire Hery'),
    ...['Savon', 'Eau', 'Ampoule', 'Scotch', 'Sachets', 'Stylo', 'Balai', 'Bougie', 'Ficelle'].map((l, i) => ex(`d${i}`, 15 + i, 1000 + i, 'fc-div', l)),
    ex('l1', 20, 300000, 'fc-loy', 'Loyer', { recurringId: 'r1', typeId: 'et-fixe' }), ex('l2', 50, 300000, 'fc-loy', 'Loyer', { recurringId: 'r1', typeId: 'et-fixe' }),
    ex('v1', 3, 500, 'fc-div', 'Frais de retrait MVola', { transferId: 'tx1' }),
    ...Array.from({ length: 10 }, (_, i) => ex(`o${i}`, 70 + i, 3000, 'fc-div', 'Ancien libellé')),
  ];
  await t.save('cashMoves', rows);
  await t.save('settings', { id: 'bossexp_x', kind: 'bossExpense', at: day(2), amount: 100000, categoryId: 'fc-div', label: 'Payée par le patron X', reason: 'test' });
}, today);
const ids = () => p.evaluate(() => window.__tsena.all('cashMoves').map((m) => m.id).sort().join(','));
const snapshot = () => p.evaluate(() => JSON.stringify(window.__tsena.all('cashMoves').map((r) => ({ ...r, updatedAt: 0, _v: 0, _f: 0 })).sort((a, b) => a.id.localeCompare(b.id))));
const before = await snapshot(); const ids0 = await ids();

await p.goto(`${BASE}/#/depenses/liste`); await p.waitForTimeout(700);
await p.getByRole('button', { name: 'Ajouter une dépense' }).click(); await p.waitForTimeout(400);
const dlg = p.getByRole('dialog');
let chips = (await dlg.locator('.habit-chips .chip').allInnerTexts()).map(N);
ok(chips.length === 8, `« Dépenses habituelles » : 8 boutons (${chips.length})`);
ok(chips[0].startsWith('Sakafo antoandro') && chips[0].includes('déjà saisie'), `le plus fréquent d’abord (majuscules / accents regroupés), marqué « déjà saisie » (${chips[0]})`);
ok(!chips.some((c) => /Loyer|retrait|Ancien|patron/.test(c)), 'exclus : charges fixes, virements, plus de 60 jours, payées par le patron');
await shot('01-nouvelle-depense');
await dlg.locator('.habit-chips .chip', { hasText: 'Frais taxi' }).click(); await p.waitForTimeout(250);
const val = async (l) => dlg.getByLabel(l, { exact: true }).inputValue().catch(() => '');
ok((await val('Description (facultatif)')) === 'Frais taxi' && (await val('Montant (Ar)')) === '10000' && (await val('Payé depuis')) === 'cash' && N(await dlg.innerText()).includes('Transport'), 'un toucher : catégorie, description, « Payé depuis », dernier montant (10 000)');
await dlg.getByLabel('Montant (Ar)').fill('12000');
await dlg.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(700);
let added = await p.evaluate((ids0) => window.__tsena.all('cashMoves').filter((m) => !ids0.split(',').includes(m.id)).map((m) => [m.label, m.categoryId, m.account, m.amount, m.typeId]), ids0);
ok(added.length === 1 && JSON.stringify(added[0]) === JSON.stringify(['Frais taxi', 'fc-tr', 'cash', -12000, 'et-courante']), `montant modifié : dépense enregistrée 12 000 (${JSON.stringify(added)})`);

// Suggestions sans majuscules ni accents.
await p.getByRole('button', { name: 'Ajouter une dépense' }).click(); await p.waitForTimeout(400);
await dlg.getByLabel('Description (facultatif)').click(); await dlg.getByLabel('Description (facultatif)').fill('CREDIT'); await p.waitForTimeout(250);
const sug = (await dlg.getByRole('listbox', { name: 'Libellés déjà utilisés' }).innerText().catch(() => '')).trim();
ok(sug.includes('Crédit Telma'), `suggestion « Crédit Telma » pour « CREDIT » (${sug})`);
await shot('02-suggestion');
await dlg.getByRole('option', { name: 'Crédit Telma' }).click(); await p.waitForTimeout(150);
ok((await val('Description (facultatif)')) === 'Crédit Telma', 'suggestion choisie');
await dlg.locator('.habit-chips .chip', { hasText: 'Sakafo antoandro' }).click(); await p.waitForTimeout(250);
ok(N(await dlg.innerText()).includes('Déjà saisie le') && !(await dlg.getByRole('button', { name: 'Enregistrer' }).isDisabled()), '« déjà saisie » aujourd’hui : avertissement, sans bloquer');
await dlg.getByRole('button', { name: 'Annuler' }).click(); await p.waitForTimeout(300);

// Saisie rapide du jour.
const ids1 = await ids();
await p.getByRole('button', { name: 'Saisie rapide du jour' }).click(); await p.waitForTimeout(500);
const q = p.getByRole('dialog');
ok(await q.locator('.quick-row input[type=checkbox]:checked').count() === 0 && N(await q.innerText()).includes('0 cochée · 0 Ar'), 'rien n’est coché au départ, total 0');
ok(N(await q.locator('.quick-row', { hasText: 'Sakafo antoandro' }).innerText()).includes('déjà saisie'), 'ligne « déjà saisie »');
const mainRows = (await q.locator('.quick-list').first().locator('.quick-row').allInnerTexts()).map(N);
ok(mainRows.length === 3 && mainRows.every((r) => /Sakafo antoandro|Frais taxi|Crédit Telma/.test(r)), `liste : seulement les dépenses saisies au moins 3 fois (${mainRows.length} : ${mainRows.map((r) => r.split(' ')[0]).join(', ')})`);
ok(await q.locator('.quick-row', { hasText: 'Avance salaire' }).count() === 0 && await q.getByRole('button', { name: 'Voir les autres (10)' }).getAttribute('aria-expanded') === 'false', 'avances, achats ponctuels : sous « Voir les autres (10) », replié');
ok(await q.getByRole('button', { name: 'Cocher les épinglées' }).isDisabled() && N(await q.innerText()).includes('épinglez d’abord'), 'aucune épinglée : « Cocher les épinglées » désactivé, avec explication');
await shot('00-liste-courte');
await q.getByLabel('Cocher Crédit Telma').check(); await q.getByLabel('Cocher Frais taxi').check();
await q.getByLabel('Montant Crédit Telma').fill('6000'); await p.waitForTimeout(200);
ok(N(await q.innerText()).includes('2 cochées · 18 000 Ar'), 'total des lignes cochées : 6 000 + 12 000 (dernier montant) = 18 000');
await shot('03-saisie-rapide');
ok((await ids()) === ids1, 'rien enregistré avant « Enregistrer »');
// Semaine clôturée : même règle qu'avant.
await p.evaluate(async (today) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() - 14); const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const ymd = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const sat = new Date(mon); sat.setDate(mon.getDate() + 5); window.__closedMon = ymd(mon);
  await window.__tsena.save('payouts', { id: `po_${ymd(mon)}`, weekStart: ymd(mon), weekEnd: ymd(sat), sales: 0, expenses: 0, expected: 0, amount: 0, account: 'cash', gap: 0, status: 'paid', at: new Date().toISOString(), byName: 'Gérant' }); }, today);
const closedDay = await p.evaluate(() => { const d = new Date(`${window.__closedMon}T12:00:00`); d.setDate(d.getDate() + 2); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
await q.getByLabel('Date (pour toutes les lignes)').fill(closedDay); await p.waitForTimeout(300);
ok(N(await q.innerText()).includes('Semaine clôturée') && await q.getByRole('button', { name: /Enregistrer/ }).isDisabled(), 'semaine clôturée : enregistrement bloqué (inchangé)');
await q.getByLabel('Date (pour toutes les lignes)').fill(today); await p.waitForTimeout(300);
await q.getByRole('button', { name: 'Enregistrer 2 dépenses' }).click(); await p.waitForTimeout(900);
added = await p.evaluate((ids1) => window.__tsena.all('cashMoves').filter((m) => !ids1.split(',').includes(m.id)).map((m) => [m.label, m.account, m.amount]).sort(), ids1);
ok(JSON.stringify(added) === JSON.stringify([['Crédit Telma', 'mvola', -6000], ['Frais taxi', 'cash', -12000]]), `un seul « Enregistrer » : une dépense par ligne cochée (${JSON.stringify(added)})`);

// Épingler, masquer, ajouter.
await p.getByRole('button', { name: 'Saisie rapide du jour' }).click(); await p.waitForTimeout(500);
ok(N(await q.locator('.quick-row', { hasText: 'Frais taxi' }).innerText()).includes('déjà saisie'), 'après enregistrement : « déjà saisie » sur les lignes du jour');
await q.getByRole('button', { name: /Voir les autres/ }).click(); await p.waitForTimeout(200);
await q.getByRole('button', { name: 'Épingler Savon' }).click(); await p.waitForTimeout(300);
ok(N(await q.locator('.quick-list').first().locator('.quick-row').first().innerText()).includes('Savon'), 'épinglée depuis « Voir les autres » : en tête de la liste principale');
await q.getByRole('button', { name: 'Épingler Crédit Telma' }).click(); await p.waitForTimeout(300);
await q.getByRole('button', { name: 'Cocher les épinglées' }).click(); await p.waitForTimeout(200);
const chk = (await q.locator('.quick-row:has(input[type=checkbox]:checked)').allInnerTexts()).map(N);
ok(chk.length === 1 && chk[0].includes('Savon') && N(await q.innerText()).includes('1 cochée · 1 000 Ar'), `« Cocher les épinglées » : seulement les épinglées pas encore saisies (Savon ; pas Crédit Telma déjà saisie, jamais les autres) (${chk.length})`);
await shot('05-epinglees');
await q.getByRole('button', { name: 'Tout décocher' }).click(); await p.waitForTimeout(150);
await q.getByRole('button', { name: 'Masquer Ampoule' }).click(); await p.waitForTimeout(300);
ok(await q.locator('.quick-row', { hasText: 'Ampoule' }).count() === 0, 'masquée : retirée de la liste');
await q.getByRole('button', { name: 'Ajouter une dépense habituelle' }).click(); await p.waitForTimeout(200);
await q.getByLabel('Catégorie').selectOption('fc-sak').catch(async () => { await q.getByLabel('Catégorie').click(); await p.getByRole('option', { name: 'Sakafo', exact: true }).click(); });
await q.getByLabel('Description', { exact: true }).fill('Sakafo hariva'); await q.getByLabel('Montant habituel (Ar)').fill('15000');
await q.getByRole('button', { name: 'Ajouter', exact: true }).click(); await p.waitForTimeout(400);
ok(await q.locator('.quick-row', { hasText: 'Sakafo hariva' }).count() === 1, 'ajoutée à la main : dans la liste');
await shot('04-gerer');
await q.getByRole('button', { name: /Voir les masquées/ }).click(); await p.waitForTimeout(200);
await q.getByRole('button', { name: 'Réafficher' }).click(); await p.waitForTimeout(300);
ok(await q.locator('.quick-row', { hasText: 'Ampoule' }).count() >= 1, 'réafficher une masquée');
const ids2 = await ids();
await q.getByRole('button', { name: 'Annuler' }).click(); await p.waitForTimeout(300);
ok((await ids()) === ids2 && ids2.split(',').length === ids0.split(',').length + 3, 'rien enregistré automatiquement (3 dépenses = celles validées)');
await p.getByRole('button', { name: 'Ajouter une dépense' }).click(); await p.waitForTimeout(400);
chips = (await dlg.locator('.habit-chips .chip').allInnerTexts()).map(N);
ok(chips[0].includes('Savon') || chips[1].includes('Savon'), 'épinglées en premier dans « Nouvelle dépense »');
await dlg.getByRole('button', { name: 'Annuler' }).click();
const after = JSON.parse(await snapshot()); const prev = JSON.parse(before);
ok(prev.every((r) => JSON.stringify(after.find((a) => a.id === r.id)) === JSON.stringify(r)), 'aucune dépense existante modifiée');
await b.close();
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT OK');
process.exit(fail ? 1 : 0);
