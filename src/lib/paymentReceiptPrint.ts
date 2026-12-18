import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { dateTime, money } from './format';
import type { Loan, LoanPayment, Num } from './types';

export interface ReceiptMeta {
  memberName: string;
  acctNo?: string | null;
  loanReference: string;
  productName?: string;
}

function sum(p: LoanPayment, k: 'principal_paid' | 'interest_paid' | 'penalty_paid') {
  return p.allocations.reduce((t, a) => t + Number(a[k] ?? 0), 0);
}

function lines(meta: ReceiptMeta, payment: LoanPayment, loan: Loan): string[] {
  return [
    `Member: ${meta.memberName}${meta.acctNo ? ' (' + meta.acctNo + ')' : ''}`,
    `Loan: ${meta.loanReference}${meta.productName ? ' · ' + meta.productName : ''}`,
    `Payment reference: ${payment.payment_reference}  ·  ${dateTime(payment.payment_date)}${payment.payment_method ? '  ·  ' + payment.payment_method : ''}`,
  ];
}

const COLUMNS = ['Applied to', 'Amount'];
function rowsFor(payment: LoanPayment, loan: Loan): (string | Num)[][] {
  return [
    ['Penalty', money(sum(payment, 'penalty_paid'))],
    ['Interest', money(sum(payment, 'interest_paid'))],
    ['Principal', money(sum(payment, 'principal_paid'))],
    ['Total paid', money(payment.amount_paid)],
    ['Remaining outstanding principal', money(loan.outstanding_principal)],
    ['Loan status', loan.status],
  ];
}

/** Builds a client-side PDF receipt for one posted loan payment and saves it - nothing is sent to the server. */
export function downloadPaymentReceiptPdf(meta: ReceiptMeta, payment: LoanPayment, loan: Loan) {
  const doc = new jsPDF({ unit: 'pt' });
  doc.setFontSize(14);
  doc.text('Sto. Rosario Credit & Development Cooperative', 40, 40);
  doc.setFontSize(11);
  doc.text('Loan payment receipt', 40, 58);
  doc.setFontSize(9);
  const ls = lines(meta, payment, loan);
  ls.forEach((line, i) => doc.text(line, 40, 78 + i * 14));

  autoTable(doc, {
    startY: 78 + ls.length * 14 + 10,
    head: [COLUMNS],
    body: rowsFor(payment, loan),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [9, 64, 47] },
    columnStyles: { 1: { halign: 'right' } },
  });

  doc.save(`${meta.memberName.replace(/[^a-z0-9]+/gi, '-')}-${payment.payment_reference}-receipt.pdf`);
}

/** Opens the browser print dialog with just this receipt, formatted for paper (nothing else from the page). */
export function printPaymentReceipt(meta: ReceiptMeta, payment: LoanPayment, loan: Loan) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const rowsHtml = rowsFor(payment, loan)
    .map(([label, value], i) => `<tr class="${i === 3 ? 'total' : ''}"><td>${label}</td><td class="num">${value}</td></tr>`)
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Loan payment receipt</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; padding: 24px; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  h2 { font-size: 13px; margin: 0 0 12px; font-weight: 500; color: #333; }
  p.meta { font-size: 11px; margin: 2px 0; color: #333; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
  th, td { border: 1px solid #ccc; padding: 7px 10px; text-align: left; }
  th { background: #09402f; color: #fff; }
  td.num, th.num { text-align: right; }
  tr.total td { font-weight: 700; border-top: 2px solid #111; }
  @page { margin: 18mm 14mm; }
</style>
</head>
<body>
  <h1>Sto. Rosario Credit &amp; Development Cooperative</h1>
  <h2>Loan payment receipt</h2>
  ${lines(meta, payment, loan)
    .map((l) => `<p class="meta">${l}</p>`)
    .join('')}
  <table>
    <thead><tr><th>Applied to</th><th class="num">Amount</th></tr></thead>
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
  iframe.onload = fire;
  setTimeout(fire, 300);
}
