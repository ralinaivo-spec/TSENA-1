// Sécurité : aucun mot de passe par défaut.
// - version mise en ligne (sans compte d'essai) : un nouvel appareil n'a aucun compte, l'ancien mot de passe d'origine
//   ne permet pas d'entrer ; « Nouvelle installation » fait choisir le mot de passe du super-admin ;
// - un compte qui utilise encore un mot de passe trop connu peut entrer (« Plus tard ») mais on lui propose d'en changer ;
// - un compte déjà en place n'est jamais modifié au démarrage ;
// - la remise à l'état d'origine garde le mot de passe actuel du super-admin.
// Usage : node scripts/test-securite-mot-de-passe.mjs [port de la version SANS compte d'essai, par défaut 5174]
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
const PORT = Number(process.argv[2] || 5174);
const URL0 = `http://localhost:${PORT}/`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Indian/Antananarivo', acceptDownloads: true })).newPage();
const N = (t) => t.replace(/[  ]/g, ' ');
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
p.on('pageerror', (e) => { console.log('ERR', e.message); fail++; });
const body = async () => N(await p.locator('body').innerText());
const login = async (u, pwd) => { await p.getByLabel("Nom d'utilisateur").fill(u); await p.locator('input[type=password]').fill(pwd); await p.keyboard.press('Enter'); await p.waitForTimeout(900); };
const hash = (pwd) => { const salt = randomBytes(16); return `pbkdf2$120000$${salt.toString('hex')}$${pbkdf2Sync(pwd, salt, 120000, 32, 'sha256').toString('hex')}`; };

await p.goto(URL0); await p.waitForTimeout(900);
let t = await body();
ok(t.includes('Bienvenue') && t.includes('Relier au cloud de la société') && t.includes('Nouvelle installation'), 'nouvel appareil : choix « relier au cloud » ou « nouvelle installation »');
ok(await p.evaluate(() => window.__tsena.all('users').length) === 0, 'aucun compte créé d’office (pas de mot de passe par défaut)');
ok(await p.evaluate(() => window.__tsena.all('roles').length) >= 5, 'les rôles de départ sont bien là');

// Nouvelle installation : mot de passe trop connu refusé, puis mot de passe choisi
await p.getByRole('button', { name: 'Nouvelle installation' }).click(); await p.waitForTimeout(300);
await p.getByLabel('Mot de passe du super-admin').fill('anosy'); await p.getByLabel('Retapez le mot de passe').fill('anosy');
await p.getByRole('button', { name: 'Créer le compte' }).click(); await p.waitForTimeout(500);
ok(await p.evaluate(() => window.__tsena.all('users').length) === 0 && (await body()).includes('Nouvelle installation'), 'mot de passe trop connu refusé à la création');
await p.getByLabel('Mot de passe du super-admin').fill('Patron-2026'); await p.getByLabel('Retapez le mot de passe').fill('Patron-2026');
await p.getByRole('button', { name: 'Créer le compte' }).click(); await p.waitForTimeout(1200);
t = await body();
ok(t.includes('Bienvenue, Super-admin') && t.includes('question secrète') && !t.includes('Nouveau mot de passe'), 'compte créé et connecté : seule la question secrète est demandée');
const sa = await p.evaluate(() => window.__tsena.get('users', 'user-superadmin'));
ok(sa && sa.username === 'super-adm' && !sa.mustChangePassword, 'compte super-adm créé avec le mot de passe choisi');
await p.getByRole('button', { name: 'Continuer sans rien changer' }).click(); await p.waitForTimeout(500);

// Redémarrage : le compte en place n'est pas touché
const before = await p.evaluate(() => window.__tsena.get('users', 'user-superadmin').passwordHash);
await p.reload(); await p.waitForTimeout(1200);
ok(await p.evaluate(() => window.__tsena.get('users', 'user-superadmin').passwordHash) === before, 'au redémarrage, le mot de passe en place n’est pas modifié');

// Compte qui utilise encore un mot de passe trop connu (ex. ancien mot de passe d'origine)
await p.evaluate(async (h) => { await window.__tsena.save('users', { id: 'user-superadmin', passwordHash: h, mustChangePassword: false, secretQuestion: 'Q ?', secretAnswerHash: h }); }, hash('anosy'));
await p.evaluate(async () => { await window.__tsena.setMeta('session', null); }); await p.reload(); await p.waitForTimeout(900);
await login('super-adm', 'anosy');
t = await body();
ok(t.includes('trop connu') && t.includes('Nouveau mot de passe') && t.includes('Continuer sans rien changer'), 'mot de passe trop connu : changement proposé à la connexion');
const kept = await p.evaluate(() => window.__tsena.get('users', 'user-superadmin').passwordHash);
await p.getByRole('button', { name: 'Continuer sans rien changer' }).click(); await p.waitForTimeout(600);
t = await body();
ok(t.includes('Accueil') && t.includes('trop connu'), '« Continuer sans rien changer » : accès non bloqué, rappel sur l’accueil');
ok(await p.evaluate(() => window.__tsena.get('users', 'user-superadmin').passwordHash) === kept, 'le mot de passe n’est jamais changé sans l’intéressé');
// Changement accepté : le rappel disparaît
await p.evaluate(async () => { await window.__tsena.setMeta('session', null); }); await p.reload(); await p.waitForTimeout(900);
await login('super-adm', 'anosy');
await p.getByLabel('Nouveau mot de passe').fill('Nouveau-77'); await p.getByLabel('Retapez le mot de passe').fill('Nouveau-77');
await p.getByLabel('Réponse').fill('reponse'); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(1200);
t = await body();
ok(t.includes('Accueil') && !t.includes('trop connu'), 'nouveau mot de passe choisi : plus de rappel');
await p.evaluate(async () => { await window.__tsena.setMeta('session', null); }); await p.reload(); await p.waitForTimeout(900);
await login('super-adm', 'anosy');
ok((await body()).includes('incorrect'), 'l’ancien mot de passe ne marche plus');
await login('super-adm', 'Nouveau-77');
ok((await body()).includes('Accueil'), 'le nouveau mot de passe marche');

// Remise à l'état d'origine : le mot de passe actuel est gardé (aucun mot de passe par défaut recréé)
await p.evaluate(async () => { await window.__tsena.save('customers', { id: 'c1', name: 'Client test', phone: '0340000000' }); });
await p.goto(URL0 + '#/parametres/systeme'); await p.waitForTimeout(700);
ok((await body()).includes('garde') && (await body()).includes('mot de passe actuel'), 'texte : le super-admin garde son mot de passe actuel');
await p.getByRole('button', { name: "Remettre à l'état d'origine" }).click(); await p.waitForTimeout(300);
await p.getByRole('dialog').getByRole('textbox').fill('EFFACER');
await Promise.all([p.waitForEvent('download').catch(() => null), p.getByRole('dialog').getByRole('button', { name: 'Tout effacer' }).click()]);
await p.waitForTimeout(1500);
ok(!(await p.evaluate(() => window.__tsena.get('customers', 'c1'))), 'remise à zéro faite (données effacées)');
await login('super-adm', 'anosy');
ok((await body()).includes('incorrect'), 'après remise à zéro : l’ancien mot de passe d’origine ne marche pas');
await login('super-adm', 'Nouveau-77');
ok((await body()).includes('Bienvenue, Super-admin'), 'après remise à zéro : le mot de passe actuel marche toujours');
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT EST BON'); await b.close();
process.exit(fail ? 1 : 0);
