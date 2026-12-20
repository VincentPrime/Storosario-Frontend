import { date, money } from './format';
import type { LoanPassbook, LoanPassbookRow } from './types';

// Half a sheet of Short Bond (8.5" x 11") cut across its long side and used in portrait: 5.5" wide x
// 8.5" tall - noticeably wider than the narrow 4.25" cut, so a 6-column table has real room to breathe
// on the Epson LX-310's 9-pin head without the font having to shrink to fit.
const PAGE_CSS = `
  * { box-sizing: border-box; }
  body { font-family: 'Courier New', Courier, monospace; color: #000; padding: 5mm; font-size: 12pt; }
  .header-line { margin: 0 0 1mm; font-weight: bold; font-size: 12.5pt; }
  .rule { border: none; border-top: 2px dashed #000; margin: 2mm 0 3mm; }
  table { width: 100%; border-collapse: collapse; font-size: 11pt; table-layout: fixed; }
  th, td { border: 1.5px solid #000; padding: 2mm 1.5mm; text-align: left; overflow: hidden; word-break: break-word; }
  th { font-weight: bold; }
  td.num, th.num { text-align: right; }
  .kv { width: 100%; border-collapse: collapse; font-size: 12pt; margin-top: 2mm; }
  .kv td { border: none; padding: 1.2mm 0; }
  .kv td.label { width: 62%; }
  .kv td.value { text-align: right; font-weight: bold; }
  .kv tr.total td { border-top: 1.5px solid #000; padding-top: 2mm; }
  @page { size: 140mm 216mm; margin: 6mm; }
`;

function openPrintFrame(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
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

function headerLine(pb: LoanPassbook) {
  return `Term: ${pb.loan.term_months} mos.&nbsp;&nbsp;MPAY: ${pb.mpay != null ? money(pb.mpay) : '-'}&nbsp;&nbsp;Due Date: ${pb.due_date ? date(pb.due_date) : '-'}&nbsp;&nbsp;Loan Type: ${pb.loan.product_name}`;
}

/**
 * New Passbook: the loan's opening page - released amount, interest, every deduction and net proceeds,
 * pre-printed automatically from the loan's own records. Nothing to pick; there's no transaction yet.
 */
export function printNewLoanPassbook(pb: LoanPassbook) {
  const l = pb.loan;
  const insuranceLabel = l.insurance_provider ? `Loan Insurance (${l.insurance_provider})` : 'Loan Insurance';
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>New passbook - ${l.loan_reference}</title>
<style>${PAGE_CSS}</style>
</head>
<body>
  <p class="header-line">${headerLine(pb)}</p>
  <hr class="rule" />
  <table class="kv">
    <tr><td class="label">Reference Number</td><td class="value">${l.loan_reference}</td></tr>
    <tr><td class="label">Released Loan Amount</td><td class="value">${money(l.released_amount)}</td></tr>
    <tr><td class="label">Interest Amount</td><td class="value">${money(l.interest_amount)}</td></tr>
    <tr class="total"><td class="label">Total Loan Obligation</td><td class="value">${money(l.total_obligation)}</td></tr>
    <tr><td class="label">Fixed Retention</td><td class="value">${money(l.retention_amount)}</td></tr>
    <tr><td class="label">${insuranceLabel}</td><td class="value">${money(l.insurance_amount)}</td></tr>
    <tr><td class="label">Service Fee</td><td class="value">${money(l.service_fee_amount)}</td></tr>
    <tr class="total"><td class="label">Total Deductions</td><td class="value">${money(l.total_deductions)}</td></tr>
    <tr class="total"><td class="label">Net Loan Proceeds</td><td class="value">${money(l.net_proceeds)}</td></tr>
  </table>
</body>
</html>`;
  openPrintFrame(html);
}

/**
 * Old Passbook: one row per posted payment the teller actually checked - this intentionally leaves out
 * everything already printed on earlier pages of the physical passbook, so re-printing never duplicates
 * old entries.
 */
export function printOldLoanPassbook(pb: LoanPassbook, selectedRowIds: Set<string>) {
  const selected = pb.rows.filter((r) => selectedRowIds.has(r.id)).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const rowsHtml = selected
    .map(
      (r: LoanPassbookRow) =>
        `<tr><td>${date(r.date)}</td><td class="num">${money(r.amount_paid)}</td><td class="num">${money(r.balance_after)}</td><td>${r.loan_reference}</td><td>${r.payment_reference}</td><td>${r.teller_name ?? 'CASH'}</td></tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Loan passbook - ${pb.loan.loan_reference}</title>
<style>${PAGE_CSS}</style>
</head>
<body>
  <p class="header-line">${headerLine(pb)}</p>
  <hr class="rule" />
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th class="num">M.Payment</th>
        <th class="num">B.After</th>
        <th>Reference</th>
        <th>Reference</th>
        <th>Teller/Cash</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
  openPrintFrame(html);
}
