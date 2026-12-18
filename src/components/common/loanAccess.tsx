import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Employee, LoanAccess } from '@/lib/types';

export const LOAN_ACCESS: { value: LoanAccess; label: string; hint: string }[] = [
  {
    value: 'supervisor',
    label: 'Supervisor',
    hint: 'Files, reviews, personally approves or rejects applications, and releases (disburses) loans. Only a Supervisor can give the actual approval. Creates regular loans accounts and new kinds of loans.',
  },
  { value: 'process', label: 'Regular · Process only', hint: 'Files, reviews and cancels applications, then submits them to the Supervisor for approval. Cannot release loans.' },
  { value: 'release', label: 'Regular · Release only', hint: 'Releases (disburses) a loan once the Supervisor has approved it. Cannot file, review or approve applications.' },
  { value: 'both', label: 'Regular · Process and release', hint: 'Can file/review AND release, but only the Supervisor can give the actual approval.' },
];

export const loanAccessHint = (v?: LoanAccess) => LOAN_ACCESS.find((o) => o.value === v)?.hint;

/** Reads the stored flags back into one of the 4 choices. */
export function loanAccessOf(e: Pick<Employee, 'loan_level' | 'can_process' | 'can_approve'>): LoanAccess {
  if (e.loan_level === 'supervisor') return 'supervisor';
  if (e.can_process && !e.can_approve) return 'process';
  if (!e.can_process && e.can_approve) return 'release';
  return 'both';
}

export const loanAccessLabel = (e: Pick<Employee, 'loan_level' | 'can_process' | 'can_approve'>) =>
  LOAN_ACCESS.find((o) => o.value === loanAccessOf(e))?.label ?? '';

export function LoanAccessSelect({ value, onChange, allowSupervisor = true }: { value?: LoanAccess; onChange: (v: LoanAccess) => void; allowSupervisor?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as LoanAccess)}>
      <SelectTrigger>
        <SelectValue placeholder="Choose access level" />
      </SelectTrigger>
      <SelectContent>
        {LOAN_ACCESS.filter((o) => allowSupervisor || o.value !== 'supervisor').map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
