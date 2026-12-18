import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { date, money, percent } from './format';
import type { LoanPreviewRow, Num } from './types';

export interface ScheduleMeta {
  memberName: string;
  acctNo?: string;
  productName: string;
  amount: Num;
  term: number;
  rate: Num;
}

const FREQ_LABEL: Record<LoanPreviewRow['frequency'], string> = { MONTHLY: 'Monthly', SEMI_MONTHLY: 'Semi-monthly', WEEKLY: 'Weekly' };

function headerLines(meta: ScheduleMeta, row: LoanPreviewRow): string[] {
  return [
    `Member: ${meta.memberName}${meta.acctNo ? ' (' + meta.acctNo + ')' : ''}`,
    `Product: ${meta.productName}  ·  Amount: ${money(meta.amount)}  ·  Term: ${meta.term} months  ·  Rate: ${percent(meta.rate)}/year`,
    `Frequency: ${FREQ_LABEL[row.frequency]}  ·  ${row.installments} payments  ·  Finance charge: ${money(row.total_interest)} (${row.finance_charge_pct.toFixed(2)}%)  ·  Net proceeds: ${money(row.net_proceeds)}  ·  Total payable: ${money(row.total_payable)}`,
    row.basis === 'provisional'
      ? 'Estimate - this frequency’s exact schedule has not been confirmed yet.'
      : 'Projected - due dates are counted from today and are only fixed once the loan is disbursed.',
  ];
}

const COLUMNS = ['#', 'Due date', 'Principal', 'Interest', 'Payment', 'Balance after'];
function rowsFor(row: LoanPreviewRow): (string | number)[][] {
  return row.schedule.map((s) => [s.installment_number, date(s.due_date), money(s.principal), money(s.interest), money(s.payment), money(s.balance_after)]);
}

/** Builds a client-side PDF of the previewed repayment schedule and saves it - nothing is sent to the server. */
export function downloadLoanSchedulePdf(meta: ScheduleMeta, row: LoanPreviewRow) {
  const doc = new jsPDF({ unit: 'pt' });
  doc.setFontSize(14);
  doc.text('Sto. Rosario Credit & Development Cooperative', 40, 40);
  doc.setFontSize(11);
  doc.text(`${FREQ_LABEL[row.frequency]} repayment schedule (preview)`, 40, 58);
  doc.setFontSize(9);
  headerLines(meta, row).forEach((line, i) => doc.text(line, 40, 78 + i * 14));

  autoTable(doc, {
    startY: 78 + headerLines(meta, row).length * 14 + 10,
    head: [COLUMNS],
    body: rowsFor(row),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [9, 64, 47] },
  });

  const fname = `${meta.memberName.replace(/[^a-z0-9]+/gi, '-')}-${FREQ_LABEL[row.frequency].toLowerCase()}-schedule.pdf`;
  doc.save(fname);
}

/** Opens the browser print dialog with just this schedule, formatted for paper (nothing else from the page). */
export function printLoanSchedule(meta: ScheduleMeta, row: LoanPreviewRow) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const rowsHtml = row.schedule
    .map(
      (s) => `<tr>
        <td>${s.installment_number}</td>
        <td>${date(s.due_date)}</td>
        <td class="num">${money(s.principal)}</td>
        <td class="num">${money(s.interest)}</td>
        <td class="num">${money(s.payment)}</td>
        <td class="num">${money(s.balance_after)}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${FREQ_LABEL[row.frequency]} repayment schedule</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; padding: 24px; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  h2 { font-size: 13px; margin: 0 0 12px; font-weight: 500; color: #333; }
  p.meta { font-size: 11px; margin: 2px 0; color: #333; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 11px; }
  th, td { border: 1px solid #ccc; padding: 5px 8px; text-align: left; }
  th { background: #09402f; color: #fff; }
  td.num, th.num { text-align: right; }
  @page { margin: 18mm 14mm; }
</style>
</head>
<body>
  <h1>Sto. Rosario Credit &amp; Development Cooperative</h1>
  <h2>${FREQ_LABEL[row.frequency]} repayment schedule (preview)</h2>
  ${headerLines(meta, row)
    .map((l) => `<p class="meta">${l}</p>`)
    .join('')}
  <table>
    <thead><tr>${COLUMNS.map((c, i) => `<th${i >= 2 ? ' class="num"' : ''}>${c}</th>`).join('')}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) return;
  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const fire = () => {
    if (printed) return;
    printed = true;
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 1000);
  };
  // most browsers re-fire 'load' after document.write()+close(); fall back to a short timer either way
  iframe.onload = fire;
  setTimeout(fire, 300);
}
