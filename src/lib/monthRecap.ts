// Récapitulatifs → « Mois » : un mois de gestion choisi par l'utilisateur, de la semaine du … à la semaine du …
// (semaines lundi → samedi, les mêmes que la vue Semaine et le versement au patron). Affichage seulement :
// rien n'est recalculé ni modifié dans les ventes, dépenses ou versements enregistrés.
//
// Par semaine : ventes et dépenses de la caisse commune = exactement le tableau de la semaine (grid) ;
// à verser = ventes − dépenses (comme « Versement de la semaine ») ; remis = versement validé ;
// bénéfice = calcul du « Rapport au patron » (ventes remises comprises − prix de revient − toutes les dépenses − boost).
// Les totaux du mois sont la somme exacte des semaines.
import { all, get, newId, save, type BaseRecord } from './db';
import { audit, currentUser } from './auth';
import { moneyOut } from './analytics';
import { addDays, dayOf, mondayOf, today, type CashMove } from './money';
import { catName, grid, payoutOf, usdRate } from './payouts';
import { firstActivity } from './globalRecap';
import { bossExpenses, type BossExpense } from './bossExpenses';

export interface WeekLine {
  monday: string; saturday: string; label: string;
  sales: number; expenses: number; boss: number; rest: number; profit: number; cost: number; boost: number; allExpenses: number;
  paid: number | null; status: 'paid' | 'unpaid' | 'current';
}
export interface MonthTotals { sales: number; expenses: number; boss: number; rest: number; profit: number; paid: number; cost: number; boost: number; allExpenses: number }
export interface MonthRecap { first: string; last: string; from: string; to: string; weeks: WeekLine[]; total: MonthTotals; categories: { name: string; amount: number }[]; bossCategories: { name: string; amount: number }[]; expenseMoves: CashMove[]; bossMoves: BossExpense[]; provisional: boolean }

/** Saved month: a named range of weeks (stored in the synced « settings » table, one record each). */
export interface SavedMonth extends BaseRecord { kind: 'monthPeriod'; name: string; first: string; last: string; byName?: string }

const d2 = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const weekLabel = (monday: string) => `Semaine du ${d2(monday)} au ${d2(addDays(monday, 5))}`;
export const periodLabel = (first: string, last: string) => `Du lundi ${d2(first)} au samedi ${d2(addDays(last, 5))}`;

/** Weeks offered in the two lists: from the first activity to the current week, most recent first. */
export function weekChoices(todayYmd = today()): string[] {
  const out: string[] = [];
  const start = mondayOf(firstActivity());
  for (let m = mondayOf(todayYmd); m >= start && out.length < 260; m = addDays(m, -7)) out.push(m);
  return out;
}

/** Number of weeks between two Mondays (inclusive). */
export const weekCount = (first: string, last: string) => (last < first ? 0 : Math.round((Date.parse(last) - Date.parse(first)) / (7 * 86400_000)) + 1);

export function weekLine(monday: string, todayYmd = today()): WeekLine {
  const saturday = addDays(monday, 5);
  const g = grid(monday, saturday);
  const cost = Object.values(g.cost).reduce((t, v) => t + v, 0);
  const boost = Math.round(Object.values(g.boostUsd).reduce((t, v) => t + v, 0) * usdRate());
  const { expenses: allExpenses, boss } = moneyOut(monday, saturday); // toutes les dépenses, payées par le patron comprises
  const p = payoutOf(monday);
  const paid = p?.status === 'paid' ? p.amount : null;
  const status: WeekLine['status'] = saturday >= todayYmd ? 'current' : paid != null ? 'paid' : 'unpaid';
  return { monday, saturday, label: weekLabel(monday), sales: g.salesTotal, expenses: g.expensesTotal, boss, rest: g.rest, cost, boost, allExpenses, profit: g.salesTotal - cost - allExpenses - boost, paid, status };
}

export function monthRecap(first: string, last: string, todayYmd = today()): MonthRecap {
  const weeks: WeekLine[] = [];
  for (let m = first; m <= last; m = addDays(m, 7)) weeks.push(weekLine(m, todayYmd));
  const total: MonthTotals = { sales: 0, expenses: 0, boss: 0, rest: 0, profit: 0, paid: 0, cost: 0, boost: 0, allExpenses: 0 };
  for (const w of weeks) { total.sales += w.sales; total.expenses += w.expenses; total.boss += w.boss; total.rest += w.rest; total.profit += w.profit; total.paid += w.paid ?? 0; total.cost += w.cost; total.boost += w.boost; total.allExpenses += w.allExpenses; }
  // Dépenses de la caisse commune par catégorie : mêmes mouvements que la colonne « Dépenses » (lundi → samedi de chaque semaine).
  const inWeek = (d: string) => weeks.some((w) => d >= w.monday && d <= w.saturday);
  const expenseMoves = all<CashMove>('cashMoves').filter((m) => m.type === 'expense' && m.account === 'cash' && inWeek(dayOf(m.at))).sort((a, b) => a.at.localeCompare(b.at));
  const byCat = new Map<string, number>();
  for (const m of expenseMoves) { const n = catName(m.categoryId) || 'Sans catégorie'; byCat.set(n, (byCat.get(n) ?? 0) - m.amount); }
  const categories = [...byCat.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  const bossMoves = bossExpenses(first, addDays(last, 5)).filter((e) => inWeek(dayOf(e.at)));
  const byBoss = new Map<string, number>();
  for (const e of bossMoves) { const n = catName(e.categoryId) || 'Sans catégorie'; byBoss.set(n, (byBoss.get(n) ?? 0) + e.amount); }
  const bossCategories = [...byBoss.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  return { first, last, from: first, to: addDays(last, 5), weeks, total, categories, bossCategories, expenseMoves, bossMoves, provisional: weeks.some((w) => w.status === 'current') };
}

export const savedMonths = () => all<SavedMonth>('settings').filter((s) => s.kind === 'monthPeriod').sort((a, b) => b.first.localeCompare(a.first) || a.name.localeCompare(b.name, 'fr'));

/** Other saved months sharing at least one week with this range (warning only, never blocking). */
export function overlaps(first: string, last: string, exceptId?: string) {
  return savedMonths().filter((s) => s.id !== exceptId && s.first <= last && s.last >= first)
    .map((s) => ({ s, from: s.first > first ? s.first : first, to: s.last < last ? s.last : last }));
}

export async function saveMonth(input: { id?: string; name: string; first: string; last: string }) {
  const name = input.name.trim();
  if (!name) throw new Error('Donnez un nom à la période (ex. « Décembre 2026 »).');
  if (input.last < input.first) throw new Error('La dernière semaine doit être après la première.');
  const dup = savedMonths().find((s) => s.id !== input.id && s.name.trim().toLowerCase() === name.toLowerCase());
  if (dup) throw new Error(`Une période s’appelle déjà « ${dup.name} ».`);
  const u = currentUser();
  const prev = input.id ? get<SavedMonth>('settings', input.id) : undefined;
  const id = input.id || `month_${newId()}`;
  await save('settings', { id, kind: 'monthPeriod', name, first: input.first, last: input.last, byName: prev?.byName ?? u?.fullName });
  await audit(prev ? 'Mois modifié' : 'Mois enregistré', `${name} : ${periodLabel(input.first, input.last)} (${weekCount(input.first, input.last)} semaines)${prev ? ` — avant : ${prev.name}, ${periodLabel(prev.first, prev.last)}` : ''}`, 'settings', id);
  return id;
}

export async function deleteMonth(id: string) {
  const s = get<SavedMonth>('settings', id);
  if (!s) return;
  await save('settings', { id, deleted: true });
  await audit('Mois supprimé', `${s.name} : ${periodLabel(s.first, s.last)} (seul l’enregistrement de la période est supprimé ; ventes, dépenses et versements inchangés)`, 'settings', id);
}

const arT = (n: number) => { const v = Math.round(n); return v < 0 ? `− ${Math.abs(v).toLocaleString('fr-FR')} Ar` : `${v.toLocaleString('fr-FR')} Ar`; };
const dShort = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

/** WhatsApp message of the month: exactly the figures of the screen. Without `withProfit`: no profit, no cost. */
export function monthText(r: MonthRecap, o: { name?: string; company: string; withProfit: boolean; sender?: string }): string {
  const n = r.weeks.length;
  const cur = r.weeks.filter((w) => w.status === 'current');
  const L: string[] = [];
  L.push(`*${o.company}*`, `*Récapitulatif — ${o.name || 'Mois'}*`, `${periodLabel(r.first, r.last)} · ${n} semaine${n > 1 ? 's' : ''}`);
  if (cur.length) L.push('', `⚠️ *PROVISOIRE : ${cur.map((w) => `la semaine du ${dShort(w.monday)} au ${dShort(w.saturday)}`).join(', ')} est en cours, les chiffres peuvent encore changer.*`);
  L.push('', '━━━━━━━━━━━━━━━', `💰 *VENTES : ${arT(r.total.sales)}*`);
  if (r.total.boss) L.push(`🧾 *DÉPENSES DE LA CAISSE : ${arT(r.total.expenses)}*`, `👤 *DÉPENSES PAYÉES PAR LE PATRON : ${arT(r.total.boss)}*`, `🧾 *TOTAL DES DÉPENSES : ${arT(r.total.expenses + r.total.boss)}*`);
  else L.push(`🧾 *DÉPENSES : ${arT(r.total.expenses)}*`);
  if (o.withProfit) L.push(`📈 *BÉNÉFICE : ${arT(r.total.profit)}*`);
  L.push('━━━━━━━━━━━━━━━');
  if (o.withProfit) {
    L.push('', '*Calcul du bénéfice*', `Ventes : ${arT(r.total.sales)}`, `− Coût des articles vendus : ${arT(r.total.cost)}`,
      ...(r.total.boss
        ? [`− Dépenses${r.total.allExpenses - r.total.boss !== r.total.expenses ? ' (caisse et Mobile Money)' : ' de la caisse'} : ${arT(r.total.allExpenses - r.total.boss)}`, `− Dépenses payées par le patron : ${arT(r.total.boss)}`]
        : [`− Dépenses${r.total.allExpenses !== r.total.expenses ? ' (toutes, caisse et Mobile Money)' : ''} : ${arT(r.total.allExpenses)}`]));
    if (r.total.boost) L.push(`− Boost Facebook : ${arT(r.total.boost)}`);
    L.push(`= *Bénéfice : ${arT(r.total.profit)}*`);
  }
  const paidWeeks = r.weeks.filter((w) => w.paid != null);
  L.push('', `*Versement au patron*${o.withProfit ? ' _(ce n’est pas le bénéfice)_' : ''}`, `• À verser (ventes − dépenses${r.total.boss ? ' de la caisse' : ''}) : ${arT(r.total.rest)}`, `• Remis au patron : ${arT(r.total.paid)}${paidWeeks.length < n ? ` (${paidWeeks.length}/${n} semaine${n > 1 ? 's' : ''} versée${paidWeeks.length > 1 ? 's' : ''})` : ''}`);
  L.push('', '*Semaine par semaine*');
  for (const w of r.weeks) {
    L.push(`• ${dShort(w.monday)} → ${dShort(w.saturday)}${w.status === 'current' ? ' *(PROVISOIRE, en cours)*' : ''} : ventes ${arT(w.sales)}, dépenses ${arT(w.expenses)}${w.boss ? ` + payées par le patron ${arT(w.boss)}` : ''}${o.withProfit ? `, bénéfice ${arT(w.profit)}` : ''}`);
  }
  L.push('', r.total.boss ? '*Dépenses de la caisse, par catégorie*' : '*Dépenses par catégorie* _(caisse commune)_');
  if (!r.categories.length) L.push('• Aucune dépense');
  for (const c of r.categories) L.push(`• ${c.name} : ${arT(c.amount)}`);
  if (r.total.boss) {
    L.push(`Sous-total caisse : ${arT(r.total.expenses)}`, '', '*Dépenses payées par le patron (hors caisse), par catégorie*');
    for (const c of r.bossCategories) L.push(`• ${c.name} : ${arT(c.amount)}`);
    L.push(`Sous-total patron : ${arT(r.total.boss)}`);
    L.push(`*Total des dépenses : ${arT(r.total.expenses + r.total.boss)}*`);
  } else L.push(`*Total des dépenses : ${arT(r.total.expenses)}*`);
  if (o.sender) L.push('', `Envoyé par ${o.sender} le ${new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`);
  return L.join('\n');
}
