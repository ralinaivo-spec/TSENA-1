// Écrans d'accès : connexion, première connexion, mot de passe oublié, verrouillage.
import { useState, type ReactNode } from 'react';
import { checkPasswordStrength, checkSecretAnswer, createFirstSuperAdmin, findUser, managesOwnPassword, needsNewPassword, noAccountYet, login, logout, roleOf, SECRET_QUESTIONS, setPassword, setSecretQuestion, audit, type User } from '../lib/auth';
import { all, save, setMeta, useMeta, useTable } from '../lib/db';
import { checkPin, hasPin, maskEmail, resetByEmail, sendResetLink } from '../lib/maintenance';
import { getCloud } from '../lib/sync';
import { useCompany } from '../lib/settings';
import { connectCloud } from '../lib/sync';
import { Button, PasswordField, Req, SelectField, TextField, toast } from '../ui/kit';
import { Icon } from '../ui/icons';

export function BrandLogo({ size }: { size?: number }) {
  const c = useCompany();
  return (
    <span className="brand-logo" style={size ? { width: size, height: size } : undefined}>
      <img src={c.logo || './icons/icon.svg'} alt="" className={c.logo ? undefined : 'is-app-icon'} />
    </span>
  );
}

/** Cadre des écrans d'accès : panneau d'accueil en dégradé violet et carte blanche de connexion qui le chevauche. */
function AuthShell({ children }: { children: ReactNode }) {
  const c = useCompany();
  const h = new Date().getHours();
  const moment = h < 12 ? 'Bonne matinée' : h < 18 ? 'Bon après-midi' : 'Bonne soirée';
  return (
    <div className="login">
      <div className="login-stage">
        <section className="login-art">
          <div className="login-badge"><BrandLogo /></div>
          <span className="login-dot d1" aria-hidden /><span className="login-dot d2" aria-hidden /><span className="login-dot d3" aria-hidden /><span className="login-dot d4" aria-hidden />
          <div className="login-hello">
            <p>Salama !</p>
            <h1>{moment.split(' ')[0]}<br />{moment.split(' ').slice(1).join(' ')}</h1>
            <span className="login-company">{c.name}</span>
            <span className="login-tag">{c.slogan || 'Ventes en ligne, boutique, livraisons et stock — même sans connexion.'}</span>
          </div>
          <svg className="login-hills" viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden>
            <path d="M0 220 L0 150 L70 95 L130 140 L210 60 L300 150 L360 110 L430 170 L520 90 L600 140 L600 220 Z" />
            <path d="M0 220 L0 185 L90 140 L170 190 L260 130 L350 195 L440 150 L530 190 L600 165 L600 220 Z" />
          </svg>
        </section>
        <main className="login-card">
          <span className="login-corner" aria-hidden />
          {children}
        </main>
      </div>
    </div>
  );
}

export function LoginScreen() {
  const [mode, setMode] = useState<'login' | 'forgot' | 'cloud' | 'create'>('login');
  useTable('users');
  if (mode === 'forgot') return <ForgotScreen onBack={() => setMode('login')} />;
  if (mode === 'cloud') return <CloudScreen onBack={() => setMode('login')} />;
  // Nouvel appareil sans aucun compte et pas encore relié au cloud : pas de compte par défaut, on choisit quoi faire.
  if (noAccountYet() && !getCloud()) return mode === 'create' ? <CreateSuperAdminScreen onBack={() => setMode('login')} /> : <FirstInstallScreen onCloud={() => setMode('cloud')} onCreate={() => setMode('create')} />;
  return <LoginForm onForgot={() => setMode('forgot')} onCloud={() => setMode('cloud')} />;
}

/** Premier lancement sur un appareil sans aucun compte : relier au cloud de la société, ou nouvelle installation. */
function FirstInstallScreen({ onCloud, onCreate }: { onCloud: () => void; onCreate: () => void }) {
  return (
    <AuthShell>
      <div>
        <h2>Bienvenue</h2>
        <p className="muted">Cet appareil n’a encore aucun compte.</p>
      </div>
      <div className="stack">
        <Button block icon="cloud" onClick={onCloud}>Relier au cloud de la société</Button>
        <p className="small muted">La société utilise déjà Trésor en ligne sur d’autres appareils ? Reliez celui-ci : les comptes et les données arrivent tout seuls.</p>
        <Button block variant="ghost" icon="key" onClick={onCreate}>Nouvelle installation</Button>
        <p className="small muted">Première utilisation dans la société : vous choisissez le mot de passe du compte super-admin.</p>
      </div>
    </AuthShell>
  );
}

/** Nouvelle installation : le super-admin choisit son mot de passe (il n'existe aucun mot de passe par défaut). */
function CreateSuperAdminScreen({ onBack }: { onBack: () => void }) {
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = pwd ? checkPasswordStrength(pwd) : null;
  return (
    <AuthShell>
      <div>
        <h2>Nouvelle installation</h2>
        <p className="muted">Choisissez le mot de passe du compte super-admin (identifiant <strong>super-adm</strong>). Gardez-le en lieu sûr.</p>
      </div>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        if (strength) return;
        if (pwd !== pwd2) return setError('Les deux mots de passe ne sont pas identiques.');
        setBusy(true); setError(null);
        try { await createFirstSuperAdmin(pwd); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
      }}>
        <PasswordField label="Mot de passe du super-admin" required value={pwd} onChange={setPwd} autoComplete="new-password" error={strength} hint="Au moins 6 caractères, lettres et chiffres." autoFocus />
        <PasswordField label="Retapez le mot de passe" required value={pwd2} onChange={setPwd2} autoComplete="new-password" error={error} />
        <Button type="submit" block busy={busy} disabled={!pwd || !pwd2}>Créer le compte</Button>
      </form>
      <Button variant="quiet" onClick={onBack}>Retour</Button>
    </AuthShell>
  );
}

function LoginForm({ onForgot, onCloud }: { onForgot: () => void; onCloud: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPwd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <AuthShell>
      <div>
        <h2>Connexion</h2>
        <p className="muted">Connectez-vous avec le nom d'utilisateur et le mot de passe donnés par votre admin.</p>
      </div>
      <ResetErrorNotice />
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError(null);
        try { await login(username, password); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
      }}>
        <TextField label="Nom d'utilisateur" required value={username} onChange={setUsername} autoComplete="username" autoCapitalize="none" autoCorrect="off" autoFocus />
        <PasswordField label="Mot de passe" required value={password} onChange={setPwd} />
        {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
        <Button type="submit" busy={busy} block disabled={!username || !password}>Se connecter</Button>
      </form>
      <div className="row-between">
        <Button variant="quiet" type="button" onClick={onForgot}>Mot de passe oublié ?</Button>
        <Button variant="quiet" type="button" icon="cloud" onClick={onCloud}>Relier au cloud</Button>
      </div>
      <p className="small muted">Nouvel appareil ? Reliez-le d'abord au cloud de la société pour retrouver vos comptes et vos données.</p>
    </AuthShell>
  );
}

function ForgotScreen({ onBack }: { onBack: () => void }) {
  const [username, setUsername] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [method, setMethod] = useState<'' | 'question' | 'email'>('');
  const [sent, setSent] = useState(false);
  const cloud = getCloud();
  const [answer, setAnswer] = useState('');
  const [verified, setVerified] = useState(false);
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = pwd ? checkPasswordStrength(pwd) : null;

  return (
    <AuthShell>
      <div>
        <h2>Mot de passe oublié</h2>
        <p className="muted">{!user ? 'Indiquez votre nom d’utilisateur.' : method === 'email' ? 'Un lien va être envoyé à l’adresse e-mail de la société.' : method === 'question' ? 'Répondez à votre question secrète pour choisir un nouveau mot de passe.' : 'Comment voulez-vous retrouver l’accès ?'}</p>
      </div>
      {!user && (
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          const u = findUser(username);
          if (!u) return setError("Ce nom d'utilisateur n'existe pas sur cet appareil.");
          if (!managesOwnPassword(u)) return setError("Votre mot de passe est donné par le gérant : demandez-lui de vous le redonner.");
          if (!u.secretAnswerHash && !getCloud()) return setError("Ce compte n'a pas de question secrète et l'appareil n'est pas relié au cloud. Demandez au super-admin de réinitialiser votre mot de passe.");
          setError(null); setUser(u);
          setMethod(!getCloud() ? 'question' : !u.secretAnswerHash ? 'email' : '');
        }}>
          <TextField label="Nom d'utilisateur" required value={username} onChange={setUsername} autoCapitalize="none" autoFocus />
          {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
          <Button type="submit" block disabled={!username}>Continuer</Button>
        </form>
      )}
      {user && !method && (
        <div className="stack">
          <Button block variant="ghost" icon="key" onClick={() => setMethod('question')}>Répondre à ma question secrète</Button>
          <Button block variant="ghost" icon="cloud" onClick={() => setMethod('email')}>Recevoir un lien par e-mail</Button>
        </div>
      )}
      {user && method === 'email' && (
        sent ? (
          <div className="notice notice-ok"><Icon name="check" /><span>E-mail envoyé à <strong>{maskEmail(cloud?.email || '')}</strong>. Ouvrez-le <strong>sur cet appareil</strong> (ou un autre appareil où Trésor en ligne est relié au cloud) et touchez le lien : vous pourrez choisir un nouveau mot de passe. Le lien est valable 1 heure. Pensez à regarder dans les spams.</span></div>
        ) : (
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setError(null);
            try { await sendResetLink(user); setSent(true); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
          }}>
            <div className="card"><p className="small muted">Le lien sera envoyé à l’adresse du compte cloud de la société</p><p><strong>{maskEmail(cloud?.email || '')}</strong></p></div>
            {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
            <Button type="submit" block busy={busy}>Envoyer le lien</Button>
          </form>
        )
      )}
      {user && method === 'question' && !user.secretAnswerHash && <div className="notice notice-danger"><Icon name="alert" /><span>Ce compte n’a pas de question secrète.</span></div>}
      {user && method === 'question' && user.secretAnswerHash && !verified && (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          if (await checkSecretAnswer(user, answer)) { setVerified(true); setError(null); }
          else setError('Réponse incorrecte. Les majuscules et les accents ne comptent pas.');
          setBusy(false);
        }}>
          <div className="card"><p className="small muted">Votre question</p><p><strong>{user.secretQuestion}</strong></p></div>
          <TextField label="Votre réponse" required value={answer} onChange={setAnswer} autoFocus autoComplete="off" />
          {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
          <Button type="submit" block busy={busy} disabled={!answer}>Vérifier</Button>
        </form>
      )}
      {user && verified && (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          if (strength) return;
          if (pwd !== pwd2) return setError('Les deux mots de passe ne sont pas identiques.');
          setBusy(true);
          await setPassword(user.id, pwd, { reason: 'Réinitialisé par question secrète' });
          setBusy(false);
          toast('Mot de passe changé. Connectez-vous.');
          onBack();
        }}>
          <PasswordField label="Nouveau mot de passe" required value={pwd} onChange={setPwd} autoComplete="new-password" error={strength} hint="Au moins 6 caractères, lettres et chiffres." autoFocus />
          <PasswordField label="Retapez le mot de passe" required value={pwd2} onChange={setPwd2} autoComplete="new-password" error={error} />
          <Button type="submit" block busy={busy} disabled={!pwd || !pwd2}>Enregistrer le mot de passe</Button>
        </form>
      )}
      <Button variant="quiet" onClick={onBack}>Retour à la connexion</Button>
    </AuthShell>
  );
}

function CloudScreen({ onBack }: { onBack: () => void }) {
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [pwd, setPwd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <AuthShell>
      <div>
        <h2>Relier cet appareil au cloud</h2>
        <p className="muted">Les comptes et les données de la société seront téléchargés sur cet appareil.</p>
      </div>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError(null);
        try { await connectCloud(url, key, email, pwd); toast('Appareil relié. Les données arrivent…'); onBack(); }
        catch (err: any) { setError(err.message); }
        finally { setBusy(false); }
      }}>
        <CloudFields url={url} setUrl={setUrl} k={key} setK={setKey} email={email} setEmail={setEmail} pwd={pwd} setPwd={setPwd} />
        {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
        <Button type="submit" busy={busy} block disabled={!url || !key || !email || !pwd}>Relier l'appareil</Button>
      </form>
      <Button variant="quiet" onClick={onBack}>Retour à la connexion</Button>
    </AuthShell>
  );
}

export function CloudFields({ url, setUrl, k, setK, email, setEmail, pwd, setPwd }: { url: string; setUrl: (v: string) => void; k: string; setK: (v: string) => void; email: string; setEmail: (v: string) => void; pwd: string; setPwd: (v: string) => void }) {
  return (
    <>
      <TextField label="Adresse du projet (Project URL)" required value={url} onChange={setUrl} placeholder="https://xxxx.supabase.co" autoCapitalize="none" inputMode="url" />
      <TextField label="Clé publique (anon / publishable key)" required value={k} onChange={setK} autoCapitalize="none" autoComplete="off" />
      <TextField label="E-mail du compte cloud de la société" required value={email} onChange={setEmail} type="email" autoCapitalize="none" />
      <PasswordField label="Mot de passe du compte cloud" required value={pwd} onChange={setPwd} autoComplete="off" />
    </>
  );
}

/**
 * Première connexion : nouveau mot de passe, et question secrète (facultative : « Plus tard » à côté du questionnaire).
 * On peut changer seulement le mot de passe et valider ; la question secrète sera proposée à une prochaine connexion.
 */
export function FirstSetupScreen({ user }: { user: User }) {
  useMeta('weakPassword', null);
  const needPwd = needsNewPassword(user);
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [question, setQuestion] = useState(user.secretQuestion || SECRET_QUESTIONS[0]);
  const [custom, setCustom] = useState('');
  const [answer, setAnswer] = useState('');
  const [email, setEmail] = useState(user.email || '');
  const [askLater, setAskLater] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = pwd ? checkPasswordStrength(pwd) : null;
  const finalQuestion = question === '__custom' ? custom.trim() : question;

  return (
    <AuthShell>
      <div>
        <h2>Bienvenue, {user.fullName}</h2>
        <p className="muted">
          {needPwd ? 'Votre mot de passe actuel est provisoire ou trop connu : choisissez votre propre mot de passe. La question secrète, pour le retrouver si vous l’oubliez, peut attendre : touchez « Plus tard » à côté d’elle.' : 'Choisissez une question secrète pour pouvoir retrouver votre mot de passe.'}
        </p>
      </div>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (needPwd) {
          if (strength) return;
          if (pwd !== pwd2) return setError('Les deux mots de passe ne sont pas identiques.');
        }
        if (!askLater) {
          if (!finalQuestion) return setError('Écrivez votre question.');
          if (answer.trim().length < 2) return setError('Écrivez une réponse, ou touchez « Plus tard » à côté de la question secrète.');
        }
        setBusy(true);
        try {
          if (needPwd) await setPassword(user.id, pwd, { reason: 'Changé à la première connexion' });
          if (!askLater) await setSecretQuestion(user.id, finalQuestion, answer);
          if (email !== (user.email || '')) await save('users', { id: user.id, email: email.trim() });
          if (askLater) {
            await audit('Compte', needPwd ? 'Mot de passe changé, question secrète reportée' : 'Question secrète reportée', 'users', user.id);
            await setMeta('setupSkipped', true); // la question secrète sera proposée à la prochaine connexion
            toast(needPwd ? 'Mot de passe changé. La question secrète vous sera proposée plus tard.' : 'La question secrète vous sera proposée plus tard.');
          } else {
            await audit('Compte', 'Première connexion terminée', 'users', user.id);
            toast('Votre compte est prêt.');
          }
        } catch (err: any) { setError(err.message); }
        finally { setBusy(false); }
      }}>
        {needPwd && (
          <>
            <PasswordField label="Nouveau mot de passe" required value={pwd} onChange={setPwd} autoComplete="new-password" error={strength} hint="Au moins 6 caractères, lettres et chiffres." autoFocus />
            <PasswordField label="Retapez le mot de passe" required value={pwd2} onChange={setPwd2} autoComplete="new-password" />
          </>
        )}
        {askLater ? (
          <div className="row-between">
            <span className="small muted">Question secrète : vous la choisirez plus tard.</span>
            <Button variant="quiet" type="button" onClick={() => setAskLater(false)}>La choisir maintenant</Button>
          </div>
        ) : (
          <div className="stack">
            <div className="row-between">
              <strong className="small">Question secrète (facultative)</strong>
              <Button variant="ghost" type="button" onClick={() => { setAskLater(true); setError(null); }}>Plus tard</Button>
            </div>
            <SelectField label="Question secrète" value={question} onChange={setQuestion} hint="Choisissez une question dont vous seul connaissez la réponse."
              options={[...SECRET_QUESTIONS.map((q) => ({ value: q, label: q })), { value: '__custom', label: 'Écrire ma propre question…' }]} />
            {question === '__custom' && <TextField label="Votre question" required value={custom} onChange={setCustom} />}
            <TextField label="Réponse" value={answer} onChange={setAnswer} autoComplete="off" hint="Les majuscules et les accents ne comptent pas." />
          </div>
        )}
        <TextField label="E-mail (facultatif)" type="email" value={email} onChange={setEmail} autoCapitalize="none" />
        {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
        <Button type="submit" busy={busy} block>{needPwd ? 'Enregistrer' : 'Terminer'}</Button>
      </form>
      <div className="row-between">
        <Button variant="quiet" onClick={async () => { await audit('Compte', 'Première configuration reportée', 'users', user.id); await setMeta('setupSkipped', true); }}>Continuer sans rien changer</Button>
        <Button variant="quiet" onClick={() => logout()}>Se déconnecter</Button>
      </div>
      <p className="small muted">« Continuer sans rien changer » : cet écran reviendra à la prochaine connexion.</p>
    </AuthShell>
  );
}

/** Écran de verrouillage après inactivité. */
export function LockScreen({ user, onUnlock }: { user: User; onUnlock: () => void }) {
  const pins = useMeta<Record<string, string>>('pins', {});
  const withPin = !!pins[user.id];
  const [usePwd, setUsePwd] = useState(!withPin);
  const [pwd, setPwd] = useState('');
  const [pin, setPin] = useState('');
  const [tries, setTries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const unlock = async () => { await setMeta('lastActivity', Date.now()); onUnlock(); };
  return (
    <AuthShell>
      <div className="row">
        <span className="avatar">{user.fullName.charAt(0).toUpperCase()}</span>
        <div>
          <h2>{user.fullName}</h2>
          <p className="muted small">{roleOf(user)?.name} · session verrouillée</p>
        </div>
      </div>
      {!usePwd ? (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setError(null);
          if (await checkPin(user.id, pin)) { await unlock(); }
          else { const t = tries + 1; setTries(t); setPin(''); if (t >= 5) { setUsePwd(true); setError('Trop d’essais : entrez votre mot de passe.'); } else setError(`Code incorrect (${5 - t} essai(s) restant(s)).`); }
          setBusy(false);
        }}>
          <div className="field"><label htmlFor="pin">Code PIN<Req /></label>
            <input id="pin" className="pin-input" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} autoFocus onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></div>
          {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
          <Button type="submit" busy={busy} block icon="lock" disabled={pin.length < 4}>Déverrouiller</Button>
          <Button variant="quiet" type="button" onClick={() => { setUsePwd(true); setError(null); }}>Utiliser mon mot de passe</Button>
        </form>
      ) : (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setError(null);
          try { await login(user.username, pwd); await unlock(); }
          catch (err: any) { setError(err.message); }
          finally { setBusy(false); }
        }}>
          <PasswordField label="Mot de passe" required value={pwd} onChange={setPwd} autoFocus />
          {error && <div className="notice notice-danger"><Icon name="alert" /><span>{error}</span></div>}
          <Button type="submit" busy={busy} block icon="lock" disabled={!pwd}>Déverrouiller</Button>
        </form>
      )}
      <Button variant="quiet" onClick={() => logout()}>Changer d'utilisateur</Button>
    </AuthShell>
  );
}

function ResetErrorNotice() {
  const err = useMeta<string | null>('resetError', null);
  if (!err) return null;
  return <div className="notice notice-danger"><Icon name="alert" /><span>Mot de passe oublié : {err} <button className="link-btn" onClick={() => setMeta('resetError', null)}>OK</button></span></div>;
}

/** Après le lien reçu par e-mail : choisir le compte et son nouveau mot de passe. */
export function EmailResetScreen() {
  useTable('users');
  const pending = useMeta<{ userId: string } | null>('pendingReset', null);
  const accounts = all<User>('users').filter((u) => managesOwnPassword(u) && u.active !== false);
  const [userId, setUserId] = useState(pending?.userId && accounts.some((a) => a.id === pending.userId) ? pending.userId : accounts[0]?.id ?? '');
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = pwd ? checkPasswordStrength(pwd) : null;
  return (
    <AuthShell>
      <div><h2>Nouveau mot de passe</h2><p className="muted">Le lien reçu par e-mail est valide. Choisissez le compte et son nouveau mot de passe.</p></div>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        if (strength) return;
        if (pwd !== pwd2) return setError('Les deux mots de passe ne sont pas identiques.');
        setBusy(true);
        try { await resetByEmail(userId, pwd); toast('Mot de passe changé. Connectez-vous.'); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
      }}>
        <SelectField label="Compte" required value={userId} onChange={setUserId} options={accounts.map((u) => ({ value: u.id, label: `${u.fullName} (${u.username})` }))} />
        <PasswordField label="Nouveau mot de passe" required value={pwd} onChange={setPwd} autoComplete="new-password" error={strength} hint="Au moins 6 caractères, lettres et chiffres." autoFocus />
        <PasswordField label="Retapez le mot de passe" required value={pwd2} onChange={setPwd2} autoComplete="new-password" error={error} />
        <Button type="submit" block busy={busy} disabled={!pwd || !pwd2 || !userId}>Enregistrer le mot de passe</Button>
      </form>
      <Button variant="quiet" onClick={() => setMeta('resetGranted', null)}>Annuler</Button>
    </AuthShell>
  );
}
