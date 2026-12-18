import { useQuery } from '@tanstack/react-query';
import { ArchiveRestore, ArrowLeft, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Field, FormDialog } from '@/components/common/forms';
import { PageHeader, StatusBadge, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import { dateTime, fullName, roleLabel } from '@/lib/format';
import type { Employee } from '@/lib/types';

interface DeleteResult {
  id: string;
  name: string;
  deleted: boolean;
  reason?: string;
}
interface DeleteResponse {
  deleted: number;
  blocked: number;
  results: DeleteResult[];
}

/** Terminated employees. They can be reactivated (back to Employees) or deleted for good. */
export default function ArchivedEmployeesPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['employees', 'archived'], queryFn: () => api.get<Employee[]>('/employees/archived', { limit: 200 }) });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<'selected' | 'all'>();
  const [result, setResult] = useState<DeleteResponse>();

  useEffect(() => setPicked((p) => new Set([...p].filter((id) => data.some((e) => e.id === id)))), [data]);

  const restore = useAction((id: string) => api.post(`/employees/${id}/restore`), { success: 'Account reactivated. It is back on the Employees page.', invalidate: [['employees']] });
  const allChecked = data.length > 0 && picked.size === data.length;
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <>
      <PageHeader
        title="Archived employees"
        description="Terminated accounts. Reactivate one to return it to Employees, or delete it permanently."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to="/employees">
                <ArrowLeft /> Employees
              </Link>
            </Button>
            <Button variant="outline" disabled={picked.size === 0} onClick={() => setConfirm('selected')}>
              <Trash2 /> Delete selected ({picked.size})
            </Button>
            <Button variant="destructive" disabled={data.length === 0} onClick={() => setConfirm('all')}>
              <Trash2 /> Delete all
            </Button>
          </div>
        }
      />

      {result && (
        <Card className="mb-4 space-y-2 p-4">
          <p className="text-sm font-medium">
            {result.deleted} deleted{result.blocked ? `, ${result.blocked} kept in the archive` : ''}.
          </p>
          {result.results
            .filter((r) => !r.deleted)
            .map((r) => (
              <p key={r.id} className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{r.name}</span>: {r.reason}
              </p>
            ))}
          <Button variant="ghost" size="sm" onClick={() => setResult(undefined)}>
            Dismiss
          </Button>
        </Card>
      )}

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input type="checkbox" aria-label="Select all" className="h-4 w-4 accent-primary" checked={allChecked} onChange={() => setPicked(allChecked ? new Set() : new Set(data.map((e) => e.id)))} />
              </TableHead>
              <TableHead>Employee no.</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Terminated</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-36" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={7} emptyTitle="The archive is empty" emptyHint="Terminated employee accounts will appear here." />
            {data.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <input type="checkbox" aria-label={`Select ${fullName(e)}`} className="h-4 w-4 accent-primary" checked={picked.has(e.id)} onChange={() => toggle(e.id)} />
                </TableCell>
                <TableCell className="num text-muted-foreground">{e.employee_no}</TableCell>
                <TableCell>
                  <p className="font-medium">{fullName(e)}</p>
                  <p className="text-xs text-muted-foreground">@{e.username ?? 'no login'}</p>
                </TableCell>
                <TableCell>{e.role ? <Badge variant="info">{roleLabel(e.role)}</Badge> : '—'}</TableCell>
                <TableCell>{dateTime(e.archived_at)}</TableCell>
                <TableCell>
                  <StatusBadge status={e.employment_status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button variant="outline" size="sm" disabled={restore.isPending} onClick={() => restore.mutate(e.id)}>
                      <ArchiveRestore /> Reactivate
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <DeleteDialog
        mode={confirm}
        count={confirm === 'all' ? data.length : picked.size}
        ids={[...picked]}
        onClose={() => setConfirm(undefined)}
        onDone={(r) => {
          setResult(r);
          setPicked(new Set());
        }}
      />
    </>
  );
}

function DeleteDialog({ mode, count, ids, onClose, onDone }: { mode?: 'selected' | 'all'; count: number; ids: string[]; onClose: () => void; onDone: (r: DeleteResponse) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState<string>();
  useEffect(() => {
    setText('');
    setErr(undefined);
  }, [mode]);
  const del = useAction(() => api.post<DeleteResponse>('/employees/delete', mode === 'all' ? { all: true } : { ids }), {
    success: (r) => `${r.deleted} deleted${r.blocked ? `, ${r.blocked} kept` : ''}`,
    invalidate: [['employees']],
    onSuccess: (r) => {
      onDone(r);
      onClose();
    },
  });
  return (
    <FormDialog
      open={!!mode}
      onOpenChange={(o) => !o && onClose()}
      title={mode === 'all' ? 'Delete all archived accounts?' : `Delete ${count} selected account${count === 1 ? '' : 's'}?`}
      description="This permanently removes the employee and their login from the databases and cannot be undone. Anyone recorded on loan approvals, payments, deposit transactions or journal entries is kept in the archive instead."
      submitLabel="Delete permanently"
      pending={del.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (text !== 'DELETE') return setErr('Type DELETE (in capitals) to confirm.');
        del.mutate(undefined);
      }}
    >
      <Field label="Type DELETE to confirm" error={err}>
        <Input autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </FormDialog>
  );
}
