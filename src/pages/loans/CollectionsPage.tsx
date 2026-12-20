import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ErrorNote, PageHeader, Stat, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, errorMessage } from '@/lib/api';
import { dateTime, money, percent } from '@/lib/format';
import type { LoanCollections } from '@/lib/types';

const TYPES = [
  { value: undefined, label: 'All' },
  { value: 'SERVICE_FEE', label: 'Service Fee' },
  { value: 'CISP', label: 'CISP' },
  { value: 'PARAMOUNT', label: 'PARAMOUNT' },
] as const;

/**
 * Accounting-only: accumulated Service Fee / CISP / PARAMOUNT collections, kept separate from every
 * deposit product (Savings/Special Deposit/Share Capital/...) since none of these were ever deposited
 * anywhere - they're collected at a loan's release and recorded here (and on the member's own ledger)
 * purely as a trail.
 */
export default function CollectionsPage() {
  const [type, setType] = useState<(typeof TYPES)[number]['value']>(undefined);
  const { data, isLoading, error } = useQuery({
    queryKey: ['loans', 'collections', type],
    queryFn: () => api.get<LoanCollections>('/loans/collections', type ? { type } : undefined),
  });
  if (error) return <ErrorNote message={errorMessage(error)} />;
  const entries = data?.entries ?? [];

  return (
    <>
      <PageHeader title="Loan collections" description="Accumulated Service Fee and Loan Insurance (CISP/PARAMOUNT) collected at release - never deposited to any member account." />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat title="Service Fee" value={money(data?.totals.SERVICE_FEE ?? 0)} />
        <Stat title="CISP" value={money(data?.totals.CISP ?? 0)} />
        <Stat title="PARAMOUNT" value={money(data?.totals.PARAMOUNT ?? 0)} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Entries</CardTitle>
          <div className="flex gap-1">
            {TYPES.map((t) => (
              <Button key={t.label} size="sm" variant={type === t.value ? 'default' : 'outline'} onClick={() => setType(t.value)}>
                {t.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Loan reference</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Rate</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={entries.length === 0} cols={6} emptyTitle="No collections yet" emptyHint="Service Fee and Loan Insurance amounts will appear here as loans are released." />
            {entries.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap">{dateTime(e.collected_at)}</TableCell>
                <TableCell>
                  {e.member_name}
                  {e.acct_no && <span className="text-xs text-muted-foreground"> ({e.acct_no})</span>}
                </TableCell>
                <TableCell className="num">{e.loan_reference}</TableCell>
                <TableCell>
                  <Badge variant="info">{e.collection_type === 'SERVICE_FEE' ? 'Service Fee' : e.collection_type}</Badge>
                </TableCell>
                <TableCell className="num">{e.rate_pct != null ? percent(e.rate_pct) : '—'}</TableCell>
                <TableCell className="num text-right font-medium">{money(e.amount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
