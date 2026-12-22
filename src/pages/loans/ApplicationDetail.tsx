import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Plus, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Field, FormDialog } from '@/components/common/forms';
import { DetailList, EmptyState, ErrorNote, PageHeader, StatusBadge } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useDebounce } from '@/hooks/use-debounce';
import { useMemberLookup } from '@/hooks/use-lookups';
import { api, errorMessage } from '@/lib/api';
import { dateTime, frequencyLabel, fullName, label, money } from '@/lib/format';
import type { ApplicationAction, Loan, LoanApplication, Member, MemberSummary } from '@/lib/types';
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
  GM_APPROVE: { title: 'Approve as General Manager', button: 'Approve', description: 'This creates the loan. You can then release it from the loan page.', variant: 'accent' },
  GM_REJECT: { title: 'Reject as General Manager', button: 'Reject', description: 'The applicant will not receive a loan. This cannot be undone.', variant: 'destructive' },
};

export default function ApplicationDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { hasRole, canLoan } = useAuth();
  const lookup = useMemberLookup();
  const [action, setAction] = useState<ApplicationAction>();
  const [remarks, setRemarks] = useState('');
  const [addingCoMaker, setAddingCoMaker] = useState(false);
  const qc = useQueryClient();

  const q = useQuery({ queryKey: ['applications', id], queryFn: () => api.get<LoanApplication>(`/loans/applications/${id}`) });
  const removeCoMaker = useAction((coMakerId: string) => api.del(`/loans/applications/${id}/co-makers/${coMakerId}`), {
    success: 'Co-maker removed.',
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applications', id] }),
  });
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
                    { label: `Savings deposit (${Number(a.savings_deposit_rate_pct)}%)`, value: money(a.savings_deposit_amount) },
                    { label: 'Savings3 (Life insurance)', value: money(a.life_insurance_amount) },
                    {
                      label: 'Net proceeds',
                      value: (
                        <span className="num font-semibold">
                          {money(
                            Number(a.requested_amount) -
                              Number(a.retention_amount) -
                              Number(a.insurance_amount) -
                              Number(a.service_fee_amount) -
                              Number(a.savings_deposit_amount) -
                              Number(a.life_insurance_amount),
                          )}
                        </span>
                      ),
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

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Co-Makers</CardTitle>
              {a && canAct && (
                <Button size="sm" variant="outline" onClick={() => setAddingCoMaker(true)}>
                  <Plus /> Add Co-Maker
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {!a ? (
                <Skeleton className="h-16" />
              ) : (a.co_makers ?? []).length === 0 ? (
                <EmptyState title="No co-makers added" hint="Record-keeping only - nothing is held or deducted from a co-maker's own accounts." />
              ) : (
                <ul className="divide-y">
                  {(a.co_makers ?? []).map((cm) => (
                    <li key={cm.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div>
                        <p className="font-medium">
                          {cm.co_maker_name} <span className="text-xs text-muted-foreground">({cm.co_maker_branch_code})</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {cm.co_maker_acct_no ? `Acct. ${cm.co_maker_acct_no} · ` : ''}
                          Special Deposit {money(cm.co_maker_special_deposit ?? 0)} · Share Capital {money(cm.co_maker_share_capital ?? 0)} · Savings {money(cm.co_maker_savings ?? 0)}
                        </p>
                      </div>
                      {canAct && (
                        <Button size="icon" variant="ghost" aria-label={`Remove ${cm.co_maker_name}`} onClick={() => removeCoMaker.mutate(cm.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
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

      <AddCoMakerDialog open={addingCoMaker} onOpenChange={setAddingCoMaker} applicationId={id} />
    </>
  );
}

/**
 * Add Co-Maker: search a member in ANY branch (scope=all), pick one, show their Special Deposit/Share
 * Capital/Savings balances for reference, then save a snapshot of all of that onto the application - purely
 * record-keeping (see migration 019: nothing is ever held, reserved or deducted from the co-maker's own
 * accounts).
 */
function AddCoMakerDialog({ open, onOpenChange, applicationId }: { open: boolean; onOpenChange: (o: boolean) => void; applicationId: string }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Member>();
  const q = useDebounce(search.trim());
  const ready = q.length >= 2;
  const results = useQuery({
    queryKey: ['members', 'search-all-branches', q],
    enabled: ready && open,
    queryFn: () => api.get<Member[]>('/members', { search: q, scope: 'all', limit: 20 }),
  });
  const summary = useQuery({
    queryKey: ['members', picked?.id, 'summary-for-co-maker'],
    enabled: !!picked,
    queryFn: () => api.get<MemberSummary>(`/members/${picked!.id}/summary`),
  });

  const add = useAction(
    () =>
      api.post(`/loans/applications/${applicationId}/co-makers`, {
        co_maker_financial_info_id: picked!.financial_info_id,
        co_maker_branch_code: (picked as any).branch_code,
        co_maker_name: fullName(picked!),
        co_maker_acct_no: picked!.acct_no ?? undefined,
        co_maker_special_deposit: summary.data ? Number(summary.data.total_special_deposit) : undefined,
        co_maker_share_capital: summary.data ? Number(summary.data.total_share_capital) : undefined,
        co_maker_savings: summary.data ? Number(summary.data.total_savings) : undefined,
      }),
    {
      success: 'Co-maker added.',
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ['applications', applicationId] });
        reset();
        onOpenChange(false);
      },
    },
  );

  function reset() {
    setSearch('');
    setPicked(undefined);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Co-Maker</DialogTitle>
        </DialogHeader>
        {!picked ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a member by account no. or name, in any branch" className="pl-9" autoFocus />
            </div>
            {!ready && <p className="text-sm text-muted-foreground">Type at least 2 characters.</p>}
            {ready && (
              <div className="max-h-72 divide-y overflow-y-auto rounded-md border">
                {results.isFetching && <p className="p-3 text-sm text-muted-foreground">Searching every branch…</p>}
                {!results.isFetching && (results.data ?? []).length === 0 && <p className="p-3 text-sm text-muted-foreground">No members match “{q}”.</p>}
                {(results.data ?? []).map((m) => (
                  <button key={m.id} type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => setPicked(m)}>
                    <span className="num w-24 shrink-0 font-medium">{m.acct_no ?? '—'}</span>
                    <span className="flex-1 truncate">{fullName(m)}</span>
                    <span className="text-xs text-muted-foreground">{(m as any).branch_name ?? (m as any).branch_code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">
                {fullName(picked)} <span className="text-xs text-muted-foreground">({(picked as any).branch_name ?? (picked as any).branch_code})</span>
              </p>
              <p className="text-xs text-muted-foreground">Acct. {picked.acct_no ?? '—'}</p>
            </div>
            {summary.isLoading ? (
              <Skeleton className="h-20" />
            ) : summary.data ? (
              <div className="space-y-1.5 rounded-md border p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Special Deposit</span>
                  <span className="num">{money(summary.data.total_special_deposit)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Share Capital</span>
                  <span className="num">{money(summary.data.total_share_capital)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Savings</span>
                  <span className="num">{money(summary.data.total_savings)}</span>
                </div>
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">Record-keeping only - nothing above is held, reserved, or deducted. It's shown for reference only, as of right now.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPicked(undefined)}>
                Back to search
              </Button>
              <Button disabled={add.isPending} onClick={() => add.mutate(undefined)}>
                {add.isPending ? 'Adding…' : 'Add as co-maker'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
