// Récapitulatifs → « Mois » : de la semaine du … à la semaine du … (choisies par l'utilisateur), totaux en évidence,
// une ligne par semaine (clic = ouvrir la semaine), dépenses par catégorie, périodes enregistrées, Excel et impression.
import { useMemo, useState } from 'react';
import { useTable } from '../lib/db';
import { currentUser } from '../lib/auth';
import { fmtAr } from '../lib/catalog';
import { dayOf, mondayOf, today, ACCOUNTS, type CashMove } from '../lib/money';
import { catName } from '../lib/payouts';
import { useCompany } from '../lib/settings';
import { sectionsDoc, type Section } from '../lib/recap';
import { deleteMonth, monthRecap, monthText, overlaps, periodLabel, saveMonth, savedMonths, weekChoices, weekCount, weekLabel, type MonthRecap, type WeekLine } from '../lib/monthRecap';
import { Badge, Button, Confirm, Modal, SelectField, TextField, fmtDate, toast } from '../ui/kit';
import { Icon } from '../ui/icons';
import { PrintDialog } from '../ui/print';
import { exportTables, type Col } from '../ui/table';

const STATUS: Record<WeekLine['status'], { label: string; tone: 'ok' | 'warn' | 'neutral' }> = {
  paid: { label: 'Versée', tone: 'ok' }, unpaid: { label: 'À verser', tone: 'warn' }, current: { label: 'En cours, provisoire', tone: 'neutral' },
};
const signed = (n: number) => (n < 0 ? `− ${fmtAr(-n)}` : fmtAr(n));

export function MonthRecapView({ withProfit, onOpenWeek }: { withProfit: boolean; onOpenWeek: (monday: string) => void }) {
  useTable('orders'); useTable('cashMoves'); useTable('payouts'); useTable('boostReadings'); useTable('categories'); useTable('financeCategories'); const settings = useTable('settings');
  const company = useCompany();
  const choices = useMemo(() => weekChoices(), [settings]);
  const thisMonday = mondayOf(today());
  // Par défaut : de la semaine qui contient le 1er du mois à la semaine en cours (ex. décembre : semaine du 30/11).
  const [first, setFirst] = useState(() => mondayOf(`${today().slice(0, 7)}-01`));
  const [last, setLast] = useState(thisMonday);
  const [loadedId, setLoadedId] = useState('');
  const [saving, setSaving] = useState<null | { id?: string; name: string }>(null);
  const [askDelete, setAskDelete] = useState(false);
  const [print, setPrint] = useState(false);
  const saved = savedMonths();
  const loaded = saved.find((s) => s.id === loadedId);
  const valid = last >= first;
  const n = weekCount(first, last);
  const r: MonthRecap | null = useMemo(() => (valid ? monthRecap(first, last) : null), [first, last, valid, settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const over = valid ? overlaps(first, last, loadedId || undefined) : [];
  const opts = [...new Set([...choices, first, last])].sort((a, b) => b.localeCompare(a)).map((m) => ({ value: m, label: `${weekLabel(m)}${m === thisMonday ? ' (en cours)' : ''}` }));
  const changed = loaded && (loaded.first !== first || loaded.last !== last);
  const title = loaded && !changed ? loaded.name : 'Mois';

  const open = (id: string) => { const s = saved.find((x) => x.id === id); setLoadedId(id); if (s) { setFirst(s.first); setLast(s.last); } };

  const exportXlsx = () => {
    if (!r) return;
    type R = { label: string; sales: number; expenses: number; boss: number; profit: number; rest: number; paid: number | null; state: string };
    const rows: R[] = [...r.weeks.map((w) => ({ label: w.label, sales: w.sales, expenses: w.expenses, boss: w.boss, profit: w.profit, rest: w.rest, paid: w.paid, state: STATUS[w.status].label })),
      { label: 'TOTAL', sales: r.total.sales, expenses: r.total.expenses, boss: r.total.boss, profit: r.total.profit, rest: r.total.rest, paid: r.total.paid, state: r.provisional ? 'Provisoire (semaine en cours)' : '' }];
    const cols: Col<R>[] = [
      { key: 'w', label: 'Semaine', value: (x) => x.label, width: 40 },
      { key: 's', label: 'Ventes', value: (x) => Math.round(x.sales), money: true, width: 16 },
      { key: 'e', label: 'Dépenses de la caisse', value: (x) => Math.round(x.expenses), money: true, width: 18 },
      { key: 'pb', label: 'Dépenses payées par le patron', value: (x) => Math.round(x.boss), money: true, width: 18 },
      { key: 'te', label: 'Total des dépenses', value: (x) => Math.round(x.expenses + x.boss), money: true, width: 16 },
      ...(withProfit ? [{ key: 'b', label: 'Bénéfice', value: (x: R) => Math.round(x.profit), money: true, width: 16 }] : []),
      { key: 'r', label: 'À verser', value: (x) => Math.round(x.rest), money: true, width: 16 },
      { key: 'p', label: 'Remis au patron', value: (x) => (x.paid == null ? '' : Math.round(x.paid)), money: true, width: 16 },
      { key: 't', label: 'État', value: (x) => x.state, width: 24 },
    ];
    type C = { name: string; amount: number };
    const ccols: Col<C>[] = [{ key: 'n', label: 'Catégorie', value: (c) => c.name, width: 30 }, { key: 'a', label: 'Montant', value: (c) => Math.round(c.amount), money: true, width: 16 }];
    const ecols: Col<CashMove>[] = [
      { key: 'd', label: 'Date', value: (m) => dayOf(m.at), width: 12 },
      { key: 'c', label: 'Catégorie', value: (m) => catName(m.categoryId) ?? '', width: 24 },
      { key: 'l', label: 'Libellé', value: (m) => m.label ?? '', width: 34 },
      { key: 'a', label: 'Compte', value: (m) => ACCOUNTS[m.account], width: 16 },
      { key: 'm', label: 'Montant', value: (m) => -m.amount, money: true, width: 14 },
    ];
    const safe = (loaded && !changed ? loaded.name : `mois_${first}_${last}`).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');
    exportTables(`${safe}.xlsx`, [{ name: 'Semaines', cols, rows }, { name: 'Dépenses par catégorie', cols: ccols, rows: [...r.categories, { name: 'TOTAL', amount: r.total.expenses }] }, { name: 'Dépenses', cols: ecols, rows: r.expenseMoves },
      ...(r.bossMoves.length ? [{ name: 'Payées par le patron', cols: [
        { key: 'd', label: 'Date', value: (e: (typeof r.bossMoves)[number]) => dayOf(e.at), width: 12 },
        { key: 'c', label: 'Catégorie', value: (e: (typeof r.bossMoves)[number]) => catName(e.categoryId) ?? '', width: 24 },
        { key: 'l', label: 'Description', value: (e: (typeof r.bossMoves)[number]) => e.label, width: 34 },
        { key: 'r', label: 'Motif', value: (e: (typeof r.bossMoves)[number]) => e.reason, width: 34 },
        { key: 'm', label: 'Montant', value: (e: (typeof r.bossMoves)[number]) => e.amount, money: true, width: 14 },
      ] as Col<(typeof r.bossMoves)[number]>[], rows: r.bossMoves }, { name: 'Patron par catégorie', cols: ccols, rows: [...r.bossCategories, { name: 'TOTAL', amount: r.total.boss }] }] : [])]);
  };

  const sections = (): Section[] => {
    if (!r) return [];
    const s: Section[] = [{ title: 'Totaux', lines: [
      { label: 'Ventes', value: fmtAr(r.total.sales), strong: true },
      ...(r.total.boss ? [
        { label: 'Dépenses de la caisse', value: fmtAr(r.total.expenses), strong: true },
        { label: 'Dépenses payées par le patron', value: fmtAr(r.total.boss), strong: true },
        { label: 'Total des dépenses', value: fmtAr(r.total.expenses + r.total.boss), strong: true },
      ] : [{ label: 'Dépenses (caisse commune)', value: fmtAr(r.total.expenses), strong: true }]),
      ...(withProfit ? [{ label: 'Coût des articles vendus', value: fmtAr(r.total.cost) }] : []),
      ...(withProfit ? [{ label: 'Bénéfice', value: signed(Math.round(r.total.profit)), strong: true }] : []),
      { label: 'À verser (ventes − dépenses)', value: fmtAr(r.total.rest) },
      { label: 'Remis au patron', value: fmtAr(r.total.paid) },
    ] }];
    s.push({ title: 'Semaines', lines: r.weeks.flatMap((w) => [
      { label: `${w.label} — ${STATUS[w.status].label}`, value: '', strong: true },
      { label: 'Ventes', value: fmtAr(w.sales), sub: true }, { label: 'Dépenses', value: fmtAr(w.expenses), sub: true },
      ...(w.boss ? [{ label: 'Payées par le patron', value: fmtAr(w.boss), sub: true }] : []),
      ...(withProfit ? [{ label: 'Bénéfice', value: signed(Math.round(w.profit)), sub: true }] : []),
      { label: 'À verser', value: fmtAr(w.rest), sub: true }, { label: 'Remis', value: w.paid == null ? '—' : fmtAr(w.paid), sub: true },
    ]) });
    s.push({ title: r.total.boss ? 'Dépenses de la caisse par catégorie' : 'Dépenses par catégorie', lines: [...r.categories.map((c) => ({ label: c.name, value: fmtAr(c.amount) })), { label: 'Total', value: fmtAr(r.total.expenses), strong: true }] });
    if (r.total.boss) s.push({ title: 'Dépenses payées par le patron (hors caisse)', lines: [...r.bossCategories.map((c) => ({ label: c.name, value: fmtAr(c.amount) })), { label: 'Sous-total patron', value: fmtAr(r.total.boss), strong: true }, { label: 'Total des dépenses', value: fmtAr(r.total.expenses + r.total.boss), strong: true }] });
    return s;
  };

  return (
    <>
      <div className="card stack-s month-pick">
        <div className="row-between" style={{ alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 260px' }}>
            <SelectField label="Mois enregistrés" value={loadedId} onChange={(v) => (v ? open(v) : setLoadedId(''))}
              options={[{ value: '', label: saved.length ? '— Choisir un mois enregistré —' : 'Aucun mois enregistré' }, ...saved.map((s) => ({ value: s.id, label: `${s.name} (${weekCount(s.first, s.last)} sem.)` }))]} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            {loaded && <Button variant="ghost" icon="edit" disabled={!valid} onClick={() => setSaving({ id: loaded.id, name: loaded.name })}>{changed ? 'Enregistrer les modifications' : 'Renommer'}</Button>}
            {loaded && <Button variant="ghost" icon="trash" onClick={() => setAskDelete(true)}>Supprimer</Button>}
            <Button variant={loaded ? 'quiet' : 'primary'} icon="plus" disabled={!valid} onClick={() => setSaving({ name: '' })}>{loaded ? 'Enregistrer comme nouveau' : 'Enregistrer ce mois'}</Button>
          </div>
        </div>
        <div className="grid-2">
          <SelectField label="Première semaine" value={first} onChange={setFirst} options={opts} />
          <SelectField label="Dernière semaine" value={last} onChange={setLast} options={opts} />
        </div>
        {valid
          ? <p className="month-period"><strong>{periodLabel(first, last)}</strong> · <strong>{n} semaine{n > 1 ? 's' : ''}</strong>{loaded && !changed ? <span className="muted"> · « {loaded.name} »</span> : null}</p>
          : <div className="notice notice-danger"><Icon name="alert" /><span>La dernière semaine doit être la même que la première ou après.</span></div>}
        {over.length > 0 && <div className="notice"><Icon name="alert" /><span>
          Attention : {over.map((o, i) => <span key={o.s.id}>{i ? ' ; ' : ''}{o.from === o.to ? `la semaine du ${fmtDate(o.from)}` : `les semaines du ${fmtDate(o.from)} au ${fmtDate(o.to)}`} {o.from === o.to ? 'est' : 'sont'} déjà dans « {o.s.name} »</span>)}. Ce n’est pas bloquant : vérifiez seulement qu’elles ne sont pas comptées deux fois.
        </span></div>}
        {r?.provisional && <div className="notice"><Icon name="clock" /><span>La semaine en cours est <strong>provisoire</strong> : ses chiffres changeront jusqu’à samedi soir.</span></div>}
      </div>

      {r && <>
        <div className="stat-grid month-totals">
          <div className="card stat stat-strong"><span className="small muted">Ventes</span><strong className="stat-value num">{fmtAr(r.total.sales)}</strong></div>
          <div className="card stat stat-strong"><span className="small muted">{r.total.boss ? 'Dépenses de la caisse' : <>Dépenses <span className="muted">(caisse commune)</span></>}</span><strong className="stat-value num">{fmtAr(r.total.expenses)}</strong></div>
          {r.total.boss > 0 && <div className="card stat stat-strong"><span className="small muted">Dépenses payées par le patron <span className="muted">(hors caisse)</span></span><strong className="stat-value num">{fmtAr(r.total.boss)}</strong></div>}
          {withProfit && <div className="card stat stat-strong"><span className="small muted">Bénéfice</span><strong className="stat-value num">{signed(Math.round(r.total.profit))}</strong></div>}
        </div>
        {r.total.boss > 0 && <p className="month-total-exp"><strong>Total des dépenses : {fmtAr(r.total.expenses + r.total.boss)}</strong> <span className="small muted">(caisse {fmtAr(r.total.expenses)} + payées par le patron {fmtAr(r.total.boss)}). Les dépenses payées par le patron ne changent ni « À verser » ni le versement.</span></p>}
        {withProfit && <p className="small muted" style={{ marginTop: -4 }}>Bénéfice = ventes {fmtAr(r.total.sales)} (remises et retours déduits) − coût des articles vendus <strong>{fmtAr(r.total.cost)}</strong> − toutes les dépenses {fmtAr(r.total.allExpenses)}{r.total.boss ? <> (dont payées par le patron {fmtAr(r.total.boss)})</> : null}{r.total.boost ? <> − boost {fmtAr(r.total.boost)}</> : null}, calculé comme dans Rapports → Rapport au patron, semaine par semaine.</p>}
        <div className="card month-payout">
          <h3>Versement au patron {withProfit && <span className="small muted">(ce n’est pas le bénéfice)</span>}</h3>
          <div className="month-payout-grid">
            <div><span className="small muted">À verser (ventes − dépenses)</span><strong className="num">{fmtAr(r.total.rest)}</strong></div>
            <div><span className="small muted">Remis au patron</span><strong className="num">{fmtAr(r.total.paid)}</strong></div>
            <div><span className="small muted">Écart (remis − à verser des semaines versées)</span><strong className="num">{signed(Math.round(r.total.paid - r.weeks.filter((w) => w.paid != null).reduce((t, w) => t + w.rest, 0)))}</strong></div>
          </div>
        </div>

        <div className="card card-flush">
          <div className="card-pad row-between"><div><h2>Semaine par semaine</h2><p className="small muted">Touchez une semaine pour l’ouvrir.</p></div>
            <div className="row" style={{ gap: 6 }}><Button variant="ghost" icon="download" onClick={exportXlsx}>Excel</Button><Button variant="ghost" icon="printer" onClick={() => setPrint(true)}>Imprimer / PDF</Button></div></div>
          <div className="table-wrap"><table className="table month-weeks">
            <thead><tr><th>Semaine</th><th className="t-num">Ventes</th><th className="t-num">Dépenses</th>{withProfit && <th className="t-num">Bénéfice</th>}<th className="t-num">À verser</th><th className="t-num">Remis</th><th>État</th></tr></thead>
            <tbody>
              {r.weeks.map((w) => (
                <tr key={w.monday} className="row-link" tabIndex={0} role="link" aria-label={`Ouvrir la ${w.label.toLowerCase()}`} onClick={() => onOpenWeek(w.monday)} onKeyDown={(e) => e.key === 'Enter' && onOpenWeek(w.monday)}>
                  <td data-label="Semaine"><a href={`#/recapitulatif`} onClick={(e) => { e.preventDefault(); onOpenWeek(w.monday); }}>{fmtDate(w.monday)}&nbsp;→ {fmtDate(w.saturday)}</a></td>
                  <td className="t-num" data-label="Ventes">{fmtAr(w.sales)}</td>
                  <td className="t-num neg" data-label="Dépenses">{w.expenses ? `− ${fmtAr(w.expenses)}` : '—'}{w.boss ? <div className="small">+ patron − {fmtAr(w.boss)}</div> : null}</td>
                  {withProfit && <td className={`t-num ${w.profit < 0 ? 'neg' : 'pos'}`} data-label="Bénéfice">{signed(Math.round(w.profit))}</td>}
                  <td className="t-num" data-label="À verser"><strong>{fmtAr(w.rest)}</strong></td>
                  <td className="t-num" data-label="Remis">{w.paid == null ? '—' : fmtAr(w.paid)}</td>
                  <td data-label="État"><Badge tone={STATUS[w.status].tone}>{STATUS[w.status].label}</Badge></td>
                </tr>
              ))}
              <tr className="t-total"><td>Total ({n} sem.){r.provisional ? <div className="small muted">provisoire</div> : null}</td><td className="t-num" data-label="Ventes">{fmtAr(r.total.sales)}</td><td className="t-num" data-label="Dépenses">{r.total.expenses ? `− ${fmtAr(r.total.expenses)}` : '—'}{r.total.boss ? <div className="small">+ patron − {fmtAr(r.total.boss)}</div> : null}</td>{withProfit && <td className="t-num" data-label="Bénéfice">{signed(Math.round(r.total.profit))}</td>}<td className="t-num" data-label="À verser"><strong>{fmtAr(r.total.rest)}</strong></td><td className="t-num" data-label="Remis">{fmtAr(r.total.paid)}</td><td className="month-empty" /></tr>
            </tbody>
          </table></div>
        </div>

        <div className="card card-flush">
          <div className="card-pad row-between"><h2>{r.total.boss ? 'Dépenses de la caisse par catégorie' : 'Dépenses par catégorie'}</h2><strong className="num">{fmtAr(r.total.expenses)}</strong></div>
          {r.categories.length === 0 ? <p className="card-pad small muted">Aucune dépense de la caisse commune sur la période.</p> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Catégorie</th><th className="t-num">Montant</th><th className="t-num">Part</th></tr></thead>
              <tbody>
                {r.categories.map((c) => <tr key={c.name}><td>{c.name}</td><td className="t-num">{fmtAr(c.amount)}</td><td className="t-num muted">{r.total.expenses ? `${Math.round((c.amount / r.total.expenses) * 100)} %` : ''}</td></tr>)}
                <tr className="t-total"><td>Total</td><td className="t-num">{fmtAr(r.total.expenses)}</td><td /></tr>
              </tbody>
            </table></div>
          )}
          {r.total.boss > 0 && <>
            <div className="card-pad row-between"><h3>Dépenses payées par le patron <span className="small muted">(hors caisse)</span></h3><strong className="num">{fmtAr(r.total.boss)}</strong></div>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Catégorie</th><th className="t-num">Montant</th></tr></thead>
              <tbody>
                {r.bossCategories.map((c) => <tr key={c.name}><td>{c.name}</td><td className="t-num">{fmtAr(c.amount)}</td></tr>)}
                <tr className="t-total"><td>Total des dépenses (caisse + patron)</td><td className="t-num">{fmtAr(r.total.expenses + r.total.boss)}</td></tr>
              </tbody>
            </table></div>
          </>}
        </div>
        <MonthShare text={monthText(r, { name: loaded && !changed ? loaded.name : undefined, company: company.name, withProfit, sender: currentUser()?.fullName })} provisional={r.provisional} />
      </>}

      {saving && <SaveMonthModal id={saving.id} initialName={saving.name} first={first} last={last} onClose={() => setSaving(null)} onSaved={(id) => { setLoadedId(id); setSaving(null); }} />}
      {askDelete && loaded && <Confirm title={`Supprimer « ${loaded.name} » ?`} confirmLabel="Supprimer" message={<p>Seul l’enregistrement de cette période est supprimé. Les ventes, dépenses et versements ne changent pas.</p>}
        onConfirm={async () => { await deleteMonth(loaded.id); setLoadedId(''); toast('Mois supprimé'); }} onClose={() => setAskDelete(false)} />}
      {print && r && <PrintDialog docs={[{ key: 'mois', label: `Récapitulatif — ${title}`, build: () => sectionsDoc(`Récapitulatif — ${title}`, `${periodLabel(first, last)} · ${n} semaine(s)${r.provisional ? ' · provisoire' : ''}`, sections(), company) }]} onClose={() => setPrint(false)} />}
    </>
  );
}

function SaveMonthModal({ id, initialName, first, last, onClose, onSaved }: { id?: string; initialName: string; first: string; last: string; onClose: () => void; onSaved: (id: string) => void }) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const over = overlaps(first, last, id);
  return (
    <Modal title={id ? 'Modifier le mois enregistré' : 'Enregistrer ce mois'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Annuler</Button>
      <Button busy={busy} disabled={!name.trim()} onClick={async () => { setBusy(true); try { const x = await saveMonth({ id, name, first, last }); toast('Mois enregistré'); onSaved(x); } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); } }}>Enregistrer</Button>
    </>}>
      <div className="stack-s">
        <TextField label="Nom" required value={name} onChange={setName} placeholder="Ex. Décembre 2026" autoFocus />
        <p className="small">{periodLabel(first, last)} · {weekCount(first, last)} semaine(s)</p>
        {over.length > 0 && <div className="notice"><Icon name="alert" /><span>Déjà dans un autre mois enregistré : {over.map((o) => `« ${o.s.name} » (${fmtDate(o.from)}${o.from !== o.to ? ` → ${fmtDate(o.to)}` : ''})`).join(', ')}. Vous pouvez quand même enregistrer.</span></div>}
      </div>
    </Modal>
  );
}


/** Envoi WhatsApp du mois : message déjà rédigé, aperçu, puis WhatsApp s'ouvre pour choisir le contact ou le groupe. */
function MonthShare({ text, provisional }: { text: string; provisional: boolean }) {
  const [shown, setShown] = useState(false);
  const href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  return (
    <div className="card stack-s month-share">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div><h2>Envoyer le récapitulatif du mois</h2><p className="small muted">Message déjà rédigé avec les chiffres de l’écran. Vérifiez l’aperçu, puis choisissez le contact ou le groupe dans WhatsApp.{provisional ? ' Le message indique « provisoire » (semaine en cours).' : ''}</p></div>
        {!shown && <Button variant="ghost" onClick={() => setShown(true)}>Voir l’aperçu</Button>}
      </div>
      {shown && <pre className="recap-text" aria-label="Aperçu du message">{text}</pre>}
      <div className="row">
        <a className="btn btn-primary" href={href} target="_blank" rel="noreferrer" onClick={(e) => { if (!shown) { e.preventDefault(); setShown(true); toast('Vérifiez l’aperçu, puis touchez de nouveau « Envoyer par WhatsApp »'); } }}><Icon name="share" />Envoyer par WhatsApp</a>
        <Button variant="ghost" onClick={async () => { try { await navigator.clipboard.writeText(text); toast('Message copié'); } catch { toast('Copie impossible sur cet appareil', 'error'); } }}>Copier</Button>
      </div>
    </div>
  );
}
