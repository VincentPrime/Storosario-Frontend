import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { date, dateTime, money } from './format';
import type { Loan, LoanAdjustment, LoanScheduleRow, Num } from './types';

export interface LiveScheduleMeta {
  memberName: string;
  acctNo?: string | null;
  loanReference: string;
  productName?: string;
  asOfPaymentReference?: string;
}

/** The member's updated remaining payment schedule, straight from the loan's actual (disbursed) loan_schedules
 *  rows - this reflects whatever the most recent payment posted, unlike loanSchedulePrint.ts which only ever
 *  previews a NOT-YET-disbursed loan. */
function headerLines(meta: LiveScheduleMeta, loan: Loan): string[] {
  const lines = [
    `Member: ${meta.memberName}${meta.acctNo ? ' (' + meta.acctNo + ')' : ''}`,
    `Loan: ${meta.loanReference}${meta.productName ? ' · ' + meta.productName : ''}  ·  Status: ${loan.status}`,
    `Outstanding principal: ${money(loan.outstanding_principal)}${Number(loan.prepaid_credit ?? 0) > 0 ? `  ·  Credit on file: ${money(loan.prepaid_credit!)}` : ''}`,
    `Generated: ${dateTime(new Date().toISOString())}${meta.asOfPaymentReference ? `  ·  As of payment ${meta.asOfPaymentReference}` : ''}`,
  ];
  return lines;
}

// "Balance after" follows the original plan by default and shifts automatically wherever an excess
// payment recalculated the schedule - see scheduleWithBalances on the backend. Each such recalculation
// also leaves a visible "Excess Payment" line, interleaved below in date order, so the member/employee
// can see exactly when and by how much the balance moved and why.
const COLUMNS = ['#', 'Due date', 'Principal', 'Interest', 'Penalty', 'Total due', 'Status', 'Balance after'];

type ScheduleLine = { adjustment: false; row: LoanScheduleRow } | { adjustment: true; row: LoanAdjustment };

function mergedLines(schedule: LoanScheduleRow[], adjustments: LoanAdjustment[]): ScheduleLine[] {
  return [...schedule.map((row) => ({ adjustment: false as const, row })), ...adjustments.map((row) => ({ adjustment: true as const, row }))].sort((a, b) => {
    const da = new Date(a.adjustment ? a.row.adjustment_date : a.row.due_date).getTime();
    const db = new Date(b.adjustment ? b.row.adjustment_date : b.row.due_date).getTime();
    return da !== db ? da - db : a.adjustment && !b.adjustment ? 1 : !a.adjustment && b.adjustment ? -1 : 0;
  });
}

function rowsForPdf(lines: ScheduleLine[]) {
  return lines.map((l) =>
    l.adjustment
      ? ['', dateTime(l.row.adjustment_date), { content: `${l.row.description}${l.row.payment_reference ? ` (${l.row.payment_reference})` : ''}`, colSpan: 3 }, money(l.row.amount), 'Adjustment', '']
      : [l.row.installment_number, date(l.row.due_date), money(l.row.principal_due), money(l.row.interest_due), money(l.row.penalty_due ?? 0), money(l.row.total_due), l.row.status ?? '', l.row.balance_after != null ? money(l.row.balance_after) : '—'],
  );
}

function rowsForHtml(lines: ScheduleLine[]): string[] {
  return lines.map((l) =>
    l.adjustment
      ? `<tr class="adjustment"><td></td><td>${dateTime(l.row.adjustment_date)}</td><td class="num" colspan="3">${l.row.description}${l.row.payment_reference ? ` (${l.row.payment_reference})` : ''}</td><td class="num">${money(l.row.amount)}</td><td>Adjustment</td><td></td></tr>`
      : `<tr class="${l.row.status === 'PAID' ? 'paid' : ''}"><td>${l.row.installment_number}</td><td>${date(l.row.due_date)}</td><td class="num">${money(l.row.principal_due)}</td><td class="num">${money(l.row.interest_due)}</td><td class="num">${money(l.row.penalty_due ?? 0)}</td><td class="num">${money(l.row.total_due)}</td><td>${l.row.status ?? ''}</td><td class="num">${l.row.balance_after != null ? money(l.row.balance_after) : '—'}</td></tr>`,
  );
}

/** Builds a client-side PDF of the loan's current, live repayment schedule and saves it - nothing is sent to the server. */
export function downloadLoanLiveSchedulePdf(meta: LiveScheduleMeta, loan: Loan) {
  const lines = mergedLines(loan.schedule ?? [], loan.adjustments ?? []);
  const doc = new jsPDF({ unit: 'pt' });
  doc.setFontSize(14);
  doc.text('Sto. Rosario Credit & Development Cooperative', 40, 40);
  doc.setFontSize(11);
  doc.text('Updated repayment schedule', 40, 58);
  doc.setFontSize(9);
  const ls = headerLines(meta, loan);
  ls.forEach((line, i) => doc.text(line, 40, 78 + i * 14));

  autoTable(doc, {
    startY: 78 + ls.length * 14 + 10,
    head: [COLUMNS],
    body: rowsForPdf(lines),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [9, 64, 47] },
    didParseCell: (d) => {
      const l = lines[d.row.index];
      if (d.section === 'body' && l?.adjustment) d.cell.styles.fontStyle = 'italic';
      else if (d.section === 'body' && l && !l.adjustment && l.row.status === 'PAID') d.cell.styles.textColor = [120, 120, 120];
    },
  });

  doc.save(`${meta.memberName.replace(/[^a-z0-9]+/gi, '-')}-${meta.loanReference}-schedule.pdf`);
}

/** Opens the browser print dialog with just the updated schedule, formatted for paper. */
export function printLoanLiveSchedule(meta: LiveScheduleMeta, loan: Loan) {
  const lines = mergedLines(loan.schedule ?? [], loan.adjustments ?? []);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const rowsHtml = rowsForHtml(lines).join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Updated repayment schedule</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; padding: 24px; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  h2 { font-size: 13px; margin: 0 0 12px; font-weight: 500; color: #333; }
  p.meta { font-size: 11px; margin: 2px 0; color: #333; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 11px; }
  th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
  th { background: #09402f; color: #fff; }
  td.num, th.num { text-align: right; }
  tr.paid td { color: #888; }
  tr.adjustment td { font-style: italic; background: #f5f5f0; color: #555; }
  @page { margin: 18mm 14mm; }
</style>
</head>
<body>
  <h1>Sto. Rosario Credit &amp; Development Cooperative</h1>
  <h2>Updated repayment schedule</h2>
  ${headerLines(meta, loan)
    .map((l) => `<p class="meta">${l}</p>`)
    .join('')}
  <table>
    <thead><tr>${COLUMNS.map((c) => `<th${c !== '#' && c !== 'Due date' && c !== 'Status' ? ' class="num"' : ''}>${c}</th>`).join('')}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  const doc = iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  iframe.onload = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => document.body.removeChild(iframe), 1000);
  };
}
