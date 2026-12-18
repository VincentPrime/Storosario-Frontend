import { useQuery } from '@tanstack/react-query';
import { AlarmClock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/common/forms';
import { MemberSearch } from '@/components/common/MemberSearch';
import { PageHeader, Pager, StatusBadge, TableState } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/auth';
import { useAction } from '@/hooks/use-action';
import { useMemberLookup } from '@/hooks/use-lookups';
import { useTab } from '@/hooks/use-tab';
import { PAGE_SIZE, api } from '@/lib/api';
import { date, label, money, percent } from '@/lib/format';
import type { ApplicationStatus, Loan, LoanApplication, LoanStatus } from '@/lib/types';
import { LoanProductsTab } from './LoanProductsTab';

const ALL = '__all__';
const LOAN_STATUSES: LoanStatus[] = ['APPROVED_FOR_RELEASING', 'DISBURSED', 'ACTIVE', 'COMPLETED', 'DEFAULTED', 'CANCELLED'];
const APP_STATUSES: ApplicationStatus[] = ['PENDING', 'UNDER_REVIEW', 'PENDING_GM_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED'];

export default function LoansPage() {
  const { hasRole, canLoan } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useTab('loans');
  const [params, setParams] = useSearchParams();
  const [overdueOpen, setOverdueOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // old links like /loans?new=1&member=<id>: go straight to that member's application page, or to the member search
  useEffect(() => {
    if (params.get('new') !== '1' || !canLoan('process')) return;
    const member = params.get('member');
    if (member) {
      nav(`/loans/apply/${member}`, { replace: true });
      return;
    }
    searchRef.current?.focus();
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.delete('new');
        return n;
      },
      { replace: true },
    );
  }, [params, setParams, canLoan, nav]);

  const overdue = useAction(() => api.post<{ updated: number }>('/loans/schedules/mark-overdue'), {
    success: (r) => (r.updated ? `${r.updated} installment${r.updated === 1 ? '' : 's'} marked overdue` : 'No installments were past due'),
    invalidate: [['loans']],
    onSuccess: () => setOverdueOpen(false),
  });

  return (
    <>
      <PageHeader
        title="Loans"
        description="Applications, approved loans and the products they come from."
        actions={
          hasRole('admin') && (
            <Button variant="outline" onClick={() => setOverdueOpen(true)}>
              <AlarmClock /> Mark overdue
            </Button>
          )
        }
      />
      {canLoan('process') && (
        <Card className="mb-6 p-4">
          <p className="mb-3 text-sm font-medium">New loan application: find the member</p>
          <MemberSearch inputRef={searchRef} linkTo={(m) => `/loans/apply/${m.financial_info_id}`} />
        </Card>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="loans">Loans</TabsTrigger>
          <TabsTrigger value="applications">Applications</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
        </TabsList>
        <TabsContent value="loans">
          <LoansTab />
        </TabsContent>
        <TabsContent value="applications">
          <ApplicationsTab />
        </TabsContent>
        <TabsContent value="products">
          <LoanProductsTab />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={overdueOpen}
        onOpenChange={setOverdueOpen}
        title="Mark past-due installments as overdue?"
        description="Every unpaid or partially paid installment with a due date before today will be flagged OVERDUE. Run this once a day."
        confirmLabel="Mark overdue"
        onConfirm={() => overdue.mutate(undefined)}
      />
    </>
  );
}

function StatusFilter({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full sm:w-52" aria-label="Filter by status">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All statuses</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {label(o)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function LoansTab() {
  const lookup = useMemberLookup();
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [status]);
  const { data = [], isLoading } = useQuery({
    queryKey: ['loans', 'list', status, page],
    queryFn: () => api.get<Loan[]>('/loans', { status: status === ALL ? undefined : status, page, limit: PAGE_SIZE }),
  });
  return (
    <div className="space-y-4">
      <StatusFilter value={status} onChange={setStatus} options={LOAN_STATUSES} />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reference</TableHead>
              <TableHead>Member</TableHead>
              <TableHead className="text-right">Principal</TableHead>
              <TableHead className="text-right">Outstanding</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              <TableHead>Term</TableHead>
              <TableHead>Maturity</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={8} emptyTitle="No loans found" emptyHint="Loans are created when an application is approved." />
            {data.map((l) => (
              <TableRow key={l.id}>
                <TableCell>
                  <Link to={`/loans/${l.id}`} className="num font-medium text-primary hover:underline">
                    {l.loan_reference}
                  </Link>
                </TableCell>
                <TableCell>{lookup.nameOf(l.financial_info_id)}</TableCell>
                <TableCell className="num text-right">{money(l.principal_amount)}</TableCell>
                <TableCell className="num text-right font-medium">{money(l.outstanding_principal)}</TableCell>
                <TableCell className="num text-right">{percent(l.interest_rate)}</TableCell>
                <TableCell>{l.term_months} mo</TableCell>
                <TableCell>{date(l.maturity_date)}</TableCell>
                <TableCell>
                  <StatusBadge status={l.status} />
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

function ApplicationsTab() {
  const lookup = useMemberLookup();
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [status]);
  const { data = [], isLoading } = useQuery({
    queryKey: ['applications', 'list', status, page],
    queryFn: () => api.get<LoanApplication[]>('/loans/applications', { status: status === ALL ? undefined : status, page, limit: PAGE_SIZE }),
  });
  return (
    <div className="space-y-4">
      <StatusFilter value={status} onChange={setStatus} options={APP_STATUSES} />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Application</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Requested</TableHead>
              <TableHead>Term</TableHead>
              <TableHead>Filed</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={7} emptyTitle="No applications found" emptyHint="File a new application to start the approval workflow." />
            {data.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link to={`/loans/applications/${a.id}`} className="num font-medium text-primary hover:underline">
                    {a.application_no}
                  </Link>
                </TableCell>
                <TableCell>{lookup.nameOf(a.financial_info_id)}</TableCell>
                <TableCell>{a.product_name}</TableCell>
                <TableCell className="num text-right">{money(a.requested_amount)}</TableCell>
                <TableCell>{a.requested_term} mo</TableCell>
                <TableCell>{date(a.application_date)}</TableCell>
                <TableCell>
                  {/* Once a loan exists, show its live stage (Approved for Releasing, Disbursed, Active, ...)
                      instead of the application's own frozen "Approved" outcome. */}
                  <StatusBadge status={a.loan_status ?? a.status} />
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
