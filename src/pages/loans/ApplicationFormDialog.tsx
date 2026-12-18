import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, FormDialog, MemberPicker } from '@/components/common/forms';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { useLoanProducts } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { FREQUENCY_OPTIONS, money, percent } from '@/lib/format';
import type { LoanApplication } from '@/lib/types';

const schema = z.object({
  financial_info_id: z.string().min(1, 'Choose a member'),
  loan_product_id: z.string().min(1, 'Choose a loan product'),
  requested_amount: z.string().refine((v) => v !== '' && !isNaN(Number(v)) && Number(v) > 0, 'Enter an amount greater than 0'),
  requested_term: z.string().refine((v) => /^\d+$/.test(v) && Number(v) > 0, 'Enter whole months, 1 or more'),
  payment_frequency: z.enum(['MONTHLY', 'WEEKLY', 'SEMI_MONTHLY']),
  fixed_retention: z.string().refine((v) => /^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) >= 0 && Number(v) <= 100, 'Enter 0 to 100, with up to 2 decimals'),
  remarks: z.string().optional(),
});
type Values = z.infer<typeof schema>;

export function ApplicationFormDialog({ open, onOpenChange, memberFinId, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; memberFinId?: string; onCreated?: (a: LoanApplication) => void }) {
  const { data: products = [] } = useLoanProducts();
  const blank: Values = { financial_info_id: memberFinId ?? '', loan_product_id: '', requested_amount: '', requested_term: '', payment_frequency: 'MONTHLY', fixed_retention: '2', remarks: '' };
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: blank });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open) form.reset({ ...blank, financial_info_id: memberFinId ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, memberFinId]);

  const productId = form.watch('loan_product_id');
  const product = products.find((p) => p.id === productId);

  const save = useAction(
    (v: Values) =>
      api.post<LoanApplication>('/loans/applications', {
        financial_info_id: v.financial_info_id,
        loan_product_id: v.loan_product_id,
        requested_amount: Number(v.requested_amount),
        requested_term: Number(v.requested_term),
        payment_frequency: v.payment_frequency,
        fixed_retention: Number(v.fixed_retention),
        ...(v.remarks ? { remarks: v.remarks } : {}),
      }),
    {
      success: (a) => `Application ${a.application_no} filed`,
      invalidate: [['applications'], ['loans']],
      onSuccess: (a) => {
        onOpenChange(false);
        onCreated?.(a);
      },
    },
  );

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} wide title="New loan application" description="Amount and term are checked against the product's limits." submitLabel="File application" pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Field label="Member" error={errs.financial_info_id?.message}>
        <Controller control={form.control} name="financial_info_id" render={({ field }) => <MemberPicker value={field.value} onChange={field.onChange} error={undefined} />} />
      </Field>
      <Field label="Loan product" error={errs.loan_product_id?.message} hint={product ? `${percent(product.interest_rate)} per year · ${product.method_name} · ${money(product.minimum_amount)}${product.maximum_amount ? ` to ${money(product.maximum_amount)}` : ' and up'}${product.maximum_term_months ? ` · up to ${product.maximum_term_months} months` : ''}` : undefined}>
        <Controller
          control={form.control}
          name="loan_product_id"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger aria-invalid={!!errs.loan_product_id}>
                <SelectValue placeholder="Select a product" />
              </SelectTrigger>
              <SelectContent>
                {products
                  .filter((p) => p.is_active)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.product_name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount requested (₱)" error={errs.requested_amount?.message}>
          <Input inputMode="decimal" placeholder="0.00" {...form.register('requested_amount')} aria-invalid={!!errs.requested_amount} />
        </Field>
        <Field label="Term (months)" error={errs.requested_term?.message}>
          <Input inputMode="numeric" {...form.register('requested_term')} aria-invalid={!!errs.requested_term} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Payment frequency" error={errs.payment_frequency?.message} hint="How often the member pays">
          <Controller
            control={form.control}
            name="payment_frequency"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Fixed retention (%)" error={errs.fixed_retention?.message} hint="Starts at 2%. Change it only when needed.">
          <Input inputMode="decimal" {...form.register('fixed_retention')} aria-invalid={!!errs.fixed_retention} />
        </Field>
      </div>
      <Field label="Remarks">
        <Textarea rows={2} {...form.register('remarks')} />
      </Field>
    </FormDialog>
  );
}
