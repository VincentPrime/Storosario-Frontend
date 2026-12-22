import { useEffect, useState } from 'react';
import { Field, FormDialog, MemberPicker } from '@/components/common/forms';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAction } from '@/hooks/use-action';
import { useDepositProducts } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { staffProductLabel } from '@/lib/format';
import type { DepositAccount } from '@/lib/types';

/** Opens a deposit account. Pass `financialInfoId` to lock the member, otherwise a picker is shown. */
export function OpenAccountDialog({ open, onOpenChange, financialInfoId, onOpened }: { open: boolean; onOpenChange: (o: boolean) => void; financialInfoId?: string; onOpened?: (a: DepositAccount) => void }) {
  const { data: products = [] } = useDepositProducts();
  const [member, setMember] = useState<string | undefined>(financialInfoId);
  const [product, setProduct] = useState<string>();
  const [err, setErr] = useState<{ member?: string; product?: string }>({});

  useEffect(() => {
    if (open) {
      setMember(financialInfoId);
      setProduct(undefined);
      setErr({});
    }
  }, [open, financialInfoId]);

  const save = useAction(
    () => api.post<DepositAccount>('/deposits/accounts', { financial_info_id: member, product_id: product }),
    {
      success: (a) => `Account ${a.account_number} opened`,
      invalidate: [['deposit-accounts'], ['member'], ['members']],
      onSuccess: (a) => {
        onOpenChange(false);
        onOpened?.(a);
      },
    },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Open deposit account"
      description="The account number is generated automatically."
      submitLabel="Open account"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        const next = { member: member ? undefined : 'Choose a member', product: product ? undefined : 'Choose a product' };
        setErr(next);
        if (!next.member && !next.product) save.mutate(undefined);
      }}
    >
      {!financialInfoId && (
        <Field label="Member">
          <MemberPicker value={member} onChange={setMember} error={err.member} />
        </Field>
      )}
      <Field label="Product" error={err.product}>
        <Select value={product ?? ""} onValueChange={setProduct}>
          <SelectTrigger aria-invalid={!!err.product}>
            <SelectValue placeholder="Select a product" />
          </SelectTrigger>
          <SelectContent>
            {products
              .filter((p) => p.is_active)
              .map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {staffProductLabel(p.product_name, p.product_code)}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Field>
    </FormDialog>
  );
}
