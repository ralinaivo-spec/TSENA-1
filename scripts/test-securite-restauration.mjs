// Sécurité : une restauration ne fait plus perdre sans prévenir ce qui a été saisi après la sauvegarde.
// Avant de restaurer, les opérations plus récentes sont montrées (date, auteur) et gardées par défaut ;
// les effacer reste possible, par un choix explicite. Le format des données ne change pas.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Indian/Antananarivo', acceptDownloads: true })).newPage();
const N = (t) => t.replace(/[  ]/g, ' ');
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
p.on('pageerror', (e) => { console.log('ERR', e.message); fail++; });
await p.goto('http://localhost:5173/'); await p.waitForTimeout(600);
await p.getByLabel("Nom d'utilisateur").fill('super-adm'); await p.locator('input[type=password]').fill('essai-local-1'); await p.keyboard.press('Enter');
await p.getByRole('button', { name: 'Continuer sans rien changer' }).click(); await p.waitForTimeout(400);
await p.evaluate(async () => {
  const t = window.__tsena; const now = new Date().toISOString();
  await t.save('customers', [{ id: 'c1', name: 'Rabe', phone: '0341111111' }, { id: 'c2', name: 'Rakoto', phone: '0342222222' }]);
  await t.save('orders', { id: 'S1', number: 'V-1', kind: 'order', channel: 'shop', phone: '', status: 'confirmed', lines: [], payments: [], discount: 0, deliveryFee: 0, createdAt: now });
});
const c1Keys = await p.evaluate(() => Object.keys(window.__tsena.get('customers', 'c1')).sort());

// Sauvegarde (fichier)
await p.goto('http://localhost:5173/#/parametres/sauvegarde'); await p.waitForTimeout(600);
await p.getByRole('button', { name: 'Faire une sauvegarde' }).click(); await p.waitForTimeout(300);
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('dialog').getByRole('button', { name: /Sauvegarder/ }).last().click()]);
const file = '/tmp/claude-0/restauration-test.tsena'; await dl.saveAs(file);
await p.waitForTimeout(1200);

// Après la sauvegarde : une nouvelle vente, une vente livrée, un client supprimé
await p.evaluate(async () => {
  const t = window.__tsena; const now = new Date().toISOString();
  await t.save('orders', { id: 'S2', number: 'V-2', kind: 'order', channel: 'shop', phone: '', status: 'confirmed', lines: [], payments: [], discount: 0, deliveryFee: 0, createdAt: now });
  await t.save('orders', { id: 'S1', status: 'delivered' });
  await t.save('customers', { id: 'c2', deleted: true });
});
// Donnée perdue sur cet appareil (c1 disparu) : c'est ce que la restauration doit ramener
await p.evaluate(() => new Promise((res) => { const r = indexedDB.open('tsena'); r.onsuccess = () => { const tx = r.result.transaction('customers', 'readwrite'); tx.objectStore('customers').delete('c1'); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
await p.reload(); await p.waitForTimeout(1200);
ok(!(await p.evaluate(() => window.__tsena.get('customers', 'c1'))), 'préparation : client c1 perdu sur cet appareil');

const openRestore = async () => {
  await p.goto('http://localhost:5173/#/parametres/sauvegarde'); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Restaurer depuis un fichier' }).click(); await p.waitForTimeout(300);
  await p.locator('#bk-file').setInputFiles(file); await p.waitForTimeout(400);
  await p.getByRole('dialog').getByRole('button', { name: 'Continuer' }).click(); await p.waitForTimeout(600);
  return N(await p.getByRole('dialog').last().innerText());
};
let tx = await openRestore();
ok(/3 opération\(s\) ont été faites après cette sauvegarde/.test(tx), 'avant de restaurer : 3 opérations plus récentes annoncées');
ok(tx.includes('Vente / commande V-2 — ajoutée') && tx.includes('Vente / commande V-1 — modifiée') && tx.includes('Client Rakoto — supprimée'), 'chaque opération est décrite (quoi, ajoutée / modifiée / supprimée)');
ok(tx.includes('Super-admin') && /\d{2}\/\d{2}\/\d{4}/.test(tx), 'avec la date et l’auteur');
ok(await p.getByLabel('Ces opérations plus récentes').inputValue() === 'keep', 'par défaut : les garder');
const d = p.getByRole('dialog').last();
await d.getByLabel(/tapez RESTAURER/).fill('RESTAURER');
await Promise.all([p.waitForEvent('download').catch(() => null), d.getByRole('button', { name: 'Restaurer' }).click()]);
await p.waitForTimeout(1500);
let st = await p.evaluate(() => ({ s2: window.__tsena.get('orders', 'S2'), s1: window.__tsena.get('orders', 'S1'), c1: window.__tsena.get('customers', 'c1'), c2: window.__tsena.get('customers', 'c2'), audit: window.__tsena.all('audit').filter((a) => a.action === 'Restauration').map((a) => a.details) }));
ok(st.c1 && st.c1.name === 'Rabe', 'la donnée perdue est restaurée');
ok(st.s2 && st.s1.status === 'delivered' && !st.c2, 'les 3 opérations plus récentes sont gardées');
ok(JSON.stringify(Object.keys(st.c1).sort()) === JSON.stringify(c1Keys), 'format des données inchangé');
ok(st.audit.some((x) => x.includes('3 opération(s) plus récente(s) gardée(s)')), 'journal : opérations gardées notées');

// Choix explicite : revenir exactement à la sauvegarde
tx = await openRestore();
await p.getByLabel('Ces opérations plus récentes').selectOption('drop'); await p.waitForTimeout(200);
ok(N(await p.getByRole('dialog').last().innerText()).includes('seront perdues'), 'effacer : avertissement clair');
const d2 = p.getByRole('dialog').last();
await d2.getByLabel(/tapez RESTAURER/).fill('RESTAURER');
await Promise.all([p.waitForEvent('download').catch(() => null), d2.getByRole('button', { name: 'Restaurer' }).click()]);
await p.waitForTimeout(1500);
st = await p.evaluate(() => ({ s2: window.__tsena.get('orders', 'S2'), s1: window.__tsena.get('orders', 'S1'), c2: window.__tsena.get('customers', 'c2') }));
ok(!st.s2 && st.s1.status === 'confirmed' && st.c2 && st.c2.name === 'Rakoto', 'sur demande : retour exact à la sauvegarde');
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT EST BON'); await b.close();
process.exit(fail ? 1 : 0);
