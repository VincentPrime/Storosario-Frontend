import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, Pencil, PiggyBank, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Field, FormDialog, SearchInput } from '@/components/common/forms';
import { ActiveBadge, PageHeader, StatusBadge, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useDepositProducts, useMemberLookup, useTxnTypes } from '@/hooks/use-lookups';
import { useTab } from '@/hooks/use-tab';
import { api } from '@/lib/api';
import { money, percent, staffProductLabel } from '@/lib/format';
import type { DepositAccount, DepositProduct, DepositResult, DepositTxnType, Member } from '@/lib/types';
import CashDepositsPage from './CashDepositsPage';
import { DepositDialog, DepositReceiptDialog } from './DepositDialog';
import { WithdrawalDialog } from './WithdrawalDialog';
import { OpenAccountDialog } from './OpenAccountDialog';

/** Cash (teller) accounts get the simple search page; admin / superadmin keep the full page. */
export default function DepositsPage() {
  const { user } = useAuth();
  return user?.role === 'teller' ? <CashDepositsPage /> : <DepositsAdminPage />;
}

function DepositsAdminPage() {
  const { hasRole, canCash, user } = useAuth();
  const [tab, setTab] = useTab('accounts');
  const [opening, setOpening] = useState(false);
  const [depositing, setDepositing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [receipt, setReceipt] = useState<{ result: DepositResult; member?: Member; kind: 'Deposit' | 'Withdrawal' }>();
  // regular cash accounts only deposit / withdraw; opening accounts is for supervisors, admins and superadmin
  const regularCash = user?.role === 'teller' && user.cash_level !== 'supervisor';

  return (
    <>
      <PageHeader
        title="Deposits"
        description="Post deposits and withdrawals, and see member accounts by type."
        actions={
          hasRole('teller', 'admin') && (
            <div className="flex flex-wrap gap-2">
              <Button disabled={!canCash('deposit')} title={canCash('deposit') ? undefined : 'Your account is not allowed to post deposits'} onClick={() => setDepositing(true)}>
                <ArrowDownToLine /> Deposit
              </Button>
              <Button variant="outline" disabled={!canCash('withdraw')} title={canCash('withdraw') ? undefined : 'Your account is not allowed to post withdrawals'} onClick={() => setWithdrawing(true)}>
                <ArrowUpFromLine /> Withdrawal
              </Button>
              {!regularCash && (
                <Button variant="outline" onClick={() => setOpening(true)}>
                  <PiggyBank /> Open account
                </Button>
              )}
            </div>
          )
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="accounts">Accounts</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="types">Transaction types</TabsTrigger>
        </TabsList>
        <TabsContent value="accounts">
          <AccountsTab />
        </TabsContent>
        <TabsContent value="products">
          <ProductsTab />
        </TabsContent>
        <TabsContent value="types">
          <TypesTab />
        </TabsContent>
      </Tabs>
      <OpenAccountDialog open={opening} onOpenChange={setOpening} />
      <DepositDialog open={depositing} onOpenChange={setDepositing} onDone={(result, member) => setReceipt({ result, member, kind: 'Deposit' })} />
      <DepositReceiptDialog result={receipt?.result} member={receipt?.member} kind={receipt?.kind} onClose={() => setReceipt(undefined)} />
      <WithdrawalDialog open={withdrawing} onOpenChange={setWithdrawing} onDone={(result, member) => setReceipt({ result, member, kind: 'Withdrawal' })} />
    </>
  );
}

function AccountsTab() {
  const lookup = useMemberLookup();
  const [search, setSearch] = useState('');
  const { data = [], isLoading } = useQueryAccounts();
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return data;
    return data.filter((a) => a.account_number.toLowerCase().includes(s) || a.product_name.toLowerCase().includes(s) || lookup.nameOf(a.financial_info_id).toLowerCase().includes(s));
  }, [data, search, lookup]);

  return (
    <div className="space-y-4">
      <SearchInput value={search} onChange={setSearch} placeholder="Search account, member or product" />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={rows.length === 0} cols={5} emptyTitle={search ? 'No accounts match' : 'No deposit accounts yet'} emptyHint={search ? undefined : 'Open an account from a member profile or with the button above.'} />
            {rows.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link to={`/deposits/accounts/${a.id}`} className="num font-medium text-primary hover:underline">
                    {a.account_number}
                  </Link>
                </TableCell>
                <TableCell>{lookup.nameOf(a.financial_info_id)}</TableCell>
                <TableCell>{staffProductLabel(a.product_name, a.product_code)}</TableCell>
                <TableCell>
                  <StatusBadge status={a.status} />
                </TableCell>
                <TableCell className="num text-right font-medium">{money(a.balance)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

function useQueryAccounts() {
  return useQuery({ queryKey: ['deposit-accounts', 'all'], queryFn: () => api.get<DepositAccount[]>('/deposits/accounts') });
}

// ---------------- products
const productSchema = z.object({
  product_code: z.string().trim().min(1, 'Required').max(30),
  product_name: z.string().trim().min(1, 'Required').max(100),
  description: z.string().optional(),
  minimum_balance: z.string().refine((v) => v === '' || (!isNaN(Number(v)) && Number(v) >= 0), 'Must be 0 or more'),
  interest_rate: z.string().refine((v) => v === '' || (!isNaN(Number(v)) && Number(v) >= 0), 'Must be 0 or more'),
  is_active: z.boolean(),
});
type ProductValues = z.infer<typeof productSchema>;

function ProductsTab() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const { data = [], isLoading } = useDepositProducts();
  const [dlg, setDlg] = useState<{ open: boolean; product?: DepositProduct }>({ open: false });
  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => setDlg({ open: true })}>
            <Plus /> Add product
          </Button>
        </div>
      )}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Minimum balance</TableHead>
              <TableHead className="text-right">Interest (p.a.)</TableHead>
              <TableHead>Status</TableHead>
              {isAdmin && <TableHead className="w-12" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={isAdmin ? 6 : 5} emptyTitle="No deposit products" emptyHint="Add products such as regular savings, special deposit and share capital." />
            {data.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="num font-medium">{p.product_code}</TableCell>
                <TableCell>
                  <p>{staffProductLabel(p.product_name, p.product_code)}</p>
                  {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
                </TableCell>
                <TableCell className="num text-right">{money(p.minimum_balance)}</TableCell>
                <TableCell className="num text-right">{percent(p.interest_rate)}</TableCell>
                <TableCell>
                  <ActiveBadge active={p.is_active} />
                </TableCell>
                {isAdmin && (
                  <TableCell>
                    <Button variant="ghost" size="icon" aria-label={`Edit ${p.product_name}`} onClick={() => setDlg({ open: true, product: p })}>
                      <Pencil />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <ProductDialog open={dlg.open} product={dlg.product} onOpenChange={(o) => setDlg((d) => ({ ...d, open: o }))} />
    </div>
  );
}

function ProductDialog({ open, onOpenChange, product }: { open: boolean; onOpenChange: (o: boolean) => void; product?: DepositProduct }) {
  const form = useForm<ProductValues>({ resolver: zodResolver(productSchema), defaultValues: { product_code: '', product_name: '', description: '', minimum_balance: '0', interest_rate: '0', is_active: true } });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open)
      form.reset({
        product_code: product?.product_code ?? '',
        product_name: product?.product_name ?? '',
        description: product?.description ?? '',
        minimum_balance: String(product?.minimum_balance ?? '0'),
        interest_rate: String(product?.interest_rate ?? '0'),
        is_active: product?.is_active ?? true,
      });
  }, [open, product, form]);
  const save = useAction(
    (v: ProductValues) => {
      const body = {
        product_code: v.product_code,
        product_name: v.product_name,
        ...(v.description ? { description: v.description } : {}),
        minimum_balance: Number(v.minimum_balance || 0),
        interest_rate: Number(v.interest_rate || 0),
      };
      return product ? api.put(`/deposits/products/${product.id}`, { ...body, is_active: v.is_active }) : api.post('/deposits/products', body);
    },
    { success: product ? 'Product saved' : 'Product added', invalidate: [['deposit-products']], onSuccess: () => onOpenChange(false) },
  );
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={product ? 'Edit deposit product' : 'Add deposit product'} submitLabel={product ? 'Save changes' : 'Add product'} pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Field label="Code" error={errs.product_code?.message}>
          <Input {...form.register('product_code')} aria-invalid={!!errs.product_code} />
        </Field>
        <Field label="Name" error={errs.product_name?.message}>
          <Input {...form.register('product_name')} aria-invalid={!!errs.product_name} />
        </Field>
      </div>
      <Field label="Description">
        <Textarea rows={2} {...form.register('description')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Minimum balance (₱)" error={errs.minimum_balance?.message}>
          <Input inputMode="decimal" {...form.register('minimum_balance')} aria-invalid={!!errs.minimum_balance} />
        </Field>
        <Field label="Interest rate (% per year)" error={errs.interest_rate?.message}>
          <Input inputMode="decimal" {...form.register('interest_rate')} aria-invalid={!!errs.interest_rate} />
        </Field>
      </div>
      {product && (
        <label className="flex items-center justify-between rounded-md border p-3 text-sm">
          <span className="font-medium">Active</span>
          <Switch checked={form.watch('is_active')} onCheckedChange={(c) => form.setValue('is_active', c)} />
        </label>
      )}
    </FormDialog>
  );
}

// ---------------- transaction types
const typeSchema = z.object({
  transaction_code: z.string().trim().min(1, 'Required').max(30),
  transaction_name: z.string().trim().min(1, 'Required').max(100),
  description: z.string().optional(),
  balance_direction: z.enum(['1', '-1', '0']),
});
type TypeValues = z.infer<typeof typeSchema>;

const DIRECTION: Record<string, string> = { '1': 'Adds to the balance (credit)', '-1': 'Takes from the balance (debit)', '0': 'No effect on the balance' };

function TypesTab() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const { data = [], isLoading } = useTxnTypes();
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => setOpen(true)}>
            <Plus /> Add type
          </Button>
        </div>
      )}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Effect on balance</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={4} emptyTitle="No transaction types" emptyHint="Add at least a deposit and a withdrawal type before posting transactions." />
            {data.map((t: DepositTxnType) => (
              <TableRow key={t.id}>
                <TableCell className="num font-medium">{t.transaction_code}</TableCell>
                <TableCell>{t.transaction_name}</TableCell>
                <TableCell>
                  <Badge variant={t.balance_direction === 1 ? 'success' : t.balance_direction === -1 ? 'destructive' : 'muted'}>{DIRECTION[String(t.balance_direction)]}</Badge>
                </TableCell>
                <TableCell>
                  <ActiveBadge active={t.is_active} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <TypeDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function TypeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const form = useForm<TypeValues>({ resolver: zodResolver(typeSchema), defaultValues: { transaction_code: '', transaction_name: '', description: '', balance_direction: '1' } });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open) form.reset({ transaction_code: '', transaction_name: '', description: '', balance_direction: '1' });
  }, [open, form]);
  const save = useAction(
    (v: TypeValues) => api.post('/deposits/transaction-types', { transaction_code: v.transaction_code, transaction_name: v.transaction_name, ...(v.description ? { description: v.description } : {}), balance_direction: Number(v.balance_direction) }),
    { success: 'Transaction type added', invalidate: [['deposit-types']], onSuccess: () => onOpenChange(false) },
  );
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Add transaction type" submitLabel="Add type" pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Field label="Code" error={errs.transaction_code?.message}>
          <Input {...form.register('transaction_code')} aria-invalid={!!errs.transaction_code} />
        </Field>
        <Field label="Name" error={errs.transaction_name?.message}>
          <Input {...form.register('transaction_name')} aria-invalid={!!errs.transaction_name} />
        </Field>
      </div>
      <Field label="Effect on balance">
        <Controller
          control={form.control}
          name="balance_direction"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DIRECTION).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="Description">
        <Textarea rows={2} {...form.register('description')} />
      </Field>
    </FormDialog>
  );
}
