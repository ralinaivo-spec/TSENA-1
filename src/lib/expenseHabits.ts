// Dépenses habituelles (sakafo, frais, crédit…) : couples catégorie + description qui reviennent souvent, pour ne pas les
// ressaisir. Ce ne sont pas des charges fixes : le montant peut changer, et RIEN n'est jamais enregistré tout seul.
// Calculées à partir des dépenses des 60 derniers jours (hors charges fixes, virements, opérations liées, et hors dépenses
// payées par le patron qui ne sont pas dans les mouvements de caisse). Préférences (épinglée, masquée, ajoutée à la main) :
// un enregistrement par dépense habituelle dans la table synchronisée « settings » (kind 'expenseHabit').
import { all, save, type BaseRecord } from './db';
import { audit } from './auth';
import { normText } from './catalog';
import { addDays, dayOf, today, type AccountId, type CashMove } from './money';

export interface Habit { key: string; id: string; categoryId: string; label: string; typeId?: string; account: AccountId; lastAmount: number; lastAt?: string; count: number; pinned: boolean; custom: boolean }
interface HabitPref extends BaseRecord { kind: 'expenseHabit'; key: string; pinned?: boolean; hidden?: boolean; custom?: { categoryId: string; label: string; typeId?: string; account: AccountId; amount: number } | null }

export const normLabel = (s: string) => normText(s).replace(/\s+/g, ' ').trim();
export const habitKey = (categoryId: string, label: string) => `${categoryId}|${normLabel(label)}`;
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const habitId = (key: string) => `habit_${hash(key)}`;

/** Dépenses qui peuvent servir de modèle : saisies à la main (pas une charge fixe, un virement ou une opération liée). */
export const isHabitSource = (m: CashMove) => m.type === 'expense' && !m.recurringId && !m.transferId && !m.refType && m.typeId !== 'et-fixe' && !!m.categoryId;

const prefs = () => all<HabitPref>('settings').filter((s) => s.kind === 'expenseHabit');

/** Toutes les dépenses habituelles (hors masquées sauf si demandé), épinglées d'abord puis les plus fréquentes. */
export function habits(o: { includeHidden?: boolean; todayYmd?: string } = {}): (Habit & { hidden: boolean })[] {
  const from = addDays(o.todayYmd ?? today(), -60);
  const map = new Map<string, Habit & { hidden: boolean }>();
  const moves = all<CashMove>('cashMoves').filter((m) => isHabitSource(m) && dayOf(m.at) >= from).sort((a, b) => a.at.localeCompare(b.at));
  for (const m of moves) {
    const label = (m.label ?? '').trim();
    if (!label) continue;
    const key = habitKey(m.categoryId!, label);
    const h = map.get(key) ?? { key, id: habitId(key), categoryId: m.categoryId!, label, account: m.account, lastAmount: 0, count: 0, pinned: false, custom: false, hidden: false };
    h.count++; h.label = label; h.typeId = m.typeId; h.account = m.account; h.lastAmount = -m.amount; h.lastAt = m.at;
    map.set(key, h);
  }
  for (const p of prefs()) {
    let h = map.get(p.key);
    if (!h && p.custom) { h = { key: p.key, id: p.id, categoryId: p.custom.categoryId, label: p.custom.label, typeId: p.custom.typeId, account: p.custom.account, lastAmount: p.custom.amount, count: 0, pinned: false, custom: true, hidden: false }; map.set(p.key, h); }
    if (!h) continue;
    h.pinned = !!p.pinned; h.hidden = !!p.hidden;
  }
  const out = [...map.values()].filter((h) => o.includeHidden || !h.hidden);
  return out.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.count - a.count || (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || a.label.localeCompare(b.label, 'fr'));
}
export const topHabits = (n = 8) => habits().slice(0, n);

/** Même dépense (catégorie + description) déjà saisie ce jour-là ? (avertissement seulement) */
export function alreadyEntered(categoryId: string, label: string, ymd: string) {
  const key = habitKey(categoryId, label);
  return all<CashMove>('cashMoves').filter((m) => m.type === 'expense' && m.categoryId && dayOf(m.at) === ymd && habitKey(m.categoryId, m.label ?? '') === key);
}

/** Libellés déjà utilisés qui contiennent le texte tapé (sans majuscules ni accents), ceux de la catégorie d'abord. */
export function labelSuggestions(q: string, categoryId?: string, limit = 6) {
  const n = normLabel(q);
  if (!n) return [];
  const seen = new Map<string, { label: string; count: number; same: boolean }>();
  for (const m of all<CashMove>('cashMoves')) {
    if (m.type !== 'expense' || !m.label?.trim()) continue;
    const l = m.label.trim(); const k = normLabel(l);
    if (!k.includes(n) || k === n) continue;
    const e = seen.get(k) ?? { label: l, count: 0, same: false };
    e.count++; if (m.categoryId === categoryId) e.same = true; seen.set(k, e);
  }
  return [...seen.values()].sort((a, b) => Number(b.same) - Number(a.same) || b.count - a.count).slice(0, limit).map((e) => e.label);
}

async function setPref(h: { key: string; id?: string }, patch: Partial<HabitPref>) {
  const id = h.id ?? habitId(h.key);
  await save('settings', { id, kind: 'expenseHabit', key: h.key, ...patch });
}
export async function pinHabit(h: Habit, pinned: boolean) { await setPref(h, { pinned }); await audit(pinned ? 'Dépense habituelle épinglée' : 'Dépense habituelle désépinglée', h.label); }
export async function hideHabit(h: Habit, hidden: boolean) { await setPref(h, { hidden }); await audit(hidden ? 'Dépense habituelle masquée' : 'Dépense habituelle réaffichée', h.label); }
export async function addHabit(input: { categoryId: string; label: string; typeId?: string; account: AccountId; amount: number }) {
  const label = input.label.trim();
  if (!input.categoryId || !label) throw new Error('Catégorie et description obligatoires.');
  const key = habitKey(input.categoryId, label);
  await setPref({ key }, { custom: { ...input, label, amount: Math.max(0, Math.round(input.amount || 0)) }, hidden: false, pinned: true });
  await audit('Dépense habituelle ajoutée', `${label} (${Math.round(input.amount || 0)} Ar) — rien n’est enregistré automatiquement`);
}
