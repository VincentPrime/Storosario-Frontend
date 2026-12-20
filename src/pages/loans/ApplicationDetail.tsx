import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Field, FormDialog } from '@/components/common/forms';
import { DetailList, ErrorNote, PageHeader, StatusBadge } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useMemberLookup } from '@/hooks/use-lookups';
import { api, errorMessage } from '@/lib/api';
import { dateTime, frequencyLabel, label, money } from '@/lib/format';
import type { ApplicationAction, Loan, LoanApplication } from '@/lib/types';
import { toast } from 'react-toastify';

const COPY: Record<ApplicationAction, { title: string; button: string; description: string; variant: 'default' | 'destructive' | 'accent' }> = {
  APPROVED: {
    title: 'Approve application',
    button: 'Approve',
    description: 'Approving creates the loan (amounts of ₱50,000 and up go to the GM for approval first instead). It then becomes available to release from the loan page.',
    variant: 'accent',
  },
  REJECTED: { title: 'Reject application', button: 'Reject', description: 'The applicant will not receive a loan. This cannot be undone.', variant: 'destructive' },
  CANCELLED: { title: 'Cancel application', button: 'Cancel application', description: 'Withdraws the application. This cannot be undone.', variant: 'destructive' },
  GM_APPROVE: { title: 'Approve as General Manager', button: 'Approve', description: 'This creates the loan. You can then disburse it from the loan page.', variant: 'accent' },
  GM_REJECT: { title: 'Reject as General Manager', button: 'Reject', description: 'The applicant will not receive a loan. This cannot be undone.', variant: 'destructive' },
};

export default function ApplicationDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { hasRole, canLoan } = useAuth();
  const lookup = useMemberLookup();
  const [action, setAction] = useState<ApplicationAction>();
  const [remarks, setRemarks] = useState('');

  const q = useQuery({ queryKey: ['applications', id], queryFn: () => api.get<LoanApplication>(`/loans/applications/${id}`) });
  const act = useAction(
    (a: ApplicationAction) => api.post<{ application: LoanApplication; loan: Loan | null; deleted?: boolean }>(`/loans/applications/${id}/action`, { action: a, ...(remarks ? { remarks } : {}) }),
    {
      // a rejected/cancelled application is deleted server-side, so don't bother refetching it - just leave the list page to refresh itself
      invalidate: [['applications'], ['loans']],
      onSuccess: (r) => {
        toast.success(
          r.loan
            ? `Approved for releasing. Loan ${r.loan.loan_reference} created.`
            : r.deleted
              ? `Application ${label(r.application.status).toLowerCase()} and removed.`
              : `Application ${label(r.application.status).toLowerCase()}`,
        );
        setAction(undefined);
        setRemarks('');
        if (r.loan) nav(`/loans/${r.loan.id}`);
        else if (r.deleted) nav('/loans?tab=applications', { replace: true });
      },
    },
  );

  if (q.error) return <ErrorNote message={errorMessage(q.error)} />;
  const a = q.data;
  const canAct = hasRole('loans', 'admin') && a && a.status === 'UNDER_REVIEW' && (canLoan('process') || canLoan('supervisor'));
  const canGmAct = hasRole('gm', 'admin') && a && a.status === 'PENDING_GM_APPROVAL';

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/loans?tab=applications">
              <ArrowLeft /> All applications
            </Link>
          </Button>
        }
        title={a?.application_no ?? 'Application'}
        description={a ? `${lookup.nameOf(a.financial_info_id)} · ${a.product_name}` : undefined}
        actions={
          (canAct || canGmAct) && (
            <>
              {canAct && a.status === 'UNDER_REVIEW' && canLoan('supervisor') && (
                <Button variant="accent" onClick={() => setAction('APPROVED')}>
                  <Check /> Approve
                </Button>
              )}
              {canAct && canLoan('supervisor') && (
                <Button variant="outline" onClick={() => setAction('REJECTED')}>
                  <X /> Reject
                </Button>
              )}
              {canAct && canLoan('process') && (
                <Button variant="ghost" onClick={() => setAction('CANCELLED')}>
                  Cancel
                </Button>
              )}
              {canGmAct && (
                <>
                  <Button variant="accent" onClick={() => setAction('GM_APPROVE')}>
                    <Check /> Approve
                  </Button>
                  <Button variant="outline" onClick={() => setAction('GM_REJECT')}>
                    <X /> Reject
                  </Button>
                </>
              )}
            </>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Request</CardTitle>
            </CardHeader>
            <CardContent>
              {a ? (
                <DetailList
                  items={[
                    { label: 'Status', value: <StatusBadge status={a.status} /> },
                    ...(a.loan_id
                      ? [
                          {
                            label: 'Loan status',
                            value: (
                              <span className="flex items-center gap-2">
                                <StatusBadge status={a.loan_status} />
                                <Link to={`/loans/${a.loan_id}`} className="text-sm text-primary hover:underline">
                                  View loan
                                </Link>
                              </span>
                            ),
                          },
                        ]
                      : []),
                    { label: 'Filed', value: dateTime(a.application_date) },
                    { label: 'Amount requested', value: <span className="num font-display text-lg">{money(a.requested_amount)}</span> },
                    { label: 'Term', value: `${a.requested_term} months` },
                    { label: 'Payment frequency', value: frequencyLabel(a.payment_frequency) },
                    { label: 'Fixed retention (2%)', value: money(a.retention_amount) },
                    {
                      label: a.insurance_provider ? `Loan insurance (${a.insurance_provider}${a.insurance_rate_pct != null ? `, ${Number(a.insurance_rate_pct)}%` : ''})` : 'Loan insurance',
                      value: money(a.insurance_amount),
                    },
                    { label: `Service fee${a.service_fee_rate_pct != null ? ` (${Number(a.service_fee_rate_pct)}%)` : ''}`, value: money(a.service_fee_amount) },
                    {
                      label: 'Net proceeds',
                      value: <span className="num font-semibold">{money(Number(a.requested_amount) - Number(a.retention_amount) - Number(a.insurance_amount) - Number(a.service_fee_amount))}</span>,
                    },
                    { label: 'Remarks', value: a.remarks },
                  ]}
                />
              ) : (
                <Skeleton className="h-32" />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Approval</CardTitle>
            </CardHeader>
            <CardContent>
              {a ? (
                <DetailList
                  items={[
                    { label: 'Approved By 1', value: a.approved_by_1_name ?? '—' },
                    { label: 'Approved By 2 (Loans Supervisor)', value: a.approved_by_2_name ?? 'Pending Supervisor approval' },
                    {
                      label: 'Approved By 3 (General Manager)',
                      value: a.gm_required ? (a.approved_by_3_name ?? 'Pending GM approval') : 'Not required (below ₱50,000)',
                    },
                  ]}
                />
              ) : (
                <Skeleton className="h-24" />
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent>
            {a ? (
              <ol className="relative space-y-5 border-l pl-5">
                {(a.history ?? []).map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full bg-saffron ring-4 ring-card" />
                    <p className="text-sm font-medium">{label(h.action)}</p>
                    <p className="text-xs text-muted-foreground">{dateTime(h.created_at)}</p>
                    {h.remarks && <p className="mt-1 text-sm">{h.remarks}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <Skeleton className="h-32" />
            )}
          </CardContent>
        </Card>
      </div>

      {action && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setAction(undefined)}
          title={COPY[action].title}
          description={COPY[action].description}
          submitLabel={COPY[action].button}
          variant={COPY[action].variant}
          pending={act.isPending}
          onSubmit={(e) => {
            e.preventDefault();
            act.mutate(action);
          }}
        >
          <Field label="Remarks" hint="Optional. Saved in the application history.">
            <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
