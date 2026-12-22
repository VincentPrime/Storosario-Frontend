import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ArrowLeft, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { ConfirmDialog, Field, FormDialog } from '@/components/common/forms';
import { DetailList, ErrorNote, PageHeader, Pager, StatusBadge, TableState } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useMemberLookup, useTxnTypes } from '@/hooks/use-lookups';
import { PAGE_SIZE, api, errorMessage } from '@/lib/api';
import { date, dateTime, label, money, staffProductLabel } from '@/lib/format';
import type { DepositAccount, DepositAccountStatus, DepositTransaction } from '@/lib/types';
import { cn } from '@/lib/utils';

const STATUSES: DepositAccountStatus[] = ['ACTIVE', 'INACTIVE', 'FROZEN', 'CLOSED'];

export default function AccountDetail() {
  const { id = '' } = useParams();
  const { hasRole, canCash } = useAuth();
  const lookup = useMemberLookup();
  const [page, setPage] = useState(1);
  const [posting, setPosting] = useState(false);
  const [reversing, setReversing] = useState<DepositTransaction>();

  const account = useQuery({ queryKey: ['deposit-accounts', id], queryFn: () => api.get<DepositAccount>(`/deposits/accounts/${id}`) });
  const txns = useQuery({
    queryKey: ['deposit-accounts', id, 'txns', page],
    queryFn: () => api.get<DepositTransaction[]>(`/deposits/accounts/${id}/transactions`, { page, limit: PAGE_SIZE }),
  });

  const refresh = [['deposit-accounts'], ['member'], ['members']];
  const setStatus = useAction((status: DepositAccountStatus) => api.patch(`/deposits/accounts/${id}/status`, { status }), { success: 'Account status updated', invalidate: refresh });
  const reverse = useAction((txId: string) => api.post(`/deposits/transactions/${txId}/reverse`), { success: 'Transaction reversed', invalidate: refresh, onSuccess: () => setReversing(undefined) });

  if (account.error) return <ErrorNote message={errorMessage(account.error)} />;
  const a = account.data;

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/deposits">
              <ArrowLeft /> All accounts
            </Link>
          </Button>
        }
        title={a ? a.account_number : 'Account'}
        description={a ? `${staffProductLabel(a.product_name, a.product_code)} · ${lookup.nameOf(a.financial_info_id)}` : undefined}
        actions={
          a &&
          hasRole('teller', 'admin') &&
          (canCash('deposit') || canCash('withdraw')) && (
            <Button onClick={() => setPosting(true)} disabled={a.status !== 'ACTIVE'}>
              <ArrowDownUp /> Post transaction
            </Button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="passbook rounded-lg border p-6 pl-12 lg:col-span-1">
          {a ? (
            <>
              <p className="text-sm text-muted-foreground">Current balance</p>
              <p className="num mt-1 font-display text-4xl font-semibold">{money(a.balance)}</p>
              <div className="mt-5 flex items-center gap-2">
                <StatusBadge status={a.status} />
                {Number(a.minimum_balance) > 0 && <span className="text-xs text-muted-foreground">Minimum {money(a.minimum_balance)}</span>}
              </div>
            </>
          ) : (
            <Skeleton className="h-24" />
          )}
        </div>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Account details</CardTitle>
          </CardHeader>
          <CardContent>
            {a ? (
              <div className="space-y-5">
                <DetailList
                  cols={3}
                  items={[
                    { label: 'Product', value: `${staffProductLabel(a.product_name, a.product_code)} (${a.product_code})` },
                    { label: 'Opened', value: date(a.opened_at) },
                    { label: 'Member', value: <Link className="text-primary hover:underline" to="/members">{lookup.nameOf(a.financial_info_id)}</Link> },
                  ]}
                />
                {hasRole('admin') && (
                  <Field label="Account status" hint="Only ACTIVE accounts accept new transactions.">
                    <Select value={a.status} onValueChange={(s) => setStatus.mutate(s as DepositAccountStatus)} disabled={setStatus.isPending}>
                      <SelectTrigger className="max-w-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {label(s)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              </div>
            ) : (
              <Skeleton className="h-24" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardHeader>
          <CardTitle>Transactions</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                {hasRole('admin') && <TableHead className="w-12" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState loading={txns.isLoading} empty={(txns.data ?? []).length === 0} cols={hasRole('admin') ? 7 : 6} emptyTitle="No transactions yet" emptyHint="Posted deposits and withdrawals will be listed here." />
              {(txns.data ?? []).map((t) => (
                <TableRow key={t.id} className={cn(t.status === 'REVERSED' && 'text-muted-foreground')}>
                  <TableCell>{dateTime(t.transaction_date)}</TableCell>
                  <TableCell className="num">{t.reference_no}</TableCell>
                  <TableCell>{t.transaction_name}</TableCell>
                  <TableCell className="max-w-[14rem] truncate">{t.description ?? '—'}</TableCell>
                  <TableCell className={cn('num text-right font-medium', t.status === 'POSTED' && t.balance_direction === 1 && 'text-success', t.status === 'POSTED' && t.balance_direction === -1 && 'text-destructive', t.status === 'REVERSED' && 'line-through')}>
                    {t.balance_direction === -1 ? '−' : t.balance_direction === 1 ? '+' : ''}
                    {money(t.amount)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={t.status} />
                  </TableCell>
                  {hasRole('admin') && (
                    <TableCell>
                      {t.status === 'POSTED' && (
                        <Button variant="ghost" size="icon" aria-label={`Reverse ${t.reference_no}`} onClick={() => setReversing(t)}>
                          <Undo2 />
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager page={page} onPage={setPage} count={txns.data?.length ?? 0} pageSize={PAGE_SIZE} />
        </CardContent>
      </Card>

      <PostDialog open={posting} onOpenChange={setPosting} accountId={id} />
      <ConfirmDialog
        open={!!reversing}
        onOpenChange={(o) => !o && setReversing(undefined)}
        destructive
        title="Reverse this transaction?"
        description={reversing ? `${reversing.transaction_name} of ${money(reversing.amount)} (${reversing.reference_no}) will be marked as reversed and removed from the balance.` : ''}
        confirmLabel="Reverse transaction"
        onConfirm={() => reversing && reverse.mutate(reversing.id)}
      />
    </>
  );
}

const schema = z.object({
  transaction_type_id: z.string().min(1, 'Choose a type'),
  amount: z.string().refine((v) => v !== '' && !isNaN(Number(v)) && Number(v) > 0, 'Enter an amount greater than 0'),
  description: z.string().optional(),
});
type Values = z.infer<typeof schema>;

function PostDialog({ open, onOpenChange, accountId }: { open: boolean; onOpenChange: (o: boolean) => void; accountId: string }) {
  const { data: types = [] } = useTxnTypes();
  const { canCash } = useAuth();
  // deposit-only / withdrawal-only cash accounts only see the types they may post
  const allowed = (d: number) => (d === 1 ? canCash('deposit') : d === -1 ? canCash('withdraw') : canCash('deposit') && canCash('withdraw'));
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { transaction_type_id: '', amount: '', description: '' } });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open) form.reset({ transaction_type_id: '', amount: '', description: '' });
  }, [open, form]);

  const save = useAction(
    (v: Values) => api.post('/deposits/transactions', { account_id: accountId, transaction_type_id: v.transaction_type_id, amount: Number(v.amount), ...(v.description ? { description: v.description } : {}) }),
    { success: 'Transaction posted', invalidate: [['deposit-accounts'], ['member'], ['members']], onSuccess: () => onOpenChange(false) },
  );

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Post a transaction" description="Withdrawals are checked against the product's minimum balance." submitLabel="Post transaction" pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Field label="Transaction type" error={errs.transaction_type_id?.message}>
        <Controller
          control={form.control}
          name="transaction_type_id"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger aria-invalid={!!errs.transaction_type_id}>
                <SelectValue placeholder="Select a type" />
              </SelectTrigger>
              <SelectContent>
                {types
                  .filter((t) => t.is_active && allowed(t.balance_direction))
                  .map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.transaction_name} {t.balance_direction === 1 ? '(adds)' : t.balance_direction === -1 ? '(deducts)' : ''}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="Amount (₱)" error={errs.amount?.message}>
        <Input inputMode="decimal" placeholder="0.00" {...form.register('amount')} aria-invalid={!!errs.amount} />
      </Field>
      <Field label="Note" hint="Optional">
        <Input {...form.register('description')} />
      </Field>
    </FormDialog>
  );
}
