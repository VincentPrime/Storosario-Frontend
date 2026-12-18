import { useQuery } from '@tanstack/react-query';
import { PageHeader, TableState } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';

interface BranchStatus {
  code: string;
  name: string;
  prefix: string;
  database: string;
  reachable: boolean;
  ms?: number;
  error?: string;
}

/** Read-only: branches are configured on the server (each branch has its own database). */
export default function BranchesPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['branches', 'status'], queryFn: () => api.get<BranchStatus[]>('/branches/status'), refetchInterval: 30000 });
  return (
    <>
      <PageHeader title="Branches" description="Every branch keeps its own database. Members, loans and deposits are stored in their branch's database and found automatically when you search." />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Branch</TableHead>
              <TableHead>Member no. prefix</TableHead>
              <TableHead>Database</TableHead>
              <TableHead>Connection</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState loading={isLoading} empty={data.length === 0} cols={4} emptyTitle="No branches configured" />
            {data.map((b) => (
              <TableRow key={b.code}>
                <TableCell className="font-medium">{b.name}</TableCell>
                <TableCell className="num">{b.prefix}-</TableCell>
                <TableCell className="num text-muted-foreground">{b.database}</TableCell>
                <TableCell>{b.reachable ? <Badge variant="success">Connected · {b.ms} ms</Badge> : <Badge variant="destructive">Unreachable</Badge>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
