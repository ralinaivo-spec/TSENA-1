// Dépenses « payées par le patron (hors caisse) » : ex. dépenses oubliées d'une semaine déjà versée, payées par le patron
// lui-même. Table à part (bossExpenses) : elles ne touchent AUCUN compte (caisse, MVola, Orange, Airtel, banque), ni la
// Caisse du jour, ni « À verser », « Remis », l'écart ou le versement enregistré ; la semaine reste clôturée.
// Elles comptent seulement dans le bénéfice, à leur date (semaine, Mois, Rapport au patron, Bénéfice et perte…).
// Rangées dans la table synchronisée « settings » (kind 'bossExpense', un enregistrement chacune) : pas de nouvelle table,
// donc pas de mise à niveau de la base sur les appareils (aucun onglet ni vendeur bloqué) ; les appareils pas encore à
// jour les gardent sans les compter nulle part.
import { all, get, newId, save, type BaseRecord } from './db';
import { audit, currentUser, isAdministrator } from './auth';
import { atFor, dayOf, mondayOf, addDays, today, type CashMove } from './money';

export interface BossExpense extends BaseRecord { kind: 'bossExpense'; at: string; amount: number; categoryId: string; label: string; reason: string; userName?: string }

const inRange = (d: string, from?: string, to?: string) => (!from || d >= from) && (!to || d <= to);
export const bossExpenses = (from?: string, to?: string) =>
  all<BossExpense>('settings').filter((e) => e.kind === 'bossExpense' && inRange(dayOf(e.at), from, to)).sort((a, b) => a.at.localeCompare(b.at));
export const bossTotal = (from?: string, to?: string) => bossExpenses(from, to).reduce((t, e) => t + e.amount, 0);

const catLabel = (id: string) => all<BaseRecord & { name: string }>('financeCategories').find((c) => c.id === id)?.name ?? 'Sans catégorie';
const fr = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('fr-FR');
const ar = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} Ar`;

/** Dépenses de même montant et même catégorie dans la même semaine (lundi → dimanche) : risque de doublon. */
export function possibleDuplicates(ymd: string, amount: number, categoryId: string, exceptId?: string) {
  const from = mondayOf(ymd), to = addDays(from, 6);
  const out: { kind: 'caisse' | 'patron'; ymd: string; amount: number; label: string; who?: string }[] = [];
  for (const m of all<CashMove>('cashMoves')) {
    if (m.type !== 'expense' || m.categoryId !== categoryId || Math.abs(m.amount) !== amount || !inRange(dayOf(m.at), from, to)) continue;
    out.push({ kind: 'caisse', ymd: dayOf(m.at), amount, label: m.label ?? '', who: m.userName });
  }
  for (const e of bossExpenses(from, to)) if (e.id !== exceptId && e.categoryId === categoryId && e.amount === amount) out.push({ kind: 'patron', ymd: dayOf(e.at), amount, label: e.label, who: e.userName });
  return out;
}

function check(input: { ymd: string; amount: number; categoryId: string; label: string; reason: string }) {
  if (!isAdministrator(currentUser())) throw new Error('Réservé à l’Administrateur / Gérant.');
  if (!input.ymd) throw new Error('Indiquez la date de la dépense.');
  if (input.ymd > today()) throw new Error('La date ne peut pas être dans le futur.');
  if (!input.categoryId) throw new Error('Choisissez la catégorie.');
  if (!(input.amount > 0)) throw new Error('Indiquez le montant.');
  if (!input.label.trim()) throw new Error('Indiquez la description.');
  if (!input.reason.trim()) throw new Error('Indiquez le motif.');
}
const describe = (e: { at: string; amount: number; categoryId: string; label: string }) => `${fr(dayOf(e.at))} · ${catLabel(e.categoryId)} · ${ar(e.amount)} · ${e.label}`;

/** Ajout : possible même dans une semaine déjà versée (aucun effet sur la caisse ni le versement). */
export async function addBossExpense(input: { ymd: string; amount: number; categoryId: string; label: string; reason: string }) {
  check(input);
  const at = input.ymd === today() ? atFor(input.ymd) : new Date(`${input.ymd}T12:00:00`).toISOString();
  const [r] = await save('settings', { id: `bossexp_${newId()}`, kind: 'bossExpense', at, amount: Math.round(input.amount), categoryId: input.categoryId, label: input.label.trim(), reason: input.reason.trim(), userName: currentUser()?.fullName });
  await audit('Dépense payée par le patron (hors caisse)', `${describe(r as BossExpense)} — motif : ${input.reason.trim()} (aucun effet sur la caisse ni sur le versement)`, 'settings', r.id, 'high');
  return r as BossExpense;
}

export async function editBossExpense(id: string, input: { ymd: string; amount: number; categoryId: string; label: string; reason: string }, why: string) {
  check(input);
  if (!why.trim()) throw new Error('Indiquez le motif de la correction.');
  const e = get<BossExpense>('settings', id);
  if (!e || e.kind !== 'bossExpense') throw new Error('Dépense introuvable.');
  const at = input.ymd === dayOf(e.at) ? e.at : new Date(`${input.ymd}T12:00:00`).toISOString();
  const next = { at, amount: Math.round(input.amount), categoryId: input.categoryId, label: input.label.trim(), reason: input.reason.trim() };
  await save('settings', { id, ...next });
  await audit('Correction d’une dépense payée par le patron', `${describe(e)} → ${describe(next)} — motif de la correction : ${why.trim()}`, 'settings', id, 'high');
}

export async function deleteBossExpense(id: string, why: string) {
  if (!isAdministrator(currentUser())) throw new Error('Réservé à l’Administrateur / Gérant.');
  if (!why.trim()) throw new Error('Indiquez le motif de la suppression.');
  const e = get<BossExpense>('settings', id);
  if (!e || e.kind !== 'bossExpense') return;
  await save('settings', { id, deleted: true });
  await audit('Dépense payée par le patron supprimée', `${describe(e)} — motif : ${why.trim()}`, 'settings', id, 'high');
}

export { catLabel as bossCatName };
