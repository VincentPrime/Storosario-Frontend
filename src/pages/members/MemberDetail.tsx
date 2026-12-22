import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FilePlus2, KeyRound, Pencil, PiggyBank } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AuthImage, MemberPhoto } from '@/components/common/AuthImage';
import { DetailList, EmptyState, ErrorNote, PageHeader, Stat, StatusBadge } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth';
import { api, errorMessage } from '@/lib/api';
import { date, fullName, money, staffProductLabel } from '@/lib/format';
import type { DepositAccount, Loan, LoanApplication, Member, MemberSummary } from '@/lib/types';
import { OpenAccountDialog } from '../deposits/OpenAccountDialog';
import { ChangeMemberPasswordDialog } from './ChangeMemberPasswordDialog';
import { MemberFormDialog } from './MemberFormDialog';

export default function MemberDetail() {
  const { id = '' } = useParams();
  const { hasRole, canLoan, user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [opening, setOpening] = useState(false);

  const member = useQuery({ queryKey: ['members', id], queryFn: () => api.get<Member>(`/members/${id}`) });
  const summary = useQuery({ queryKey: ['members', id, 'summary'], queryFn: () => api.get<MemberSummary>(`/members/${id}/summary`) });
  const finId = member.data?.financial_info_id ?? undefined;
  const accounts = useQuery({ queryKey: ['deposit-accounts', 'member', finId], enabled: !!finId, queryFn: () => api.get<DepositAccount[]>('/deposits/accounts', { financial_info_id: finId }) });
  const loans = useQuery({ queryKey: ['loans', 'member', finId], enabled: !!finId, queryFn: () => api.get<Loan[]>('/loans', { financial_info_id: finId, limit: 100 }) });
  const apps = useQuery({ queryKey: ['applications', 'member', finId], enabled: !!finId, queryFn: () => api.get<LoanApplication[]>('/loans/applications', { financial_info_id: finId, limit: 100 }) });

  if (member.error) return <ErrorNote message={errorMessage(member.error)} />;
  const m = member.data;

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/members">
              <ArrowLeft /> All members
            </Link>
          </Button>
        }
        title={m ? fullName(m) : 'Member'}
        description={m ? `Member no. ${m.acct_no ?? '—'} · ${m.branch_name ?? ''} branch · joined ${date(m.created_at)}` : undefined}
        actions={
          m && (
            <>
              {hasRole('teller', 'admin') && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil /> Edit
                </Button>
              )}
              {user?.role === 'superadmin' && (
                <Button variant="outline" onClick={() => setChangingPassword(true)}>
                  <KeyRound /> Change password
                </Button>
              )}
              {hasRole('teller', 'admin') && finId && (
                <Button variant="outline" onClick={() => setOpening(true)}>
                  <PiggyBank /> Open account
                </Button>
              )}
              {canLoan('process') && finId && (
                <Button asChild>
                  <Link to={`/loans/apply/${finId}`}>
                    <FilePlus2 /> New application
                  </Link>
                </Button>
              )}
            </>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {summary.isLoading || !summary.data ? (
          [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)
        ) : (
          <>
            <Stat tone="accent" title="Regular savings" value={money(summary.data.total_savings)} />
            <Stat title="Special deposit" value={money(summary.data.total_special_deposit)} />
            <Stat title="Share capital" value={money(summary.data.total_share_capital)} />
            <Stat title="Savings2 (Damayan)" value={money(summary.data.total_damayan_deposit)} />
            <Stat tone={Number(summary.data.total_outstanding_loans) > 0 ? 'warn' : 'default'} title="Loan balance" value={money(summary.data.total_outstanding_loans)} />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent>
            {m ? (
              <>
                <MemberPhoto path={m.profile_pict} name={fullName(m)} className="mb-4" />
                <DetailList
                  cols={1}
                  items={[
                    { label: 'Username', value: m.username },
                    { label: 'Email', value: m.email },
                    { label: 'Phone', value: m.phone_number },
                    { label: 'Birthday', value: date(m.birthday) },
                    { label: 'Sex', value: m.sex },
                    { label: 'Civil status', value: m.civil_status },
                    { label: 'Birth place', value: m.birth_place },
                    { label: 'Religion', value: m.religion },
                    { label: 'Address', value: m.address },
                  ]}
                />
              </>
            ) : (
              <Skeleton className="h-40" />
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader>
            <CardTitle>Deposit accounts</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {accounts.data?.length === 0 ? (
              <EmptyState title="No deposit accounts" hint="Open an account so this member can save." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(accounts.data ?? []).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Link to={`/deposits/accounts/${a.id}`} className="num font-medium text-primary hover:underline">
                          {a.account_number}
                        </Link>
                      </TableCell>
                      <TableCell>{staffProductLabel(a.product_name, a.product_code)}</TableCell>
                      <TableCell>
                        <StatusBadge status={a.status} />
                      </TableCell>
                      <TableCell className="num text-right font-medium">{money(a.balance)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {m && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Additional information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <DetailList
              cols={3}
              items={[
                { label: 'Occupation', value: m.additional?.occupation },
                { label: 'Position', value: m.additional?.occu_position },
                { label: 'Years of service', value: m.additional?.serv_years },
                { label: 'Income', value: m.additional?.income },
                { label: 'Company', value: m.additional?.comp_name },
                { label: 'Emergency contact', value: m.additional?.emergency_contact },
                { label: 'Valid ID 1', value: m.additional?.valid_id_1 },
                { label: 'ID no. 1', value: m.additional?.id_no_1 },
                { label: 'Valid ID 2', value: m.additional?.valid_id_2 },
                { label: 'ID no. 2', value: m.additional?.id_no_2 },
              ]}
            />
            {m.signature_pict && (
              <div>
                <p className="mb-2 text-sm text-muted-foreground">Signature</p>
                <AuthImage path={m.signature_pict} alt="Member signature" className="h-20 rounded-md border bg-white object-contain p-1" />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Loans</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {loans.data?.length === 0 ? (
              <EmptyState title="No loans" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Principal</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(loans.data ?? []).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <Link to={`/loans/${l.id}`} className="num font-medium text-primary hover:underline">
                          {l.loan_reference}
                        </Link>
                      </TableCell>
                      <TableCell className="num text-right">{money(l.principal_amount)}</TableCell>
                      <TableCell className="num text-right">{money(l.outstanding_principal)}</TableCell>
                      <TableCell>
                        <StatusBadge status={l.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Loan applications</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {apps.data?.length === 0 ? (
              <EmptyState title="No applications" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Application</TableHead>
                    <TableHead className="text-right">Requested</TableHead>
                    <TableHead>Term</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(apps.data ?? []).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Link to={`/loans/applications/${a.id}`} className="num font-medium text-primary hover:underline">
                          {a.application_no}
                        </Link>
                      </TableCell>
                      <TableCell className="num text-right">{money(a.requested_amount)}</TableCell>
                      <TableCell>{a.requested_term} mo</TableCell>
                      <TableCell>
                        <StatusBadge status={a.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {m && <MemberFormDialog open={editing} onOpenChange={setEditing} member={m} />}
      <ChangeMemberPasswordDialog member={changingPassword ? m : undefined} onClose={() => setChangingPassword(false)} />
      {finId && <OpenAccountDialog open={opening} onOpenChange={setOpening} financialInfoId={finId} />}
    </>
  );
}
