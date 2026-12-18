import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { z } from 'zod';
import { Field } from '@/components/common/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/auth';
import { errorMessage } from '@/lib/api';
import { Eye,EyeOff } from 'lucide-react';

const schema = z.object({ username: z.string().min(1, 'Enter your username'), password: z.string().min(1, 'Enter your password') });
type Values = z.infer<typeof schema>;

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [kind, setKind] = useState<'employee' | 'member'>('employee');
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });
  const [isPassword,SetisPassword] = useState(false)

  if (user) return <Navigate to="/" replace />;

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      const u = await login(kind, v.username.trim(), v.password);
      toast.success(`Welcome back, ${u.name || u.username}`);
      // always land on "/" and let it route to whatever page fits this account's role - never the
      // previous session's last page, which may not even be reachable by (or correct for) this account
      nav('/', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="ruled-dark relative hidden flex-col justify-between bg-pine p-12 text-primary-foreground lg:flex">
        <p className="font-display text-xl font-semibold">SRCDC Cooperative</p>
        <div className="max-w-md">
          <h1 className="font-display text-5xl font-semibold leading-[1.05]">Every peso, kept in the open.</h1>
          <p className="mt-5 text-primary-foreground/75">
            Savings, share capital and loans for members. Deposits, approvals and the books for staff — one place, one record.
          </p>
        </div>
        <div className="passbook w-72 -rotate-2 rounded-md p-5 pl-12 text-pine shadow-xl">
          <p className="text-xs text-muted-foreground">Passbook entry</p>
          <p className="num font-display text-2xl font-semibold">₱ 12,500.00</p>
          <p className="text-xs text-muted-foreground">Regular savings · deposit</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-3xl font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">Choose how you use the cooperative system.</p>

          <Tabs value={kind} onValueChange={(v) => setKind(v as typeof kind)} className="mt-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="employee">Staff</TabsTrigger>
              <TabsTrigger value="member">Member</TabsTrigger>
            </TabsList>
          </Tabs>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <Field label={kind === 'member' ? 'Username or email' : 'Username'} error={form.formState.errors.username?.message}>
              <Input autoComplete="username" autoFocus aria-invalid={!!form.formState.errors.username} {...form.register('username')} />
            </Field>
            <Field label="Password" error={form.formState.errors.password?.message}>
             <div className='relative'>
                <Input 
                type={isPassword ? 'text' : 'password'}
                autoComplete="current-password" 
                aria-invalid={!!form.formState.errors.password} {...form.register('password')} 
                />
                <button
                type="button"
                onClick={() => SetisPassword(!isPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                {isPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
                </button>
              </div>
            </Field>
            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
              Sign in
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
