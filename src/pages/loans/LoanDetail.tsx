import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { ArrowLeft, ArrowLeftRight, Banknote, BookOpen, Download, FileText, HandCoins, Printer, Table2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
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
import { printNewLoanPassbook, printOldLoanPassbook } from '@/lib/passbookPrint';
import type { Loan, LoanDisclosure, LoanPassbook, LoanPayment, LoanPreview, MemberLoanSummary, Num } from '@/lib/types';

const METHODS = ['CASH', 'CHECK', 'BANK_TRANSFER', 'PAYROLL_DEDUCTION', 'ONLINE'];

export default function LoanDetail() {
  const { id = '' } = useParams();
  const { hasRole, canLoan } = useAuth();
  const lookup = useMemberLookup();
  const [disbursing, setDisbursing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [prePrinting, setPrePrinting] = useState(false);
  const [disclosing, setDisclosing] = useState(false);
  const [printingPassbook, setPrintingPassbook] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const loan = useQuery({ queryKey: ['loans', id], queryFn: () => api.get<Loan>(`/loans/${id}`) });
  const payments = useQuery({ queryKey: ['loans', id, 'payments'], queryFn: () => api.get<LoanPayment[]>(`/loans/${id}/payments`) });

  const refresh = [['loans'], ['member'], ['members']];
  const disburse = useAction(() => api.post(`/loans/${id}/disburse`), { success: 'Loan released. Repayment schedule created.', invalidate: refresh, onSuccess: () => setDisbursing(false) });

  if (loan.error) return <ErrorNote message={errorMessage(loan.error)} />;
  const l = loan.data;
  const schedule = l?.schedule ?? [];
  const adjustments = l?.adjustments ?? [];
  // Interleave the "why did the balance change" entries into the schedule, in date order, so a member or
  // employee can see exactly when and by how much an excess payment moved things - right where it happened.
  type ScheduleRowItem = { kind: 'installment'; row: (typeof schedule)[number] } | { kind: 'adjustment'; row: (typeof adjustments)[number] };
  const scheduleWithAdjustments: ScheduleRowItem[] = [
    ...schedule.map((row) => ({ kind: 'installment' as const, row })),
    ...adjustments.map((row) => ({ kind: 'adjustment' as const, row })),
  ].sort((a, b) => {
    const da = new Date(a.kind === 'installment' ? a.row.due_date : a.row.adjustment_date).getTime();
    const db = new Date(b.kind === 'installment' ? b.row.due_date : b.row.adjustment_date).getTime();
    if (da !== db) return da - db;
    return a.kind === 'adjustment' && b.kind === 'installment' ? 1 : a.kind === 'installment' && b.kind === 'adjustment' ? -1 : 0;
  });
  const canPay = l && ['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status);
  const totals = schedule.reduce((t, s) => ({ p: t.p + toNumber(s.principal_due), i: t.i + toNumber(s.interest_due), pen: t.pen + toNumber(s.penalty_due), all: t.all + toNumber(s.total_due) }), { p: 0, i: 0, pen: 0, all: 0 });
  // what the member still has to pay in total, principal AND interest both - not just the outstanding
  // principal below, which only tracks what's left of the principal itself
  const remainingInterest = schedule.filter((s) => s.status !== 'PAID').reduce((sum, s) => sum + toNumber(s.interest_due), 0);
  const totalOutstandingBalance = l ? toNumber(l.outstanding_principal) + remainingInterest : 0;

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
                <Button variant="outline" onClick={() => setReviewing(true)}>
                  <FileText /> Review deductions
                </Button>
              )}
              {l.status === 'APPROVED_FOR_RELEASING' && canLoan('release') && (
                <Button variant="accent" onClick={() => setDisbursing(true)}>
                  <Banknote /> Release loan
                </Button>
              )}
              {l.status !== 'APPROVED_FOR_RELEASING' && hasRole('teller', 'admin') && (
                <Button variant="outline" onClick={() => setPrintingPassbook(true)}>
                  <BookOpen /> Print passbook
                </Button>
              )}
              {canPay && hasRole('teller', 'admin') && (
                <Button variant="outline" onClick={() => setTransferring(true)}>
                  <ArrowLeftRight /> Transfer balance to another loan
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
            <Stat tone="accent" title="Total outstanding balance" value={money(totalOutstandingBalance)} hint="Remaining principal + remaining interest" />
            <Stat title="Outstanding principal" value={money(l.outstanding_principal)} />
            <Stat title="Original loan amount" value={money(l.principal_amount)} />
            <Stat title="Loan date" value={date(l.loan_date)} />
          </>
        ) : (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)
        )}
      </div>
      {l && (toNumber(l.prepaid_credit) > 0 || l.maturity_date) && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {toNumber(l.prepaid_credit) > 0 && <Stat tone="accent" title="Credit on file" value={money(l.prepaid_credit!)} hint="Applied toward the next installment(s)" />}
          <Stat title="Maturity" value={date(l.maturity_date)} hint={l.maturity_date ? undefined : 'Set on disbursement'} />
        </div>
      )}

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
                {scheduleWithAdjustments.map((item) =>
                  item.kind === 'installment' ? (
                    <TableRow key={`i-${item.row.installment_number}`}>
                      <TableCell className="num">{item.row.installment_number}</TableCell>
                      <TableCell>{date(item.row.due_date)}</TableCell>
                      <TableCell className="num text-right">{money(item.row.principal_due)}</TableCell>
                      <TableCell className="num text-right">{money(item.row.interest_due)}</TableCell>
                      <TableCell className="num text-right">{money(item.row.penalty_due)}</TableCell>
                      <TableCell className="num text-right font-medium">{money(item.row.total_due)}</TableCell>
                      <TableCell>
                        <StatusBadge status={item.row.status} />
                      </TableCell>
                      <TableCell className="num text-right text-muted-foreground">{item.row.balance_after != null ? money(item.row.balance_after) : '—'}</TableCell>
                    </TableRow>
                  ) : (
                    <TableRow key={`a-${item.row.id}`} className="bg-muted/40 italic">
                      <TableCell />
                      <TableCell>{dateTime(item.row.adjustment_date)}</TableCell>
                      <TableCell colSpan={3} className="text-muted-foreground">
                        {item.row.description}
                        {item.row.payment_reference ? ` (${item.row.payment_reference})` : ''}
                      </TableCell>
                      <TableCell className="num text-right font-medium text-muted-foreground">{money(item.row.amount)}</TableCell>
                      <TableCell className="text-muted-foreground">Adjustment</TableCell>
                      <TableCell />
                    </TableRow>
                  ),
                )}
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

      {l && (l.co_makers ?? []).length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Co-Makers</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {(l.co_makers ?? []).map((cm) => (
                <li key={cm.id} className="py-2 text-sm">
                  <p className="font-medium">
                    {cm.co_maker_name} <span className="text-xs text-muted-foreground">({cm.co_maker_branch_code})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {cm.co_maker_acct_no ? `Acct. ${cm.co_maker_acct_no} · ` : ''}
                    Special Deposit {money(cm.co_maker_special_deposit ?? 0)} · Share Capital {money(cm.co_maker_share_capital ?? 0)} · Savings {money(cm.co_maker_savings ?? 0)}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={disbursing}
        onOpenChange={setDisbursing}
        title="Release this loan?"
        description={l ? `${money(l.principal_amount)} will be released today and a ${l.term_months}-month repayment schedule will be created. This cannot be undone.` : ''}
        confirmLabel="Release loan"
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
      {l && <PassbookDialog open={printingPassbook} onOpenChange={setPrintingPassbook} loanId={l.id} />}
      {l && <BalanceTransferDialog open={transferring} onOpenChange={setTransferring} loan={l} />}
      {l && <ReleaseReviewDialog open={reviewing} onOpenChange={setReviewing} loanId={l.id} />}
    </>
  );
}

/** Loan Releaser review/correction, right before release: the full computed deduction breakdown, and
 *  the ability to correct any of the peso amounts if there's an error - locked once the loan is actually
 *  released (the backend refuses the same edit once status moves past Approved for Releasing). */
function ReleaseReviewDialog({ open, onOpenChange, loanId }: { open: boolean; onOpenChange: (o: boolean) => void; loanId: string }) {
  const qc = useQueryClient();
  const review = useQuery({
    queryKey: ['loans', loanId, 'release-review'],
    enabled: open,
    queryFn: () => api.get<LoanDisclosure>(`/loans/${loanId}/release-review`),
  });
  const [edits, setEdits] = useState<Record<string, string>>({});

  useEffect(() => {
    if (review.data)
      setEdits({
        retention_amount: String(review.data.retention_amount),
        insurance_amount: String(review.data.insurance_amount),
        service_fee_amount: String(review.data.service_fee_amount),
        savings_deposit_amount: String(review.data.savings_deposit_amount),
        life_insurance_amount: String(review.data.life_insurance_amount),
      });
  }, [review.data?.loan_id]);

  const save = useAction(
    () =>
      api.patch(`/loans/${loanId}/deductions`, {
        retention_amount: Number(edits.retention_amount),
        insurance_amount: Number(edits.insurance_amount),
        service_fee_amount: Number(edits.service_fee_amount),
        savings_deposit_amount: Number(edits.savings_deposit_amount),
        life_insurance_amount: Number(edits.life_insurance_amount),
      }),
    {
      success: 'Deductions updated.',
      invalidate: [['loans']],
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ['loans', loanId, 'release-review'] });
        onOpenChange(false);
      },
    },
  );

  const field = (key: keyof typeof edits, label: string) => (
    <Field label={label} key={key}>
      <Input inputMode="decimal" value={edits[key] ?? ''} onChange={(e) => setEdits((prev) => ({ ...prev, [key]: e.target.value }))} />
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Review deductions before release</DialogTitle>
        </DialogHeader>
        {review.isLoading || !review.data ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5 rounded-md border p-4 text-sm">
              <Row label="Original loan amount" value={money(review.data.principal_amount)} />
              <Row label="Interest amount" value={money(review.data.total_finance_charge)} />
              <Row label="Total loan obligation" value={money(review.data.total_obligation)} strong />
              <Row label="Total deductions" value={money(review.data.total_deductions)} strong />
              <Row label="Net loan proceeds" value={money(review.data.net_proceeds)} strong />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {field('retention_amount', 'Fixed retention (₱)')}
              {field('insurance_amount', `Loan insurance (${review.data.insurance_provider ?? 'none'}) (₱)`)}
              {field('service_fee_amount', 'Service fee (₱)')}
              {field('savings_deposit_amount', 'Savings deposit (₱)')}
              {field('life_insurance_amount', 'Savings3 / Life insurance (₱)')}
            </div>
            <p className="text-xs text-muted-foreground">Corrects the computed peso amounts only - rates and the insurance provider stay rule-driven. Only available before this loan is released.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
                {save.isPending ? 'Saving…' : 'Save corrections'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Loan Payoff Using Another Loan: pick one of the member's OTHER active loans, confirm, and this loan's
 *  remaining principal is zeroed out and folded straight into that one (re-amortized over its remaining
 *  term). Only loans of the SAME member show up here. */
function BalanceTransferDialog({ open, onOpenChange, loan }: { open: boolean; onOpenChange: (v: boolean) => void; loan: Loan }) {
  const [toLoanId, setToLoanId] = useState('');
  const overview = useQuery({
    queryKey: ['member', loan.financial_info_id, 'overview-for-transfer'],
    queryFn: () => api.get<{ loans: MemberLoanSummary[] }>(`/deposits/members/${loan.financial_info_id}/overview`),
    enabled: open,
  });
  const otherLoans = (overview.data?.loans ?? []).filter((l) => l.id !== loan.id && ['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status));

  const transfer = useAction(() => api.post(`/loans/${loan.id}/transfer-balance`, { to_loan_id: toLoanId }), {
    success: 'Balance transferred. The destination loan has been re-amortized over its remaining term.',
    invalidate: [['loans'], ['member'], ['members']],
    onSuccess: () => {
      onOpenChange(false);
      setToLoanId('');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transfer balance to another loan</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            This loan's remaining outstanding principal (<strong className="text-foreground">{money(loan.outstanding_principal)}</strong>) will be fully settled (brought to zero) and added to the loan you pick below. Any remaining interest on
            this loan is waived. The destination loan's remaining installments will be recalculated to include the added balance, over the same number of months it already has left.
          </p>
          <Field label="Transfer into">
            <Select value={toLoanId} onValueChange={setToLoanId}>
              <SelectTrigger>
                <SelectValue placeholder={overview.isLoading ? 'Loading this member\u2019s other loans…' : 'Choose a loan'} />
              </SelectTrigger>
              <SelectContent>
                {otherLoans.map((l: MemberLoanSummary) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.product_name} · {l.loan_reference} · outstanding {money(l.outstanding_principal)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!overview.isLoading && otherLoans.length === 0 && <p className="mt-1 text-xs text-muted-foreground">This member has no other active loan to transfer into.</p>}
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button disabled={!toLoanId || transfer.isPending} onClick={() => transfer.mutate(undefined)}>
              {transfer.isPending ? 'Transferring…' : 'Transfer balance'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const schema = z.object({
  amount_paid: z.string().refine((v) => v !== '' && !isNaN(Number(v)) && Number(v) > 0, 'Enter an amount greater than 0'),
  payment_method: z.string().optional(),
  // Whenever the amount is more than the current installment needs, this says where the extra goes -
  // 'balance' (lower this loan's own remaining principal), a deposit product's code, or "loan:<id>" for
  // another active loan of this member. Left blank for an exact or partial payment, where there's no
  // excess and nothing to choose.
  excess_destination: z.string().optional(),
});
type Values = z.infer<typeof schema>;

type PaymentResult = { payment: LoanPayment; loan: Loan; excess_deposit?: { account: { product_name: string }; transaction: { amount: Num } } | null; excess_loan?: { loan: Loan } | null };

/** The backend only rejects a payment like this when there's an excess and no destination was given - see
 *  settleLoanPayment's AppError(400, ..., { code: 'NEEDS_EXCESS_DESTINATION' }). Normally the form below
 *  already has a destination selected by the time this could happen, so this is mostly a safety net. */
function needsExcessDestination(err: unknown): number | null {
  if (!axios.isAxiosError(err) || err.response?.status !== 400) return null;
  const details = (err.response.data as { details?: { code?: string; excess_amount?: number } } | undefined)?.details;
  return details?.code === 'NEEDS_EXCESS_DESTINATION' ? (details.excess_amount ?? 0) : null;
}

/** Partial payments are no longer accepted - see settleLoanPayment's AppError(400, ..., { code: 'UNDERPAYMENT' }). */
function underpaymentDue(err: unknown): number | null {
  if (!axios.isAxiosError(err) || err.response?.status !== 400) return null;
  const details = (err.response.data as { details?: { code?: string; amount_due?: number } } | undefined)?.details;
  return details?.code === 'UNDERPAYMENT' ? (details.amount_due ?? 0) : null;
}

function PaymentDialog({ open, onOpenChange, loan, memberName, acctNo }: { open: boolean; onOpenChange: (o: boolean) => void; loan: Loan; memberName: string; acctNo?: string | null }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { amount_paid: '', payment_method: 'CASH', excess_destination: '' } });
  const errs = form.formState.errors;
  const [receipt, setReceipt] = useState<PaymentResult>();
  const [excessNotice, setExcessNotice] = useState<number | null>(null);
  const [underpaymentNotice, setUnderpaymentNotice] = useState<number | null>(null);
  const depositTypes = useDepositEntryTypes();
  const otherLoans = useQuery({
    queryKey: ['loans', 'member', loan.financial_info_id, 'other-active'],
    enabled: open,
    queryFn: () => api.get<Loan[]>('/loans', { financial_info_id: loan.financial_info_id, limit: 100 }),
  });
  const otherActiveLoans = (otherLoans.data ?? []).filter((l) => l.id !== loan.id && ['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status));
  // Whether there's still a future installment on THIS loan to reduce - "apply to this loan's balance"
  // only makes sense then; on the very last installment there's nothing left in the schedule to lower.
  const hasFutureInstallments = (loan.schedule ?? []).filter((s) => s.status !== 'PAID').length > 1;
  useEffect(() => {
    if (open) {
      form.reset({ amount_paid: '', payment_method: 'CASH', excess_destination: hasFutureInstallments ? 'balance' : (depositTypes.data?.[0]?.product_code ?? '') });
      setExcessNotice(null);
      setUnderpaymentNotice(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, form, hasFutureInstallments, depositTypes.data?.[0]?.product_code]);

  function destinationPayload(v: string) {
    if (v === 'balance') return { type: 'balance' as const };
    return v.startsWith('loan:') ? { type: 'loan' as const, loan_id: v.slice(5) } : { type: 'deposit' as const, product_code: v };
  }

  const qc = useQueryClient();
  const invalidateAfterPayment = () => [['loans'], ['member'], ['members']].forEach((k) => qc.invalidateQueries({ queryKey: k }));

  const save = useMutation({
    mutationFn: (v: Values) =>
      api.post<PaymentResult>('/loans/payments', {
        loan_id: loan.id,
        amount_paid: Number(v.amount_paid),
        ...(v.payment_method ? { payment_method: v.payment_method } : {}),
        ...(v.excess_destination ? { excess_destination: destinationPayload(v.excess_destination) } : {}),
      }),
    onSuccess: (r) => {
      toast.success('Payment recorded');
      invalidateAfterPayment();
      onOpenChange(false);
      setReceipt(r);
    },
    onError: (err) => {
      setExcessNotice(null);
      setUnderpaymentNotice(null);
      // the two 400s this form expects as a normal outcome rather than a failure - point at the field
      // instead of a generic toast: the amount typed was more than due and no destination was picked, or
      // the amount typed was LESS than what's currently due (partial payments are no longer accepted)
      const excessAmount = needsExcessDestination(err);
      const dueAmount = underpaymentDue(err);
      if (excessAmount !== null) setExcessNotice(excessAmount);
      else if (dueAmount !== null) setUnderpaymentNotice(dueAmount);
      else toast.error(errorMessage(err));
    },
  });

  const meta = { memberName, acctNo, loanReference: loan.loan_reference, productName: loan.product_name };
  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Record a payment"
        description="Applied to the current installment first: penalty, then interest, then principal. Whatever's left over goes wherever you choose below."
        submitLabel="Record payment"
        pending={save.isPending}
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
      >
        <Field label="Amount (₱)" error={errs.amount_paid?.message ?? (underpaymentNotice != null ? `Partial payments aren't accepted - the full amount currently due is ${money(underpaymentNotice)}.` : undefined)}>
          <Input inputMode="decimal" placeholder="0.00" autoFocus {...form.register('amount_paid')} aria-invalid={!!errs.amount_paid || underpaymentNotice != null} />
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
        <Field
          label="If this payment includes more than what's currently due, the extra goes to"
          error={excessNotice != null ? `This payment includes ${money(excessNotice)} more than what's due - pick a destination for it.` : undefined}
        >
          <Select value={form.watch('excess_destination')} onValueChange={(v) => form.setValue('excess_destination', v)}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a destination" />
            </SelectTrigger>
            <SelectContent>
              {hasFutureInstallments && <SelectItem value="balance">This loan's outstanding balance</SelectItem>}
              {(depositTypes.data ?? []).map((t) => (
                <SelectItem key={t.product_code} value={t.product_code}>
                  {t.product_name}
                </SelectItem>
              ))}
              {otherActiveLoans.map((l) => (
                <SelectItem key={l.id} value={`loan:${l.id}`}>
                  Another loan - {l.product_name} ({l.loan_reference})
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
                {receipt.excess_loan && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Excess applied to</span>
                    <Link to={`/loans/${receipt.excess_loan.loan.id}`} className="text-primary hover:underline">
                      {receipt.excess_loan.loan.loan_reference}
                    </Link>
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
                <span className="text-muted-foreground">Fixed retention (2%)</span>
                <span className="num font-medium">{money(d.retention_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{d.insurance_provider ? `Loan insurance (${d.insurance_provider})` : 'Loan insurance'}</span>
                <span className="num font-medium">{money(d.insurance_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Service fee</span>
                <span className="num font-medium">{money(d.service_fee_amount)}</span>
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
    queryFn: () => api.post<LoanPreview>('/loans/preview', { loan_product_id: loan.loan_product_id, amount: Number(loan.principal_amount), term: loan.term_months, financial_info_id: loan.financial_info_id }),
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

/**
 * New Passbook: the loan's opening page (released amount, interest, every deduction, net proceeds) -
 * pre-printed automatically from the loan's own records, nothing to pick.
 * Old Passbook: pick exactly which posted payment dates go on the next physical passbook page, then print
 * just those - formatted for the Epson LX-310 (see passbookPrint.ts).
 */
function PassbookDialog({ open, onOpenChange, loanId }: { open: boolean; onOpenChange: (o: boolean) => void; loanId: string }) {
  const [mode, setMode] = useState<'new' | 'old'>('new');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const pb = useQuery({
    queryKey: ['loans', loanId, 'passbook'],
    enabled: open,
    queryFn: () => api.get<LoanPassbook>(`/loans/${loanId}/passbook`),
  });

  useEffect(() => {
    if (pb.data) setPicked(new Set(pb.data.rows.map((r) => r.id)));
  }, [pb.data?.loan.id]);

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const rowsData = pb.data?.rows ?? [];
  const allChecked = rowsData.length > 0 && rowsData.every((r) => picked.has(r.id));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setMode('new');
          setPicked(new Set());
        }
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Print passbook</DialogTitle>
        </DialogHeader>

        <div className="flex gap-2">
          <Button type="button" size="sm" variant={mode === 'new' ? 'default' : 'outline'} onClick={() => setMode('new')}>
            New passbook
          </Button>
          <Button type="button" size="sm" variant={mode === 'old' ? 'default' : 'outline'} onClick={() => setMode('old')}>
            Old passbook
          </Button>
        </div>

        {pb.isLoading ? (
          <Skeleton className="h-48" />
        ) : !pb.data ? null : mode === 'new' ? (
          <>
            <p className="text-sm text-muted-foreground">
              Pre-prints the loan's opening page automatically - released amount, interest, every deduction and net proceeds. Nothing to select.
            </p>
            <div className="space-y-1.5 rounded-md border p-4 text-sm">
              <Row label="Reference number" value={pb.data.loan.loan_reference} />
              <Row label="Released loan amount" value={money(pb.data.loan.released_amount)} />
              <Row label="Interest amount" value={money(pb.data.loan.interest_amount)} />
              <Row label="Total loan obligation" value={money(pb.data.loan.total_obligation)} strong />
              <Row label="Fixed retention" value={money(pb.data.loan.retention_amount)} />
              <Row label={pb.data.loan.insurance_provider ? `Loan insurance (${pb.data.loan.insurance_provider})` : 'Loan insurance'} value={money(pb.data.loan.insurance_amount)} />
              <Row label="Service fee" value={money(pb.data.loan.service_fee_amount)} />
              <Row label="Savings deposit" value={money(pb.data.loan.savings_deposit_amount)} />
              <Row label="Savings3 (Life insurance)" value={money(pb.data.loan.life_insurance_amount)} />
              <Row label="Total deductions" value={money(pb.data.loan.total_deductions)} strong />
              <Row label="Net loan proceeds" value={money(pb.data.loan.net_proceeds)} strong />
            </div>
          </>
        ) : rowsData.length === 0 ? (
          <p className="text-sm text-muted-foreground">No posted payments yet for this loan.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      className="h-4 w-4 accent-primary"
                      checked={allChecked}
                      onChange={() => setPicked(allChecked ? new Set() : new Set(rowsData.map((r) => r.id)))}
                    />
                  </TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">M.Payment</TableHead>
                  <TableHead className="text-right">B.After</TableHead>
                  <TableHead>Reference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rowsData.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <input type="checkbox" aria-label={`Select ${date(r.date)}`} className="h-4 w-4 accent-primary" checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                    </TableCell>
                    <TableCell>{date(r.date)}</TableCell>
                    <TableCell className="num text-right">{money(r.amount_paid)}</TableCell>
                    <TableCell className="num text-right">{money(r.balance_after)}</TableCell>
                    <TableCell className="num">{r.payment_reference}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {mode === 'new' ? (
            <Button type="button" disabled={!pb.data} onClick={() => pb.data && printNewLoanPassbook(pb.data)}>
              <Printer className="mr-1 h-4 w-4" /> Print
            </Button>
          ) : (
            <Button type="button" disabled={picked.size === 0} onClick={() => pb.data && printOldLoanPassbook(pb.data, picked)}>
              <Printer className="mr-1 h-4 w-4" /> Print selected ({picked.size})
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'border-t pt-1.5 font-semibold' : ''}`}>
      <span className={strong ? '' : 'text-muted-foreground'}>{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}
