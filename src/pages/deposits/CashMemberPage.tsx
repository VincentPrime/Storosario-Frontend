import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DetailList, ErrorNote, PageHeader, Pager, Stat, StatusBadge, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PAGE_SIZE, api, errorMessage } from '@/lib/api';
import { date, dateTime, fullName, money, staffProductLabel, txnBadgeVariant, txnSign } from '@/lib/format';
import type { MemberOverview } from '@/lib/types';

/** A member as the cash desk sees them: details, balances, and every deposit and withdrawal. */
export default function CashMemberPage() {
  const { finId = '' } = useParams();
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({
    queryKey: ['deposits', 'member', finId, page],
    queryFn: () => api.get<MemberOverview>(`/deposits/members/${finId}/overview`, { page, limit: PAGE_SIZE }),
  });
  if (error) return <ErrorNote message={errorMessage(error)} />;
  const m = data?.member;
  const s = data?.summary;
  const txns = data?.transactions ?? [];
  const loans = data?.loans ?? [];

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/deposits">
              <ArrowLeft /> Back to search
            </Link>
          </Button>
        }
        title={m ? fullName(m) : 'Member'}
        description={m ? `Member no. ${m.acct_no ?? '—'}${m.branch_name ? ` · ${m.branch_name} branch` : ''}` : undefined}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!s ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)
        ) : (
          <>
            <Stat tone="accent" title="Savings deposit" value={money(s.total_savings)} />
            <Stat title="Special deposit" value={money(s.total_special_deposit)} />
            <Stat title="Share capital" value={money(s.total_share_capital)} />
            <Stat title="Savings2 (Damayan)" value={money(s.total_damayan_deposit)} />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Member information</CardTitle>
          </CardHeader>
          <CardContent>
            {m ? (
              <DetailList
                cols={1}
                items={[
                  { label: 'Account no.', value: m.acct_no },
                  { label: 'Username', value: m.username },
                  { label: 'Email', value: m.email },
                  { label: 'Phone', value: m.phone_number },
                  { label: 'Birthday', value: date(m.birthday) },
                  { label: 'Address', value: m.address },
                  { label: 'Member since', value: date(m.created_at) },
                ]}
              />
            ) : (
              <Skeleton className="h-56" />
            )}
          </CardContent>
        </Card>

        {loans.length > 0 && (
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Loans</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {loans.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                  <div>
                    <p className="font-medium">
                      {l.product_name} · {l.loan_reference}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {l.term_months} months · <StatusBadge status={l.status} /> · Outstanding {money(l.outstanding_principal)}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/loans/${l.id}`}>Open loan · payments & passbook</Link>
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader>
            <CardTitle>Member ledger</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Reference no.</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Account / Loan</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState loading={isLoading} empty={txns.length === 0} cols={6} emptyTitle="No transactions yet" emptyHint="Deposits, withdrawals and loan payments will appear here." />
              {txns.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="whitespace-nowrap">{dateTime(t.transaction_date)}</TableCell>
                  <TableCell className="num">{t.reference_no}</TableCell>
                  <TableCell>
                    <Badge title={t.description ?? undefined} variant={txnBadgeVariant(t.kind)}>{t.transaction_name}</Badge>
                  </TableCell>
                  <TableCell>
                    <p>{t.product_name ? staffProductLabel(t.product_name) : t.product_name}</p>
                    {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                  </TableCell>
                  <TableCell className="num text-right font-medium">
                    {txnSign(t.kind)}
                    {money(t.amount)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={t.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager page={page} onPage={setPage} count={txns.length} pageSize={PAGE_SIZE} />
        </Card>
      </div>
    </>
  );
}
