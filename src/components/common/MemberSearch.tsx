import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Search } from 'lucide-react';
import { type RefObject, useState } from 'react';
import { Link } from 'react-router-dom';
import { MemberPhoto } from '@/components/common/AuthImage';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useBranches } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { Member } from '@/lib/types';

/**
 * Member search box. Nothing is listed until at least 2 characters are typed; only the branch you are working in is searched.
 * Each result is one line (picture, account no., name) and links to linkTo(member).
 */
export function MemberSearch({ linkTo, inputRef, placeholder = 'Search a member by account no. or name' }: { linkTo: (m: Member) => string; inputRef?: RefObject<HTMLInputElement>; placeholder?: string }) {
  const { activeBranch } = useAuth();
  const { data: branches = [] } = useBranches();
  const branchName = branches.find((b) => b.code === activeBranch)?.name;
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const ready = q.length >= 2;
  const { data = [], isFetching } = useQuery({ queryKey: ['members', 'search-box', activeBranch, q], enabled: ready, queryFn: () => api.get<Member[]>('/members', { search: q, limit: 20 }) });
  const results = data.filter((m) => m.financial_info_id);

  return (
    <div>
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input ref={inputRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={placeholder} className="pl-9" aria-label="Search a member" />
      </div>
      {!ready && <p className="mt-2 text-sm text-muted-foreground">Type at least 2 characters{branchName ? ` to search ${branchName} members` : ''}.</p>}
      {ready && (
        <div className="mt-3 max-w-xl divide-y overflow-hidden rounded-md border">
          {isFetching && results.length === 0 && <p className="p-3 text-sm text-muted-foreground">Searching…</p>}
          {!isFetching && results.length === 0 && <p className="p-3 text-sm text-muted-foreground">No members match “{q}”.</p>}
          {results.map((m) => (
            <Link key={m.id} to={linkTo(m)} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted">
              <MemberPhoto path={m.profile_pict} name={fullName(m)} className="h-9 w-9 shrink-0 text-xs" />
              <span className="num w-28 shrink-0 font-medium">{m.acct_no ?? '—'}</span>
              <span className="flex-1 truncate">{fullName(m)}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
