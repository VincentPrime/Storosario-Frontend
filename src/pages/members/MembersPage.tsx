import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SearchInput } from '@/components/common/forms';
import { PageHeader, Pager, TableState } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useBranches } from '@/hooks/use-lookups';
import { PAGE_SIZE, api } from '@/lib/api';
import { date, fullName } from '@/lib/format';
import type { Member } from '@/lib/types';
import { MemberFormDialog } from './MemberFormDialog';

export default function MembersPage() {
  const { hasRole, activeBranch } = useAuth();
  const { data: branches = [] } = useBranches();
  const branchName = branches.find((b) => b.code === activeBranch)?.name;
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useDebounce(search);

  useEffect(() => setPage(1), [q]);
  useEffect(() => {
    if (params.get('new') === '1' && hasRole('teller', 'admin')) {
      setCreating(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams, hasRole]);

  const { data = [], isLoading } = useQuery({
    queryKey: ['members', 'list', activeBranch, q, page],
    queryFn: () => api.get<Member[]>('/members', { search: q, page, limit: PAGE_SIZE }),
  });

  return (
    <>
      <PageHeader
        title="Members"
        description={branchName ? `Showing ${branchName} members. Search only looks in ${branchName}; switch branch to find members elsewhere.` : 'Members of the branch you are working in.'}
        actions={
          hasRole('teller', 'admin') && (
            <Button onClick={() => setCreating(true)}>
              <UserPlus /> Register member
            </Button>
          )
        }
      />
      <div className="mb-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name or member no." />
      </div>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member no.</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Username</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={6} emptyTitle={q ? 'No members match your search' : 'No members yet'} emptyHint={q ? 'Try a different name or member number.' : 'Register the first member to get started.'} />
            {data.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="num text-muted-foreground">{m.acct_no}</TableCell>
                <TableCell>
                  <Link to={`/members/${m.id}`} className="font-medium text-primary hover:underline">
                    {fullName(m)}
                  </Link>
                </TableCell>
                <TableCell>{m.branch_name ?? '—'}</TableCell>
                <TableCell>{m.username ?? '—'}</TableCell>
                <TableCell>{m.phone_number ?? '—'}</TableCell>
                <TableCell>{date(m.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager page={page} onPage={setPage} count={data.length} pageSize={PAGE_SIZE} />
      </Card>
      <MemberFormDialog open={creating} onOpenChange={setCreating} onCreated={(m) => nav(`/members/${m.id}`)} />
    </>
  );
}
