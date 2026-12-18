import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, FormDialog } from '@/components/common/forms';
import { EmptyState, PageHeader, Pager, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { useTab } from '@/hooks/use-tab';
import { PAGE_SIZE, api } from '@/lib/api';
import { dateTime, fullName } from '@/lib/format';
import type { AuditLog, Employee, EmployeePermissionRow, Permission, Role } from '@/lib/types';

export default function AdminPage() {
  const [tab, setTab] = useTab('access');
  return (
    <>
      <PageHeader title="Access & audit" description="Fine-grained roles and permissions, and a record of every change made by staff." />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="access">Roles & permissions</TabsTrigger>
          <TabsTrigger value="staff">Staff access</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>
        <TabsContent value="access">
          <RolesTab />
        </TabsContent>
        <TabsContent value="staff">
          <StaffAccessTab />
        </TabsContent>
        <TabsContent value="audit">
          <AuditTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

const useRoles = () => useQuery({ queryKey: ['rbac', 'roles'], queryFn: () => api.get<Role[]>('/admin/roles') });
const usePermissions = () => useQuery({ queryKey: ['rbac', 'permissions'], queryFn: () => api.get<Permission[]>('/admin/permissions') });

const nameSchema = (key: 'role_name' | 'permission_name', max: number) => z.object({ [key]: z.string().trim().min(1, 'Required').max(max, `Max ${max} characters`), description: z.string().optional() });

function RolesTab() {
  const roles = useRoles();
  const perms = usePermissions();
  const [roleOpen, setRoleOpen] = useState(false);
  const [permOpen, setPermOpen] = useState(false);
  const [assign, setAssign] = useState<Role>();

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Roles</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setRoleOpen(true)}>
            <Plus /> Add role
          </Button>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Role</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState loading={roles.isLoading} empty={(roles.data ?? []).length === 0} cols={3} emptyTitle="No roles yet" emptyHint="Create a role, then give it permissions." />
              {(roles.data ?? []).map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.role_name}</TableCell>
                  <TableCell className="text-muted-foreground">{r.description ?? '—'}</TableCell>
                  <TableCell>
                    <Button size="sm" variant="ghost" onClick={() => setAssign(r)}>
                      Permissions
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Permissions</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setPermOpen(true)}>
            <Plus /> Add permission
          </Button>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Permission</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState loading={perms.isLoading} empty={(perms.data ?? []).length === 0} cols={2} emptyTitle="No permissions yet" />
              {(perms.data ?? []).map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="num font-medium">{p.permission_name}</TableCell>
                  <TableCell className="text-muted-foreground">{p.description ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <NameDialog open={roleOpen} onOpenChange={setRoleOpen} kind="role" />
      <NameDialog open={permOpen} onOpenChange={setPermOpen} kind="permission" />
      <AssignPermissionDialog role={assign} permissions={perms.data ?? []} onClose={() => setAssign(undefined)} />
    </div>
  );
}

function NameDialog({ open, onOpenChange, kind }: { open: boolean; onOpenChange: (o: boolean) => void; kind: 'role' | 'permission' }) {
  const key = kind === 'role' ? 'role_name' : 'permission_name';
  const schema = nameSchema(key, kind === 'role' ? 50 : 100);
  type V = Record<string, string | undefined>;
  const form = useForm<V>({ resolver: zodResolver(schema) as never, defaultValues: { [key]: '', description: '' } });
  const err = form.formState.errors[key]?.message as string | undefined;
  useEffect(() => {
    if (open) form.reset({ [key]: '', description: '' });
  }, [open, form, key]);
  const save = useAction((v: V) => api.post(kind === 'role' ? '/admin/roles' : '/admin/permissions', { [key]: v[key], ...(v.description ? { description: v.description } : {}) }), {
    success: kind === 'role' ? 'Role added' : 'Permission added',
    invalidate: [['rbac']],
    onSuccess: () => onOpenChange(false),
  });
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={kind === 'role' ? 'Add role' : 'Add permission'} submitLabel={kind === 'role' ? 'Add role' : 'Add permission'} pending={save.isPending} onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Field label="Name" error={err} hint={kind === 'permission' ? 'Use a stable key such as loans.approve' : undefined}>
        <Input {...form.register(key)} aria-invalid={!!err} />
      </Field>
      <Field label="Description">
        <Textarea rows={2} {...form.register('description')} />
      </Field>
    </FormDialog>
  );
}

/** The backend has no "list permissions of a role" endpoint, so this dialog adds/removes by id and tracks changes made in this session. */
function AssignPermissionDialog({ role, permissions, onClose }: { role?: Role; permissions: Permission[]; onClose: () => void }) {
  const [permId, setPermId] = useState<string>();
  const [granted, setGranted] = useState<string[]>([]);
  useEffect(() => {
    setPermId(undefined);
    setGranted([]);
  }, [role]);
  const add = useAction(() => api.post(`/admin/roles/${role!.id}/permissions`, { permission_id: permId }), {
    success: 'Permission granted',
    onSuccess: () => {
      if (permId) setGranted((g) => (g.includes(permId) ? g : [...g, permId]));
      setPermId(undefined);
    },
  });
  const remove = useAction((id: string) => api.del(`/admin/roles/${role!.id}/permissions/${id}`), {
    success: 'Permission removed',
    onSuccess: (_d) => undefined,
  });
  const nameOf = (id: string) => permissions.find((p) => p.id === id)?.permission_name ?? id;
  return (
    <FormDialog
      open={!!role}
      onOpenChange={(o) => !o && onClose()}
      title={`Permissions for ${role?.role_name ?? ''}`}
      description="Grant or remove a permission. Staff with this role gain or lose it immediately."
      submitLabel="Grant permission"
      pending={add.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (permId) add.mutate(undefined);
      }}
    >
      <Field label="Permission">
        <Select value={permId ?? ""} onValueChange={setPermId}>
          <SelectTrigger>
            <SelectValue placeholder="Select a permission" />
          </SelectTrigger>
          <SelectContent>
            {permissions.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.permission_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div>
        <p className="mb-2 text-sm font-medium">Changed in this session</p>
        {granted.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {granted.map((id) => (
              <Badge key={id} variant="info" className="gap-1 pr-1">
                {nameOf(id)}
                <button
                  type="button"
                  aria-label={`Remove ${nameOf(id)}`}
                  className="rounded-full p-0.5 hover:bg-black/10"
                  onClick={() => remove.mutate(id, { onSuccess: () => setGranted((g) => g.filter((x) => x !== id)) })}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>
    </FormDialog>
  );
}

function StaffAccessTab() {
  const emps = useQuery({ queryKey: ['employees', 'all'], queryFn: () => api.get<Employee[]>('/employees', { limit: 200 }) });
  const roles = useRoles();
  const [empId, setEmpId] = useState<string>();
  const [roleId, setRoleId] = useState<string>();

  const eff = useQuery({ queryKey: ['rbac', 'employee', empId], enabled: !!empId, queryFn: () => api.get<EmployeePermissionRow[]>(`/admin/employees/${empId}/permissions`) });
  const assign = useAction(() => api.post(`/admin/employees/${empId}/roles`, { role_id: roleId }), { success: 'Role assigned', invalidate: [['rbac', 'employee']], onSuccess: () => setRoleId(undefined) });
  const remove = useAction((rid: string) => api.del(`/admin/employees/${empId}/roles/${rid}`), { success: 'Role removed', invalidate: [['rbac', 'employee']] });

  const grouped = (eff.data ?? []).reduce<Record<string, string[]>>((m, r) => {
    (m[r.role_name] ??= []);
    if (r.permission_name) m[r.role_name].push(r.permission_name);
    return m;
  }, {});
  const roleByName = (n: string) => roles.data?.find((r) => r.role_name === n);

  return (
    <Card>
      <CardContent className="space-y-6 p-5">
        <Field label="Employee">
          <Select value={empId ?? ""} onValueChange={setEmpId}>
            <SelectTrigger className="max-w-md">
              <SelectValue placeholder="Select an employee" />
            </SelectTrigger>
            <SelectContent>
              {(emps.data ?? []).map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {fullName(e)} ({e.employee_no})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {empId && (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Assign a role" className="w-full max-w-xs">
                <Select value={roleId ?? ""} onValueChange={setRoleId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {(roles.data ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.role_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Button disabled={!roleId || assign.isPending} onClick={() => assign.mutate(undefined)}>
                Assign role
              </Button>
            </div>

            {Object.keys(grouped).length === 0 ? (
              <EmptyState title="No roles assigned" hint="Assigned roles and the permissions they carry will appear here." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {Object.entries(grouped).map(([name, list]) => (
                  <div key={name} className="rounded-md border p-4">
                    <div className="flex items-center justify-between">
                      <p className="font-medium">{name}</p>
                      {roleByName(name) && (
                        <Button size="sm" variant="ghost" onClick={() => remove.mutate(roleByName(name)!.id)}>
                          Remove
                        </Button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {list.length === 0 ? <span className="text-sm text-muted-foreground">No permissions yet</span> : list.map((p) => <Badge key={p} variant="secondary">{p}</Badge>)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

const TABLES = ['users_info_profile', 'employee_profiles', 'emp_sys_acct', 'deposits', 'loans', 'journal_entries', 'rbac'];
const ALL = '__all__';

function AuditTab() {
  const [table, setTable] = useState(ALL);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string>();
  useEffect(() => setPage(1), [table]);
  const { data = [], isLoading } = useQuery({
    queryKey: ['audit', table, page],
    queryFn: () => api.get<AuditLog[]>('/admin/audit-logs', { table_name: table === ALL ? undefined : table, page, limit: PAGE_SIZE }),
  });
  return (
    <div className="space-y-4">
      <Select value={table} onValueChange={setTable}>
        <SelectTrigger className="w-full sm:w-64" aria-label="Filter by area">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All areas</SelectItem>
          {TABLES.map((t) => (
            <SelectItem key={t} value={t}>
              {t}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Area</TableHead>
              <TableHead>IP</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={5} emptyTitle="No audit entries" emptyHint="Changes made by staff are recorded here automatically." />
            {data.map((l) => (
              <TableRow key={l.id} className="align-top">
                <TableCell className="whitespace-nowrap">{dateTime(l.created_at)}</TableCell>
                <TableCell className="num">{l.action}</TableCell>
                <TableCell>{l.table_name}</TableCell>
                <TableCell className="num text-muted-foreground">{l.ip_address ?? '—'}</TableCell>
                <TableCell className="max-w-xs">
                  {l.new_values ? (
                    <>
                      <button className="text-sm text-primary hover:underline" onClick={() => setOpen(open === l.id ? undefined : l.id)}>
                        {open === l.id ? 'Hide' : 'Show'} payload
                      </button>
                      {open === l.id && <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-xs">{JSON.stringify(l.new_values, null, 2)}</pre>}
                    </>
                  ) : (
                    '—'
                  )}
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
