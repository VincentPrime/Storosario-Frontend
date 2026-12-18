import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { api, branchStore, setUnauthorizedHandler, tokenStore } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { EmployeeRole, Employee, Member, SessionUser } from '@/lib/types';

interface LoginResponse {
  token: string;
  user: SessionUser;
}

interface MeResponse {
  id: string;
  type: 'member' | 'employee';
  username: string;
  role?: EmployeeRole;
  employeeId?: string | null;
  branch: string;
  profile: (Member & Employee) | null;
}

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  isStaff: boolean;
  login: (kind: 'member' | 'employee', username: string, password: string) => Promise<SessionUser>;
  logout: (silent?: boolean) => void;
  /** superadmin always passes; members never pass. */
  hasRole: (...roles: EmployeeRole[]) => boolean;
  /** branch the user is working in (superadmin can change it) */
  activeBranch: string | null;
  setActiveBranch: (code: string) => void;
  /** Loans permissions: admin/superadmin always; loans supervisor everything; regular accounts per their flags. */
  canLoan: (ability: 'process' | 'release' | 'supervisor') => boolean;
  /** Cash permissions: admin/superadmin always; cash supervisor everything; regular accounts per their flags. */
  canCash: (ability: 'deposit' | 'withdraw' | 'supervisor') => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

/** Staff who get the branch dropdown (must match the backend rule): superadmin, loans and cash accounts. */
export const canSwitchBranch = (u?: SessionUser | null) =>
  u?.type === 'employee' && (u.role === 'superadmin' || u.role === 'loans' || u.role === 'teller' || u.role === 'gm');

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState<boolean>(!!tokenStore.get());
  const [activeBranch, setActive] = useState<string | null>(null);

  /** Only the roles in canSwitchBranch may work in a branch other than their own. */
  const pickBranch = useCallback((u: SessionUser) => {
    const stored = branchStore.get();
    if (canSwitchBranch(u) && stored) setActive(stored);
    else {
      branchStore.clear();
      setActive(u.branch ?? null);
    }
  }, []);

  const setActiveBranch = useCallback(
    (code: string) => {
      branchStore.set(code);
      setActive(code);
      qc.invalidateQueries(); // every list now belongs to another branch
    },
    [qc],
  );

  const logout = useCallback(
    (silent = false) => {
      tokenStore.clear();
      branchStore.clear();
      setUser(null);
      setActive(null);
      qc.clear();
      if (!silent) toast.info('You have been signed out.');
    },
    [qc],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (tokenStore.get()) {
        logout(true);
        toast.warn('Your session expired. Please sign in again.');
      }
    });
  }, [logout]);

  // Restore session on first load
  useEffect(() => {
    if (!tokenStore.get()) return;
    api
      .get<MeResponse>('/auth/me')
      .then((me) => {
        const u: SessionUser = {
          id: me.id,
          type: me.type,
          username: me.username,
          role: me.role,
          employee_id: me.employeeId,
          branch: me.branch,
          loan_level: me.profile?.loan_level,
          can_process: me.profile?.can_process,
          can_approve: me.profile?.can_approve,
          cash_level: me.profile?.cash_level,
          can_deposit: me.profile?.can_deposit,
          can_withdraw: me.profile?.can_withdraw,
          email: me.profile?.email ?? undefined,
          name: me.profile ? fullName(me.profile) : me.username,
        };
        setUser(u);
        pickBranch(u);
      })
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, [pickBranch]);

  const login = useCallback<AuthState['login']>(async (kind, username, password) => {
    const res = await api.post<LoginResponse>(`/auth/${kind}/login`, { username, password });
    tokenStore.set(res.token);
    setUser(res.user);
    pickBranch(res.user);
    return res.user;
  }, [pickBranch]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      isStaff: user?.type === 'employee',
      login,
      logout,
      hasRole: (...roles) => !!user && user.type === 'employee' && !!user.role && (user.role === 'superadmin' || roles.includes(user.role)),
      activeBranch,
      setActiveBranch,
      canCash: (ability) => {
        if (!user || user.type !== 'employee') return false;
        if (user.role === 'admin' || user.role === 'superadmin') return true;
        if (user.role !== 'teller') return false;
        if (user.cash_level === 'supervisor') return true;
        return ability === 'deposit' ? !!user.can_deposit : ability === 'withdraw' ? !!user.can_withdraw : false;
      },
      canLoan: (ability) => {
        if (!user || user.type !== 'employee') return false;
        if (user.role === 'admin' || user.role === 'superadmin') return true;
        if (user.role !== 'loans') return false;
        if (user.loan_level === 'supervisor') return true;
        // 'supervisor' never matches here - only a loan_level==='supervisor' account (handled above) satisfies it.
        return ability === 'process' ? !!user.can_process : ability === 'release' ? !!user.can_approve : false;
      },
    }),
    [user, loading, login, logout, activeBranch, setActiveBranch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
