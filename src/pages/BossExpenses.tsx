// Dépenses → onglet « Payées par le patron » : dépenses hors caisse (ex. oubliées d'une semaine déjà versée, payées par le
// patron). Saisie, correction et suppression réservées à l'Administrateur / Gérant, avec motif ; elles ne touchent ni les
// comptes, ni la Caisse du jour, ni le versement : seulement le bénéfice, à leur date.
import { useState } from 'react';
import { currentUser, isAdministrator } from '../lib/auth';
import { useTable } from '../lib/db';
import { fmtAr, parseAr } from '../lib/catalog';
import { dayOf, mondayOf, addDays, today, type FinanceCategory } from '../lib/money';
import { closedBy } from '../lib/closed';
import { addBossExpense, bossCatName, bossExpenses, deleteBossExpense, editBossExpense, possibleDuplicates, type BossExpense } from '../lib/bossExpenses';
import { Badge, Button, Empty, IconButton, Modal, SelectField, TextField, fmtDate, toast } from '../ui/kit';
import { Icon } from '../ui/icons';
import { PeriodPicker, defaultPeriod, type Period } from '../ui/period';
import { exportTables, type Col } from '../ui/table';

export function BossExpensesTab() {
  useTable('settings'); useTable('cashMoves'); useTable('payouts');
  const cats = useTable<FinanceCategory>('financeCategories');
  const admin = isAdministrator(currentUser());
  const [period, setPeriod] = useState<Period>(defaultPeriod('month'));
  const [form, setForm] = useState<null | { edit?: BossExpense }>(null);
  const [del, setDel] = useState<BossExpense | null>(null);
  const list = bossExpenses(period.key === 'all' ? undefined : period.from, period.key === 'all' ? undefined : period.to).reverse();
  const total = list.reduce((t, e) => t + e.amount, 0);
  const exportXlsx = () => {
    const cols: Col<BossExpense>[] = [
      { key: 'd', label: 'Date', value: (e) => dayOf(e.at), width: 12 },
      { key: 'c', label: 'Catégorie', value: (e) => bossCatName(e.categoryId), width: 24 },
      { key: 'l', label: 'Description', value: (e) => e.label, width: 34 },
      { key: 'r', label: 'Motif', value: (e) => e.reason, width: 34 },
      { key: 'u', label: 'Saisie par', value: (e) => e.userName ?? '', width: 18 },
      { key: 'm', label: 'Montant', value: (e) => e.amount, money: true, width: 14 },
    ];
    exportTables('depenses_payees_par_le_patron.xlsx', [{ name: 'Payées par le patron', cols, rows: [...list] }]);
  };
  return (
    <div className="stack">
      <div className="notice"><Icon name="wallet" /><span>
        <strong>Dépenses payées par le patron (hors caisse)</strong> : pour une dépense que le patron a payée lui-même (ex. oubliée dans une semaine déjà versée).
        Elle compte <strong>seulement dans le bénéfice</strong>, à sa date (semaine, Mois, Rapport au patron, Bénéfice et perte). Elle ne change <strong>ni les soldes</strong> (caisse, MVola, Orange, Airtel, banque), <strong>ni la Caisse du jour</strong>, ni « À verser », « Remis », l’écart ou le versement enregistré : la semaine reste clôturée.
      </span></div>
      <div className="card stack-s">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <PeriodPicker value={period} onChange={setPeriod} allowFuture={false} />
          <div className="row" style={{ gap: 6 }}>
            <Button variant="ghost" icon="download" disabled={!list.length} onClick={exportXlsx}>Excel</Button>
            {admin && <Button icon="plus" onClick={() => setForm({})}>Dépense payée par le patron</Button>}
          </div>
        </div>
        {!admin && <p className="small muted">Saisie, correction et suppression réservées à l’Administrateur / Gérant.</p>}
      </div>
      {list.length === 0 ? <Empty icon="wallet" title="Aucune dépense payée par le patron sur la période" /> : (
        <div className="card card-flush">
          <div className="card-pad row-between"><h2>{list.length} dépense{list.length > 1 ? 's' : ''}</h2><strong className="num">{fmtAr(total)}</strong></div>
          <ul className="list">{list.map((e) => (
            <li key={e.id} className="list-item boss-item">
              <div className="list-item-main">
                <span className="list-item-title">{e.label} <Badge>Payée par le patron</Badge>{closedBy(dayOf(e.at)) ? <Badge tone="neutral">semaine versée</Badge> : null}</span>
                <p className="small muted">{fmtDate(dayOf(e.at))} · {bossCatName(e.categoryId)} · motif : {e.reason}{e.userName ? ` · saisie par ${e.userName}` : ''}</p>
              </div>
              <strong className="num neg">− {fmtAr(e.amount)}</strong>
              {admin && <><IconButton icon="edit" label="Corriger" onClick={() => setForm({ edit: e })} /><IconButton icon="trash" label="Supprimer" onClick={() => setDel(e)} /></>}
            </li>
          ))}</ul>
        </div>
      )}
      {form && <BossExpenseForm cats={cats} edit={form.edit} onClose={() => setForm(null)} />}
      {del && <DeleteBoss e={del} onClose={() => setDel(null)} />}
    </div>
  );
}

export function BossExpenseForm({ cats, edit, onClose }: { cats: FinanceCategory[]; edit?: BossExpense; onClose: () => void }) {
  const [ymd, setYmd] = useState(edit ? dayOf(edit.at) : today());
  const [categoryId, setCategoryId] = useState(edit?.categoryId ?? '');
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');
  const [label, setLabel] = useState(edit?.label ?? '');
  const [reason, setReason] = useState(edit?.reason ?? '');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const amt = parseAr(amount) ?? 0;
  const dups = ymd && categoryId && amt ? possibleDuplicates(ymd, amt, categoryId, edit?.id) : [];
  const closed = ymd ? closedBy(ymd) : undefined;
  const sunday = ymd && new Date(`${ymd}T12:00:00`).getDay() === 0;
  const ok = ymd && categoryId && amt > 0 && label.trim() && reason.trim() && (!edit || why.trim()) && ymd <= today();
  const expCats = cats.filter((c) => c.kind === 'expense' && (c.active !== false || c.id === edit?.categoryId));
  return (
    <Modal title={edit ? 'Corriger la dépense payée par le patron' : 'Dépense payée par le patron (hors caisse)'} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Annuler</Button><Button busy={busy} disabled={!ok} onClick={async () => {
        setBusy(true);
        try {
          const input = { ymd, amount: amt, categoryId, label, reason };
          if (edit) await editBossExpense(edit.id, input, why); else await addBossExpense(input);
          toast(edit ? 'Dépense corrigée' : 'Dépense payée par le patron enregistrée'); onClose();
        } catch (e: any) { toast(e.message, 'error'); setBusy(false); }
      }}>{edit ? 'Enregistrer la correction' : 'Enregistrer'}</Button></>}>
      <div className="stack-s">
        <p className="small muted">Aucun compte n’est touché (caisse, Mobile Money, banque) et le versement de la semaine ne change pas. Elle compte seulement dans le bénéfice, à sa date.</p>
        <div className="grid-2">
          <TextField label="Date de la dépense" type="date" required value={ymd} onChange={setYmd} max={today()} />
          <TextField label="Montant (Ar)" required value={amount} onChange={setAmount} inputMode="numeric" placeholder="Ex. 100 000" />
        </div>
        <SelectField label="Catégorie" required value={categoryId} onChange={setCategoryId} options={[{ value: '', label: '— Choisir —' }, ...expCats.map((c) => ({ value: c.id, label: c.name }))]} />
        <TextField label="Description" required value={label} onChange={setLabel} placeholder="Ex. Réparation du rideau" />
        <TextField label="Motif" required value={reason} onChange={setReason} placeholder="Ex. oubliée dans la semaine du 21/12, payée par le patron" />
        {edit && <TextField label="Motif de la correction" required value={why} onChange={setWhy} />}
        {closed && <p className="small"><Icon name="lock" /> Semaine déjà versée au patron ({fmtDate(mondayOf(ymd))} → {fmtDate(addDays(mondayOf(ymd), 5))}) : autorisé pour une dépense payée par le patron ; le versement et la clôture ne changent pas.</p>}
        {sunday && <p className="small muted">Dimanche : la semaine (Mois, versement) va du lundi au samedi ; cette dépense compte dans les rapports par date (Rapport au patron, Bénéfice et perte).</p>}
        {dups.length > 0 && <div className="notice"><Icon name="alert" /><span>
          <strong>Doublon possible :</strong> {dups.map((d, i) => <span key={i}>{i ? ' ; ' : ''}{d.kind === 'caisse' ? 'dépense de la caisse' : 'dépense payée par le patron'} du {fmtDate(d.ymd)} « {d.label} » ({fmtAr(d.amount)}){d.who ? `, saisie par ${d.who}` : ''}</span>)}. Même montant et même catégorie dans la semaine : vérifiez qu’elle n’est pas déjà enregistrée. Vous pouvez quand même enregistrer.
        </span></div>}
      </div>
    </Modal>
  );
}

function DeleteBoss({ e, onClose }: { e: BossExpense; onClose: () => void }) {
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Supprimer la dépense payée par le patron ?" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Annuler</Button><Button variant="danger" busy={busy} disabled={!why.trim()} onClick={async () => {
        setBusy(true); try { await deleteBossExpense(e.id, why); toast('Dépense supprimée'); onClose(); } catch (x: any) { toast(x.message, 'error'); setBusy(false); }
      }}>Supprimer</Button></>}>
      <div className="stack-s">
        <p>« {e.label} » du {fmtDate(dayOf(e.at))} — {fmtAr(e.amount)} ({bossCatName(e.categoryId)}). Le bénéfice de cette date augmentera de ce montant ; la caisse et le versement ne changent pas.</p>
        <div className="notice notice-danger"><Icon name="alert" /><span>Action notée dans le journal d’activité avec votre nom.</span></div>
        <TextField label="Motif de la suppression" required value={why} onChange={setWhy} />
      </div>
    </Modal>
  );
}
