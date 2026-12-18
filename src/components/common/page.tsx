import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { label } from '@/lib/format';
import { cn } from '@/lib/utils';

export function PageHeader({ title, description, actions, back }: { title: string; description?: string; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-6">
      {back && <div className="mb-2">{back}</div>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

type Variant = 'success' | 'warning' | 'destructive' | 'info' | 'muted';
const STATUS: Record<string, Variant> = {
  ACTIVE: 'success',
  POSTED: 'success',
  APPROVED: 'success',
  PAID: 'success',
  COMPLETED: 'success',
  DISBURSED: 'info',
  PENDING: 'warning',
  UNDER_REVIEW: 'warning',
  PENDING_GM_APPROVAL: 'warning',
  APPROVED_FOR_RELEASING: 'warning',
  DRAFT: 'warning',
  PARTIALLY_PAID: 'warning',
  FROZEN: 'warning',
  REJECTED: 'destructive',
  CANCELLED: 'destructive',
  OVERDUE: 'destructive',
  DEFAULTED: 'destructive',
  REVERSED: 'destructive',
  CLOSED: 'destructive',
  UNPAID: 'muted',
  INACTIVE: 'muted',
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return null;
  return <Badge variant={STATUS[status] ?? 'muted'}>{label(status)}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? 'success' : 'muted'}>{active ? 'Active' : 'Inactive'}</Badge>;
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Inbox className="h-5 w-5" />
      </div>
      <p className="font-medium">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TableState({ loading, empty, cols, rows = 5, emptyTitle, emptyHint }: { loading: boolean; empty: boolean; cols: number; rows?: number; emptyTitle: string; emptyHint?: string }) {
  if (loading)
    return (
      <>
        {Array.from({ length: rows }).map((_, i) => (
          <TableRow key={i} className="hover:bg-transparent">
            {Array.from({ length: cols }).map((__, j) => (
              <TableCell key={j}>
                <Skeleton className="h-4 w-full max-w-[140px]" />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </>
    );
  if (empty)
    return (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={cols}>
          <EmptyState title={emptyTitle} hint={emptyHint} />
        </TableCell>
      </TableRow>
    );
  return null;
}

/** The backend returns no totals, so paging is "previous / next" based on a full page. */
export function Pager({ page, onPage, count, pageSize }: { page: number; onPage: (p: number) => void; count: number; pageSize: number }) {
  if (page === 1 && count < pageSize) return null;
  return (
    <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
      <span>Page {page}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft /> Previous
        </Button>
        <Button variant="outline" size="sm" disabled={count < pageSize} onClick={() => onPage(page + 1)}>
          Next <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

export function Stat({ title, value, hint, tone = 'default', icon }: { title: string; value: ReactNode; hint?: string; tone?: 'default' | 'accent' | 'warn'; icon?: ReactNode }) {
  return (
    <div
      className={cn(
        'rounded-lg border bg-card p-5',
        tone === 'accent' && 'border-pine bg-pine text-primary-foreground ruled-dark',
        tone === 'warn' && 'border-saffron/60 bg-saffron-soft',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className={cn('text-sm', tone === 'accent' ? 'text-primary-foreground/75' : 'text-muted-foreground')}>{title}</p>
        {icon && <span className={cn('opacity-70 [&_svg]:size-4', tone === 'accent' && 'text-saffron opacity-100')}>{icon}</span>}
      </div>
      <p className="num mt-2 font-display text-2xl font-semibold sm:text-3xl">{value}</p>
      {hint && <p className={cn('mt-1 text-xs', tone === 'accent' ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{hint}</p>}
    </div>
  );
}

export function DetailList({ items, cols = 2 }: { items: { label: string; value: ReactNode }[]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-4', cols === 1 && 'grid-cols-1', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-3')}>
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="mt-0.5 text-sm font-medium">{i.value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</div>;
}
