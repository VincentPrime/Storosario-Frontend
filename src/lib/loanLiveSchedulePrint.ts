import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { date, dateTime, money } from './format';
import type { Loan, LoanScheduleRow, Num } from './types';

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

// "Balance after" is the member's outstanding balance right after THIS installment's own payment -
// it only ever appears on a row that actually has a payment recorded against it; a row still waiting
// on its turn shows a dash, same as the top-of-document outstanding balance stays where it already was.
const COLUMNS = ['#', 'Due date', 'Principal', 'Interest', 'Penalty', 'Total due', 'Status', 'Balance after'];
function rowsFor(schedule: LoanScheduleRow[]): (string | Num)[][] {
  return schedule.map((s) => [
    s.installment_number,
    date(s.due_date),
    money(s.principal_due),
    money(s.interest_due),
    money(s.penalty_due ?? 0),
    money(s.total_due),
    s.status ?? '',
    s.balance_after != null ? money(s.balance_after) : '—',
  ]);
}

/** Builds a client-side PDF of the loan's current, live repayment schedule and saves it - nothing is sent to the server. */
export function downloadLoanLiveSchedulePdf(meta: LiveScheduleMeta, loan: Loan) {
  const schedule = loan.schedule ?? [];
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
    body: rowsFor(schedule),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [9, 64, 47] },
    didParseCell: (d) => {
      if (d.section === 'body' && schedule[d.row.index]?.status === 'PAID') d.cell.styles.textColor = [120, 120, 120];
    },
  });

  doc.save(`${meta.memberName.replace(/[^a-z0-9]+/gi, '-')}-${meta.loanReference}-schedule.pdf`);
}

/** Opens the browser print dialog with just the updated schedule, formatted for paper. */
export function printLoanLiveSchedule(meta: LiveScheduleMeta, loan: Loan) {
  const schedule = loan.schedule ?? [];
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const rowsHtml = rowsFor(schedule)
    .map(
      (r, i) =>
        `<tr class="${schedule[i]?.status === 'PAID' ? 'paid' : ''}"><td>${r[0]}</td><td>${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num">${r[4]}</td><td class="num">${r[5]}</td><td>${r[6]}</td><td class="num">${r[7]}</td></tr>`,
    )
    .join('');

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
