import { useQuery } from '@tanstack/react-query';
import { FilePlus2, HandCoins, PiggyBank, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, PageHeader, Stat, StatusBadge } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth';
import { useMemberLookup } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { date, money, toNumber } from '@/lib/format';
import type { Loan, LoanApplication, Member } from '@/lib/types';
import MemberHome from './member/MemberHome';

const CAP = 200;
const countLabel = (n: number) => (n >= CAP ? `${CAP}+` : String(n));

export default function Home() {
  const { user } = useAuth();
  return user?.type === 'member' ? <MemberHome /> : <StaffDashboard />;
}

function StaffDashboard() {
  const { user, hasRole, canLoan } = useAuth();
  const members = useQuery({ queryKey: ['members', 'count'], queryFn: () => api.get<Member[]>('/members', { limit: CAP }) });
  const loans = useQuery({ queryKey: ['loans', 'dash'], queryFn: () => api.get<Loan[]>('/loans', { limit: CAP }) });
  const apps = useQuery({ queryKey: ['applications', 'dash'], queryFn: () => api.get<LoanApplication[]>('/loans/applications', { limit: CAP }) });
  const lookup = useMemberLookup();

  const live = (loans.data ?? []).filter((l) => ['DISBURSED', 'ACTIVE', 'DEFAULTED'].includes(l.status));
  const outstanding = live.reduce((t, l) => t + toNumber(l.outstanding_principal), 0);
  const waiting = (apps.data ?? []).filter((a) => a.status === 'PENDING' || a.status === 'UNDER_REVIEW');
  const toDisburse = (loans.data ?? []).filter((l) => l.status === 'APPROVED_FOR_RELEASING').length;

  return (
    <>
      <PageHeader
        title={`Good day, ${user?.name?.split(' ')[0] || user?.username}`}
        description="Here is where the cooperative stands today."
        actions={
          <>
            {hasRole('teller', 'admin') && (
              <Button asChild variant="outline">
                <Link to="/members?new=1">
                  <UserPlus /> Register member
                </Link>
              </Button>
            )}
            {canLoan('process') && (
              <Button asChild>
                <Link to="/loans?tab=applications&new=1">
                  <FilePlus2 /> New loan application
                </Link>
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat tone="accent" title="Outstanding principal" icon={<HandCoins />} value={loans.isLoading ? <Skeleton className="h-8 w-40 bg-white/20" /> : money(outstanding)} hint={`${live.length} loans in repayment`} />
        <Stat title="Members" icon={<Users />} value={members.isLoading ? <Skeleton className="h-8 w-16" /> : countLabel(members.data?.length ?? 0)} hint="Registered with the cooperative" />
        <Stat tone={waiting.length ? 'warn' : 'default'} title="Applications waiting" icon={<FilePlus2 />} value={apps.isLoading ? <Skeleton className="h-8 w-12" /> : countLabel(waiting.length)} hint="Pending or under review" />
        <Stat title="Approved, not yet disbursed" icon={<PiggyBank />} value={loans.isLoading ? <Skeleton className="h-8 w-12" /> : countLabel(toDisburse)} hint="Ready for release of funds" />
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Applications to act on</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link to="/loans?tab=applications">View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {apps.isLoading ? (
            <div className="space-y-2 p-5 pt-0">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : waiting.length === 0 ? (
            <EmptyState title="Nothing waiting" hint="New and in-review loan applications will show up here." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Application</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Filed</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {waiting.slice(0, 6).map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Link className="num font-medium text-primary hover:underline" to={`/loans/applications/${a.id}`}>
                        {a.application_no}
                      </Link>
                    </TableCell>
                    <TableCell>{lookup.nameOf(a.financial_info_id)}</TableCell>
                    <TableCell>{a.product_name}</TableCell>
                    <TableCell className="num text-right">{money(a.requested_amount)}</TableCell>
                    <TableCell>{date(a.application_date)}</TableCell>
                    <TableCell>
                      <StatusBadge status={a.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
