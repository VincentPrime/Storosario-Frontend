// Types mirror the PostgreSQL schema + the backend responses.
// NOTE: pg returns NUMERIC columns as strings, so money/rates are `Num` (string | number).

export type EmployeeRole = 'loans' | 'accounting' | 'teller' | 'gm' | 'admin' | 'superadmin' | 'marketing';
export type Num = string | number;
export type PaymentFrequency = 'MONTHLY' | 'WEEKLY' | 'SEMI_MONTHLY';
export type LoanLevel = 'supervisor' | 'regular';
/** The 4 choices shown for the loans role. */
export type LoanAccess = 'supervisor' | 'process' | 'release' | 'both';
export type CashLevel = 'supervisor' | 'regular';
/** The 4 choices shown for the cash (teller) role. */
export type CashAccess = 'supervisor' | 'withdraw' | 'deposit' | 'both';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  details?: unknown;
  meta?: { warnings?: { branch: string; message: string }[] };
}

export interface SessionUser {
  id: string;
  type: 'member' | 'employee';
  username: string;
  email?: string;
  role?: EmployeeRole;
  employee_id?: string | null;
  name?: string;
  /** home branch code (the database this account lives in) */
  branch?: string;
  loan_level?: LoanLevel | null;
  can_process?: boolean;
  can_approve?: boolean;
  cash_level?: CashLevel | null;
  can_deposit?: boolean;
  can_withdraw?: boolean;
}

export interface Branch {
  code: string;
  name: string;
  prefix: string;
}

export interface Member {
  sex?: string | null;
  religion?: string | null;
  civil_status?: string | null;
  birth_place?: string | null;
  /** file names of the stored pictures (shown through AuthImage) */
  profile_pict?: string | null;
  signature_pict?: string | null;
  additional?: MemberAdditional | null;
  /** which branch database the member lives in (set by the backend) */
  branch_code?: string;
  branch_name?: string;
  id: string;
  firstname: string;
  lastname: string;
  middlename: string | null;
  birthday: string | null;
  phone_number: string | null;
  address: string | null;
  acct_no: string | null;
  financial_info_id: string | null;
  username: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemberSummary {
  financial_info_id: string;
  users_id: string;
  firstname: string;
  lastname: string;
  acct_no: string | null;
  total_savings: Num;
  total_special_deposit: Num;
  total_share_capital: Num;
  total_outstanding_loans: Num;
  total_damayan_deposit: Num;
  total_time_deposit: Num;
}

/** users_addi_info: extra member details. valid_id_* are plain text (ID type). */
export interface MemberAdditional {
  occupation?: string | null;
  occu_position?: string | null;
  serv_years?: string | null;
  income?: string | null;
  comp_name?: string | null;
  emergency_contact?: string | null;
  valid_id_1?: string | null;
  id_no_1?: string | null;
  valid_id_2?: string | null;
  id_no_2?: string | null;
}

export interface MemberPortal {
  profile: Member;
  additional?: MemberAdditional | null;
  summary: MemberSummary;
  deposit_accounts: DepositAccount[];
}

export interface Employee {
  id: string;
  employee_no: string;
  firstname: string;
  lastname: string;
  middlename: string | null;
  position: string | null;
  employment_status: string;
  account_id: string | null;
  username: string | null;
  role: EmployeeRole | null;
  loan_level: LoanLevel | null;
  can_process: boolean;
  can_approve: boolean;
  cash_level: CashLevel | null;
  can_deposit: boolean;
  can_withdraw: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DepositProduct {
  id: string;
  product_code: string;
  product_name: string;
  description: string | null;
  minimum_balance: Num;
  interest_rate: Num;
  is_active: boolean;
}

/** An account type the Deposit form can credit (from /deposits/deposit-types). */
export interface DepositEntryType {
  id: string;
  product_code: string;
  product_name: string;
  min_deposit: Num | null;
  max_deposit: Num | null;
}

export interface DepositResult {
  transaction: { id: string; reference_no: string; amount: Num };
  account: { id: string; account_number: string; product_code: string; product_name: string };
  balance: Num;
  /** set when a Special Deposit deposit automatically moved money to Share Capital */
  transfer?: { amount: Num; to_account: { id: string; account_number: string; product_name: string } } | null;
  transfer_skipped?: string;
  member: { firstname: string; lastname: string; acct_no: string };
}

/** One row of a member's deposit / withdrawal history (all of their accounts). */
export type MemberTxnKind = 'deposit' | 'withdrawal' | 'loan_payment' | 'loan_collection' | 'loan_transfer';

/** One entry in a member's ledger - a deposit, a withdrawal, or a loan payment, all in one combined history. */
export interface MemberTxn {
  id: string;
  reference_no: string;
  amount: Num;
  status: string;
  transaction_date: string;
  processed_branch_code: string | null;
  description: string | null;
  transaction_name: string;
  balance_direction: number;
  product_name: string;
  account_number: string | null;
  kind: MemberTxnKind;
}

export interface MemberLoanSummary {
  id: string;
  loan_reference: string;
  term_months: number;
  status: string;
  outstanding_principal: Num;
  product_name: string;
}

export interface MemberOverview {
  member: Member;
  summary: MemberSummary | null;
  transactions: MemberTxn[];
  loans: MemberLoanSummary[];
}

export interface LoanPassbookRow {
  id: string;
  date: string;
  amount_paid: Num;
  balance_after: Num;
  loan_reference: string;
  payment_reference: string;
  teller_name: string | null;
}

export interface LoanCollectionEntry {
  id: string;
  collection_type: 'SERVICE_FEE' | 'CISP' | 'PARAMOUNT';
  amount: Num;
  rate_pct: Num | null;
  collected_at: string;
  loan_reference: string;
  member_name: string;
  acct_no: string | null;
}

export interface LoanCollections {
  totals: { SERVICE_FEE: number; CISP: number; PARAMOUNT: number; LIFE_INSURANCE: number };
  entries: LoanCollectionEntry[];
}

export interface LoanPassbook {
  loan: {
    id: string;
    loan_reference: string;
    term_months: number;
    product_name: string;
    released_amount: Num;
    interest_amount: Num;
    total_obligation: Num;
    retention_amount: Num;
    insurance_provider: 'CISP' | 'PARAMOUNT' | null;
    insurance_amount: Num;
    service_fee_amount: Num;
    savings_deposit_amount: Num;
    life_insurance_amount: Num;
    total_deductions: Num;
    net_proceeds: Num;
  };
  mpay: Num | null;
  due_date: string | null;
  rows: LoanPassbookRow[];
}

/** A co-maker is purely a record-keeping snapshot (see migration 019) - no hold, reserve or deduction
 *  is ever placed against the co-maker's own accounts. */
export interface LoanCoMaker {
  id: string;
  loan_application_id: string | null;
  loan_id: string | null;
  co_maker_financial_info_id: string;
  co_maker_branch_code: string;
  co_maker_name: string;
  co_maker_acct_no: string | null;
  co_maker_special_deposit: Num | null;
  co_maker_share_capital: Num | null;
  co_maker_savings: Num | null;
  created_at: string;
}

export interface DepositTxnType {
  id: string;
  transaction_code: string;
  transaction_name: string;
  description: string | null;
  balance_direction: -1 | 0 | 1;
  is_active: boolean;
}

export type DepositAccountStatus = 'ACTIVE' | 'INACTIVE' | 'CLOSED' | 'FROZEN';

export interface DepositAccount {
  id: string;
  financial_info_id: string;
  product_id: string;
  account_number: string;
  opened_at: string;
  status: DepositAccountStatus;
  product_code: string;
  product_name: string;
  minimum_balance?: Num;
  balance: Num;
}

export interface DepositTransaction {
  id: string;
  account_id: string;
  transaction_type_id: string;
  reference_no: string;
  amount: Num;
  transaction_date: string;
  status: 'PENDING' | 'POSTED' | 'REJECTED' | 'REVERSED';
  description: string | null;
  transaction_name: string;
  balance_direction: -1 | 0 | 1;
}

export interface LoanInterestMethod {
  id: string;
  method_code: string;
  method_name: string;
  description: string | null;
  is_active: boolean;
}

export interface LoanProduct {
  id: string;
  product_code: string;
  product_name: string;
  interest_method_id: string;
  method_code: string;
  method_name: string;
  interest_rate: Num;
  minimum_amount: Num;
  maximum_amount: Num | null;
  maximum_term_months: number | null;
  /** terms (months) a member can choose for this product */
  allowed_terms?: number[];
  is_active: boolean;
}

/** One installment of a previewed repayment schedule - projected, not final until the loan is disbursed. */
export interface LoanPreviewInstallment {
  installment_number: number;
  due_date: string;
  principal: number;
  interest: number;
  payment: number;
  balance_after: number;
}

/** Payment preview for a loan application (nothing is saved). Interest - and so the payment amount -
 * is recalculated every month, so there is no "block" of equal payments any more; every row differs. */
export interface LoanPreviewRow {
  frequency: PaymentFrequency;
  installments: number;
  schedule: LoanPreviewInstallment[];
  first_payment: number;
  final_payment: number;
  total_interest: number;
  total_payable: number;
  net_proceeds: number;
  finance_charge_pct: number;
  basis: 'sheet' | 'provisional';
}
export interface LoanDeductions {
  age: number | null;
  retention_rate_pct: number;
  retention_amount: Num;
  insurance_provider: 'CISP' | 'PARAMOUNT' | null;
  insurance_rate_pct: Num | null;
  insurance_amount: Num;
  service_fee_rate_pct: Num | null;
  service_fee_amount: Num;
  savings_deposit_rate_pct: number;
  savings_deposit_amount: Num;
  life_insurance_amount: Num;
  net_proceeds: Num;
}

export interface LoanPreview {
  product: { id: string; product_name: string; interest_rate: number };
  amount: number;
  term: number;
  deductions: LoanDeductions;
  rows: LoanPreviewRow[];
}

export type ApplicationStatus = 'PENDING' | 'UNDER_REVIEW' | 'PENDING_GM_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type ApplicationAction = 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'GM_APPROVE' | 'GM_REJECT';

export interface LoanApplication {
  id: string;
  financial_info_id: string;
  loan_product_id: string;
  application_no: string;
  requested_amount: Num;
  requested_term: number;
  application_date: string;
  status: ApplicationStatus;
  payment_frequency: PaymentFrequency;
  /** Fixed Retention %, always 2 now - the rate is no longer editable */
  fixed_retention: Num;
  retention_amount: Num;
  insurance_provider: 'CISP' | 'PARAMOUNT' | null;
  insurance_rate_pct: Num | null;
  insurance_amount: Num;
  service_fee_rate_pct: Num | null;
  service_fee_amount: Num;
  savings_deposit_rate_pct: Num;
  savings_deposit_amount: Num;
  life_insurance_amount: Num;
  remarks: string | null;
  product_name?: string;
  co_makers?: LoanCoMaker[];
  history?: ApprovalHistory[];
  approved_by_1_id?: string | null;
  approved_by_2_id?: string | null;
  approved_by_3_id?: string | null;
  approved_by_1_name?: string | null;
  approved_by_2_name?: string | null;
  approved_by_3_name?: string | null;
  gm_required?: boolean;
  /** Once the Supervisor approves, a loan is created from this application and takes on its own life
   * (Approved for Releasing -> Disbursed -> Active -> Completed/Defaulted, or Cancelled before release).
   * `status` above stays "Approved" (the application's own, permanent outcome) - these two fields carry
   * the loan's current stage instead, so the UI can show where the loan actually stands right now. */
  loan_id?: string | null;
  loan_status?: LoanStatus | null;
}

/** What the "Approved By" section of the application form should show, resolved before filing. */
export interface ApprovalContext {
  approved_by_1: { id: string | null; name: string; editable: boolean; options?: { id: string; name: string }[] };
  approved_by_2: { id: string | null; name: string };
  gm_required: boolean;
  approved_by_3: { id: string | null; name: string } | null;
}

/** One row of the GM's "Approved Loans" queue (fanned out across every branch). */
export interface GmPendingApplication {
  id: string;
  application_no: string;
  requested_amount: Num;
  requested_term: number;
  application_date: string;
  product_name: string;
  member_name: string;
  acct_no: string | null;
  approved_by_1_name: string | null;
  approved_by_2_name: string | null;
  branch_code: string;
  branch_name: string;
}

export interface ApprovalHistory {
  id: string;
  employee_id: string;
  action: string;
  remarks: string | null;
  created_at: string;
}

export type LoanStatus = 'APPROVED_FOR_RELEASING' | 'DISBURSED' | 'ACTIVE' | 'COMPLETED' | 'DEFAULTED' | 'CANCELLED';

export interface Loan {
  id: string;
  application_id: string | null;
  financial_info_id: string;
  loan_product_id: string;
  loan_reference: string;
  principal_amount: Num;
  interest_rate: Num;
  term_months: number;
  loan_date: string;
  maturity_date: string | null;
  outstanding_principal: Num;
  prepaid_credit?: Num;
  status: LoanStatus;
  payment_frequency: PaymentFrequency;
  fixed_retention: Num;
  retention_amount: Num;
  insurance_provider: 'CISP' | 'PARAMOUNT' | null;
  insurance_rate_pct: Num | null;
  insurance_amount: Num;
  service_fee_rate_pct: Num | null;
  service_fee_amount: Num;
  savings_deposit_rate_pct: Num;
  savings_deposit_amount: Num;
  life_insurance_amount: Num;
  schedule?: LoanScheduleRow[];
  /** Why the balance moved outside the normal plan - excess payments, Loans Prep credits, and Loan
   *  Balance Transfers (in or out) all show up here, interleaved with the schedule by date. */
  adjustments?: LoanAdjustment[];
  product_name?: string;
  co_makers?: LoanCoMaker[];
}

/** One "why did the balance change" entry - shown interleaved with the repayment schedule by date. */
export interface LoanAdjustment {
  id: string;
  amount: Num;
  description: string;
  adjustment_date: string;
  payment_reference: string | null;
}

/** The CDA Truth-in-Lending disclosure (CDA Memorandum Circular 2012-05) for one loan: total loan
 * amount, the finance charge (total interest over the whole term), the net proceeds actually released
 * to the member, and the percentage the finance charge bears to the loan amount. */
export interface LoanDisclosure {
  loan_id: string;
  loan_reference: string;
  member_name: string;
  acct_no: string | null;
  product_name: string;
  method_name: string;
  principal_amount: Num;
  interest_rate: Num;
  term_months: number;
  loan_date: string | null;
  total_finance_charge: Num;
  total_payable: Num;
  total_obligation: Num;
  total_deductions: Num;
  net_proceeds: Num;
  retention_amount: Num;
  insurance_provider: 'CISP' | 'PARAMOUNT' | null;
  insurance_rate_pct: Num | null;
  insurance_amount: Num;
  service_fee_rate_pct: Num | null;
  service_fee_amount: Num;
  savings_deposit_rate_pct: Num;
  savings_deposit_amount: Num;
  life_insurance_amount: Num;
  finance_charge_pct: Num;
}

export type ScheduleStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';

export interface LoanScheduleRow {
  id?: string;
  installment_number: number;
  due_date: string;
  principal_due: Num;
  interest_due: Num;
  penalty_due?: Num;
  total_due: Num;
  status?: ScheduleStatus;
  /** The projected/live outstanding balance right after this installment, following the original plan by
   *  default and automatically following any recalculation once an excess payment has occurred. */
  balance_after?: Num | null;
}

export interface LoanPayment {
  id: string;
  loan_id: string;
  payment_reference: string;
  payment_date: string;
  amount_paid: Num;
  payment_method: string | null;
  status: string;
  allocations: { principal_paid: Num; interest_paid: Num; penalty_paid: Num }[];
}

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export interface CoaAccount {
  id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  parent_account_id: string | null;
  is_active: boolean;
}

export type JournalStatus = 'DRAFT' | 'POSTED' | 'REVERSED';

export interface JournalEntry {
  id: string;
  reference_no: string;
  transaction_date: string;
  description: string | null;
  status: JournalStatus;
  lines?: JournalLine[];
}

export interface JournalLine {
  id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  debit: Num;
  credit: Num;
  description: string | null;
}

export interface TrialBalanceRow {
  account_code: string;
  account_name: string;
  account_type: AccountType;
  total_debit: Num;
  total_credit: Num;
}

export interface Role {
  id: string;
  role_name: string;
  description: string | null;
  created_at: string;
}

export interface Permission {
  id: string;
  permission_name: string;
  description: string | null;
}

export interface EmployeePermissionRow {
  role_name: string;
  permission_name: string | null;
}

export interface AuditLog {
  id: string;
  employee_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}
