import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { errorMessage } from '@/lib/api';

interface Options<TData> {
  success?: string | ((data: TData) => string);
  /** query key prefixes to refresh after success */
  invalidate?: QueryKey[];
  onSuccess?: (data: TData) => void;
}

/** A mutation that toasts success/failure and refreshes the given queries. */
export function useAction<TVars, TData = unknown>(fn: (vars: TVars) => Promise<TData>, opts: Options<TData> = {}) {
  const qc = useQueryClient();
  return useMutation<TData, unknown, TVars>({
    mutationFn: fn,
    onSuccess: (data) => {
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(data) : opts.success);
      opts.invalidate?.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      opts.onSuccess?.(data);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}
