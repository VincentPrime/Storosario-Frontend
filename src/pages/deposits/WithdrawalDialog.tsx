import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Field, FormDialog, MemberPicker } from '@/components/common/forms';
import { Input } from '@/components/ui/input';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import { fullName, money, staffProductLabel, toNumber } from '@/lib/format';
import type { DepositResult, Member, MemberSummary } from '@/lib/types';

/** Cash withdrawal. Only the member's Savings Deposit can be withdrawn. */
export function WithdrawalDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (r: DepositResult, member?: Member) => void }) {
  const [member, setMember] = useState<string>();
  const [picked, setPicked] = useState<Member>();
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [err, setErr] = useState<{ member?: string; amount?: string; reference?: string }>({});

  useEffect(() => {
    if (open) {
      setMember(undefined);
      setPicked(undefined);
      setAmount('');
      setReference('');
      setErr({});
    }
  }, [open]);

  // the member's savings balance, shown once someone is chosen
  const summary = useQuery({ queryKey: ['members', picked?.id, 'summary'], enabled: !!picked?.id && open, queryFn: () => api.get<MemberSummary>(`/members/${picked!.id}/summary`) });
  const savings = summary.data ? toNumber(summary.data.total_savings) : undefined;

  const save = useAction(() => api.post<DepositResult>('/deposits/withdraw', { financial_info_id: member, amount: Number(amount), reference_no: reference.trim() }), {
    success: (r) => `${money(r.transaction.amount)} withdrawn from ${staffProductLabel(r.account.product_name, r.account.product_code)}`,
    invalidate: [['deposit-accounts'], ['member'], ['members'], ['deposits']],
    onSuccess: (r) => {
      onOpenChange(false);
      onDone(r, picked);
    },
  });

  function validate() {
    const n = Number(amount);
    const next: typeof err = {
      member: member ? undefined : 'Choose a member',
      reference: !reference.trim() ? 'Enter the reference no.' : reference.trim().length > 50 ? 'At most 50 characters' : undefined,
      amount: !amount.trim() || Number.isNaN(n) || n <= 0 ? 'Enter an amount' : !/^\d+(\.\d{1,2})?$/.test(amount.trim()) ? 'Use at most 2 decimal places' : savings !== undefined && n > savings ? `Not enough savings (balance ${money(savings)})` : undefined,
    };
    setErr(next);
    return !next.member && !next.amount && !next.reference;
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Withdrawal"
      description="Only the Savings Deposit can be withdrawn."
      submitLabel="Post withdrawal"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (validate()) save.mutate(undefined);
      }}
    >
      <Field label="Search for member" hint="By first name, last name or account number. Searches the branch you are working in.">
        <MemberPicker value={member} onChange={setMember} onPick={setPicked} error={err.member} />
      </Field>
      {picked && (
        <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
          <p className="font-medium">{fullName(picked)}</p>
          <p className="text-muted-foreground">
            Savings Deposit balance: <span className="num font-medium text-foreground">{savings === undefined ? '…' : money(savings)}</span>
          </p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (₱)" error={err.amount}>
          <Input inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!err.amount} />
        </Field>
        <Field label="Reference no." error={err.reference}>
          <Input autoComplete="off" maxLength={50} placeholder="e.g. 000123" value={reference} onChange={(e) => setReference(e.target.value)} aria-invalid={!!err.reference} />
        </Field>
      </div>
    </FormDialog>
  );
}
