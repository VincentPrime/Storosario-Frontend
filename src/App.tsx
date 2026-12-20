import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell, RoleRoute } from '@/components/AppShell';
import { useAuth } from '@/context/auth';
import AccountingPage from '@/pages/accounting/AccountingPage';
import JournalDetail from '@/pages/accounting/JournalDetail';
import JournalNew from '@/pages/accounting/JournalNew';
import AdminPage from '@/pages/admin/AdminPage';
import BranchesPage from '@/pages/branches/BranchesPage';
import Home from '@/pages/Dashboard';
import AccountDetail from '@/pages/deposits/AccountDetail';
import CashMemberPage from '@/pages/deposits/CashMemberPage';
import DepositsPage from '@/pages/deposits/DepositsPage';
import EmployeesPage from '@/pages/employees/EmployeesPage';
import ApplicationDetail from '@/pages/loans/ApplicationDetail';
import CollectionsPage from '@/pages/loans/CollectionsPage';
import GmApprovedLoansPage from '@/pages/loans/GmApprovedLoansPage';
import LoanApplyPage from '@/pages/loans/LoanApplyPage';
import LoanDetail from '@/pages/loans/LoanDetail';
import LoanPaymentPage from '@/pages/loans/LoanPaymentPage';
import LoanPaymentMemberPage from '@/pages/loans/LoanPaymentMemberPage';
import CashStaffPage from '@/pages/cash/CashStaffPage';
import ArchivedEmployeesPage from '@/pages/employees/ArchivedEmployeesPage';
import LoanStaffPage from '@/pages/loans/LoanStaffPage';
import LoansPage from '@/pages/loans/LoansPage';
import Login from '@/pages/Login';
import MemberHistory from '@/pages/member/MemberHistory';
import MemberDetail from '@/pages/members/MemberDetail';
import MembersPage from '@/pages/members/MembersPage';

/** Cash (teller) accounts start on Deposits and loans accounts on Loans: they have no dashboard. */
function HomeRoute() {
  const { user } = useAuth();
  if (user?.role === 'teller') return <Navigate to="/deposits" replace />;
  if (user?.role === 'loans') return <Navigate to="/loans" replace />;
  if (user?.role === 'gm') return <Navigate to="/loans/gm-pending" replace />;
  if (user?.role === 'marketing') return <Navigate to="/members" replace />;
  return <Home />;
}

/** The member's own History page (members only). */
function MemberOnly() {
  const { user } = useAuth();
  return user?.type === 'member' ? <MemberHistory /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<AppShell />}>
        <Route index element={<HomeRoute />} />
        <Route path="history" element={<MemberOnly />} />

        {/* Marketing handles member registration/membership information only - it shares this group with
            Loans/Accounting/Teller/Admin, but none of the other groups below (deposits/loans financial
            modules, accounting, admin) ever include 'marketing'. */}
        <Route element={<RoleRoute roles={['loans', 'accounting', 'teller', 'admin', 'marketing']} />}>
          <Route path="members" element={<MembersPage />} />
          <Route path="members/:id" element={<MemberDetail />} />
        </Route>

        {/* Service Fee / CISP / PARAMOUNT accumulated collections - Accounting only, same restriction as
            the backend's own GET /loans/collections. */}
        <Route element={<RoleRoute roles={['accounting']} />}>
          <Route path="loans/collections" element={<CollectionsPage />} />
        </Route>

        <Route element={<RoleRoute roles={['loans', 'accounting', 'teller', 'admin']} />}>
          <Route path="deposits" element={<DepositsPage />} />
          <Route path="deposits/members/:finId" element={<CashMemberPage />} />
          <Route path="deposits/accounts/:id" element={<AccountDetail />} />
          <Route path="loans" element={<LoansPage />} />
          <Route path="loans/apply/:finId" element={<LoanApplyPage />} />
          <Route path="loans/applications/:id" element={<ApplicationDetail />} />
          <Route path="loans/:id" element={<LoanDetail />} />
          <Route path="loan-staff" element={<LoanStaffPage />} />
          <Route path="cash-staff" element={<CashStaffPage />} />
        </Route>

        <Route element={<RoleRoute roles={['teller', 'admin']} />}>
          <Route path="loan-payment" element={<LoanPaymentPage />} />
          <Route path="loan-payment/members/:finId" element={<LoanPaymentMemberPage />} />
        </Route>

        <Route element={<RoleRoute roles={['gm', 'admin']} />}>
          <Route path="loans/gm-pending" element={<GmApprovedLoansPage />} />
        </Route>

        <Route element={<RoleRoute roles={['accounting', 'admin']} />}>
          <Route path="accounting" element={<AccountingPage />} />
          <Route path="accounting/journal/new" element={<JournalNew />} />
          <Route path="accounting/journal/:id" element={<JournalDetail />} />
        </Route>

        <Route element={<RoleRoute roles={['admin']} />}>
          <Route path="branches" element={<BranchesPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="employees/archived" element={<ArchivedEmployeesPage />} />
          <Route path="admin" element={<AdminPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
