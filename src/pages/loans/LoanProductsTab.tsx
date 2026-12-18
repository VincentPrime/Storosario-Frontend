import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, FormDialog } from '@/components/common/forms';
import { ActiveBadge, TableState } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useInterestMethods, useLoanProducts } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { money, percent } from '@/lib/format';
import type { LoanProduct } from '@/lib/types';

const optNum = (msg: string) => z.string().refine((v) => v === '' || (!isNaN(Number(v)) && Number(v) >= 0), msg);
const productSchema = z.object({
  product_code: z.string().trim().min(1, 'Required').max(30),
  product_name: z.string().trim().min(1, 'Required').max(100),
  interest_method_id: z.string().min(1, 'Choose an interest method'),
  interest_rate: z.string().refine((v) => v !== '' && !isNaN(Number(v)) && Number(v) >= 0, 'Enter a rate of 0 or more'),
  minimum_amount: optNum('Must be 0 or more'),
  maximum_amount: optNum('Must be 0 or more'),
  maximum_term_months: z.string().refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) > 0), 'Whole months, 1 or more'),
  is_active: z.boolean(),
});
type PV = z.infer<typeof productSchema>;

export function LoanProductsTab() {
  const { canLoan } = useAuth();
  const isAdmin = canLoan('supervisor'); // admins, superadmin and loans supervisors manage products
  const products = useLoanProducts();
  const methods = useInterestMethods();
  const [dlg, setDlg] = useState<{ open: boolean; product?: LoanProduct }>({ open: false });
  const [methodOpen, setMethodOpen] = useState(false);

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Loan products</CardTitle>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={() => setDlg({ open: true })}>
              <Plus /> Add product
            </Button>
          )}
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Method</TableHead>
              <TableHead className="text-right">Rate (p.a.)</TableHead>
              <TableHead className="text-right">Amount range</TableHead>
              <TableHead className="text-right">Max term</TableHead>
              <TableHead>Status</TableHead>
              {isAdmin && <TableHead className="w-12" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={products.isLoading} empty={(products.data ?? []).length === 0} cols={isAdmin ? 7 : 6} emptyTitle="No loan products" emptyHint={isAdmin ? 'Add an interest method first, then create a product.' : undefined} />
            {(products.data ?? []).map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <p className="font-medium">{p.product_name}</p>
                  <p className="num text-xs text-muted-foreground">{p.product_code}</p>
                </TableCell>
                <TableCell>{p.method_name}</TableCell>
                <TableCell className="num text-right">{percent(p.interest_rate)}</TableCell>
                <TableCell className="num text-right">
                  {money(p.minimum_amount)} – {p.maximum_amount ? money(p.maximum_amount) : 'no cap'}
                </TableCell>
                <TableCell className="num text-right">{p.maximum_term_months ? `${p.maximum_term_months} mo` : '—'}</TableCell>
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

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Interest methods</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">A method code containing “FLAT” uses flat-rate interest; anything else is amortized (diminishing balance).</p>
          </div>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={() => setMethodOpen(true)}>
              <Plus /> Add method
            </Button>
          )}
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={methods.isLoading} empty={(methods.data ?? []).length === 0} cols={4} emptyTitle="No interest methods" />
            {(methods.data ?? []).map((m) => (
              <TableRow key={m.id}>
                <TableCell className="num font-medium">{m.method_code}</TableCell>
                <TableCell>{m.method_name}</TableCell>
                <TableCell className="text-muted-foreground">{m.description ?? '—'}</TableCell>
                <TableCell>
                  <ActiveBadge active={m.is_active} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <ProductDialog open={dlg.open} product={dlg.product} onOpenChange={(o) => setDlg((d) => ({ ...d, open: o }))} />
      <MethodDialog open={methodOpen} onOpenChange={setMethodOpen} />
    </div>
  );
}

function ProductDialog({ open, onOpenChange, product }: { open: boolean; onOpenChange: (o: boolean) => void; product?: LoanProduct }) {
  const { data: methods = [] } = useInterestMethods();
  const blank: PV = { product_code: '', product_name: '', interest_method_id: '', interest_rate: '', minimum_amount: '0', maximum_amount: '', maximum_term_months: '', is_active: true };
  const form = useForm<PV>({ resolver: zodResolver(productSchema), defaultValues: blank });
  const errs = form.formState.errors;
  useEffect(() => {
    if (!open) return;
    form.reset(
      product
        ? {
            product_code: product.product_code,
            product_name: product.product_name,
            interest_method_id: product.interest_method_id,
            interest_rate: String(product.interest_rate),
            minimum_amount: String(product.minimum_amount),
            maximum_amount: product.maximum_amount === null ? '' : String(product.maximum_amount),
            maximum_term_months: product.maximum_term_months === null ? '' : String(product.maximum_term_months),
            is_active: product.is_active,
          }
        : blank,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product]);

  const save = useAction(
    (v: PV) => {
      const body = {
        product_code: v.product_code,
        product_name: v.product_name,
        interest_method_id: v.interest_method_id,
        interest_rate: Number(v.interest_rate),
        minimum_amount: Number(v.minimum_amount || 0),
        ...(v.maximum_amount ? { maximum_amount: Number(v.maximum_amount) } : {}),
        ...(v.maximum_term_months ? { maximum_term_months: Number(v.maximum_term_months) } : {}),
      };
      return product ? api.put(`/loans/products/${product.id}`, { ...body, is_active: v.is_active }) : api.post('/loans/products', body);
    },
    { success: product ? 'Loan product saved' : 'Loan product added', invalidate: [['loan-products']], onSuccess: () => onOpenChange(false) },
  );

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} wide title={product ? 'Edit loan product' : 'Add loan product'} submitLabel={product ? 'Save changes' : 'Add product'} pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Field label="Code" error={errs.product_code?.message}>
          <Input {...form.register('product_code')} aria-invalid={!!errs.product_code} />
        </Field>
        <Field label="Name" error={errs.product_name?.message}>
          <Input {...form.register('product_name')} aria-invalid={!!errs.product_name} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Interest method" error={errs.interest_method_id?.message}>
          <Controller
            control={form.control}
            name="interest_method_id"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger aria-invalid={!!errs.interest_method_id}>
                  <SelectValue placeholder="Select a method" />
                </SelectTrigger>
                <SelectContent>
                  {methods
                    .filter((m) => m.is_active)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.method_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Interest rate (% per year)" error={errs.interest_rate?.message}>
          <Input inputMode="decimal" {...form.register('interest_rate')} aria-invalid={!!errs.interest_rate} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Minimum amount (₱)" error={errs.minimum_amount?.message}>
          <Input inputMode="decimal" {...form.register('minimum_amount')} />
        </Field>
        <Field label="Maximum amount (₱)" error={errs.maximum_amount?.message} hint="Blank for no cap">
          <Input inputMode="decimal" {...form.register('maximum_amount')} />
        </Field>
        <Field label="Maximum term (months)" error={errs.maximum_term_months?.message} hint="Blank for no limit">
          <Input inputMode="numeric" {...form.register('maximum_term_months')} />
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

const methodSchema = z.object({ method_code: z.string().trim().min(1, 'Required').max(30), method_name: z.string().trim().min(1, 'Required').max(100), description: z.string().optional() });
type MV = z.infer<typeof methodSchema>;

function MethodDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const form = useForm<MV>({ resolver: zodResolver(methodSchema), defaultValues: { method_code: '', method_name: '', description: '' } });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open) form.reset({ method_code: '', method_name: '', description: '' });
  }, [open, form]);
  const save = useAction((v: MV) => api.post('/loans/interest-methods', { ...v, description: v.description || undefined }), {
    success: 'Interest method added',
    invalidate: [['loan-methods']],
    onSuccess: () => onOpenChange(false),
  });
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Add interest method" description="Use a code like FLAT or DIMINISHING so schedules are calculated correctly." submitLabel="Add method" pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Field label="Code" error={errs.method_code?.message}>
          <Input {...form.register('method_code')} aria-invalid={!!errs.method_code} />
        </Field>
        <Field label="Name" error={errs.method_name?.message}>
          <Input {...form.register('method_name')} aria-invalid={!!errs.method_name} />
        </Field>
      </div>
      <Field label="Description">
        <Textarea rows={2} {...form.register('description')} />
      </Field>
    </FormDialog>
  );
}
