import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { Branch, DepositProduct, DepositTxnType, LoanInterestMethod, LoanProduct, Member, DepositEntryType } from '@/lib/types';

export const useBranches = () => useQuery({ queryKey: ['branches'], queryFn: () => api.get<Branch[]>('/branches') });
export const useDepositProducts = () => useQuery({ queryKey: ['deposit-products'], queryFn: () => api.get<DepositProduct[]>('/deposits/products') });
export const useTxnTypes = () => useQuery({ queryKey: ['deposit-types'], queryFn: () => api.get<DepositTxnType[]>('/deposits/transaction-types') });
export const useDepositEntryTypes = () => useQuery({ queryKey: ['deposit-entry-types'], queryFn: () => api.get<DepositEntryType[]>('/deposits/deposit-types') });
export const useLoanProducts = () => useQuery({ queryKey: ['loan-products'], queryFn: () => api.get<LoanProduct[]>('/loans/products') });
export const useInterestMethods = () => useQuery({ queryKey: ['loan-methods'], queryFn: () => api.get<LoanInterestMethod[]>('/loans/interest-methods') });

/** Up to 200 members (backend page cap) keyed by financial_info_id for name lookups. */
export function useMemberLookup() {
  const q = useQuery({ queryKey: ['members', 'lookup'], queryFn: () => api.get<Member[]>('/members', { limit: 200 }) });
  const byFinId = useMemo(() => {
    const m = new Map<string, Member>();
    q.data?.forEach((x) => x.financial_info_id && m.set(x.financial_info_id, x));
    return m;
  }, [q.data]);
  const nameOf = (finId: string) => {
    const m = byFinId.get(finId);
    return m ? fullName(m) : 'Unknown member';
  };
  return { ...q, byFinId, nameOf };
}
