import { ArrowLeft, CheckCircle2, Loader2, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Field } from '@/components/common/forms';
import { ErrorNote, PageHeader } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import { money, toNumber } from '@/lib/format';
import type { JournalEntry } from '@/lib/types';
import { useCoa } from './AccountingPage';

interface Line {
  account_id: string;
  debit: string;
  credit: string;
  description: string;
}
const blankLine = (): Line => ({ account_id: '', debit: '', credit: '', description: '' });

export default function JournalNew() {
  const nav = useNavigate();
  const { data: accounts = [] } = useCoa();
  const [description, setDescription] = useState('');
  const [txDate, setTxDate] = useState('');
  const [lines, setLines] = useState<Line[]>([blankLine(), blankLine()]);
  const [problem, setProblem] = useState<string>();

  const dr = lines.reduce((t, l) => t + toNumber(l.debit), 0);
  const cr = lines.reduce((t, l) => t + toNumber(l.credit), 0);
  const balanced = dr > 0 && Math.round(dr * 100) === Math.round(cr * 100);

  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const save = useAction(
    () =>
      api.post<JournalEntry>('/accounting/journal-entries', {
        ...(description ? { description } : {}),
        ...(txDate ? { transaction_date: txDate } : {}),
        lines: lines.map((l) => ({ account_id: l.account_id, debit: toNumber(l.debit), credit: toNumber(l.credit), ...(l.description ? { description: l.description } : {}) })),
      }),
    {
      success: (e) => `Journal entry ${e.reference_no} saved as draft`,
      invalidate: [['journals']],
      onSuccess: (e) => nav(`/accounting/journal/${e.id}`),
    },
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(undefined);
    if (lines.length < 2) return setProblem('An entry needs at least two lines.');
    for (const [i, l] of lines.entries()) {
      if (!l.account_id) return setProblem(`Line ${i + 1}: choose an account.`);
      const d = toNumber(l.debit);
      const c = toNumber(l.credit);
      if (isNaN(d) || isNaN(c) || d < 0 || c < 0) return setProblem(`Line ${i + 1}: amounts must be numbers of 0 or more.`);
      if (d > 0 === c > 0) return setProblem(`Line ${i + 1}: enter either a debit or a credit, not both and not neither.`);
    }
    if (!balanced) return setProblem(`Debits (${money(dr)}) must equal credits (${money(cr)}).`);
    save.mutate(undefined);
  };

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/accounting">
              <ArrowLeft /> Accounting
            </Link>
          </Button>
        }
        title="New journal entry"
        description="Saved as a draft. Post it from the entry page when you're ready."
      />
      <form onSubmit={submit} noValidate className="space-y-6">
        <Card>
          <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
            <Field label="Description" className="sm:col-span-3">
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <Field label="Transaction date" hint="Defaults to now">
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="hidden grid-cols-[1.6fr_8rem_8rem_1.2fr_2.5rem] gap-3 text-xs font-semibold text-muted-foreground md:grid">
              <span>Account</span>
              <span className="text-right">Debit</span>
              <span className="text-right">Credit</span>
              <span>Note</span>
              <span />
            </div>
            {lines.map((l, i) => (
              <div key={i} className="grid gap-3 rounded-md border p-3 md:grid-cols-[1.6fr_8rem_8rem_1.2fr_2.5rem] md:border-0 md:p-0">
                <Select value={l.account_id} onValueChange={(v) => set(i, { account_id: v })}>
                  <SelectTrigger aria-label={`Line ${i + 1} account`}>
                    <SelectValue placeholder="Choose account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts
                      .filter((a) => a.is_active)
                      .map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.account_code} · {a.account_name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Input className="num text-right" inputMode="decimal" placeholder="0.00" aria-label={`Line ${i + 1} debit`} value={l.debit} onChange={(e) => set(i, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} />
                <Input className="num text-right" inputMode="decimal" placeholder="0.00" aria-label={`Line ${i + 1} credit`} value={l.credit} onChange={(e) => set(i, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} />
                <Input placeholder="Optional note" aria-label={`Line ${i + 1} note`} value={l.description} onChange={(e) => set(i, { description: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} disabled={lines.length <= 2} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, blankLine()])}>
              <Plus /> Add line
            </Button>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <span className={balanced ? 'inline-flex items-center gap-1.5 text-sm text-success' : 'inline-flex items-center gap-1.5 text-sm text-muted-foreground'}>
                {balanced ? <CheckCircle2 className="h-4 w-4" /> : <TriangleAlert className="h-4 w-4" />}
                {balanced ? 'Balanced' : dr || cr ? `Difference ${money(Math.abs(dr - cr))}` : 'Enter amounts'}
              </span>
              <div className="num flex gap-6 text-sm">
                <span>
                  Debit <strong className="ml-1">{money(dr)}</strong>
                </span>
                <span>
                  Credit <strong className="ml-1">{money(cr)}</strong>
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {problem && <ErrorNote message={problem} />}
        <div className="flex justify-end gap-2">
          <Button asChild variant="outline" type="button">
            <Link to="/accounting">Cancel</Link>
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            Save draft
          </Button>
        </div>
      </form>
    </>
  );
}
