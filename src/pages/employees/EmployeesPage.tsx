import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Pencil, UserPlus, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { CashAccessSelect, cashAccessHint, cashAccessLabel, cashAccessOf } from '@/components/common/cashAccess';
import { ConfirmDialog, Field, FormDialog } from '@/components/common/forms';
import { LoanAccessSelect, loanAccessHint, loanAccessLabel, loanAccessOf } from '@/components/common/loanAccess';
import { PageHeader, Pager, StatusBadge, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { PAGE_SIZE, api } from '@/lib/api';
import { useAuth } from '@/context/auth';
import { fullName, label, roleLabel } from '@/lib/format';
import type { CashAccess, Employee, EmployeeRole, LoanAccess } from '@/lib/types';

const ROLES: EmployeeRole[] = ['teller', 'loans', 'gm', 'accounting', 'marketing', 'admin', 'superadmin'];
const ROLE_HINT: Record<EmployeeRole, string> = {
  teller: 'Cash: registers members, opens accounts, posts deposits and withdrawals',
  loans: 'Files, reviews and approves loan applications, disburses loans',
  gm: 'General Manager: approves loan applications of ₱50,000 and up before they can be released',
  accounting: 'Manages the chart of accounts and journal entries',
  marketing: 'Registers members and manages membership information only - no access to deposits, loans or accounting',
  admin: 'Manages branches, products, staff and access',
  superadmin: 'Unrestricted access',
};

const createSchema = z.object({
  employee_no: z.string().trim().min(1, 'Required').max(30),
  firstname: z.string().trim().min(1, 'Required').max(100),
  lastname: z.string().trim().min(1, 'Required').max(100),
  middlename: z.string().trim().max(100).optional(),
  position: z.string().trim().max(100).optional(),
  loan_access: z.enum(['supervisor', 'process', 'release', 'both']).optional(),
  cash_access: z.enum(['supervisor', 'withdraw', 'deposit', 'both']).optional(),
  username: z.string().trim().min(3, 'At least 3 characters').max(255),
  password: z.string().min(8, 'At least 8 characters'),
  role: z.enum(['loans', 'accounting', 'teller', 'gm', 'admin', 'superadmin', 'marketing']),
});
type CreateValues = z.infer<typeof createSchema>;
const createRules = createSchema
  .refine((v) => v.role !== 'loans' || !!v.loan_access, { message: 'Choose a loans access level', path: ['loan_access'] })
  .refine((v) => v.role !== 'teller' || !!v.cash_access, { message: 'Choose a cash access level', path: ['cash_access'] });

export default function EmployeesPage() {
  const [page, setPage] = useState(1);
  const [create, setCreate] = useState(false);
  const [edit, setEdit] = useState<Employee>();
  const [account, setAccount] = useState<Employee>();
  const [terminate, setTerminate] = useState<Employee>();
  const { user } = useAuth();
  const archive = useAction(() => api.post(`/employees/${terminate!.id}/archive`), {
    success: 'Account terminated and moved to the archive',
    invalidate: [['employees']],
    onSuccess: () => setTerminate(undefined),
  });
  const { data = [], isLoading } = useQuery({ queryKey: ['employees', page], queryFn: () => api.get<Employee[]>('/employees', { page, limit: PAGE_SIZE }) });

  return (
    <>
      <PageHeader
        title="Employees"
        description="Staff profiles and their system logins."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to="/employees/archived">Archived employees</Link>
            </Button>
            <Button onClick={() => setCreate(true)}>
              <UserPlus /> Add employee
            </Button>
          </div>
        }
      />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee no.</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Position</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={6} emptyTitle="No employees yet" />
            {data.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="num text-muted-foreground">{e.employee_no}</TableCell>
                <TableCell>
                  <p className="font-medium">{fullName(e)}</p>
                  <p className="text-xs text-muted-foreground">@{e.username ?? 'no login'}</p>
                </TableCell>
                <TableCell>{e.position ?? '—'}</TableCell>
                <TableCell>{e.role ? <Badge variant="info">{roleLabel(e.role)}{e.role === 'loans' && e.loan_level ? ` · ${loanAccessLabel(e)}` : ''}{e.role === 'teller' && e.cash_level ? ` · ${cashAccessLabel(e)}` : ''}</Badge> : '—'}</TableCell>
                <TableCell>
                  <StatusBadge status={e.employment_status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${fullName(e)}`} onClick={() => setEdit(e)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Change login for ${fullName(e)}`} disabled={!e.account_id} onClick={() => setAccount(e)}>
                      <KeyRound />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Terminate ${fullName(e)}`} disabled={e.id === user?.employee_id} onClick={() => setTerminate(e)}>
                      <UserX />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager page={page} onPage={setPage} count={data.length} pageSize={PAGE_SIZE} />
      </Card>
      <CreateDialog open={create} onOpenChange={setCreate} />
      <EditDialog employee={edit} onClose={() => setEdit(undefined)} />
      <AccountDialog employee={account} onClose={() => setAccount(undefined)} />
      <ConfirmDialog
        open={!!terminate}
        onOpenChange={(o) => !o && setTerminate(undefined)}
        title="Terminate this employee?"
        description={terminate ? `${fullName(terminate)} will be moved to Archived employees and can no longer sign in. You can reactivate or permanently delete the account from the archive.` : ''}
        confirmLabel="Terminate"
        destructive
        onConfirm={() => archive.mutate(undefined)}
      />
    </>
  );
}

function CreateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const blank: CreateValues = { employee_no: '', firstname: '', lastname: '', middlename: '', position: '', loan_access: undefined, cash_access: undefined, username: '', password: '', role: 'teller' };
  const form = useForm<CreateValues>({ resolver: zodResolver(createRules), defaultValues: blank });
  const errs = form.formState.errors;
  useEffect(() => {
    if (open) form.reset(blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const save = useAction(
    (v: CreateValues) => api.post('/employees', Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== '' && x !== undefined && !(k === 'loan_access' && v.role !== 'loans') && !(k === 'cash_access' && v.role !== 'teller')))),
    { success: 'Employee added', invalidate: [['employees']], onSuccess: () => onOpenChange(false) },
  );
  const role = form.watch('role');
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} wide title="Add employee" description="Creates the staff profile and the login in the branch you are working in. The login works in every branch." submitLabel="Add employee" pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Employee no." error={errs.employee_no?.message}>
          <Input {...form.register('employee_no')} aria-invalid={!!errs.employee_no} />
        </Field>
        <Field label="First name" error={errs.firstname?.message}>
          <Input {...form.register('firstname')} aria-invalid={!!errs.firstname} />
        </Field>
        <Field label="Last name" error={errs.lastname?.message}>
          <Input {...form.register('lastname')} aria-invalid={!!errs.lastname} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Middle name">
          <Input {...form.register('middlename')} />
        </Field>
        <Field label="Position">
          <Input {...form.register('position')} />
        </Field>
      </div>
      <div className="space-y-4 rounded-md border bg-muted/40 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username" error={errs.username?.message}>
            <Input autoComplete="off" {...form.register('username')} aria-invalid={!!errs.username} />
          </Field>
          <Field label="Temporary password" error={errs.password?.message}>
            <Input type="password" autoComplete="new-password" {...form.register('password')} aria-invalid={!!errs.password} />
          </Field>
        </div>
        <Field label="Role" hint={ROLE_HINT[role]}>
          <Controller
            control={form.control}
            name="role"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {roleLabel(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        {role === 'teller' && (
          <Field label="Cash access level" error={errs.cash_access?.message} hint={cashAccessHint(form.watch('cash_access'))}>
            <Controller control={form.control} name="cash_access" render={({ field }) => <CashAccessSelect value={field.value} onChange={field.onChange} />} />
          </Field>
        )}
        {role === 'loans' && (
          <Field label="Loans access level" error={errs.loan_access?.message} hint={loanAccessHint(form.watch('loan_access'))}>
            <Controller control={form.control} name="loan_access" render={({ field }) => <LoanAccessSelect value={field.value} onChange={field.onChange} />} />
          </Field>
        )}
      </div>
    </FormDialog>
  );
}

function EditDialog({ employee, onClose }: { employee?: Employee; onClose: () => void }) {
  const [v, setV] = useState({ firstname: '', lastname: '', middlename: '', position: '', employment_status: 'ACTIVE' });
  useEffect(() => {
    if (employee) setV({ firstname: employee.firstname, lastname: employee.lastname, middlename: employee.middlename ?? '', position: employee.position ?? '', employment_status: employee.employment_status });
  }, [employee]);
  const save = useAction(() => api.put(`/employees/${employee!.id}`, v), {
    success: 'Employee saved',
    invalidate: [['employees']],
    onSuccess: onClose,
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <FormDialog
      open={!!employee}
      onOpenChange={(o) => !o && onClose()}
      title="Edit employee"
      description={employee ? `${employee.employee_no} · ${fullName(employee)}` : undefined}
      submitLabel="Save changes"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name">
          <Input value={v.firstname} onChange={set('firstname')} />
        </Field>
        <Field label="Last name">
          <Input value={v.lastname} onChange={set('lastname')} />
        </Field>
        <Field label="Middle name">
          <Input value={v.middlename} onChange={set('middlename')} />
        </Field>
        <Field label="Position">
          <Input value={v.position} onChange={set('position')} />
        </Field>
      </div>
      <Field label="Employment status" hint="Only ACTIVE employees can sign in.">
        <Select value={v.employment_status} onValueChange={(s) => setV((x) => ({ ...x, employment_status: s }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['ACTIVE', 'INACTIVE', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'].map((s) => (
              <SelectItem key={s} value={s}>
                {label(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </FormDialog>
  );
}

function AccountDialog({ employee, onClose }: { employee?: Employee; onClose: () => void }) {
  const [role, setRole] = useState<EmployeeRole>('teller');
  const [password, setPassword] = useState('');
  const [access, setAccess] = useState<LoanAccess>('both');
  const [cashAccess, setCashAccess] = useState<CashAccess>('both');
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (employee) {
      setRole(employee.role ?? 'teller');
      setAccess(employee.role === 'loans' ? loanAccessOf(employee) : 'both');
      setCashAccess(employee.role === 'teller' ? cashAccessOf(employee) : 'both');
      setPassword('');
      setErr(undefined);
    }
  }, [employee]);
  const save = useAction(
    () => api.patch(`/employees/${employee!.id}/account`, { role, ...(role === 'loans' ? { loan_access: access } : {}), ...(role === 'teller' ? { cash_access: cashAccess } : {}), ...(password ? { password } : {}) }),
    { success: 'Login updated', invalidate: [['employees']], onSuccess: onClose },
  );
  return (
    <FormDialog
      open={!!employee}
      onOpenChange={(o) => !o && onClose()}
      title="Change role or password"
      description={employee ? `@${employee.username}` : undefined}
      submitLabel="Update login"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (password && password.length < 8) return setErr('At least 8 characters');
        setErr(undefined);
        save.mutate(undefined);
      }}
    >
      <Field label="Role" hint={ROLE_HINT[role]}>
        <Select value={role} onValueChange={(r) => setRole(r as EmployeeRole)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {roleLabel(r)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {role === 'teller' && (
        <Field label="Cash access level" hint={cashAccessHint(cashAccess)}>
          <CashAccessSelect value={cashAccess} onChange={setCashAccess} />
        </Field>
      )}
      {role === 'loans' && (
        <Field label="Loans access level" hint={loanAccessHint(access)}>
          <LoanAccessSelect value={access} onChange={setAccess} />
        </Field>
      )}
      <Field label="New password" error={err} hint="Leave blank to keep the current password.">
        <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
    </FormDialog>
  );
}
