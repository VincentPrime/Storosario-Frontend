import { useQuery } from '@tanstack/react-query';
import { http } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Pictures are private: they are fetched with the login token and shown from an in-memory blob URL. */
export function useAuthImage(path?: string | null) {
  return useQuery({
    queryKey: ['file', path],
    enabled: !!path,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => URL.createObjectURL((await http.get(`/files/${path}`, { responseType: 'blob' })).data as Blob),
  });
}

export function AuthImage({ path, alt, className }: { path?: string | null; alt: string; className?: string }) {
  const { data, isLoading } = useAuthImage(path);
  if (!path) return null;
  if (isLoading) return <div className={cn('animate-pulse rounded-md bg-muted', className)} aria-label="Loading picture" />;
  if (!data) return null;
  return <img src={data} alt={alt} className={className} />;
}

/** Round profile picture, or the member's initials when there is none. */
export function MemberPhoto({ path, name, className }: { path?: string | null; name: string; className?: string }) {
  const { data } = useAuthImage(path);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return data ? (
    <img src={data} alt={`${name}'s profile picture`} className={cn('h-24 w-24 rounded-full border object-cover', className)} />
  ) : (
    <div className={cn('flex h-24 w-24 items-center justify-center rounded-full border bg-muted text-xl font-semibold text-muted-foreground', className)} aria-label={`${name} (no profile picture)`}>
      {initials || '?'}
    </div>
  );
}
