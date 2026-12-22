import { CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Field, FormDialog, MemberPicker } from '@/components/common/forms';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAction } from '@/hooks/use-action';
import { useDepositEntryTypes } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { fullName, money, staffProductLabel } from '@/lib/format';
import type { DepositResult, Member } from '@/lib/types';

const DEFAULT_MIN = 20;
const DEFAULT_MAX = 100000;

/** Cash deposit: find the member, enter the amount, choose which of their accounts receives it. */
export function DepositDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (r: DepositResult, member?: Member) => void }) {
  const { data: types = [] } = useDepositEntryTypes();
  const [member, setMember] = useState<string>();
  const [picked, setPicked] = useState<Member>();
  const [type, setType] = useState<string>();
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [err, setErr] = useState<{ member?: string; amount?: string; type?: string; reference?: string }>({});

  useEffect(() => {
    if (open) {
      setMember(undefined);
      setPicked(undefined);
      setType(undefined);
      setAmount('');
      setReference('');
      setErr({});
    }
  }, [open]);

  const chosen = types.find((t) => t.product_code === type);
  const min = Number(chosen?.min_deposit ?? DEFAULT_MIN);
  const max = Number(chosen?.max_deposit ?? DEFAULT_MAX);

  const save = useAction(() => api.post<DepositResult>('/deposits/deposit', { financial_info_id: member, deposit_type: type, amount: Number(amount), reference_no: reference.trim() }), {
    success: (r) => `${money(r.transaction.amount)} deposited to ${staffProductLabel(r.account.product_name, r.account.product_code)}`,
    invalidate: [['deposit-accounts'], ['member'], ['members'], ['deposits']],
    onSuccess: (r) => {
      onOpenChange(false);
      onDone(r, picked);
    },
  });

  function validate() {
    const n = Number(amount);
    const next: typeof err = {
      reference: !reference.trim() ? 'Enter the reference no.' : reference.trim().length > 50 ? 'At most 50 characters' : undefined,
      member: member ? undefined : 'Choose a member',
      type: type ? undefined : 'Choose a deposit type',
      amount: !amount.trim() || Number.isNaN(n) ? 'Enter an amount' : n < min || n > max ? `Amount must be between ${money(min)} and ${money(max)}` : !/^\d+(\.\d{1,2})?$/.test(amount.trim()) ? 'Use at most 2 decimal places' : undefined,
    };
    setErr(next);
    return !next.member && !next.type && !next.amount && !next.reference;
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Deposit"
      description="Search the member, enter the amount, then choose the account it goes into."
      submitLabel="Post deposit"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (validate()) save.mutate(undefined);
      }}
    >
      <Field label="Search for member" hint="By first name, last name or account number. Searches the branch you are working in.">
        <MemberPicker value={member} onChange={setMember} onPick={setPicked} error={err.member} />
        {err.member && <p className="mt-1 text-sm text-destructive">{err.member}</p>}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Deposit type" error={err.type}>
          <Select value={type ?? ''} onValueChange={setType}>
            <SelectTrigger aria-invalid={!!err.type}>
              <SelectValue placeholder="Select an account" />
            </SelectTrigger>
            <SelectContent>
              {types.map((t) => (
                <SelectItem key={t.product_code} value={t.product_code}>
                  {staffProductLabel(t.product_name, t.product_code)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Amount (₱)" error={err.amount} hint={`Minimum ${money(min)}, maximum ${money(max)}`}>
          <Input inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!err.amount} />
        </Field>
      </div>
      <Field label="Reference no." error={err.reference} hint="Type the reference number, for example from the deposit slip.">
        <Input autoComplete="off" maxLength={50} placeholder="e.g. 000123" value={reference} onChange={(e) => setReference(e.target.value)} aria-invalid={!!err.reference} />
      </Field>
      {picked && (
        <p className="text-sm text-muted-foreground">
          Depositing for <span className="font-medium text-foreground">{fullName(picked)}</span> · {picked.acct_no}
          {picked.branch_name ? ` · ${picked.branch_name} branch` : ''}
        </p>
      )}
    </FormDialog>
  );
}

/** Shown after a deposit is posted. */
export function DepositReceiptDialog({ result, member, kind = 'Deposit', onClose }: { result?: DepositResult; member?: Member; kind?: 'Deposit' | 'Withdrawal'; onClose: () => void }) {
  return (
    <Dialog open={!!result} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-success" /> {kind} posted
          </DialogTitle>
          <DialogDescription>Reference {result?.transaction.reference_no}</DialogDescription>
        </DialogHeader>
        {result && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Member</dt>
            <dd className="text-right font-medium">
              {result.member.firstname} {result.member.lastname} · {result.member.acct_no}
            </dd>
            {member?.branch_name && (
              <>
                <dt className="text-muted-foreground">Member's branch</dt>
                <dd className="text-right">{member.branch_name}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Account</dt>
            <dd className="text-right">
              {staffProductLabel(result.account.product_name, result.account.product_code)} <span className="num text-muted-foreground">({result.account.account_number})</span>
            </dd>
            <dt className="text-muted-foreground">{kind === 'Deposit' ? 'Amount deposited' : 'Amount withdrawn'}</dt>
            <dd className="num text-right font-medium">{money(result.transaction.amount)}</dd>
            <dt className="text-muted-foreground">New {staffProductLabel(result.account.product_name, result.account.product_code)} balance</dt>
            <dd className="num text-right font-medium">{money(result.balance)}</dd>
            {result.transfer && (
              <>
                <dt className="text-muted-foreground">Automatic transfer</dt>
                <dd className="text-right">
                  <span className="num font-medium">{money(result.transfer.amount)}</span> moved to {staffProductLabel(result.transfer.to_account.product_name)}
                </dd>
              </>
            )}
          </dl>
        )}
        {result?.transfer_skipped && <p className="text-sm text-muted-foreground">{result.transfer_skipped}</p>}
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

