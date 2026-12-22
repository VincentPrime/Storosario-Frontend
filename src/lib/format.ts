import type { Num } from './types';

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 });

export const toNumber = (v: Num | null | undefined) => (v === null || v === undefined || v === '' ? 0 : Number(v));
export const money = (v: Num | null | undefined) => peso.format(toNumber(v));
export const percent = (v: Num | null | undefined) => `${toNumber(v).toFixed(2)}%`;

/** Same deposit product, two names: members still see "Damayan" (its real product name), but an employee
 * sees "Savings2 (Damayan)" instead - the cooperative's own term for it, since it's used for members who
 * have a negative balance in their Damayan account. Display-only: the product's own name/code never change. */
export const staffProductLabel = (name: string, code?: string | null) => (code === 'DAMAYAN' || name === 'Damayan Deposit' ? 'Savings2 (Damayan)' : name);

export function date(v: string | null | undefined) {
  if (!v) return '—';
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v);
  return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function dateTime(v: string | null | undefined) {
  if (!v) return '—';
  return new Date(v).toLocaleString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** UNDER_REVIEW -> Under review */
/** Loan repayment frequency as shown in the UI. */
export const FREQUENCY_OPTIONS: { value: 'MONTHLY' | 'WEEKLY' | 'SEMI_MONTHLY'; label: string }[] = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'SEMI_MONTHLY', label: 'Semi-monthly (every 15th and 30th)' },
];
export const frequencyLabel = (v?: string | null) => FREQUENCY_OPTIONS.find((o) => o.value === v)?.label ?? '—';

export function label(v: string | null | undefined) {
  if (!v) return '—';
  const s = v.replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Role names as shown in the UI (the stored value for Cash is still "teller"). */
export const roleLabel = (r: string | null | undefined) => (r === 'teller' ? 'Cash' : r === 'gm' ? 'General Manager' : label(r));

export const fullName = (p: { firstname: string; middlename?: string | null; lastname: string }) =>
  [p.firstname, p.middlename, p.lastname].filter(Boolean).join(' ');

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');

/** Badge tone + amount sign for one ledger entry (deposit, withdrawal, or loan payment). */
export function txnBadgeVariant(kind: 'deposit' | 'withdrawal' | 'loan_payment' | 'loan_collection' | 'loan_transfer'): 'success' | 'warning' | 'info' {
  return kind === 'withdrawal' ? 'warning' : kind === 'loan_payment' || kind === 'loan_collection' || kind === 'loan_transfer' ? 'info' : 'success';
}
export const txnSign = (kind: 'deposit' | 'withdrawal' | 'loan_payment' | 'loan_collection' | 'loan_transfer') => (kind === 'deposit' ? '+' : kind === 'loan_transfer' ? '' : '−');
