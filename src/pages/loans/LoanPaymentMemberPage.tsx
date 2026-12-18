import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, HandCoins } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { MemberPhoto } from '@/components/common/AuthImage';
import { EmptyState, ErrorNote, PageHeader, StatusBadge } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, errorMessage } from '@/lib/api';
import { frequencyLabel, fullName, money } from '@/lib/format';
import type { Loan, MemberOverview } from '@/lib/types';

/** One member's existing loans, found via the Loan Payment search: pick one to record a payment against. */
export default function LoanPaymentMemberPage() {
  const { finId = '' } = useParams();
  const overview = useQuery({ queryKey: ['deposits', 'member', finId, 'loan-payment'], queryFn: () => api.get<MemberOverview>(`/deposits/members/${finId}/overview`, { limit: 1 }) });
  const loans = useQuery({ queryKey: ['loans', 'member', finId], queryFn: () => api.get<Loan[]>('/loans', { financial_info_id: finId, limit: 100 }) });

  if (overview.error) return <ErrorNote message={errorMessage(overview.error)} />;
  const m = overview.data?.member;
  const payable = (loans.data ?? []).filter((l) => ['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status));
  const other = (loans.data ?? []).filter((l) => !['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status));

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/loan-payment">
              <ArrowLeft /> Search again
            </Link>
          </Button>
        }
        title="Loan Payment"
        description={m ? `For ${fullName(m)} · member no. ${m.acct_no ?? '—'}` : undefined}
      />

      <Card className="mb-6">
        <CardContent className="flex items-center gap-4 p-5">
          {m ? (
            <>
              <MemberPhoto path={m.profile_pict} name={fullName(m)} className="h-16 w-16 shrink-0 text-base" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold">{fullName(m)}</p>
                <p className="num text-sm text-muted-foreground">{m.acct_no}</p>
                {m.branch_name && <p className="text-xs text-muted-foreground">{m.branch_name} branch</p>}
              </div>
            </>
          ) : (
            <Skeleton className="h-16 w-full" />
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="px-0 pb-0 pt-5">
          {!loans.isLoading && payable.length === 0 ? (
            <EmptyState title="No loans awaiting payment" hint="This member has no disbursed loans with a balance to pay." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Loan type</TableHead>
                  <TableHead>Payment schedule</TableHead>
                  <TableHead className="text-right">Principal</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loans.isLoading &&
                  [0, 1].map((i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={7}>
                        <Skeleton className="h-8" />
                      </TableCell>
                    </TableRow>
                  ))}
                {payable.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="num font-medium">{l.loan_reference}</TableCell>
                    <TableCell>{l.product_name ?? '—'}</TableCell>
                    <TableCell>{frequencyLabel(l.payment_frequency)}</TableCell>
                    <TableCell className="num text-right">{money(l.principal_amount)}</TableCell>
                    <TableCell className="num text-right font-medium">{money(l.outstanding_principal)}</TableCell>
                    <TableCell>
                      <StatusBadge status={l.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm">
                        <Link to={`/loans/${l.id}`}>
                          <HandCoins /> Record payment
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {other.length > 0 && (
        <Card className="mt-6 overflow-hidden">
          <CardContent className="px-0 pb-0 pt-5">
            <p className="px-4 pb-3 text-sm font-medium text-muted-foreground">Other loans (not awaiting payment)</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Loan type</TableHead>
                  <TableHead className="text-right">Principal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {other.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="num font-medium">{l.loan_reference}</TableCell>
                    <TableCell>{l.product_name ?? '—'}</TableCell>
                    <TableCell className="num text-right">{money(l.principal_amount)}</TableCell>
                    <TableCell>
                      <StatusBadge status={l.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link to={`/loans/${l.id}`}>View</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
