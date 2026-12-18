import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Send, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/common/forms';
import { DetailList, ErrorNote, PageHeader, StatusBadge } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { api, errorMessage } from '@/lib/api';
import { dateTime, money, toNumber } from '@/lib/format';
import type { JournalEntry } from '@/lib/types';

export default function JournalDetail() {
  const { id = '' } = useParams();
  const [confirm, setConfirm] = useState<'post' | 'reverse'>();
  const q = useQuery({ queryKey: ['journals', id], queryFn: () => api.get<JournalEntry>(`/accounting/journal-entries/${id}`) });
  const refresh = [['journals'], ['trial-balance']];
  const post = useAction(() => api.post(`/accounting/journal-entries/${id}/post`), { success: 'Journal entry posted', invalidate: refresh, onSuccess: () => setConfirm(undefined) });
  const reverse = useAction(() => api.post(`/accounting/journal-entries/${id}/reverse`), { success: 'Journal entry reversed', invalidate: refresh, onSuccess: () => setConfirm(undefined) });

  if (q.error) return <ErrorNote message={errorMessage(q.error)} />;
  const e = q.data;
  const lines = e?.lines ?? [];
  const dr = lines.reduce((t, l) => t + toNumber(l.debit), 0);
  const cr = lines.reduce((t, l) => t + toNumber(l.credit), 0);

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/accounting">
              <ArrowLeft /> Accounting
            </Link>
          </Button>
        }
        title={e?.reference_no ?? 'Journal entry'}
        description={e?.description ?? undefined}
        actions={
          e && (
            <>
              <StatusBadge status={e.status} />
              {e.status === 'DRAFT' && (
                <Button onClick={() => setConfirm('post')}>
                  <Send /> Post entry
                </Button>
              )}
              {e.status === 'POSTED' && (
                <Button variant="outline" onClick={() => setConfirm('reverse')}>
                  <Undo2 /> Reverse
                </Button>
              )}
            </>
          )
        }
      />
      <Card className="mb-6">
        <CardContent className="p-5">{e ? <DetailList cols={3} items={[{ label: 'Transaction date', value: dateTime(e.transaction_date) }, { label: 'Status', value: <StatusBadge status={e.status} /> }, { label: 'Lines', value: lines.length }]} /> : <Skeleton className="h-12" />}</CardContent>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Lines</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <span className="num mr-2 text-muted-foreground">{l.account_code}</span>
                    {l.account_name}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{l.description ?? '—'}</TableCell>
                  <TableCell className="num text-right">{toNumber(l.debit) > 0 ? money(l.debit) : ''}</TableCell>
                  <TableCell className="num text-right">{toNumber(l.credit) > 0 ? money(l.credit) : ''}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>Total</TableCell>
                <TableCell className="num text-right">{money(dr)}</TableCell>
                <TableCell className="num text-right">{money(cr)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(undefined)}
        destructive={confirm === 'reverse'}
        title={confirm === 'post' ? 'Post this entry?' : 'Reverse this entry?'}
        description={confirm === 'post' ? 'Posted entries count toward the trial balance and can no longer be edited.' : 'The entry will be marked reversed and removed from the trial balance.'}
        confirmLabel={confirm === 'post' ? 'Post entry' : 'Reverse entry'}
        onConfirm={() => (confirm === 'post' ? post.mutate(undefined) : reverse.mutate(undefined))}
      />
    </>
  );
}
