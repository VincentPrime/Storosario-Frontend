import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CashAccess, Employee } from '@/lib/types';

export const CASH_ACCESS: { value: CashAccess; label: string; hint: string }[] = [
  { value: 'supervisor', label: 'Supervisor', hint: 'Handles deposits and withdrawals, and creates regular cash accounts.' },
  { value: 'withdraw', label: 'Regular · Withdrawal only', hint: 'Can post withdrawals only. Cannot post deposits.' },
  { value: 'deposit', label: 'Regular · Deposit only', hint: 'Can post deposits only. Cannot post withdrawals.' },
  { value: 'both', label: 'Regular · Deposit and withdrawal', hint: 'Can post both deposits and withdrawals, but cannot manage other accounts.' },
];

export const cashAccessHint = (v?: CashAccess) => CASH_ACCESS.find((o) => o.value === v)?.hint;

/** Reads the stored flags back into one of the 4 choices. */
export function cashAccessOf(e: Pick<Employee, 'cash_level' | 'can_deposit' | 'can_withdraw'>): CashAccess {
  if (e.cash_level === 'supervisor') return 'supervisor';
  if (e.can_deposit && !e.can_withdraw) return 'deposit';
  if (!e.can_deposit && e.can_withdraw) return 'withdraw';
  return 'both';
}

export const cashAccessLabel = (e: Pick<Employee, 'cash_level' | 'can_deposit' | 'can_withdraw'>) =>
  CASH_ACCESS.find((o) => o.value === cashAccessOf(e))?.label ?? '';

export function CashAccessSelect({ value, onChange, allowSupervisor = true }: { value?: CashAccess; onChange: (v: CashAccess) => void; allowSupervisor?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as CashAccess)}>
      <SelectTrigger>
        <SelectValue placeholder="Choose access level" />
      </SelectTrigger>
      <SelectContent>
        {CASH_ACCESS.filter((o) => allowSupervisor || o.value !== 'supervisor').map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
