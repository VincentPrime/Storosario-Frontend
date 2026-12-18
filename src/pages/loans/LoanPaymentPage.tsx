import { useRef } from 'react';
import { Card } from '@/components/ui/card';
import { MemberSearch } from '@/components/common/MemberSearch';
import { PageHeader } from '@/components/common/page';

/** Cash/Teller entry point: find a member, then see and act on their existing loans. */
export default function LoanPaymentPage() {
  const searchRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <PageHeader title="Loan Payment" description="Search for the member paying their loan, then open their account to record the payment." />
      <Card className="p-4">
        <p className="mb-3 text-sm font-medium">Find the member</p>
        <MemberSearch inputRef={searchRef} linkTo={(m) => `/loan-payment/members/${m.financial_info_id}`} placeholder="Search by name or account number" />
      </Card>
    </>
  );
}
