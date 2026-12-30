// « Saisie rapide du jour » : les dépenses habituelles avec une case à cocher et le dernier montant (modifiable), une date
// commune et le total. Rien n'est coché au départ ; un seul « Enregistrer » crée une dépense séparée par ligne cochée.
// Rien n'est jamais enregistré automatiquement. Mêmes règles que « Nouvelle dépense » (droits, semaines clôturées).
import { useMemo, useState } from 'react';
import { useCan } from '../lib/auth';
import { useTable } from '../lib/db';
import { fmtAr, parseAr } from '../lib/catalog';
import { ACCOUNTS, ACCOUNT_IDS, addMove, atFor, today, typeForCat, type AccountId, type CashMove, type FinanceCategory } from '../lib/money';
import { closedBy } from '../lib/closed';
import { addHabit, alreadyEntered, habits, hideHabit, pinHabit, type Habit } from '../lib/expenseHabits';
import { Button, IconButton, Modal, SelectField, TextField, fmtDate, toast } from '../ui/kit';
import { Icon } from '../ui/icons';

export function QuickExpenses({ onClose }: { onClose: () => void }) {
  const can = useCan();
  const moves = useTable<CashMove>('cashMoves'); const settings = useTable('settings');
  const cats = useTable<FinanceCategory>('financeCategories');
  const [date, setDate] = useState(today());
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useMemo(() => habits({ includeHidden: true }), [moves, settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const visible = list.filter((h) => !h.hidden);
  // Liste principale : épinglées, ajoutées à la main, ou saisies au moins 3 fois en 60 jours ; les autres sous « Voir les autres ».
  const isMain = (h: Habit) => h.pinned || h.custom || h.count >= 3;
  const shown = visible.filter(isMain);
  const others = visible.filter((h) => !isMain(h));
  const [showOthers, setShowOthers] = useState(false);
  const pinned = visible.filter((h) => h.pinned);
  const hidden = list.filter((h) => h.hidden);
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? '—';
  const amt = (h: Habit) => parseAr(amounts[h.key] ?? (h.lastAmount ? String(h.lastAmount) : '')) ?? 0;
  const sel = visible.filter((h) => checked[h.key]);
  const total = sel.reduce((t, h) => t + amt(h), 0);
  const closed = closedBy(date);
  const missing = sel.filter((h) => !(amt(h) > 0));
  const manage = can('expenses.manage');
  const row = (h: Habit) => {
            const done = alreadyEntered(h.categoryId, h.label, date);
            const on = !!checked[h.key];
            return (
              <li key={h.key} className={`quick-row ${on ? 'on' : ''}`}>
                <input type="checkbox" checked={on} aria-label={`Cocher ${h.label}`} onChange={(e) => setChecked({ ...checked, [h.key]: e.target.checked })} />
                <label className="q-main" onClick={() => setChecked({ ...checked, [h.key]: !on })}>
                  <strong>{h.pinned ? '📌 ' : ''}{h.label}</strong>
                  <span className="small muted">{catName(h.categoryId)} · {ACCOUNTS[h.account]}{h.count ? ` · ${h.count} fois en 60 j` : ' · ajoutée à la main'}</span>
                  {done.length > 0 && <span className="small" style={{ display: 'block' }}><span className="chip-done">déjà saisie</span> le {fmtDate(date)} : {done.map((m) => fmtAr(-m.amount)).join(', ')}</span>}
                </label>
                <div className="q-amt"><input className="cell-input num-input" inputMode="numeric" aria-label={`Montant ${h.label}`} placeholder="Montant" value={amounts[h.key] ?? (h.lastAmount ? String(h.lastAmount) : '')} onChange={(e) => { setAmounts({ ...amounts, [h.key]: e.target.value }); if (!on && e.target.value) setChecked({ ...checked, [h.key]: true }); }} /></div>
                {manage && <div className="q-act">
                  <IconButton icon="tag" label={h.pinned ? `Désépingler ${h.label}` : `Épingler ${h.label}`} onClick={() => pinHabit(h, !h.pinned)} />
                  <IconButton icon="eye" label={`Masquer ${h.label}`} onClick={() => hideHabit(h, true)} />
                </div>}
              </li>
            );
          };
  return (
    <Modal title="Saisie rapide du jour" onClose={onClose} wide
      footer={<>
        <span className="quick-total muted" style={{ marginRight: 'auto' }}>{sel.length} cochée{sel.length > 1 ? 's' : ''} · <strong className="num">{fmtAr(total)}</strong></span>
        <Button variant="ghost" onClick={onClose}>Annuler</Button>
        <Button busy={busy} disabled={!manage || !sel.length || !!closed || missing.length > 0} onClick={async () => {
          setBusy(true);
          try {
            for (const h of sel) {
              const c = cats.find((x) => x.id === h.categoryId);
              await addMove({ at: atFor(date), account: h.account, amount: -Math.abs(amt(h)), type: 'expense', categoryId: h.categoryId, typeId: h.typeId ?? typeForCat(c), label: h.label });
            }
            toast(`${sel.length} dépense${sel.length > 1 ? 's' : ''} enregistrée${sel.length > 1 ? 's' : ''} (${fmtAr(total)})`); onClose();
          } catch (e: any) { toast(e.message, 'error'); setBusy(false); }
        }}>{sel.length ? `Enregistrer ${sel.length} dépense${sel.length > 1 ? 's' : ''}` : 'Enregistrer'}</Button>
      </>}>
      <div className="stack-s">
        <p className="small muted">Cochez les dépenses du jour, ajustez le montant si besoin, puis un seul « Enregistrer » : une dépense séparée par ligne cochée. Rien n’est coché ni enregistré automatiquement. (Sans charges fixes, virements ni dépenses payées par le patron.)</p>
        <div className="grid-2">
          <TextField label="Date (pour toutes les lignes)" type="date" value={date} max={today()} onChange={setDate} />
          <div className="row" style={{ alignItems: 'flex-end', gap: 6 }}>
            <Button variant="quiet" disabled={!pinned.length} title={pinned.length ? undefined : 'Aucune dépense épinglée'} onClick={() => setChecked({ ...checked, ...Object.fromEntries(pinned.filter((h) => !alreadyEntered(h.categoryId, h.label, date).length).map((h) => [h.key, true])) })}>Cocher les épinglées</Button>
            {sel.length > 0 && <Button variant="quiet" onClick={() => setChecked({})}>Tout décocher</Button>}
          </div>
        </div>
        {!pinned.length && <p className="small muted">« Cocher les épinglées » : épinglez d’abord vos dépenses de chaque jour (🏷️) ; seules les épinglées pas encore saisies à cette date seront cochées.</p>}
        {closed && <div className="notice notice-danger"><Icon name="lock" /><span>Semaine clôturée (versement au patron validé) : choisissez une autre date.</span></div>}
        {missing.length > 0 && <div className="notice notice-warn"><Icon name="alert" /><span>Indiquez le montant de : {missing.map((h) => h.label).join(', ')}.</span></div>}
        {shown.length === 0 ? <p className="muted">Aucune dépense épinglée, ajoutée à la main ou saisie au moins 3 fois en 60 jours. Épinglez-en depuis « Voir les autres » ou ajoutez-en une.</p> : (
          <ul className="quick-list">{shown.map(row)}</ul>
        )}
        {others.length > 0 && <div className="stack-s">
          <button type="button" className="link-btn" aria-expanded={showOthers} style={{ justifySelf: 'start', paddingLeft: 0 }} onClick={() => setShowOthers(!showOthers)}>{showOthers ? 'Cacher les autres' : `Voir les autres (${others.length})`}</button>
          {showOthers && <><p className="small muted">Saisies moins de 3 fois en 60 jours. Épinglez (🏷️) celles qui reviennent chaque jour pour les voir en haut.</p><ul className="quick-list">{others.map(row)}</ul></>}
        </div>}
        {manage && <div className="row" style={{ gap: 6 }}>
          {!adding && <Button variant="ghost" icon="plus" onClick={() => setAdding(true)}>Ajouter une dépense habituelle</Button>}
          {hidden.length > 0 && <Button variant="quiet" onClick={() => setShowHidden(!showHidden)}>{showHidden ? 'Cacher' : 'Voir'} les masquées ({hidden.length})</Button>}
        </div>}
        {adding && <AddHabit cats={cats} onDone={() => setAdding(false)} />}
        {showHidden && hidden.length > 0 && <ul className="quick-list">{hidden.map((h) => (
          <li key={h.key} className="quick-row" style={{ gridTemplateColumns: '1fr auto' }}>
            <span className="q-main"><strong>{h.label}</strong><span className="small muted">{catName(h.categoryId)} · masquée</span></span>
            <Button variant="quiet" onClick={() => hideHabit(h, false)}>Réafficher</Button>
          </li>
        ))}</ul>}
      </div>
    </Modal>
  );
}

function AddHabit({ cats, onDone }: { cats: FinanceCategory[]; onDone: () => void }) {
  const [categoryId, setCat] = useState('');
  const [label, setLabel] = useState('');
  const [account, setAccount] = useState<AccountId>('cash');
  const [amount, setAmount] = useState('');
  const list = cats.filter((c) => c.kind === 'expense' && c.active !== false).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return (
    <div className="card stack-s" style={{ background: 'var(--surface-2, transparent)' }}>
      <strong>Nouvelle dépense habituelle</strong>
      <div className="grid-2">
        <SelectField label="Catégorie" required value={categoryId} onChange={setCat} options={[{ value: '', label: '— Choisir —' }, ...list.map((c) => ({ value: c.id, label: c.name }))]} />
        <TextField label="Description" required value={label} onChange={setLabel} placeholder="Ex. Sakafo antoandro" />
        <SelectField label="Payé depuis" value={account} onChange={(v) => setAccount(v as AccountId)} options={ACCOUNT_IDS.map((a) => ({ value: a, label: ACCOUNTS[a] }))} />
        <TextField label="Montant habituel (Ar)" value={amount} onChange={setAmount} inputMode="numeric" />
      </div>
      <p className="small muted">Elle apparaîtra dans la liste (épinglée) ; rien n’est enregistré comme dépense tant que vous ne la cochez pas.</p>
      <div className="row" style={{ gap: 6 }}>
        <Button disabled={!categoryId || !label.trim()} onClick={async () => { try { await addHabit({ categoryId, label, account, amount: parseAr(amount) ?? 0, typeId: typeForCat(cats.find((c) => c.id === categoryId)) }); toast('Dépense habituelle ajoutée'); onDone(); } catch (e: any) { toast(e.message, 'error'); } }}>Ajouter</Button>
        <Button variant="quiet" onClick={onDone}>Annuler</Button>
      </div>
    </div>
  );
}
