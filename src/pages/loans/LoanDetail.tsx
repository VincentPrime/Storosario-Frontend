import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Banknote, Download, FileText, HandCoins, Printer, Table2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { ConfirmDialog, Field, FormDialog } from '@/components/common/forms';
import { EmptyState, ErrorNote, PageHeader, Stat, StatusBadge, TableState } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useDepositEntryTypes, useMemberLookup } from '@/hooks/use-lookups';
import { api, errorMessage } from '@/lib/api';
import { date, dateTime, money, percent, toNumber, frequencyLabel } from '@/lib/format';
import { downloadPaymentReceiptPdf, printPaymentReceipt } from '@/lib/paymentReceiptPrint';
import { downloadLoanLiveSchedulePdf, printLoanLiveSchedule } from '@/lib/loanLiveSchedulePrint';
import { downloadLoanSchedulePdf, printLoanSchedule, type ScheduleMeta } from '@/lib/loanSchedulePrint';
import { downloadDisclosureStatementPdf, printDisclosureStatement } from '@/lib/disclosureStatementPrint';
import type { Loan, LoanDisclosure, LoanPayment, LoanPreview, Num } from '@/lib/types';

const METHODS = ['CASH', 'CHECK', 'BANK_TRANSFER', 'PAYROLL_DEDUCTION', 'ONLINE'];

export default function LoanDetail() {
  const { id = '' } = useParams();
  const { hasRole, canLoan } = useAuth();
  const lookup = useMemberLookup();
  const [disbursing, setDisbursing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [prePrinting, setPrePrinting] = useState(false);
  const [disclosing, setDisclosing] = useState(false);

  const loan = useQuery({ queryKey: ['loans', id], queryFn: () => api.get<Loan>(`/loans/${id}`) });
  const payments = useQuery({ queryKey: ['loans', id, 'payments'], queryFn: () => api.get<LoanPayment[]>(`/loans/${id}/payments`) });

  const refresh = [['loans'], ['member'], ['members']];
  const disburse = useAction(() => api.post(`/loans/${id}/disburse`), { success: 'Loan disbursed. Repayment schedule created.', invalidate: refresh, onSuccess: () => setDisbursing(false) });

  if (loan.error) return <ErrorNote message={errorMessage(loan.error)} />;
  const l = loan.data;
  const schedule = l?.schedule ?? [];
  const canPay = l && ['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status);
  const totals = schedule.reduce((t, s) => ({ p: t.p + toNumber(s.principal_due), i: t.i + toNumber(s.interest_due), pen: t.pen + toNumber(s.penalty_due), all: t.all + toNumber(s.total_due) }), { p: 0, i: 0, pen: 0, all: 0 });

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/loans">
              <ArrowLeft /> All loans
            </Link>
          </Button>
        }
        title={l?.loan_reference ?? 'Loan'}
        description={l ? `${lookup.nameOf(l.financial_info_id)} · ${l.term_months} months at ${percent(l.interest_rate)} per year · ${frequencyLabel(l.payment_frequency).split(' (')[0].toLowerCase()} payments · ${Number(l.fixed_retention)}% fixed retention` : undefined}
        actions={
          l && (
            <>
              <StatusBadge status={l.status} />
              <Button variant="outline" onClick={() => setDisclosing(true)}>
                <FileText /> Disclosure statement
              </Button>
              {l.status === 'APPROVED_FOR_RELEASING' && canLoan('release') && (
                <Button variant="outline" onClick={() => setPrePrinting(true)}>
                  <Table2 /> Pre-print documents
                </Button>
              )}
              {l.status === 'APPROVED_FOR_RELEASING' && canLoan('release') && (
                <Button variant="accent" onClick={() => setDisbursing(true)}>
                  <Banknote /> Disburse loan
                </Button>
              )}
              {canPay && hasRole('teller', 'admin') && (
                <Button onClick={() => setPaying(true)}>
                  <HandCoins /> Record payment
                </Button>
              )}
            </>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {l ? (
          <>
            <Stat tone="accent" title="Outstanding principal" value={money(l.outstanding_principal)} />
            <Stat title="Principal" value={money(l.principal_amount)} />
            <Stat title="Loan date" value={date(l.loan_date)} />
            {toNumber(l.prepaid_credit) > 0 ? (
              <Stat tone="accent" title="Credit on file" value={money(l.prepaid_credit!)} hint="Applied toward the next installment(s)" />
            ) : (
              <Stat title="Maturity" value={date(l.maturity_date)} hint={l.maturity_date ? undefined : 'Set on disbursement'} />
            )}
          </>
        ) : (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)
        )}
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Repayment schedule</CardTitle>
          {l && schedule.length > 0 && (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => downloadLoanLiveSchedulePdf({ memberName: lookup.nameOf(l.financial_info_id), acctNo: lookup.byFinId.get(l.financial_info_id)?.acct_no, loanReference: l.loan_reference, productName: l.product_name }, l)}
              >
                <Download /> Download
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => printLoanLiveSchedule({ memberName: lookup.nameOf(l.financial_info_id), acctNo: lookup.byFinId.get(l.financial_info_id)?.acct_no, loanReference: l.loan_reference, productName: l.product_name }, l)}
              >
                <Printer /> Print
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {l && schedule.length === 0 ? (
            <EmptyState title="No schedule yet" hint={l.status === 'APPROVED_FOR_RELEASING' ? 'The schedule is generated when the loan is disbursed.' : undefined} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead className="text-right">Principal</TableHead>
                  <TableHead className="text-right">Interest</TableHead>
                  <TableHead className="text-right">Penalty</TableHead>
                  <TableHead className="text-right">Total due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Balance after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableState loading={loan.isLoading} empty={false} cols={8} emptyTitle="" />
                {schedule.map((s) => (
                  <TableRow key={s.installment_number}>
                    <TableCell className="num">{s.installment_number}</TableCell>
                    <TableCell>{date(s.due_date)}</TableCell>
                    <TableCell className="num text-right">{money(s.principal_due)}</TableCell>
                    <TableCell className="num text-right">{money(s.interest_due)}</TableCell>
                    <TableCell className="num text-right">{money(s.penalty_due)}</TableCell>
                    <TableCell className="num text-right font-medium">{money(s.total_due)}</TableCell>
                    <TableCell>
                      <StatusBadge status={s.status} />
                    </TableCell>
                    <TableCell className="num text-right text-muted-foreground">{s.balance_after != null ? money(s.balance_after) : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              {schedule.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={2}>Total</TableCell>
                    <TableCell className="num text-right">{money(totals.p)}</TableCell>
                    <TableCell className="num text-right">{money(totals.i)}</TableCell>
                    <TableCell className="num text-right">{money(totals.pen)}</TableCell>
                    <TableCell className="num text-right">{money(totals.all)}</TableCell>
                    <TableCell />
                    <TableCell />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6 overflow-hidden">
        <CardHeader>
          <CardTitle>Payments</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Applied to principal</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Penalty</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState loading={payments.isLoading} empty={(payments.data ?? []).length === 0} cols={8} emptyTitle="No payments yet" emptyHint="Payments are applied to the oldest installment first: penalty, then interest, then principal." />
              {(payments.data ?? []).map((p) => {
                const sum = (k: 'principal_paid' | 'interest_paid' | 'penalty_paid') => p.allocations.reduce((t, a) => t + toNumber(a[k]), 0);
                return (
                  <TableRow key={p.id}>
                    <TableCell>{dateTime(p.payment_date)}</TableCell>
                    <TableCell className="num">{p.payment_reference}</TableCell>
                    <TableCell>{p.payment_method ?? '—'}</TableCell>
                    <TableCell className="num text-right font-medium">{money(p.amount_paid)}</TableCell>
                    <TableCell className="num text-right">{money(sum('principal_paid'))}</TableCell>
                    <TableCell className="num text-right">{money(sum('interest_paid'))}</TableCell>
                    <TableCell className="num text-right">{money(sum('penalty_paid'))}</TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={disbursing}
        onOpenChange={setDisbursing}
        title="Disburse this loan?"
        description={l ? `${money(l.principal_amount)} will be released today and a ${l.term_months}-month repayment schedule will be created. This cannot be undone.` : ''}
        confirmLabel="Disburse loan"
        onConfirm={() => disburse.mutate(undefined)}
      />
      {l && (
        <PaymentDialog
          open={paying}
          onOpenChange={setPaying}
          loan={l}
          memberName={lookup.nameOf(l.financial_info_id)}
          acctNo={lookup.byFinId.get(l.financial_info_id)?.acct_no}
        />
      )}
      {l && (
        <PrePrintDialog
          open={prePrinting}
          onOpenChange={setPrePrinting}
          loan={l}
          memberName={lookup.nameOf(l.financial_info_id)}
          acctNo={lookup.byFinId.get(l.financial_info_id)?.acct_no}
        />
      )}
      {l && <DisclosureDialog open={disclosing} onOpenChange={setDisclosing} loanId={l.id} />}
    </>
  );
}

const schema = z.object({
  amount_paid: z.string().refine((v) => v !== '' && !isNaN(Number(v)) && Number(v) > 0, 'Enter an amount greater than 0'),
  payment_method: z.string().optional(),
  // 'credit' keeps any excess on the loan itself (the running prepaid_credit); any other value is a
  // deposit product's code, meaning the excess is swept straight into that product instead.
  excess_destination: z.string().default('credit'),
});
type Values = z.infer<typeof schema>;

function PaymentDialog({ open, onOpenChange, loan, memberName, acctNo }: { open: boolean; onOpenChange: (o: boolean) => void; loan: Loan; memberName: string; acctNo?: string | null }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { amount_paid: '', payment_method: 'CASH', excess_destination: 'credit' } });
  const errs = form.formState.errors;
  const [receipt, setReceipt] = useState<{ payment: LoanPayment; loan: Loan; excess_deposit?: { account: { product_name: string }; transaction: { amount: Num } } | null }>();
  const depositTypes = useDepositEntryTypes();
  useEffect(() => {
    if (open) form.reset({ amount_paid: '', payment_method: 'CASH', excess_destination: 'credit' });
  }, [open, form]);
  const save = useAction(
    (v: Values) =>
      api.post<{ payment: LoanPayment; loan: Loan; excess_deposit?: { account: { product_name: string }; transaction: { amount: Num } } | null }>('/loans/payments', {
        loan_id: loan.id,
        amount_paid: Number(v.amount_paid),
        ...(v.payment_method ? { payment_method: v.payment_method } : {}),
        excess_destination: v.excess_destination === 'credit' ? { type: 'credit' } : { type: 'deposit', product_code: v.excess_destination },
      }),
    {
      success: 'Payment recorded',
      invalidate: [['loans'], ['member'], ['members']],
      onSuccess: (r) => {
        onOpenChange(false);
        setReceipt(r);
      },
    },
  );
  const meta = { memberName, acctNo, loanReference: loan.loan_reference, productName: loan.product_name };
  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Record a payment"
        description="Applied to the current installment first: penalty, then interest, then principal. The regular schedule amounts never change - any excess goes wherever you choose below."
        submitLabel="Record payment"
        pending={save.isPending}
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
      >
        <Field label="Amount (₱)" error={errs.amount_paid?.message}>
          <Input inputMode="decimal" placeholder="0.00" autoFocus {...form.register('amount_paid')} aria-invalid={!!errs.amount_paid} />
        </Field>
        <Field label="Payment method">
          <Select value={form.watch('payment_method')} onValueChange={(v) => form.setValue('payment_method', v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="If this payment is more than what's currently due, the excess goes to">
          <Select value={form.watch('excess_destination')} onValueChange={(v) => form.setValue('excess_destination', v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="credit">Outstanding balance (credited toward this loan)</SelectItem>
              {(depositTypes.data ?? []).map((t) => (
                <SelectItem key={t.product_code} value={t.product_code}>
                  {t.product_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </FormDialog>

      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Payment recorded</DialogTitle>
          </DialogHeader>
          {receipt && (
            <>
              <div className="space-y-2 rounded-md border p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reference</span>
                  <span className="num font-medium">{receipt.payment.payment_reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount paid</span>
                  <span className="num font-medium">{money(receipt.payment.amount_paid)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Outstanding after</span>
                  <span className="num font-medium">{money(receipt.loan.outstanding_principal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Loan status</span>
                  <StatusBadge status={receipt.loan.status} />
                </div>
                {receipt.excess_deposit && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Excess deposited to</span>
                    <span className="num font-medium">
                      {money(receipt.excess_deposit.transaction.amount)} → {receipt.excess_deposit.account.product_name}
                    </span>
                  </div>
                )}
              </div>
              <p className="text-sm text-muted-foreground">Print or save an updated record for the member.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => downloadPaymentReceiptPdf(meta, receipt.payment, receipt.loan)}>
                  <Download /> Receipt PDF
                </Button>
                <Button type="button" variant="outline" onClick={() => printPaymentReceipt(meta, receipt.payment, receipt.loan)}>
                  <Printer /> Print receipt
                </Button>
                <Button type="button" variant="outline" onClick={() => downloadLoanLiveSchedulePdf({ ...meta, asOfPaymentReference: receipt.payment.payment_reference }, receipt.loan)}>
                  <Download /> Updated schedule PDF
                </Button>
                <Button type="button" onClick={() => printLoanLiveSchedule({ ...meta, asOfPaymentReference: receipt.payment.payment_reference }, receipt.loan)}>
                  <Printer /> Print schedule
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Lets a Releasing-permission employee preview and pre-print the loan's documents (the repayment
 * schedule, at the loan's actual frequency/term/amount) before actually disbursing - so paperwork can
 * be ready to sign the moment the loan is released. Due dates are provisional (counted from today)
 * until the loan is actually disbursed, same as the pre-application preview.
 */
function DisclosureDialog({ open, onOpenChange, loanId }: { open: boolean; onOpenChange: (o: boolean) => void; loanId: string }) {
  const q = useQuery({
    queryKey: ['loan-disclosure', loanId],
    enabled: open,
    queryFn: () => api.get<LoanDisclosure>(`/loans/${loanId}/disclosure`),
  });
  const d = q.data;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-8">
          <DialogTitle>Disclosure statement</DialogTitle>
          {d && (
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => downloadDisclosureStatementPdf(d)}>
                <Download className="h-3.5 w-3.5" /> Download
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => printDisclosureStatement(d)}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </div>
          )}
        </DialogHeader>
        {q.isLoading && <Skeleton className="h-64" />}
        {q.error && <p className="text-sm text-destructive">{errorMessage(q.error)}</p>}
        {d && (
          <>
            <p className="text-sm text-muted-foreground">Per CDA Memorandum Circular 2012-05 (Truth in Lending Act rules for cooperatives). Give the member a copy before releasing.</p>
            <div className="space-y-2 rounded-md border p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total amount of the loan</span>
                <span className="num font-medium">{money(d.principal_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Finance charge</span>
                <span className="num font-medium">
                  {money(d.total_finance_charge)} ({toNumber(d.finance_charge_pct).toFixed(2)}%)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Net proceeds</span>
                <span className="num font-medium">{money(d.net_proceeds)}</span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="text-muted-foreground">Total payable</span>
                <span className="num font-semibold">{money(d.total_payable)}</span>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PrePrintDialog({ open, onOpenChange, loan, memberName, acctNo }: { open: boolean; onOpenChange: (o: boolean) => void; loan: Loan; memberName: string; acctNo?: string | null }) {
  const q = useQuery({
    queryKey: ['loan-preview-for-release', loan.id],
    enabled: open,
    queryFn: () => api.post<LoanPreview>('/loans/preview', { loan_product_id: loan.loan_product_id, amount: Number(loan.principal_amount), term: loan.term_months }),
  });
  const row = q.data?.rows.find((r) => r.frequency === loan.payment_frequency) ?? q.data?.rows[0];
  const meta: ScheduleMeta | null = q.data ? { memberName, acctNo: acctNo ?? undefined, productName: loan.product_name ?? q.data.product.product_name, amount: q.data.amount, term: q.data.term, rate: q.data.product.interest_rate } : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-8">
          <DialogTitle>Pre-print: {loan.loan_reference}</DialogTitle>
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
        {q.isLoading && <Skeleton className="h-64" />}
        {q.error && <p className="text-sm text-destructive">{errorMessage(q.error)}</p>}
        {row && (
          <>
            <p className="text-sm text-muted-foreground">
              Approved for release - not yet disbursed, so due dates below are projected from today and will be fixed once the loan is actually disbursed.
            </p>
            <div className="max-h-[60vh] overflow-y-auto rounded-md border">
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
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
