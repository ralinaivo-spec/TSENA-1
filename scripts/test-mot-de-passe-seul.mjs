// Première connexion : on peut changer seulement le mot de passe ; la question secrète est facultative (« Plus tard »
// à côté d'elle) et proposée à la connexion suivante, sans jamais bloquer l'accès.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: Number(process.argv[2] || 1280), height: 900 } })).newPage();
const N = (t) => t.replace(/[  ]/g, ' ');
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
p.on('pageerror', (e) => { console.log('ERR', e.message); fail++; });
const body = async () => N(await p.locator('body').innerText());
const logout = async () => { await p.evaluate(() => window.__tsena.setMeta('session', null)); await p.reload(); await p.waitForTimeout(800); };
const login = async (pwd) => { await p.getByLabel("Nom d'utilisateur").fill('super-adm'); await p.locator('input[type=password]').fill(pwd); await p.keyboard.press('Enter'); await p.waitForTimeout(900); };
await p.goto('http://localhost:5173/'); await p.waitForTimeout(700);
await login('essai-local-1');
ok((await body()).includes('Bienvenue, Super-admin'), 'écran de première connexion');
// Sans réponse à la question : refus expliqué
await p.getByLabel('Nouveau mot de passe').fill('Secret-2026'); await p.getByLabel('Retapez le mot de passe').fill('Secret-2026');
await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(400);
ok((await body()).includes('ou touchez « Plus tard » à côté de la question secrète'), 'sans réponse : on indique le bouton « Plus tard »');
// « Plus tard » à côté du questionnaire, puis Enregistrer : seul le mot de passe change
await p.getByRole('button', { name: 'Plus tard', exact: true }).click(); await p.waitForTimeout(200);
ok((await body()).includes('vous la choisirez plus tard'), 'questionnaire mis de côté');
await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(1200);
let t = await body();
ok(t.includes('Accueil') && !t.includes('Bienvenue, Super-admin'), 'mot de passe seul enregistré : accès direct au logiciel');
const u = await p.evaluate(() => window.__tsena.get('users', 'user-superadmin'));
ok(!u.mustChangePassword && !u.secretAnswerHash, 'mot de passe changé, aucune question secrète enregistrée');
// Reconnexion
await logout();
await login('essai-local-1');
ok((await body()).includes('incorrect'), 'l’ancien mot de passe ne marche plus');
await login('Secret-2026');
t = await body();
ok(t.includes('Bienvenue, Super-admin') && !t.includes('Nouveau mot de passe') && t.includes('Question secrète'), 'nouveau mot de passe accepté ; seule la question secrète est reproposée');
await p.getByRole('button', { name: 'Plus tard', exact: true }).click(); await p.getByRole('button', { name: 'Terminer' }).click(); await p.waitForTimeout(900);
ok((await body()).includes('Accueil'), 'question secrète encore reportée : accès non bloqué');
// La question secrète peut être donnée plus tard : elle fonctionne
await logout();
await login('Secret-2026');
await p.getByLabel('Réponse').fill('Ambohimanga'); await p.getByRole('button', { name: 'Terminer' }).click(); await p.waitForTimeout(1200);
ok((await body()).includes('Accueil') && await p.evaluate(() => !!window.__tsena.get('users', 'user-superadmin').secretAnswerHash), 'question secrète enregistrée quand on le souhaite');
await logout();
await login('Secret-2026');
ok((await body()).includes('Accueil'), 'tout est réglé : plus d’écran de bienvenue');
console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT EST BON'); await b.close(); process.exit(fail ? 1 : 0);
