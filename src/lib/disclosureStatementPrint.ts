import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { date, money, percent, toNumber } from './format';
import type { LoanDisclosure } from './types';

/**
 * CDA Memorandum Circular 2012-05 ("Rules Implementing the Truth in Lending Act") requires every
 * credit/multi-purpose cooperative loan to disclose: the total amount of the loan, the finance charge,
 * the net proceeds released to the member, and the percentage the finance charge bears to the loan
 * amount. This renders that disclosure as a one-page PDF or a print-ready page, same pattern as the
 * repayment-schedule print helpers.
 */
function rows(d: LoanDisclosure): [string, string][] {
  return [
    ['Loan reference', d.loan_reference],
    ['Member', `${d.member_name}${d.acct_no ? ' (' + d.acct_no + ')' : ''}`],
    ['Loan product', d.product_name],
    ['Interest method', `${d.method_name} (${percent(d.interest_rate)} per year)`],
    ['Term', `${d.term_months} months`],
    ['Loan date', d.loan_date ? date(d.loan_date) : 'Not yet disbursed'],
    ['(a) Total amount of the loan', money(d.principal_amount)],
    ['(b) Finance charge (total interest over the full term)', money(d.total_finance_charge)],
    ['Less: Fixed retention (2%)', money(d.retention_amount)],
    ['Less: Loan insurance' + (d.insurance_provider ? ` (${d.insurance_provider})` : ''), money(d.insurance_amount)],
    ['Less: Service fee', money(d.service_fee_amount)],
    ['(c) Net proceeds released to the member', money(d.net_proceeds)],
    ['(d) Finance charge as a % of the loan amount', `${toNumber(d.finance_charge_pct).toFixed(2)}%`],
    ['Total amount payable (principal + finance charge)', money(d.total_payable)],
  ];
}

const NOTE =
  'Interest is computed on the diminishing balance: charged only on the outstanding principal at the start of each monthly installment period, per CDA Memorandum Circular No. 2012-05 (Rules Implementing the Truth in Lending Act, RA 3765). Fixed Retention, Loan Insurance and Service Fee are deducted from the proceeds at release; Fixed Retention is credited to the member\'s own Special Deposit account.';

export function downloadDisclosureStatementPdf(d: LoanDisclosure) {
  const doc = new jsPDF({ unit: 'pt' });
  doc.setFontSize(14);
  doc.text('Sto. Rosario Credit & Development Cooperative', 40, 40);
  doc.setFontSize(11);
  doc.text('Truth-in-Lending Disclosure Statement', 40, 58);
  doc.setFontSize(8);
  doc.text(doc.splitTextToSize(NOTE, 515), 40, 74);

  autoTable(doc, {
    startY: 74 + doc.splitTextToSize(NOTE, 515).length * 10 + 10,
    body: rows(d),
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 260 }, 1: { halign: 'right' } },
  });

  doc.save(`${d.loan_reference}-disclosure-statement.pdf`);
}

export function printDisclosureStatement(d: LoanDisclosure) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const rowsHtml = rows(d)
    .map((r) => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td></tr>`)
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Truth-in-Lending Disclosure Statement</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; padding: 24px; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  h2 { font-size: 13px; margin: 0 0 10px; font-weight: 500; color: #333; }
  p.note { font-size: 10px; color: #444; margin: 0 0 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  td { border: 1px solid #ccc; padding: 7px 10px; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  tr td:first-child { font-weight: 600; width: 65%; }
  .sig { margin-top: 48px; display: flex; justify-content: space-between; font-size: 11px; }
  .sig div { width: 45%; border-top: 1px solid #333; padding-top: 4px; text-align: center; }
  @page { margin: 18mm 14mm; }
</style>
</head>
<body>
  <h1>Sto. Rosario Credit &amp; Development Cooperative</h1>
  <h2>Truth-in-Lending Disclosure Statement</h2>
  <p class="note">${NOTE}</p>
  <table><tbody>${rowsHtml}</tbody></table>
  <div class="sig">
    <div>Member-borrower's signature</div>
    <div>Authorized cooperative representative</div>
  </div>
</body>
</html>`;

  const win = iframe.contentWindow;
  const doc2 = win?.document;
  if (!win || !doc2) return;
  doc2.open();
  doc2.write(html);
  doc2.close();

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
