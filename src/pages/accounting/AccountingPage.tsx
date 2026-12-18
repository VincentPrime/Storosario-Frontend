import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Pencil, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Field, FormDialog } from '@/components/common/forms';
import { ActiveBadge, PageHeader, Pager, StatusBadge, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAction } from '@/hooks/use-action';
import { useTab } from '@/hooks/use-tab';
import { PAGE_SIZE, api } from '@/lib/api';
import { dateTime, label, money, toNumber } from '@/lib/format';
import type { AccountType, CoaAccount, JournalEntry, TrialBalanceRow } from '@/lib/types';

export const useCoa = () => useQuery({ queryKey: ['coa'], queryFn: () => api.get<CoaAccount[]>('/accounting/chart-of-accounts') });
const TYPES: AccountType[] = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];
const ALL = '__all__';
const NONE = '__none__';

export default function AccountingPage() {
  const [tab, setTab] = useTab('journal');
  return (
    <>
      <PageHeader
        title="Accounting"
        description="The books: journal entries, the chart of accounts and the trial balance."
        actions={
          <Button asChild>
            <Link to="/accounting/journal/new">
              <Plus /> New journal entry
            </Link>
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="journal">Journal entries</TabsTrigger>
          <TabsTrigger value="coa">Chart of accounts</TabsTrigger>
          <TabsTrigger value="trial">Trial balance</TabsTrigger>
        </TabsList>
        <TabsContent value="journal">
          <JournalTab />
        </TabsContent>
        <TabsContent value="coa">
          <CoaTab />
        </TabsContent>
        <TabsContent value="trial">
          <TrialTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function JournalTab() {
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [status]);
  const { data = [], isLoading } = useQuery({
    queryKey: ['journals', status, page],
    queryFn: () => api.get<JournalEntry[]>('/accounting/journal-entries', { status: status === ALL ? undefined : status, page, limit: PAGE_SIZE }),
  });
  return (
    <div className="space-y-4">
      <Select value={status} onValueChange={setStatus}>
        <SelectTrigger className="w-full sm:w-52" aria-label="Filter by status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All statuses</SelectItem>
          {['DRAFT', 'POSTED', 'REVERSED'].map((s) => (
            <SelectItem key={s} value={s}>
              {label(s)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reference</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={4} emptyTitle="No journal entries" emptyHint="Create an entry; it stays a draft until you post it." />
            {data.map((j) => (
              <TableRow key={j.id}>
                <TableCell>
                  <Link to={`/accounting/journal/${j.id}`} className="num font-medium text-primary hover:underline">
                    {j.reference_no}
                  </Link>
                </TableCell>
                <TableCell>{dateTime(j.transaction_date)}</TableCell>
                <TableCell className="max-w-sm truncate">{j.description ?? '—'}</TableCell>
                <TableCell>
                  <StatusBadge status={j.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager page={page} onPage={setPage} count={data.length} pageSize={PAGE_SIZE} />
      </Card>
    </div>
  );
}

const coaSchema = z.object({
  account_code: z.string().trim().min(1, 'Required').max(30),
  account_name: z.string().trim().min(1, 'Required').max(150),
  account_type: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']),
  parent_account_id: z.string().optional(),
  is_active: z.boolean(),
});
type CoaValues = z.infer<typeof coaSchema>;

function CoaTab() {
  const { data = [], isLoading } = useCoa();
  const [dlg, setDlg] = useState<{ open: boolean; account?: CoaAccount }>({ open: false });
  const nameOf = (id: string | null) => data.find((a) => a.id === id);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" onClick={() => setDlg({ open: true })}>
          <Plus /> Add account
        </Button>
      </div>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Parent</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={6} emptyTitle="No accounts yet" emptyHint="Add your first asset, liability, equity, revenue and expense accounts." />
            {data.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="num font-medium">{a.account_code}</TableCell>
                <TableCell>{a.account_name}</TableCell>
                <TableCell>
                  <Badge variant="info">{label(a.account_type)}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{nameOf(a.parent_account_id)?.account_name ?? '—'}</TableCell>
                <TableCell>
                  <ActiveBadge active={a.is_active} />
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="icon" aria-label={`Edit ${a.account_name}`} onClick={() => setDlg({ open: true, account: a })}>
                    <Pencil />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <CoaDialog open={dlg.open} account={dlg.account} accounts={data} onOpenChange={(o) => setDlg((d) => ({ ...d, open: o }))} />
    </div>
  );
}

function CoaDialog({ open, onOpenChange, account, accounts }: { open: boolean; onOpenChange: (o: boolean) => void; account?: CoaAccount; accounts: CoaAccount[] }) {
  const form = useForm<CoaValues>({ resolver: zodResolver(coaSchema), defaultValues: { account_code: '', account_name: '', account_type: 'ASSET', parent_account_id: undefined, is_active: true } });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open) form.reset({ account_code: account?.account_code ?? '', account_name: account?.account_name ?? '', account_type: account?.account_type ?? 'ASSET', parent_account_id: account?.parent_account_id ?? undefined, is_active: account?.is_active ?? true });
  }, [open, account, form]);
  const save = useAction(
    (v: CoaValues) => {
      const body = { account_code: v.account_code, account_name: v.account_name, account_type: v.account_type, ...(v.parent_account_id ? { parent_account_id: v.parent_account_id } : {}) };
      return account ? api.put(`/accounting/chart-of-accounts/${account.id}`, { ...body, is_active: v.is_active }) : api.post('/accounting/chart-of-accounts', body);
    },
    { success: account ? 'Account saved' : 'Account added', invalidate: [['coa'], ['trial-balance']], onSuccess: () => onOpenChange(false) },
  );
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={account ? 'Edit account' : 'Add account'} submitLabel={account ? 'Save changes' : 'Add account'} pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Field label="Code" error={errs.account_code?.message}>
          <Input {...form.register('account_code')} aria-invalid={!!errs.account_code} />
        </Field>
        <Field label="Name" error={errs.account_name?.message}>
          <Input {...form.register('account_name')} aria-invalid={!!errs.account_name} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <Controller
            control={form.control}
            name="account_type"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {label(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Parent account" hint="Optional">
          <Controller
            control={form.control}
            name="parent_account_id"
            render={({ field }) => (
              <Select value={field.value ?? NONE} onValueChange={(v) => field.onChange(v === NONE ? undefined : v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No parent</SelectItem>
                  {accounts
                    .filter((a) => a.id !== account?.id)
                    .map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.account_code} · {a.account_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
      </div>
      {account && (
        <label className="flex items-center justify-between rounded-md border p-3 text-sm">
          <span className="font-medium">Active</span>
          <Switch checked={form.watch('is_active')} onCheckedChange={(c) => form.setValue('is_active', c)} />
        </label>
      )}
    </FormDialog>
  );
}

function TrialTab() {
  const { data = [], isLoading } = useQuery({ queryKey: ['trial-balance'], queryFn: () => api.get<TrialBalanceRow[]>('/accounting/trial-balance') });
  const dr = data.reduce((t, r) => t + toNumber(r.total_debit), 0);
  const cr = data.reduce((t, r) => t + toNumber(r.total_credit), 0);
  const balanced = Math.round(dr * 100) === Math.round(cr * 100);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Only POSTED journal entries are counted.</p>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Debit</TableHead>
              <TableHead className="text-right">Credit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={5} emptyTitle="Nothing to show yet" emptyHint="Post a journal entry to see balances here." />
            {data.map((r) => (
              <TableRow key={r.account_code}>
                <TableCell className="num font-medium">{r.account_code}</TableCell>
                <TableCell>{r.account_name}</TableCell>
                <TableCell>{label(r.account_type)}</TableCell>
                <TableCell className="num text-right">{money(r.total_debit)}</TableCell>
                <TableCell className="num text-right">{money(r.total_credit)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          {data.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={3}>
                  <span className={balanced ? 'inline-flex items-center gap-1.5 text-success' : 'inline-flex items-center gap-1.5 text-destructive'}>
                    {balanced ? <CheckCircle2 className="h-4 w-4" /> : <TriangleAlert className="h-4 w-4" />}
                    {balanced ? 'Debits equal credits' : `Out of balance by ${money(Math.abs(dr - cr))}`}
                  </span>
                </TableCell>
                <TableCell className="num text-right">{money(dr)}</TableCell>
                <TableCell className="num text-right">{money(cr)}</TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </Card>
    </div>
  );
}
