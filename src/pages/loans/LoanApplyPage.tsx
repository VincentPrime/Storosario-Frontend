import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, Printer, Table2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { MemberPhoto } from '@/components/common/AuthImage';
import { Field } from '@/components/common/forms';
import { ErrorNote, PageHeader } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useDebounce } from '@/hooks/use-debounce';
import { useLoanProducts } from '@/hooks/use-lookups';
import { api, errorMessage } from '@/lib/api';
import { date, FREQUENCY_OPTIONS, fullName, money, percent } from '@/lib/format';
import { downloadLoanSchedulePdf, printLoanSchedule, type ScheduleMeta } from '@/lib/loanSchedulePrint';
import type { ApprovalContext, LoanApplication, LoanPreview, LoanPreviewRow, MemberOverview, PaymentFrequency } from '@/lib/types';
import { cn } from '@/lib/utils';

const DEFAULT_TERMS = [6, 12, 18, 24, 36, 48];
const SHORT: Record<PaymentFrequency, string> = { MONTHLY: 'Monthly', SEMI_MONTHLY: 'Semi-monthly', WEEKLY: 'Weekly' };

const schema = z.object({
  loan_product_id: z.string().min(1, 'Choose a loan product'),
  requested_amount: z.string().refine((v) => v !== '' && !isNaN(Number(v)) && Number(v) > 0, 'Enter an amount greater than 0'),
  requested_term: z.string().min(1, 'Choose a term'),
  payment_frequency: z.enum(['MONTHLY', 'WEEKLY', 'SEMI_MONTHLY']),
  // Blank = use the computed 2% amount as-is. Filled in = an override of the peso amount only; the 2% rate itself can't be changed.
  retention_amount: z.string().refine((v) => v === '' || (/^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) >= 0), 'Enter a non-negative amount, with up to 2 decimals'),
  // Blank = the default ₱1,000. Filled in (0 included) = an override - the Loan Releaser can still change
  // this again, right up until release.
  life_insurance_amount: z.string().refine((v) => v === '' || (/^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) >= 0), 'Enter a non-negative amount, with up to 2 decimals'),
  remarks: z.string().optional(),
});
type Values = z.infer<typeof schema>;
const blank: Values = { loan_product_id: '', requested_amount: '', requested_term: '', payment_frequency: 'MONTHLY', retention_amount: '', life_insurance_amount: '', remarks: '' };

/** A full page (it scrolls) for filing a loan application for one member: who they are, what they hold, and what they would pay. */
export default function LoanApplyPage() {
  const { finId = '' } = useParams();
  const nav = useNavigate();
  const { canLoan, activeBranch } = useAuth();
  const { data: products = [] } = useLoanProducts();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: blank });
  const errs = form.formState.errors;

  const overview = useQuery({ queryKey: ['deposits', 'member', finId, 'apply'], queryFn: () => api.get<MemberOverview>(`/deposits/members/${finId}/overview`, { limit: 1 }) });

  const productId = form.watch('loan_product_id');
  const amountText = form.watch('requested_amount');
  const termText = form.watch('requested_term');
  const frequency = form.watch('payment_frequency');
  const product = products.find((p) => p.id === productId);
  const terms = product?.allowed_terms?.length ? product.allowed_terms : DEFAULT_TERMS;

  // a term chosen for another product may not exist for this one
  useEffect(() => {
    if (termText && !terms.includes(Number(termText))) form.setValue('requested_term', '');
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  // payment preview, refreshed shortly after the staff member stops typing
  const key = useDebounce([productId, amountText.trim(), termText].join('|'));
  const [pId, pAmount, pTerm] = key.split('|');
  const amountNum = Number(pAmount);
  const previewOn = !!pId && !!pTerm && pAmount !== '' && amountNum > 0;
  const preview = useQuery({
    queryKey: ['loan-preview', activeBranch, pId, amountNum, pTerm, finId],
    enabled: previewOn,
    retry: false,
    queryFn: () => api.post<LoanPreview>('/loans/preview', { loan_product_id: pId, amount: amountNum, term: Number(pTerm), financial_info_id: finId }),
  });

  // the retention AMOUNT field starts out blank (meaning "use the computed 2%"); once the preview's
  // computed amount is known, show it as the placeholder/value so the loan officer sees a real number,
  // but still only send an override to the backend if they actually typed something themselves.
  const retentionText = form.watch('retention_amount');
  const computedRetention = preview.data?.deductions.retention_amount;
  const lifeInsuranceText = form.watch('life_insurance_amount');
  const computedLifeInsurance = preview.data?.deductions.life_insurance_amount;

  // Approved-By chain: resolved from the amount alone (before the application even exists), refreshed with the same debounce
  const approvalAmount = Number(useDebounce(amountText.trim()));
  const approvalOn = approvalAmount > 0;
  const approval = useQuery({
    queryKey: ['loan-approval-context', activeBranch, approvalAmount],
    enabled: approvalOn,
    retry: false,
    queryFn: () => api.get<ApprovalContext>('/loans/applications/approval-context', { amount: approvalAmount }),
  });
  const [approvedBy1Id, setApprovedBy1Id] = useState<string>();
  useEffect(() => {
    setApprovedBy1Id(approval.data?.approved_by_1.id ?? undefined);
  }, [approval.data?.approved_by_1.id]);

  const save = useAction(
    (v: Values) =>
      api.post<LoanApplication>('/loans/applications', {
        financial_info_id: finId,
        loan_product_id: v.loan_product_id,
        requested_amount: Number(v.requested_amount),
        requested_term: Number(v.requested_term),
        payment_frequency: v.payment_frequency,
        ...(v.retention_amount.trim() !== '' ? { retention_amount: Number(v.retention_amount) } : {}),
        ...(v.life_insurance_amount.trim() !== '' ? { life_insurance_amount: Number(v.life_insurance_amount) } : {}),
        ...(v.remarks ? { remarks: v.remarks } : {}),
        ...(approval.data?.approved_by_1.editable && approvedBy1Id ? { approved_by_1_id: approvedBy1Id } : {}),
      }),
    {
      success: (a) => `Application ${a.application_no} filed`,
      invalidate: [['applications'], ['loans']],
      onSuccess: (a) => nav(`/loans/applications/${a.id}`),
    },
  );

  if (!canLoan('process')) return <Navigate to="/loans" replace />;
  if (overview.error) return <ErrorNote message={errorMessage(overview.error)} />;
  const m = overview.data?.member;
  const s = overview.data?.summary;

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/loans">
              <ArrowLeft /> Back to loans
            </Link>
          </Button>
        }
        title="New loan application"
        description={m ? `For ${fullName(m)} · member no. ${m.acct_no ?? '—'}` : undefined}
      />

      <Card className="mb-6">
        <CardContent className="flex flex-col gap-6 p-5 md:flex-row md:items-center">
          {m ? (
            <div className="flex items-center gap-4 md:w-72 md:shrink-0">
              <MemberPhoto path={m.profile_pict} name={fullName(m)} className="h-20 w-20 shrink-0 text-lg" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold">{fullName(m)}</p>
                <p className="num text-sm text-muted-foreground">{m.acct_no}</p>
                {m.branch_name && <p className="text-xs text-muted-foreground">{m.branch_name} branch</p>}
              </div>
            </div>
          ) : (
            <Skeleton className="h-20 md:w-72" />
          )}
          <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-5">
            {s ? (
              [
                ['Savings deposit', s.total_savings],
                ['Special deposit', s.total_special_deposit],
                ['Share capital', s.total_share_capital],
                ['Savings2 (Damayan)', s.total_damayan_deposit],
                ['Outstanding loans', s.total_outstanding_loans],
              ].map(([label, value]) => (
                <div key={label as string} className="rounded-md border bg-muted/40 px-3 py-2">
                  <p className="text-xs text-muted-foreground">{label as string}</p>
                  <p className="num mt-0.5 font-semibold">{money(value as string)}</p>
                </div>
              ))
            ) : (
              [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4 lg:col-span-3" noValidate>
          <Card>
            <CardHeader>
              <CardTitle>Loan details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Loan product" error={errs.loan_product_id?.message} hint={product ? `${percent(product.interest_rate)} per year · ${money(product.minimum_amount)} to ${product.maximum_amount ? money(product.maximum_amount) : 'no maximum'}` : undefined}>
                <Controller
                  control={form.control}
                  name="loan_product_id"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-invalid={!!errs.loan_product_id}>
                        <SelectValue placeholder="Select a product (Regular, Character ...)" />
                      </SelectTrigger>
                      <SelectContent>
                        {products
                          .filter((p) => p.is_active)
                          .map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.product_name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Amount requested (₱)" error={errs.requested_amount?.message}>
                  <Input inputMode="decimal" placeholder="0.00" {...form.register('requested_amount')} aria-invalid={!!errs.requested_amount} />
                </Field>
                <Field label="Term" error={errs.requested_term?.message}>
                  <Controller
                    control={form.control}
                    name="requested_term"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger aria-invalid={!!errs.requested_term}>
                          <SelectValue placeholder="Select a term" />
                        </SelectTrigger>
                        <SelectContent>
                          {terms.map((t) => (
                            <SelectItem key={t} value={String(t)}>
                              {t} months
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Payment frequency" error={errs.payment_frequency?.message} hint="Choose how the member prefers to pay, or pick a row in the preview">
                  <Controller
                    control={form.control}
                    name="payment_frequency"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FREQUENCY_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <Field
                  label="Retention amount (₱)"
                  error={errs.retention_amount?.message}
                  hint={computedRetention != null ? `Rate is fixed at 2% - computed amount is ${money(computedRetention)}. Change it only when needed.` : 'Rate is fixed at 2% of the amount requested. Change the computed peso amount only when needed.'}
                >
                  <Input inputMode="decimal" placeholder={computedRetention != null ? Number(computedRetention).toFixed(2) : '0.00'} {...form.register('retention_amount')} aria-invalid={!!errs.retention_amount} />
                </Field>
                <Field
                  label="Savings3 / Life insurance (₱)"
                  error={errs.life_insurance_amount?.message}
                  hint="Defaults to ₱1,000. The Loan Releaser can still change this, including down to ₱0, right up until release."
                >
                  <Input inputMode="decimal" placeholder={computedLifeInsurance != null ? Number(computedLifeInsurance).toFixed(2) : '1000.00'} {...form.register('life_insurance_amount')} aria-invalid={!!errs.life_insurance_amount} />
                </Field>
              </div>
              <Field label="Remarks">
                <Textarea rows={3} {...form.register('remarks')} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Loan summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!preview.data ? (
                <p className="text-sm text-muted-foreground">Fill in the amount and term to see the full breakdown - interest, deductions, and the net amount the member will actually receive.</p>
              ) : (
                (() => {
                  const effectiveRetention = retentionText.trim() !== '' ? Number(retentionText) : Number(preview.data.deductions.retention_amount);
                  const effectiveLifeInsurance = lifeInsuranceText.trim() !== '' ? Number(lifeInsuranceText) : Number(preview.data.deductions.life_insurance_amount);
                  const totalDeductions =
                    effectiveRetention +
                    Number(preview.data.deductions.insurance_amount) +
                    Number(preview.data.deductions.service_fee_amount) +
                    Number(preview.data.deductions.savings_deposit_amount) +
                    effectiveLifeInsurance;
                  const row = preview.data.rows.find((r) => r.frequency === frequency) ?? preview.data.rows[0];
                  const totalObligation = preview.data.amount + Number(row.total_interest);
                  const netProceeds = preview.data.amount - totalDeductions;
                  return (
                    <>
                      <DeductionRow label="Original loan amount" amount={preview.data.amount} />
                      <DeductionRow label="Interest amount" amount={row.total_interest} note={`${row.finance_charge_pct.toFixed(2)}% of the loan, over the full term`} />
                      <div className="flex items-center justify-between border-t pt-2">
                        <span className="text-sm font-semibold">Total loan obligation</span>
                        <span className="num text-base font-semibold">{money(totalObligation)}</span>
                      </div>
                      <div className="pt-2" />
                      <DeductionRow label="Fixed retention (2%)" amount={effectiveRetention} note="Credited to the member's Special Deposit at release" />
                      <DeductionRow
                        label={preview.data.deductions.insurance_provider ? `Loan insurance (${preview.data.deductions.insurance_provider}${preview.data.deductions.insurance_rate_pct != null ? `, ${Number(preview.data.deductions.insurance_rate_pct)}%` : ''})` : 'Loan insurance'}
                        amount={preview.data.deductions.insurance_amount}
                        note={preview.data.deductions.insurance_provider ? 'Collected - not deposited to any account' : preview.data.deductions.age != null && preview.data.deductions.age >= 70 ? 'None - member is 70 or older' : 'Member age on file is needed to determine the provider'}
                      />
                      <DeductionRow label={`Service fee${preview.data.deductions.service_fee_rate_pct != null ? ` (${Number(preview.data.deductions.service_fee_rate_pct)}%)` : ''}`} amount={preview.data.deductions.service_fee_amount} note="Collected - not deposited to any account" />
                      <DeductionRow label={`Savings deposit (${Number(preview.data.deductions.savings_deposit_rate_pct)}%)`} amount={preview.data.deductions.savings_deposit_amount} note="Credited to the member's own Savings Deposit at release" />
                      <DeductionRow label="Savings3 (Life insurance)" amount={effectiveLifeInsurance} note="Collected - not deposited to any account" />
                      <div className="flex items-center justify-between border-t pt-2">
                        <span className="text-sm font-semibold">Total deductions</span>
                        <span className="num text-base font-semibold">{money(totalDeductions)}</span>
                      </div>
                      <div className="flex items-center justify-between border-t pt-2">
                        <span className="text-sm font-semibold">Net loan proceeds (amount member receives)</span>
                        <span className="num text-base font-semibold">{money(netProceeds)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Outstanding balance at release</span>
                        <span className="num text-sm text-muted-foreground">{money(totalObligation)}</span>
                      </div>
                    </>
                  );
                })()
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Approval</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {approvalOn && approval.isLoading ? (
                <Skeleton className="h-24" />
              ) : approval.data ? (
                <>
                  <Field label="Approved By 1" hint={approval.data.approved_by_1.editable ? 'Choose yourself or another Loan Account' : undefined}>
                    {approval.data.approved_by_1.editable ? (
                      <Select value={approvedBy1Id} onValueChange={setApprovedBy1Id}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a Loan Account" />
                        </SelectTrigger>
                        <SelectContent>
                          {(approval.data.approved_by_1.options ?? []).map((o) => (
                            <SelectItem key={o.id} value={o.id}>
                              {o.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input readOnly disabled value={approval.data.approved_by_1.name} />
                    )}
                  </Field>
                  <Field label="Approved By 2 (Loans Supervisor)">
                    <Input readOnly disabled value={approval.data.approved_by_2.name} />
                  </Field>
                  <Field label="Approved By 3 (General Manager)" hint={approval.data.gm_required ? 'Required: this amount is ₱50,000 or more' : 'Not required - this amount is below ₱50,000'}>
                    <Input readOnly disabled value={approval.data.gm_required ? (approval.data.approved_by_3?.name ?? 'Assigned when filed') : 'Not required'} />
                  </Field>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Enter an amount to see who this application will need approval from.</p>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => nav('/loans')}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              File application
            </Button>
          </div>
        </form>

        <div className="lg:col-span-2">
          <PaymentPreview
            on={previewOn}
            loading={preview.isFetching}
            error={preview.error ? errorMessage(preview.error) : undefined}
            data={preview.data}
            selected={frequency}
            onSelect={(f) => form.setValue('payment_frequency', f)}
            member={overview.data?.member}
          />
        </div>
      </div>
    </>
  );
}

function DeductionRow({ label, amount, note }: { label: string; amount: number | string; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      <span className="num shrink-0 text-sm font-medium">{money(amount)}</span>
    </div>
  );
}

function PaymentPreview({
  on,
  loading,
  error,
  data,
  selected,
  onSelect,
  member,
}: {
  on: boolean;
  loading: boolean;
  error?: string;
  data?: LoanPreview;
  selected: PaymentFrequency;
  onSelect: (f: PaymentFrequency) => void;
  member?: MemberOverview['member'];
}) {
  const [scheduleFor, setScheduleFor] = useState<LoanPreviewRow | null>(null);
  const meta: ScheduleMeta | null =
    data && member
      ? { memberName: fullName(member), acctNo: member.acct_no ?? undefined, productName: data.product.product_name, amount: data.amount, term: data.term, rate: data.product.interest_rate }
      : null;
  return (
    <Card className="lg:sticky lg:top-20">
      <CardHeader>
        <CardTitle>Payment preview</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!on && <p className="text-sm text-muted-foreground">Choose a product, an amount and a term to see what the member would pay monthly, semi-monthly or weekly.</p>}
        {on && error && <p className="text-sm text-destructive">{error}</p>}
        {on && !error && !data && loading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}
        {on && !error && data && (
          <>
            <p className="text-sm text-muted-foreground">
              {money(data.amount)} over {data.term} months at {percent(data.product.interest_rate)} a year. Tap a row to use that frequency.
            </p>
            {data.rows.map((r) => {
              return (
                <div
                  key={r.frequency}
                  className={cn('w-full rounded-md border p-3 text-left transition-colors', selected === r.frequency ? 'border-primary bg-accent' : 'hover:bg-muted', loading && 'opacity-60')}
                >
                  <button type="button" className="w-full text-left" onClick={() => onSelect(r.frequency)} aria-pressed={selected === r.frequency}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{SHORT[r.frequency]}</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {r.basis === 'provisional' && <Badge variant="warning">Estimate</Badge>}
                        {r.installments} payments
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <p className="num text-lg font-semibold">{money(r.first_payment)}</p>
                      {Math.abs(r.final_payment - r.first_payment) >= 0.02 && (
                        <p className="text-xs text-muted-foreground">Decreasing each month to {money(r.final_payment)} by the last payment</p>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Interest {money(r.total_interest)} ({r.finance_charge_pct.toFixed(2)}% of the loan) · Total to pay {money(r.total_payable)}
                    </p>
                  </button>
                  <Button type="button" variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" onClick={() => setScheduleFor(r)}>
                    <Table2 className="h-3.5 w-3.5" /> View full schedule
                  </Button>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">
              The payment gets a little smaller every month, since interest is recalculated on whatever balance is left (CDA-compliant monthly diminishing balance). Monthly follows the Regular loan
              computation sheet. Weekly (4 a month) and semi-monthly (2 a month) are estimates until their rules are confirmed. Due dates shown are projected from today and are only fixed once the
              loan is disbursed.
            </p>
          </>
        )}
      </CardContent>
      <ScheduleDialog row={scheduleFor} meta={meta} onOpenChange={(o) => !o && setScheduleFor(null)} />
    </Card>
  );
}

function ScheduleDialog({ row, meta, onOpenChange }: { row: LoanPreviewRow | null; meta: ScheduleMeta | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-8">
          <DialogTitle>{row ? `${SHORT[row.frequency]} schedule` : 'Schedule'}</DialogTitle>
          {row && meta && (
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => downloadLoanSchedulePdf(meta, row)}>
                <Download className="h-3.5 w-3.5" /> Download PDF
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => printLoanSchedule(meta, row)}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </div>
          )}
        </DialogHeader>
        {row && (
          <div className="max-h-[65vh] overflow-y-auto rounded-md border">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead className="text-right">Principal</TableHead>
                  <TableHead className="text-right">Interest</TableHead>
                  <TableHead className="text-right">Payment</TableHead>
                  <TableHead className="text-right">Balance after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {row.schedule.map((s) => (
                  <TableRow key={s.installment_number}>
                    <TableCell className="num text-muted-foreground">{s.installment_number}</TableCell>
                    <TableCell className="num">{date(s.due_date)}</TableCell>
                    <TableCell className="num text-right">{money(s.principal)}</TableCell>
                    <TableCell className="num text-right">{money(s.interest)}</TableCell>
                    <TableCell className="num text-right font-medium">{money(s.payment)}</TableCell>
                    <TableCell className="num text-right">{money(s.balance_after)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
