import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useBranches } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { DepositResult, Member } from '@/lib/types';
import { DepositDialog, DepositReceiptDialog } from './DepositDialog';
import { WithdrawalDialog } from './WithdrawalDialog';

/** What a cash account sees: Deposit / Withdrawal buttons and a member search. Nothing else. */
export default function CashDepositsPage() {
  const { canCash, activeBranch } = useAuth();
  const { data: branches = [] } = useBranches();
  const branchName = branches.find((b) => b.code === activeBranch)?.name;
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const ready = q.length >= 2; // never list members until something has been typed
  const { data = [], isFetching } = useQuery({ queryKey: ['members', 'cash-search', activeBranch, q], enabled: ready, queryFn: () => api.get<Member[]>('/members', { search: q, limit: 20 }) });
  const results = data.filter((m) => m.financial_info_id);

  const [depositing, setDepositing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [receipt, setReceipt] = useState<{ result: DepositResult; member?: Member; kind: 'Deposit' | 'Withdrawal' }>();

  return (
    <>
      <PageHeader
        title="Deposits"
        description={branchName ? `Search ${branchName} members to see their details and their deposit and withdrawal history.` : 'Search a member to see their details and history.'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button disabled={!canCash('deposit')} title={canCash('deposit') ? undefined : 'Your account is not allowed to post deposits'} onClick={() => setDepositing(true)}>
              <ArrowDownToLine /> Deposit
            </Button>
            <Button variant="outline" disabled={!canCash('withdraw')} title={canCash('withdraw') ? undefined : 'Your account is not allowed to post withdrawals'} onClick={() => setWithdrawing(true)}>
              <ArrowUpFromLine /> Withdrawal
            </Button>
          </div>
        }
      />

      <Card className="p-4">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a member by account no. or name" className="pl-9" aria-label="Search a member" />
        </div>

        {!ready && <p className="mt-3 text-sm text-muted-foreground">Type at least 2 characters of an account number or name{branchName ? ` to search ${branchName} members` : ''}.</p>}
        {ready && (
          <div className="mt-3 max-w-xl divide-y overflow-hidden rounded-md border">
            {isFetching && results.length === 0 && <p className="p-3 text-sm text-muted-foreground">Searching…</p>}
            {!isFetching && results.length === 0 && <p className="p-3 text-sm text-muted-foreground">No members match “{q}”.</p>}
            {results.map((m) => (
              <Link key={m.id} to={`/deposits/members/${m.financial_info_id}`} className="flex items-center gap-4 px-4 py-3 text-sm hover:bg-muted">
                <span className="num w-32 shrink-0 font-medium">{m.acct_no ?? '—'}</span>
                <span className="flex-1 truncate">{fullName(m)}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </Card>

      <DepositDialog open={depositing} onOpenChange={setDepositing} onDone={(result, member) => setReceipt({ result, member, kind: 'Deposit' })} />
      <WithdrawalDialog open={withdrawing} onOpenChange={setWithdrawing} onDone={(result, member) => setReceipt({ result, member, kind: 'Withdrawal' })} />
      <DepositReceiptDialog result={receipt?.result} member={receipt?.member} kind={receipt?.kind} onClose={() => setReceipt(undefined)} />
    </>
  );
}
