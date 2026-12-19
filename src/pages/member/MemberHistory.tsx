import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader, Pager, StatusBadge, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PAGE_SIZE, api } from '@/lib/api';
import { dateTime, money, txnBadgeVariant, txnSign } from '@/lib/format';
import type { MemberTxn } from '@/lib/types';

/** A member's own ledger: every deposit, withdrawal, and loan payment on their accounts and loans. */
export default function MemberHistory() {
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const { data = [], isLoading } = useQuery({
    queryKey: ['member', 'me', 'transactions', type, page],
    queryFn: () => api.get<MemberTxn[]>('/members/me/transactions', { page, limit: PAGE_SIZE, type: type === 'all' ? undefined : type }),
  });

  return (
    <>
      <PageHeader
        title="My Ledger"
        description="Your deposits, withdrawals and loan payments, newest first."
        actions={
          <Select
            value={type}
            onValueChange={(v) => {
              setType(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44" aria-label="Filter activity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All activity</SelectItem>
              <SelectItem value="deposit">Deposits</SelectItem>
              <SelectItem value="withdrawal">Withdrawals</SelectItem>
              <SelectItem value="loan_payment">Loan payments</SelectItem>
            </SelectContent>
          </Select>
        }
      />
      <Card className="overflow-hidden">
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
            <TableState loading={isLoading} empty={data.length === 0} cols={6} emptyTitle="No activity yet" emptyHint="Your deposits, withdrawals and loan payments will appear here." />
            {data.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="whitespace-nowrap">{dateTime(t.transaction_date)}</TableCell>
                <TableCell className="num">{t.reference_no}</TableCell>
                <TableCell>
                  <Badge title={t.description ?? undefined} variant={txnBadgeVariant(t.kind)}>{t.transaction_name}</Badge>
                </TableCell>
                <TableCell>
                  <p>{t.product_name}</p>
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
        <Pager page={page} onPage={setPage} count={data.length} pageSize={PAGE_SIZE} />
      </Card>
    </>
  );
}
