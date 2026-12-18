import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { useEffect, useState, type FormEventHandler, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { Member } from '@/lib/types';
import { cn } from '@/lib/utils';

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label>{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

interface FormDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  pending?: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
  wide?: boolean;
  variant?: 'default' | 'destructive' | 'accent';
}

export function FormDialog({ open, onOpenChange, title, description, submitLabel, pending, onSubmit, children, wide, variant }: FormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(wide && 'max-w-2xl')}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={variant} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, destructive, onConfirm }: ConfirmProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={destructive ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" aria-label={placeholder} />
    </div>
  );
}

/** Search a member by name / account no., value is the member's financial_info_id. */
export function MemberPicker({ value, onChange, onPick, error }: { value?: string; onChange: (finId: string) => void; onPick?: (m: Member) => void; error?: string }) {
  const { activeBranch } = useAuth();
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const ready = q.length >= 2; // never list members until something has been typed
  const { data = [], isFetching } = useQuery({
    queryKey: ['members', 'picker', activeBranch, q],
    enabled: ready,
    queryFn: () => api.get<Member[]>('/members', { search: q, limit: 10 }),
  });
  const [picked, setPicked] = useState<Member | null>(null);
  useEffect(() => {
    if (!value) setPicked(null);
  }, [value]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or account no." className="pl-9" aria-invalid={!!error} />
      </div>
      {ready && (
        <div className="max-h-44 overflow-auto rounded-md border bg-card">
          {isFetching && data.length === 0 && <p className="p-3 text-sm text-muted-foreground">Searching…</p>}
          {!isFetching && data.length === 0 && <p className="p-3 text-sm text-muted-foreground">No members match “{q}”.</p>}
          {data
            .filter((m) => m.financial_info_id)
            .map((m) => (
              <button
                type="button"
                key={m.id}
                onClick={() => {
                  setPicked(m);
                  onPick?.(m);
                  onChange(m.financial_info_id!);
                  setSearch(''); // close the result list once someone is chosen
                }}
                className={cn('flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted', value === m.financial_info_id && 'bg-accent')}
              >
                <span className="font-medium">{fullName(m)}</span>
                <span className="num text-xs text-muted-foreground">
                  {m.acct_no}
                  {m.branch_name ? ` · ${m.branch_name}` : ''}
                </span>
              </button>
            ))}
        </div>
      )}
      {!ready && !picked && <p className="text-xs text-muted-foreground">Type at least 2 characters of a name or account number.</p>}
      {picked && <p className="text-l p-2 flex gap-1 border rounded-sm"><p className='text-green-600'>Selected:</p>{fullName(picked)} · {picked.acct_no}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
