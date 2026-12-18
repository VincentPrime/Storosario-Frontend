import { useQuery } from '@tanstack/react-query';
import { Pencil, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog, Field, FormDialog } from '@/components/common/forms';
import { CashAccessSelect, cashAccessHint, cashAccessLabel, cashAccessOf } from '@/components/common/cashAccess';
import { PageHeader, Pager, StatusBadge, TableState } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { PAGE_SIZE, api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { Employee, CashAccess } from '@/lib/types';

type Regular = Exclude<CashAccess, 'supervisor'>;

/** Cash supervisors create and manage the regular cash accounts they made. */
export default function CashStaffPage() {
  const [page, setPage] = useState(1);
  const [create, setCreate] = useState(false);
  const [edit, setEdit] = useState<Employee>();
  const [remove, setRemove] = useState<Employee>();
  const { data = [], isLoading } = useQuery({ queryKey: ['cash-staff', page], queryFn: () => api.get<Employee[]>('/cash-staff', { page, limit: PAGE_SIZE }) });

  const deactivate = useAction(() => api.del(`/cash-staff/${remove!.id}`), {
    success: 'Account deactivated',
    invalidate: [['cash-staff']],
    onSuccess: () => setRemove(undefined),
  });

  return (
    <>
      <PageHeader
        title="Cash accounts"
        description="Regular cash accounts you manage. Choose whether each one handles withdrawals, deposits, or both. They are kept in your home branch."
        actions={
          <Button onClick={() => setCreate(true)}>
            <UserPlus /> Add account
          </Button>
        }
      />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee no.</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Can do</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={5} emptyTitle="No cash accounts yet" emptyHint="Add one to let a colleague handle deposits or withdrawals." />
            {data.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="num text-muted-foreground">{e.employee_no}</TableCell>
                <TableCell>
                  <p className="font-medium">{fullName(e)}</p>
                  <p className="text-xs text-muted-foreground">@{e.username}</p>
                </TableCell>
                <TableCell>{cashAccessLabel(e).replace('Regular · ', '')}</TableCell>
                <TableCell>
                  <StatusBadge status={e.employment_status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${fullName(e)}`} onClick={() => setEdit(e)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Deactivate ${fullName(e)}`} disabled={e.employment_status !== 'ACTIVE'} onClick={() => setRemove(e)}>
                      <UserMinus />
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
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(undefined)}
        title="Deactivate this account?"
        description={remove ? `${fullName(remove)} (@${remove.username}) will no longer be able to sign in. Their history is kept.` : ''}
        confirmLabel="Deactivate"
        destructive
        onConfirm={() => deactivate.mutate(undefined)}
      />
    </>
  );
}

const blank = { employee_no: '', firstname: '', lastname: '', middlename: '', position: '', username: '', password: '' };

function CreateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [v, setV] = useState(blank);
  const [access, setAccess] = useState<Regular>('deposit');
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (open) {
      setV(blank);
      setAccess('deposit');
      setErr(undefined);
    }
  }, [open]);
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const save = useAction(() => api.post('/cash-staff', { ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '')), cash_access: access }), {
    success: 'Cash account created',
    invalidate: [['cash-staff']],
    onSuccess: () => onOpenChange(false),
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Add cash account"
      description="A regular cash account. It works in every branch."
      submitLabel="Create account"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.employee_no || !v.firstname || !v.lastname || v.username.length < 3) return setErr('Fill in employee no., name and a username (3+ characters).');
        if (v.password.length < 8) return setErr('Password must be at least 8 characters.');
        setErr(undefined);
        save.mutate(undefined);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Employee no.">
          <Input value={v.employee_no} onChange={set('employee_no')} />
        </Field>
        <Field label="First name">
          <Input value={v.firstname} onChange={set('firstname')} />
        </Field>
        <Field label="Last name">
          <Input value={v.lastname} onChange={set('lastname')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Middle name">
          <Input value={v.middlename} onChange={set('middlename')} />
        </Field>
        <Field label="Position">
          <Input value={v.position} onChange={set('position')} />
        </Field>
      </div>
      <div className="space-y-4 rounded-md border bg-muted/40 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username">
            <Input autoComplete="off" value={v.username} onChange={set('username')} />
          </Field>
          <Field label="Temporary password">
            <Input type="password" autoComplete="new-password" value={v.password} onChange={set('password')} />
          </Field>
        </div>
        <Field label="This account handles" hint={cashAccessHint(access)}>
          <CashAccessSelect value={access} onChange={(a) => setAccess(a as Regular)} allowSupervisor={false} />
        </Field>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </FormDialog>
  );
}

function EditDialog({ employee, onClose }: { employee?: Employee; onClose: () => void }) {
  const [v, setV] = useState({ firstname: '', lastname: '', middlename: '', position: '', employment_status: 'ACTIVE' });
  const [access, setAccess] = useState<Regular>('both');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (!employee) return;
    setV({ firstname: employee.firstname, lastname: employee.lastname, middlename: employee.middlename ?? '', position: employee.position ?? '', employment_status: employee.employment_status });
    setAccess(cashAccessOf(employee) as Regular);
    setPassword('');
    setErr(undefined);
  }, [employee]);
  const set = (k: 'firstname' | 'lastname' | 'middlename' | 'position') => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const save = useAction(() => api.put(`/cash-staff/${employee!.id}`, { ...v, cash_access: access, ...(password ? { password } : {}) }), {
    success: 'Account updated',
    invalidate: [['cash-staff']],
    onSuccess: onClose,
  });
  return (
    <FormDialog
      open={!!employee}
      onOpenChange={(o) => !o && onClose()}
      title="Edit cash account"
      description={employee ? `${employee.employee_no} · @${employee.username}` : undefined}
      submitLabel="Save changes"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (password && password.length < 8) return setErr('Password must be at least 8 characters.');
        setErr(undefined);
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
      <Field label="This account handles" hint={cashAccessHint(access)}>
        <CashAccessSelect value={access} onChange={(a) => setAccess(a as Regular)} allowSupervisor={false} />
      </Field>
      <Field label="Status" hint="Only ACTIVE accounts can sign in.">
        <Select value={v.employment_status} onValueChange={(s) => setV((x) => ({ ...x, employment_status: s }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['ACTIVE', 'INACTIVE'].map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="New password" error={err} hint="Leave blank to keep the current password.">
        <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
    </FormDialog>
  );
}
