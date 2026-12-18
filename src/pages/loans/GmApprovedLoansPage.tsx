import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader, TableState } from '@/components/common/page';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import type { GmPendingApplication } from '@/lib/types';

/** The General Manager's queue: every loan application of ₱50,000+ waiting on their approval, across all branches. */
export default function GmApprovedLoansPage() {
  const q = useQuery({ queryKey: ['loans', 'gm-pending'], queryFn: () => api.get<GmPendingApplication[]>('/loans/applications/gm/pending') });
  const rows = q.data ?? [];

  return (
    <>
      <PageHeader title="Approved Loans" description="Loan applications of ₱50,000 and up are routed here for your approval before they can be released." />

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Application</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Term</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Approved By 1</TableHead>
              <TableHead>Approved By 2</TableHead>
              <TableHead>Filed</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={q.isLoading} empty={!q.isLoading && rows.length === 0} cols={10} emptyTitle="Nothing waiting on your approval" emptyHint="Applications of ₱50,000 and up will show up here as soon as a Loans Supervisor submits them." />
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.application_no}</TableCell>
                <TableCell>
                  {r.member_name}
                  {r.acct_no && <span className="ml-1 text-xs text-muted-foreground">({r.acct_no})</span>}
                </TableCell>
                <TableCell>{r.branch_name}</TableCell>
                <TableCell>{r.product_name}</TableCell>
                <TableCell>{r.requested_term} mo</TableCell>
                <TableCell className="text-right"><span className="num">{money(r.requested_amount)}</span></TableCell>
                <TableCell>{r.approved_by_1_name ?? '—'}</TableCell>
                <TableCell>{r.approved_by_2_name ?? '—'}</TableCell>
                <TableCell>{date(r.application_date)}</TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/loans/applications/${r.id}`}>Review</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
