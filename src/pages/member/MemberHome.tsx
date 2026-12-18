import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AuthImage, MemberPhoto } from '@/components/common/AuthImage';
import { DetailList, EmptyState, ErrorNote, PageHeader, Stat, StatusBadge } from '@/components/common/page';
import { api, errorMessage } from '@/lib/api';
import { date, fullName, money } from '@/lib/format';
import type { MemberPortal } from '@/lib/types';

export default function MemberHome() {
  const { data, isLoading, error } = useQuery({ queryKey: ['member', 'me'], queryFn: () => api.get<MemberPortal>('/members/me') });

  if (error) return <ErrorNote message={errorMessage(error)} />;
  if (isLoading || !data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      </div>
    );

  const { profile, summary, deposit_accounts, additional } = data;

  return (
    <>
      <PageHeader title={`Hello, ${profile.firstname}`} description={`Member no. ${profile.acct_no ?? '—'}`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat tone="accent" title="Regular savings" value={money(summary.total_savings)} />
        <Stat title="Special deposit" value={money(summary.total_special_deposit)} />
        <Stat title="Share capital" value={money(summary.total_share_capital)} />
        <Stat title="Damayan deposit" value={money(summary.total_damayan_deposit)} />
        <Stat tone={Number(summary.total_outstanding_loans) > 0 ? 'warn' : 'default'} title="Loan balance" value={money(summary.total_outstanding_loans)} hint="Outstanding principal" />
      </div>

      <h2 className="mb-3 mt-8 font-display text-xl font-semibold">Your deposit accounts</h2>
      {deposit_accounts.length === 0 ? (
        <Card>
          <EmptyState title="No deposit accounts yet" hint="Visit a branch teller to open a savings, special deposit or share capital account." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {deposit_accounts.map((a) => (
            <div key={a.id} className="passbook rounded-lg border p-5 pl-12">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{a.product_name}</p>
                  <p className="num text-xs text-muted-foreground">{a.account_number}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <p className="num mt-6 font-display text-3xl font-semibold">{money(a.balance)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Opened {date(a.opened_at)}</p>
            </div>
          ))}
        </div>
      )}

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Your details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col gap-6 sm:flex-row">
            <MemberPhoto path={profile.profile_pict} name={fullName(profile)} className="shrink-0" />
            <div className="flex-1">
              <DetailList
                cols={3}
                items={[
                  { label: 'Full name', value: fullName(profile) },
                  { label: 'Username', value: profile.username },
                  { label: 'Email', value: profile.email },
                  { label: 'Birthday', value: date(profile.birthday) },
                  { label: 'Sex', value: profile.sex },
                  { label: 'Civil status', value: profile.civil_status },
                  { label: 'Birth place', value: profile.birth_place },
                  { label: 'Religion', value: profile.religion },
                  { label: 'Phone', value: profile.phone_number },
                  { label: 'Address', value: profile.address },
                ]}
              />
            </div>
          </div>

          <div>
            <p className="mb-3 text-sm font-medium">Additional information</p>
            <DetailList
              cols={3}
              items={[
                { label: 'Occupation', value: additional?.occupation },
                { label: 'Position', value: additional?.occu_position },
                { label: 'Years of service', value: additional?.serv_years },
                { label: 'Income', value: additional?.income },
                { label: 'Company', value: additional?.comp_name },
                { label: 'Emergency contact', value: additional?.emergency_contact },
                { label: 'Valid ID 1', value: additional?.valid_id_1 },
                { label: 'ID no. 1', value: additional?.id_no_1 },
                { label: 'Valid ID 2', value: additional?.valid_id_2 },
                { label: 'ID no. 2', value: additional?.id_no_2 },
              ]}
            />
          </div>

          {profile.signature_pict && (
            <div>
              <p className="mb-2 text-sm text-muted-foreground">Signature</p>
              <AuthImage path={profile.signature_pict} alt="Your signature" className="h-20 rounded-md border bg-white object-contain p-1" />
            </div>
          )}
          <p className="text-xs text-muted-foreground">To change your details, please contact a branch teller.</p>
        </CardContent>
      </Card>
    </>
  );
}
