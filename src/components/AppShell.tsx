import { Archive, Banknote, History, PanelLeftClose, PanelLeftOpen, Building2, Calculator, ClipboardCheck, HandCoins, UserRoundCog, LayoutDashboard, LogOut, Menu, PiggyBank, ShieldCheck, UserCog, Users, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { canSwitchBranch, useAuth } from '@/context/auth';
import { useBranches } from '@/hooks/use-lookups';
import { initials, roleLabel } from '@/lib/format';
import type { EmployeeRole } from '@/lib/types';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: EmployeeRole[];
  end?: boolean;
  /** only for loans supervisors (admins / superadmin too) */
  loanSupervisor?: boolean;
  /** only for cash supervisors (admins / superadmin too) */
  cashSupervisor?: boolean;
}

const STAFF_ALL: EmployeeRole[] = ['loans', 'accounting', 'teller', 'admin'];

const STAFF_NAV: NavItem[] = [
  // the GM has no dashboard of their own - Approved Loans is their only section
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, roles: STAFF_ALL },
  // Marketing (member registration/membership information only) gets its own roles list here, since
  // adding it to STAFF_ALL would also expose Dashboard/Deposits/Loans, which it must never see.
  { to: '/members', label: 'Members', icon: Users, roles: [...STAFF_ALL, 'marketing'] },
  { to: '/deposits', label: 'Deposits', icon: PiggyBank, roles: STAFF_ALL },
  { to: '/loans', label: 'Loans', icon: HandCoins, roles: STAFF_ALL },
  { to: '/loan-payment', label: 'Loan Payment', icon: HandCoins, roles: ['teller', 'admin'] },
  { to: '/loans/gm-pending', label: 'Approved Loans', icon: ClipboardCheck, roles: ['gm', 'admin'] },
  { to: '/accounting', label: 'Accounting', icon: Calculator, roles: ['accounting', 'admin'] },
  // Service Fee / CISP / PARAMOUNT accumulated collections - Accounting only (not even Admin), matching
  // the backend's own GET /loans/collections restriction.
  { to: '/loans/collections', label: 'Loan Collections', icon: Calculator, roles: ['accounting'] },
  { to: '/loan-staff', label: 'Loans accounts', icon: UserRoundCog, roles: ['loans', 'admin'], loanSupervisor: true },
  { to: '/branches', label: 'Branches', icon: Building2, roles: ['admin'] },
  { to: '/cash-staff', label: 'Cash accounts', icon: UserRoundCog, roles: ['teller', 'admin'], cashSupervisor: true },
  { to: '/employees', label: 'Employees', icon: UserCog, roles: ['admin'], end: true },
  { to: '/employees/archived', label: 'Archived employees', icon: Archive, roles: ['admin'] },
  { to: '/admin', label: 'Access & audit', icon: ShieldCheck, roles: ['admin'] },
];

function Brand({ rail }: { rail?: boolean }) {
  const mark = (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-saffron text-pine">
      <Banknote className="h-5 w-5" />
    </div>
  );
  if (rail) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex justify-center">{mark}</div>
        </TooltipTrigger>
        <TooltipContent side="right">SRCDC Cooperative</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <div className="flex items-center gap-3">
      {mark}
      <div className="leading-tight">
        <p className="font-display text-lg font-semibold text-primary-foreground">SRCDC</p>
        <p className="text-xs text-primary-foreground/60">Cooperative</p>
      </div>
    </div>
  );
}

/** Superadmin and loans accounts: dropdown to switch the branch they are working in (interbranch). Everyone else: a badge. */
function BranchSwitcher() {
  const { user, activeBranch, setActiveBranch } = useAuth();
  const { data: branches = [] } = useBranches();
  if (user?.type !== 'employee') return null;
  const current = branches.find((b) => b.code === activeBranch);
  if (!canSwitchBranch(user)) {
    return (
      <span className="hidden items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm lg:inline-flex">
        <Building2 className="h-4 w-4 text-muted-foreground" /> {current?.name ?? activeBranch ?? '—'}
      </span>
    );
  }
  return (
    <Select value={activeBranch ?? undefined} onValueChange={setActiveBranch}>
      <SelectTrigger className="h-9 w-52" aria-label="Switch branch">
        <Building2 className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
        <SelectValue placeholder="Choose branch" />
      </SelectTrigger>
      <SelectContent>
        {branches.map((b) => (
          <SelectItem key={b.code} value={b.code}>
            {b.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Which nav item "owns" the current URL. Several items can share a path prefix (e.g. "/loans" and
 * "/loans/gm-pending" both start with "/loans"), so instead of letting every prefix match light up at
 * once, only the single LONGEST matching item is considered active.
 */
function activeItemTo(items: NavItem[], pathname: string): string | undefined {
  let best: NavItem | undefined;
  for (const i of items) {
    const matches = i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(i.to === '/' ? '/' : `${i.to}/`);
    if (matches && (!best || i.to.length > best.to.length)) best = i;
  }
  return best?.to;
}

function NavList({ items, onNavigate, rail }: { items: NavItem[]; onNavigate?: () => void; rail?: boolean }) {
  const { pathname } = useLocation();
  const activeTo = activeItemTo(items, pathname);
  return (
    <nav className="space-y-1" aria-label="Main">
      {items.map((i) => {
        const isActive = i.to === activeTo;
        const link = (
          <NavLink
            key={i.to}
            to={i.to}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              rail && 'justify-center px-0',
              isActive ? 'bg-saffron text-pine' : 'text-primary-foreground/75 hover:bg-white/10 hover:text-primary-foreground',
            )}
          >
            <i.icon className="h-4 w-4 shrink-0" />
            {!rail && i.label}
          </NavLink>
        );
        if (!rail) return link;
        return (
          <Tooltip key={i.to}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{i.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const { user, loading, logout, hasRole, canLoan, canCash } = useAuth();
  const [open, setOpen] = useState(false);
  // the sidebar can collapse to an icon-only rail to give the page more room (remembered on this computer)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('srcdc.sidebar') === 'closed');
  useEffect(() => {
    localStorage.setItem('srcdc.sidebar', collapsed ? 'closed' : 'open');
  }, [collapsed]);

  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading…</div>;
  // no "come back to where you were" state: a fresh login should always land on the page that fits
  // the account that just signed in, not wherever the previous session happened to be
  if (!user) return <Navigate to="/login" replace />;

  const items: NavItem[] =
    user.type === 'member'
      ? [
          { to: '/', label: 'My account', icon: PiggyBank, end: true },
          { to: '/history', label: 'My Ledger', icon: History },
        ]
      : STAFF_NAV.filter((i) => (!i.roles || hasRole(...i.roles)) && (!i.loanSupervisor || canLoan('supervisor')) && (!i.cashSupervisor || canCash('supervisor')))
          // cash accounts work from one place: Deposits (supervisors also keep "Cash accounts" and "Loan Payment")
          .filter((i) => user.role !== 'teller' || i.to === '/deposits' || i.to === '/cash-staff' || i.to === '/loan-payment')
          // loans accounts work from Loans (supervisors also keep "Loans accounts")
          .filter((i) => user.role !== 'loans' || i.to === '/loans' || i.to === '/loan-staff');

  const sidebar = (onNavigate?: () => void, rail?: boolean) => (
    <div className={cn('ruled-dark flex h-full flex-col bg-pine py-5', rail ? 'items-center px-2' : 'px-4')}>
      <div className={cn('mb-8', rail ? 'px-0' : 'px-1')}>
        <Brand rail={rail} />
      </div>
      <NavList items={items} onNavigate={onNavigate} rail={rail} />
      {!rail && (
        <div className="mt-auto rounded-md bg-white/5 p-3 text-xs text-primary-foreground/70">
          {user.type === 'employee' ? (
            <>
              Signed in as <span className="font-medium text-primary-foreground">{roleLabel(user.role)}</span>
            </>
          ) : (
            <>Member portal</>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className={cn('min-h-screen transition-[grid-template-columns] duration-200 lg:grid', collapsed ? 'lg:grid-cols-[4.5rem_1fr]' : 'lg:grid-cols-[16rem_1fr]')}>
      <aside className="sticky top-0 hidden h-screen overflow-hidden lg:block">
        <div className={collapsed ? 'h-full w-[4.5rem]' : 'h-full w-64'}>{sidebar(undefined, collapsed)}</div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-pine/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-xl">
            <button className="absolute right-3 top-4 z-10 text-primary-foreground/80" aria-label="Close menu" onClick={() => setOpen(false)}>
              <X className="h-5 w-5" />
            </button>
            {sidebar(() => setOpen(false))}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu />
            </Button>
            <Button variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'} aria-expanded={!collapsed} title={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'}>
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <BranchSwitcher />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm hover:bg-muted" aria-label="Account menu">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-pine text-xs font-semibold text-primary-foreground">
                  {initials(user.name || user.username)}
                </span>
                <span className="hidden font-medium sm:inline">{user.name || user.username}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>
                {user.name || user.username}
                <span className="block text-xs font-normal text-muted-foreground">@{user.username}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => logout()}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className={cn('mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-8', collapsed ? 'max-w-[110rem]' : 'max-w-7xl')}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Route guard for staff roles (superadmin always allowed). */
export function RoleRoute({ roles }: { roles: EmployeeRole[] }) {
  const { hasRole } = useAuth();
  return hasRole(...roles) ? <Outlet /> : <Navigate to="/" replace />;
}
